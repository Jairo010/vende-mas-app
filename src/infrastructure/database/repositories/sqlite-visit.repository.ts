import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lte,
  ne,
  notInArray,
  or,
  type SQL,
} from 'drizzle-orm';
import { VisitEntity, type RescheduledVisit } from '@/core/entities/visit.entity';
import { CustomerDeactivatedError, CustomerNotFoundError } from '@/core/errors/customer.errors';
import {
  VisitAlreadyInProgressError,
  VisitAlreadyScheduledError,
  VisitCustomerNotInvoiceableError,
  VisitLostReasonRequiredError,
  VisitNotFoundError,
  VisitParentNotFoundError,
  VisitStorePhotoRequiredError,
} from '@/core/errors/visit.errors';
import type { ActorContext, IVisitRepositoryPort } from '@/core/ports/visit.repository.port';
import type { GeoPoint } from '@/core/types/geo.types';
import {
  CUSTOMER_LOST_NOTE,
  isValidLoss,
  losesCustomer,
  MAX_RESCHEDULE_MONTHS,
  MERGED_ON_SCHEDULE_NOTE,
  MIN_LOST_DETAIL_LENGTH,
  REPLACED_VISIT_STATUSES,
  VISIT_TYPES_REQUIRING_ACTIVE_CUSTOMER,
  type CancelVisitInput,
  type CompleteVisitInput,
  type PostponeVisitInput,
  type RemoveCustomerInput,
  type RescheduleVisitInput,
  type ScheduleVisitInput,
  type StartVisitInput,
  type VisitFilter,
} from '@/core/types/visit.types';
import { planActiveVisits, visitInTheWay } from '@/core/value-objects/active-visits';
import { distanceInMeters } from '@/core/value-objects/geo-distance';
import type {
  CancelVisitRequestDto,
  PostponeVisitRequestDto,
  CompleteVisitRequestDto,
  RescheduleVisitRequestDto,
  ScheduleVisitRequestDto,
  StartVisitRequestDto,
} from '@/infrastructure/api/dto/visit.dto';
import { dayRange, shiftMonth, toDateKey, todayKey, toZonedIsoString } from '@/shared/utils/date';
import type { CustomerRow } from '../mappers/customer-row.mapper';
import { VisitRowMapper } from '../mappers/visit-row.mapper';
import {
  buildIdempotencyKey,
  compactPayload as compact,
  enqueueOperation,
  registerPendingPhoto,
  type DbExecutor,
} from '../outbox-writer';
import { customers, visitReschedules, visits } from '../schema';
import { defaultRepositoryContext, type RepositoryContext } from './repository.context';

function toLocationDto(location?: GeoPoint) {
  if (!location) return undefined;
  return {
    latitude: location.latitude,
    longitude: location.longitude,
    ...(location.accuracyMeters !== undefined && { accuracyMeters: location.accuracyMeters }),
  };
}

export class SqliteVisitRepository implements IVisitRepositoryPort {
  constructor(private readonly ctx: RepositoryContext = defaultRepositoryContext) {}

  public async findByRange(filter: VisitFilter): Promise<VisitEntity[]> {
    const conditions: SQL[] = [
      gte(visits.scheduledAt, filter.from),
      lte(visits.scheduledAt, filter.to),
    ];
    if (filter.statuses?.length) conditions.push(inArray(visits.status, filter.statuses));
    // Another visit took their place: they are the history of the day, not its tasks.
    else conditions.push(notInArray(visits.status, [...REPLACED_VISIT_STATUSES]));
    if (filter.customerId) conditions.push(eq(visits.customerId, filter.customerId));
    // The agenda leaves out the customers awaiting their route (API ADR 0046); asking for one
    // customer's visits still finds them.
    else {
      conditions.push(
        or(isNull(customers.awaitingRoute), eq(customers.awaitingRoute, false)) as SQL,
      );
    }

    return this.ctx
      .db()
      .select()
      .from(visits)
      .leftJoin(customers, eq(customers.id, visits.customerId))
      .where(and(...conditions))
      .orderBy(asc(visits.scheduledAt))
      .all()
      .map((row) => VisitRowMapper.toDomain(row.visits, row.customers));
  }

  public async findById(id: string): Promise<VisitEntity | null> {
    return this.load(this.ctx.db(), id);
  }

  public async findRescheduledFrom(range: {
    from: string;
    to: string;
  }): Promise<RescheduledVisit[]> {
    const stayed = (
      await this.findByRange({
        from: dayRange(range.from).from,
        to: dayRange(range.to).to,
        statuses: [...REPLACED_VISIT_STATUSES],
      })
    ).map((visit) => ({ visit, fromDay: toDateKey(visit.scheduledAt) }));

    // Moved on this phone before the old visit stayed on its day (app ADR 0033).
    const traces = this.ctx
      .db()
      .select()
      .from(visitReschedules)
      .innerJoin(visits, eq(visits.id, visitReschedules.visitId))
      .leftJoin(customers, eq(customers.id, visits.customerId))
      .where(
        and(gte(visitReschedules.fromDay, range.from), lte(visitReschedules.fromDay, range.to)),
      )
      .orderBy(asc(visits.scheduledAt))
      .all()
      .map((row) => ({
        visit: VisitRowMapper.toDomain(row.visits, row.customers),
        fromDay: row.visit_reschedules.fromDay,
      }))
      // Back on that day: it is a task of the day, or already listed above.
      .filter(({ visit, fromDay }) => toDateKey(visit.scheduledAt) !== fromDay);
    return [...stayed, ...traces];
  }

  public async findByCustomer(customerId: string, limit = 50): Promise<VisitEntity[]> {
    return this.ctx
      .db()
      .select()
      .from(visits)
      .leftJoin(customers, eq(customers.id, visits.customerId))
      .where(eq(visits.customerId, customerId))
      .orderBy(desc(visits.scheduledAt))
      .limit(limit)
      .all()
      .map((row) => VisitRowMapper.toDomain(row.visits, row.customers));
  }

  public async findActiveByCustomer(customerId: string): Promise<VisitEntity[]> {
    return this.loadActive(this.ctx.db(), customerId);
  }

  public async findInProgress(sellerId: string): Promise<VisitEntity | null> {
    const row = this.ctx
      .db()
      .select()
      .from(visits)
      .leftJoin(customers, eq(customers.id, visits.customerId))
      .where(and(eq(visits.sellerId, sellerId), eq(visits.status, 'IN_PROGRESS')))
      .orderBy(asc(visits.startedAt))
      .get();
    return row ? VisitRowMapper.toDomain(row.visits, row.customers) : null;
  }

  public async schedule(input: ScheduleVisitInput, actor: ActorContext): Promise<VisitEntity> {
    const id = this.ctx.newId();
    const now = this.ctx.now();
    const nowIso = now.toISOString();
    const scheduledAt = new Date(input.scheduledAt).toISOString();
    const hasScheduledTime = input.hasScheduledTime ?? true;
    const sellerId = input.sellerId ?? actor.userId;

    return this.ctx.db().transaction((tx) => {
      const customer = this.requireCustomer(tx, input.customerId);
      if (customer.lost) throw new CustomerDeactivatedError();
      if (
        VISIT_TYPES_REQUIRING_ACTIVE_CUSTOMER.includes(input.type) &&
        customer.status !== 'ACTIVE'
      ) {
        throw new VisitCustomerNotInvoiceableError(
          'Solo los clientes activos reciben visitas de venta o cobro',
        );
      }
      const parent = input.parentVisitId ? this.load(tx, input.parentVisitId) : null;
      if (input.parentVisitId) {
        // A follow-up belongs to the same customer as its origin (API rule).
        if (!parent || parent.customerId !== input.customerId) {
          throw new VisitParentNotFoundError();
        }
      }
      const { replaced, isGenerated, sameDay } = planActiveVisits({
        type: input.type,
        sellerId,
        date: toDateKey(scheduledAt),
        active: this.loadActive(tx, input.customerId),
        parent,
        dayOf: toDateKey,
      });
      if (sameDay) {
        throw new VisitAlreadyScheduledError(
          sameDay.id,
          sellerId === actor.userId ? null : sameDay.sellerName,
        );
      }

      tx.insert(visits)
        .values({
          id,
          type: input.type,
          status: 'SCHEDULED',
          scheduledAt,
          hasScheduledTime,
          notes: input.notes ?? null,
          sellerId,
          sellerName: sellerId === actor.userId ? (actor.userName ?? null) : null,
          createdById: actor.userId,
          customerId: input.customerId,
          parentVisitId: input.parentVisitId ?? null,
          syncStatus: 'PENDING',
          createdAt: nowIso,
          updatedAt: nowIso,
        })
        .run();

      // The server does the same when this one arrives (API ADR 0060): nothing else is queued, and
      // what it says on the next pull stays.
      for (const visit of replaced) {
        const closed =
          parent && isGenerated(visit)
            ? { status: 'CANCELLED', cancellationReason: MERGED_ON_SCHEDULE_NOTE }
            : { status: 'RESCHEDULED', replacedByScheduledAt: scheduledAt };
        tx.update(visits)
          .set({ ...closed, replacedById: id, updatedAt: nowIso })
          .where(eq(visits.id, visit.id))
          .run();
      }

      const payload: ScheduleVisitRequestDto = {
        id,
        type: input.type,
        customerId: input.customerId,
        scheduledAt: toZonedIsoString(scheduledAt),
        hasScheduledTime,
        notes: input.notes,
        sellerId: input.sellerId,
        parentVisitId: input.parentVisitId,
      };
      this.enqueue(tx, id, 'SCHEDULE', compact(payload), now);

      return this.loadOrThrow(tx, id);
    });
  }

  public async start(id: string, input: StartVisitInput): Promise<VisitEntity> {
    const now = this.ctx.now();
    const nowIso = now.toISOString();

    return this.ctx.db().transaction((tx) => {
      const visit = this.loadOrThrow(tx, id);
      // Same rule as the API: on its own day only (ADR 0048).
      visit.assertCanStartOn(todayKey(now), toDateKey);

      // Same rule as the API: one visit in progress per seller.
      const active = tx
        .select({ id: visits.id })
        .from(visits)
        .where(and(eq(visits.sellerId, visit.sellerId), eq(visits.status, 'IN_PROGRESS')))
        .get();
      if (active && active.id !== id) throw new VisitAlreadyInProgressError(active.id);

      const customer = visit.customer;
      const customerHasLocation = customer?.latitude != null && customer.longitude != null;
      const distance =
        input.location && customer?.latitude != null && customer.longitude != null
          ? distanceInMeters(input.location, {
              latitude: customer.latitude,
              longitude: customer.longitude,
            })
          : null;

      tx.update(visits)
        .set({
          status: 'IN_PROGRESS',
          startedAt: nowIso,
          startLatitude: input.location?.latitude ?? null,
          startLongitude: input.location?.longitude ?? null,
          startAccuracyMeters: input.location?.accuracyMeters ?? null,
          distanceToCustomerMeters: distance,
          syncStatus: 'PENDING',
          updatedAt: nowIso,
        })
        .where(eq(visits.id, id))
        .run();

      // The first check-in at a store without coordinates pins its location (the server
      // does the same when it applies the check-in).
      if (input.location && customer && !customerHasLocation) {
        tx.update(customers)
          .set({
            latitude: input.location.latitude,
            longitude: input.location.longitude,
            updatedAt: nowIso,
          })
          .where(eq(customers.id, customer.id))
          .run();
      }

      const payload: StartVisitRequestDto = {
        startedAt: toZonedIsoString(now),
        location: toLocationDto(input.location),
      };
      this.enqueue(tx, id, 'START', compact(payload), now);

      return this.loadOrThrow(tx, id);
    });
  }

  public async complete(id: string, input: CompleteVisitInput): Promise<VisitEntity> {
    const now = this.ctx.now();
    const nowIso = now.toISOString();
    const photoId = input.photoLocalUri ? this.ctx.newId() : null;

    return this.ctx.db().transaction((tx) => {
      const visit = this.loadOrThrow(tx, id);
      const customer = this.requireCustomer(tx, visit.customerId);
      visit.assertCanComplete(input.outcome, customer.status === 'ACTIVE');

      const customerHasPhoto = Boolean(customer.storePhotoUrl || customer.storePhotoLocalUri);
      if (visit.needsStorePhoto(customerHasPhoto) && !input.photoLocalUri) {
        throw new VisitStorePhotoRequiredError();
      }
      VisitEntity.assertCompletionDetails(input.outcome, input.notes, input.failureReason);
      const loses = losesCustomer(input.failureReason);
      if (loses && !isValidLoss(input.lost)) {
        throw new VisitLostReasonRequiredError(MIN_LOST_DETAIL_LENGTH);
      }

      const durationMinutes = visit.start
        ? Math.max(0, Math.round((now.getTime() - new Date(visit.start.at).getTime()) / 60_000))
        : null;

      tx.update(visits)
        .set({
          status: 'COMPLETED',
          outcome: input.outcome,
          endedAt: nowIso,
          endLatitude: input.location?.latitude ?? null,
          endLongitude: input.location?.longitude ?? null,
          endAccuracyMeters: input.location?.accuracyMeters ?? null,
          durationMinutes,
          notes: input.notes,
          failureReason: input.failureReason ?? null,
          photoLocalUri: input.photoLocalUri ?? null,
          syncStatus: 'PENDING',
          updatedAt: nowIso,
        })
        .where(eq(visits.id, id))
        .run();

      if (photoId && input.photoLocalUri) {
        registerPendingPhoto(tx, photoId, input.photoLocalUri, nowIso);
        // The server replaces the store photo with the visit photo: mirror it locally.
        tx.update(customers)
          .set({ storePhotoLocalUri: input.photoLocalUri, updatedAt: nowIso })
          .where(eq(customers.id, visit.customerId))
          .run();
      }

      // Deactivated at once: it leaves the lists of the phone (API ADR 0048).
      if (loses) this.deactivateCustomer(tx, visit.customerId, nowIso);

      const payload: CompleteVisitRequestDto = {
        outcome: input.outcome,
        endedAt: toZonedIsoString(now),
        location: toLocationDto(input.location),
        notes: input.notes,
        failureReason: input.failureReason,
        lost:
          loses && input.lost
            ? { reason: input.lost.reason, detail: input.lost.detail.trim() }
            : undefined,
      };
      this.enqueue(tx, id, 'COMPLETE', compact(payload), now, photoId);

      return this.loadOrThrow(tx, id);
    });
  }

  public async reschedule(id: string, input: RescheduleVisitInput): Promise<VisitEntity> {
    const now = this.ctx.now();
    const nowIso = now.toISOString();
    const scheduledAt = new Date(input.scheduledAt).toISOString();
    const hasScheduledTime = input.hasScheduledTime ?? true;

    return this.ctx.db().transaction((tx) => {
      const visit = this.loadOrThrow(tx, id);
      const today = todayKey(now);
      visit.assertCanRescheduleTo(
        scheduledAt,
        today,
        shiftMonth(today, MAX_RESCHEDULE_MONTHS),
        toDateKey,
      );
      const payload: RescheduleVisitRequestDto = {
        scheduledAt: toZonedIsoString(scheduledAt),
        hasScheduledTime,
        notes: input.notes,
      };

      // Another time of the same day: the same visit.
      if (toDateKey(visit.scheduledAt) === toDateKey(scheduledAt)) {
        tx.update(visits)
          .set({
            scheduledAt,
            hasScheduledTime,
            notes: input.notes ?? visit.notes,
            postponedAt: null,
            postponedUntil: null,
            syncStatus: 'PENDING',
            updatedAt: nowIso,
          })
          .where(eq(visits.id, id))
          .run();
        this.enqueue(tx, id, 'RESCHEDULE', compact(payload), now);
        return this.loadOrThrow(tx, id);
      }

      const taken = visitInTheWay(
        visit,
        toDateKey(scheduledAt),
        this.loadActive(tx, visit.customerId),
        toDateKey,
      );
      if (taken) throw new VisitAlreadyScheduledError(taken.id);

      // Another day is another visit, and this one stays on its day as history (API ADR 0059). The
      // server creates it with this id, so whatever is done to it offline reaches the right one.
      const newVisitId = this.ctx.newId();
      tx.insert(visits)
        .values({
          id: newVisitId,
          type: visit.type,
          status: 'SCHEDULED',
          scheduledAt,
          hasScheduledTime,
          notes: input.notes ?? visit.notes,
          sellerId: visit.sellerId,
          sellerName: visit.sellerName,
          createdById: visit.createdById,
          customerId: visit.customerId,
          parentVisitId: visit.parentVisitId,
          syncStatus: 'PENDING',
          createdAt: nowIso,
          updatedAt: nowIso,
        })
        .run();
      tx.update(visits)
        .set({
          status: 'RESCHEDULED',
          replacedById: newVisitId,
          replacedByScheduledAt: scheduledAt,
          replacedBySellerName: visit.sellerName,
          syncStatus: 'PENDING',
          updatedAt: nowIso,
        })
        .where(eq(visits.id, id))
        .run();
      this.enqueue(tx, id, 'RESCHEDULE', compact({ ...payload, newVisitId }), now);

      return this.loadOrThrow(tx, newVisitId);
    });
  }

  public async cancel(id: string, input: CancelVisitInput): Promise<VisitEntity> {
    const now = this.ctx.now();
    const nowIso = now.toISOString();

    return this.ctx.db().transaction((tx) => {
      const visit = this.loadOrThrow(tx, id);
      visit.assertCanCancel();
      VisitEntity.assertCancellationDetails(input.failureReason, input.reason);

      tx.update(visits)
        .set({
          status: 'CANCELLED',
          cancellationReason: input.reason,
          failureReason: input.failureReason,
          syncStatus: 'PENDING',
          updatedAt: nowIso,
        })
        .where(eq(visits.id, id))
        .run();

      const payload: CancelVisitRequestDto = {
        failureReason: input.failureReason,
        reason: input.reason,
        cancelledAt: toZonedIsoString(now),
      };
      this.enqueue(tx, id, 'CANCEL', compact(payload), now);

      return this.loadOrThrow(tx, id);
    });
  }

  /** Cancels the pending visit and deactivates its customer, as the server does (API ADR 0055). */
  public async removeCustomer(id: string, input: RemoveCustomerInput): Promise<VisitEntity> {
    const now = this.ctx.now();
    const nowIso = now.toISOString();

    return this.ctx.db().transaction((tx) => {
      const visit = this.loadOrThrow(tx, id);
      visit.assertCanCancel();
      if (!isValidLoss(input)) throw new VisitLostReasonRequiredError(MIN_LOST_DETAIL_LENGTH);
      const detail = input.detail.trim();

      tx.update(visits)
        .set({
          status: 'CANCELLED',
          cancellationReason: detail,
          failureReason: 'NOT_INTERESTED',
          syncStatus: 'PENDING',
          updatedAt: nowIso,
        })
        .where(eq(visits.id, id))
        .run();
      this.deactivateCustomer(tx, visit.customerId, nowIso);

      const payload: CancelVisitRequestDto = {
        failureReason: 'NOT_INTERESTED',
        reason: detail,
        cancelledAt: toZonedIsoString(now),
        lost: { reason: input.reason, detail },
      };
      this.enqueue(tx, id, 'CANCEL', compact(payload), now);

      return this.loadOrThrow(tx, id);
    });
  }

  public async postpone(id: string, input: PostponeVisitInput): Promise<VisitEntity> {
    const now = this.ctx.now();
    const nowIso = now.toISOString();
    const returnAt = input.returnAt ? new Date(input.returnAt).toISOString() : null;

    return this.ctx.db().transaction((tx) => {
      const visit = this.loadOrThrow(tx, id);
      visit.assertCanPostpone(input.notes, todayKey(now), toDateKey);

      // The check-in stays in the trail on the server; these fields wait for the next one. A
      // visit not started yet only gets its mark (its start fields are already empty).
      tx.update(visits)
        .set({
          status: 'SCHEDULED',
          startedAt: null,
          startLatitude: null,
          startLongitude: null,
          startAccuracyMeters: null,
          distanceToCustomerMeters: null,
          postponedAt: nowIso,
          postponedUntil: returnAt,
          syncStatus: 'PENDING',
          updatedAt: nowIso,
        })
        .where(eq(visits.id, id))
        .run();

      const payload: PostponeVisitRequestDto = {
        notes: input.notes?.trim() || undefined,
        returnAt: returnAt ? toZonedIsoString(returnAt) : undefined,
        postponedAt: toZonedIsoString(now),
      };
      this.enqueue(tx, id, 'POSTPONE', compact(payload), now);

      return this.loadOrThrow(tx, id);
    });
  }

  /**
   * The customer leaves the lists, and its pending sales visits the agenda, without waiting for
   * the sync. Nothing is queued for those visits: the server cancels them by itself. Collections
   * stay while it owes (API ADR 0048).
   */
  private deactivateCustomer(tx: DbExecutor, customerId: string, nowIso: string): void {
    tx.update(customers)
      .set({ lost: true, updatedAt: nowIso })
      .where(eq(customers.id, customerId))
      .run();
    tx.update(visits)
      .set({ status: 'CANCELLED', cancellationReason: CUSTOMER_LOST_NOTE, updatedAt: nowIso })
      .where(
        and(
          eq(visits.customerId, customerId),
          eq(visits.status, 'SCHEDULED'),
          ne(visits.type, 'COLLECTION'),
        ),
      )
      .run();
  }

  private enqueue(
    tx: DbExecutor,
    visitId: string,
    action: 'SCHEDULE' | 'START' | 'COMPLETE' | 'RESCHEDULE' | 'CANCEL' | 'POSTPONE',
    payload: Record<string, unknown>,
    now: Date,
    photoId: string | null = null,
  ): void {
    enqueueOperation(
      tx,
      {
        idempotencyKey: buildIdempotencyKey('VISIT', action, visitId, this.ctx.newId()),
        entityType: 'VISIT',
        entityId: visitId,
        action,
        payload,
        clientTimestamp: toZonedIsoString(now),
        ...(photoId && { photoId, photoField: 'photoUrl' }),
      },
      now.toISOString(),
    );
  }

  private loadActive(db: DbExecutor, customerId: string): VisitEntity[] {
    const { from } = dayRange(todayKey(this.ctx.now()));
    return db
      .select()
      .from(visits)
      .leftJoin(customers, eq(customers.id, visits.customerId))
      .where(
        and(
          eq(visits.customerId, customerId),
          or(
            eq(visits.status, 'IN_PROGRESS'),
            and(eq(visits.status, 'SCHEDULED'), gte(visits.scheduledAt, from)),
          ),
        ),
      )
      .orderBy(asc(visits.scheduledAt))
      .all()
      .map((row) => VisitRowMapper.toDomain(row.visits, row.customers));
  }

  private load(db: DbExecutor, id: string): VisitEntity | null {
    const row = db
      .select()
      .from(visits)
      .leftJoin(customers, eq(customers.id, visits.customerId))
      .where(eq(visits.id, id))
      .get();
    return row ? VisitRowMapper.toDomain(row.visits, row.customers) : null;
  }

  private loadOrThrow(db: DbExecutor, id: string): VisitEntity {
    const visit = this.load(db, id);
    if (!visit) throw new VisitNotFoundError();
    return visit;
  }

  private requireCustomer(db: DbExecutor, customerId: string): CustomerRow {
    const row = db.select().from(customers).where(eq(customers.id, customerId)).get();
    if (!row) throw new CustomerNotFoundError();
    return row;
  }
}

export const sqliteVisitRepository = new SqliteVisitRepository();
