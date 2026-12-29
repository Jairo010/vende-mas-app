import { eq } from 'drizzle-orm';
import { SqliteVisitRepository } from '@/infrastructure/database/repositories/sqlite-visit.repository';
import {
  outbox,
  pendingPhotos,
  customers,
  visitReschedules,
  visits,
} from '@/infrastructure/database/schema';
import type { AppDatabase } from '@/infrastructure/database/database.types';
import { CustomerDeactivatedError, CustomerNotFoundError } from '@/core/errors/customer.errors';
import {
  VisitInvalidTransitionError,
  VisitOutcomeNotAllowedError,
  VisitStorePhotoRequiredError,
  VisitFailureReasonRequiredError,
  VisitInvalidFailureReasonError,
  VisitNotesRequiredError,
  VisitNotForTodayError,
  VisitLostReasonRequiredError,
  VisitAlreadyScheduledError,
  VisitRescheduleToPastError,
  VisitRescheduleTooFarError,
} from '@/core/errors/visit.errors';
import { createTestContext, createTestDatabase } from '../../helpers/test-database';
import { insertCustomer, SELLER } from '../../helpers/fixtures';

describe('SqliteVisitRepository', () => {
  let db: AppDatabase;
  let ctx: ReturnType<typeof createTestContext>;
  let repository: SqliteVisitRepository;

  beforeEach(async () => {
    db = await createTestDatabase();
    ctx = createTestContext(db, new Date('2026-10-14T14:00:00.000Z'));
    repository = new SqliteVisitRepository(ctx);
    insertCustomer(db);
  });

  const outboxRows = () => db.select().from(outbox).orderBy(outbox.seq).all();

  it('schedules a visit locally and queues VISIT SCHEDULE with a local-offset date', async () => {
    const visit = await repository.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: '2026-10-15T14:30:00.000Z' },
      SELLER,
    );

    expect(visit.status).toBe('SCHEDULED');
    expect(visit.sellerId).toBe(SELLER.userId);
    expect(visit.syncStatus).toBe('PENDING');
    expect(visit.customer?.tradeName).toBe('Lubricadora El Pana');

    const [operation] = outboxRows();
    expect(operation).toMatchObject({
      idempotencyKey: `visit-schedule-${visit.id}`,
      entityType: 'VISIT',
      entityId: visit.id,
      action: 'SCHEDULE',
      status: 'PENDING',
      clientTimestamp: '2026-10-14T09:00:00-05:00',
    });
    // Ecuador local time, no undefined keys (the API validates payloads strictly)
    expect(operation.payload).toEqual({
      id: visit.id,
      type: 'ORDER',
      customerId: 'customer-1',
      scheduledAt: '2026-10-15T09:30:00-05:00',
      hasScheduledTime: true,
    });
  });

  it('schedules a visit for the day only, without an agreed time', async () => {
    const visit = await repository.schedule(
      {
        type: 'COLLECTION',
        customerId: 'customer-1',
        scheduledAt: '2026-10-15T05:00:00.000Z',
        hasScheduledTime: false,
      },
      SELLER,
    );

    expect(visit.hasScheduledTime).toBe(false);
    expect(outboxRows()[0]?.payload).toMatchObject({
      scheduledAt: '2026-10-15T00:00:00-05:00',
      hasScheduledTime: false,
    });

    const rescheduled = await repository.reschedule(visit.id, {
      scheduledAt: '2026-10-16T15:00:00.000Z',
      hasScheduledTime: true,
    });
    expect(rescheduled.hasScheduledTime).toBe(true);
    expect(outboxRows()[1]?.payload).toEqual({
      scheduledAt: '2026-10-16T10:00:00-05:00',
      hasScheduledTime: true,
      newVisitId: rescheduled.id,
    });
  });

  describe('one task per customer and week (API ADR 0067)', () => {
    const schedule = (type: 'ORDER' | 'COLLECTION', day: string, parentVisitId?: string) =>
      repository.schedule(
        {
          type,
          customerId: 'customer-1',
          scheduledAt: `${day}T05:00:00.000Z`,
          hasScheduledTime: false,
          parentVisitId,
        },
        SELLER,
      );
    const statusOf = async (id: string) => (await repository.findById(id))?.status;
    const set = (id: string, values: Partial<typeof visits.$inferInsert>) =>
      db.update(visits).set(values).where(eq(visits.id, id)).run();

    it('replaces the one of its week, leaves the others, and queues only the new one', async () => {
      const first = await schedule('ORDER', '2026-10-16');
      const collection = await schedule('COLLECTION', '2026-10-20');
      set(first.id, { status: 'SCHEDULED', replacedById: null, replacedByScheduledAt: null });

      const second = await schedule('ORDER', '2026-10-17');

      expect(await repository.findById(first.id)).toMatchObject({
        status: 'RESCHEDULED',
        replacedBy: { id: second.id },
      });
      expect(await statusOf(collection.id)).toBe('SCHEDULED');
      expect(outboxRows().map((row) => row.action)).toEqual(['SCHEDULE', 'SCHEDULE', 'SCHEDULE']);
      const active = await repository.findActiveByCustomer('customer-1');
      expect(active.map(({ id }) => id)).toEqual([second.id, collection.id]);
    });

    it('leaves an overdue visit as it is', async () => {
      const overdue = await schedule('ORDER', '2026-10-13');

      await schedule('ORDER', '2026-10-17');

      expect(await statusOf(overdue.id)).toBe('SCHEDULED');
    });

    it('takes a generated one away with the next visit, without history', async () => {
      const done = await schedule('ORDER', '2026-10-13');
      set(done.id, { status: 'COMPLETED' });
      const generated = await schedule('ORDER', '2026-10-19');
      set(generated.id, { plannedDay: '2026-10-19' });

      await schedule('ORDER', '2026-10-21', done.id);

      expect(await repository.findById(generated.id)).toMatchObject({
        status: 'CANCELLED',
        replacedBy: null,
      });
    });

    it('leaves the collection of its week next to a sales visit (API ADR 0074)', async () => {
      const first = await schedule('COLLECTION', '2026-10-16');
      const next = await schedule('COLLECTION', '2026-10-21');

      const order = await schedule('ORDER', '2026-10-17');

      expect(await statusOf(first.id)).toBe('SCHEDULED');
      const active = await repository.findActiveByCustomer('customer-1');
      expect(active.map(({ id }) => id)).toEqual([first.id, order.id, next.id]);
    });

    it('refuses a second visit of the seller that day (API ADR 0074)', async () => {
      const collection = await schedule('COLLECTION', '2026-10-16');
      const order = await schedule('ORDER', '2026-10-17');

      for (const type of ['ORDER', 'COLLECTION'] as const) {
        await expect(schedule(type, '2026-10-16')).rejects.toBeInstanceOf(
          VisitAlreadyScheduledError,
        );
      }
      const toThe16th = { scheduledAt: '2026-10-16T15:00:00.000Z' };
      await expect(repository.reschedule(order.id, toThe16th)).rejects.toBeInstanceOf(
        VisitAlreadyScheduledError,
      );
      expect(outboxRows()).toHaveLength(2);
      expect(await statusOf(order.id)).toBe('SCHEDULED');

      // Another time of its own day is fine, and so is the day of another seller's visit.
      await repository.reschedule(collection.id, toThe16th);
      set(collection.id, { sellerId: 'other-seller' });
      await expect(repository.reschedule(order.id, toThe16th)).resolves.toBeDefined();
    });

    it('goes over a generated one of that day, except a sale over a collection', async () => {
      const done = await schedule('ORDER', '2026-10-13');
      set(done.id, { status: 'COMPLETED' });
      const sale = await schedule('ORDER', '2026-10-19');
      set(sale.id, { plannedDay: '2026-10-19' });
      await schedule('ORDER', '2026-10-19', done.id);
      expect(await statusOf(sale.id)).toBe('CANCELLED');

      const collection = await schedule('COLLECTION', '2026-10-27');
      set(collection.id, { plannedDay: '2026-10-27' });
      await expect(schedule('ORDER', '2026-10-27', done.id)).rejects.toBeInstanceOf(
        VisitAlreadyScheduledError,
      );
    });
  });

  it('refuses to schedule for a customer that is not on the device', async () => {
    await expect(
      repository.schedule(
        { type: 'ORDER', customerId: 'missing', scheduledAt: '2026-10-15T14:30:00.000Z' },
        SELLER,
      ),
    ).rejects.toBeInstanceOf(CustomerNotFoundError);
    expect(outboxRows()).toHaveLength(0);
  });

  it('runs the whole visit offline: schedule → start → complete, queued in order', async () => {
    const scheduled = await repository.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: '2026-10-14T15:00:00.000Z' },
      SELLER,
    );

    ctx.setNow(new Date('2026-10-14T15:05:00.000Z'));
    const started = await repository.start(scheduled.id, {
      location: { latitude: -0.28, longitude: -78.5446, accuracyMeters: 8 },
    });
    expect(started.status).toBe('IN_PROGRESS');
    expect(started.start?.location).toEqual({
      latitude: -0.28,
      longitude: -78.5446,
      accuracyMeters: 8,
    });
    expect(started.distanceToCustomerMeters).toBeGreaterThan(0);
    expect(started.distanceToCustomerMeters).toBeLessThan(50);

    ctx.setNow(new Date('2026-10-14T15:35:00.000Z'));
    const completed = await repository.complete(scheduled.id, {
      outcome: 'ORDER_TAKEN',
      notes: 'Pidió 12 aceites',
    });
    expect(completed.status).toBe('COMPLETED');
    expect(completed.outcome).toBe('ORDER_TAKEN');
    expect(completed.durationMinutes).toBe(30);

    expect(outboxRows().map((row) => row.action)).toEqual(['SCHEDULE', 'START', 'COMPLETE']);
    expect(outboxRows()[2].payload).toEqual({
      outcome: 'ORDER_TAKEN',
      endedAt: '2026-10-14T10:35:00-05:00',
      notes: 'Pidió 12 aceites',
    });
  });

  it('leaves a visit for later and lets the seller check in again, each with its own operation', async () => {
    const visit = await repository.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: '2026-10-14T15:00:00.000Z' },
      SELLER,
    );
    await repository.start(visit.id, { location: { latitude: -0.28, longitude: -78.54 } });

    const postponed = await repository.postpone(visit.id, {
      notes: 'Está en una reunión',
      returnAt: '2026-10-14T20:00:00.000Z',
    });

    expect(postponed.status).toBe('SCHEDULED');
    expect(postponed.start).toBeNull();
    expect(postponed.distanceToCustomerMeters).toBeNull();
    expect(postponed.postponedAt).toBe('2026-10-14T14:00:00.000Z');
    expect(postponed.postponedUntil).toBe('2026-10-14T20:00:00.000Z');
    expect(outboxRows()[2]).toMatchObject({
      action: 'POSTPONE',
      payload: {
        notes: 'Está en una reunión',
        returnAt: '2026-10-14T15:00:00-05:00',
        postponedAt: '2026-10-14T09:00:00-05:00',
      },
    });

    const again = await repository.start(visit.id, {});
    expect(again.status).toBe('IN_PROGRESS');
    expect(again.postponedAt).toBe('2026-10-14T14:00:00.000Z');

    const rows = outboxRows();
    expect(rows.map((row) => row.action)).toEqual(['SCHEDULE', 'START', 'POSTPONE', 'START']);
    // A shared key would make the server drop the second check-in as a duplicate.
    expect(rows[1].idempotencyKey).not.toBe(rows[3].idempotencyKey);
  });

  it('leaves a visit not started yet for later on its day, without notes (API ADR 0052)', async () => {
    const visit = await repository.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: '2026-10-14T15:00:00.000Z' },
      SELLER,
    );

    const later = await repository.postpone(visit.id, {});

    expect(later.status).toBe('SCHEDULED');
    expect(later.postponedAt).toBe('2026-10-14T14:00:00.000Z');
    expect(outboxRows()[1]).toMatchObject({
      action: 'POSTPONE',
      payload: { postponedAt: '2026-10-14T09:00:00-05:00' },
    });
    expect(outboxRows()[1].payload).not.toHaveProperty('notes');
  });

  it('refuses to leave for later a visit of another day, or a started one without notes', async () => {
    const tomorrow = await repository.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: '2026-10-15T15:00:00.000Z' },
      SELLER,
    );
    await expect(repository.postpone(tomorrow.id, {})).rejects.toBeInstanceOf(
      VisitNotForTodayError,
    );
    const visit = await repository.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: '2026-10-14T15:00:00.000Z' },
      SELLER,
    );
    await repository.start(visit.id, {});
    await expect(repository.postpone(visit.id, { notes: 'no' })).rejects.toBeInstanceOf(
      VisitNotesRequiredError,
    );

    expect(outboxRows().map((row) => row.action)).toEqual(['SCHEDULE', 'SCHEDULE', 'START']);
  });

  it('leaves the visit on its day as rescheduled and creates the one that takes its place', async () => {
    const visit = await repository.schedule(
      {
        type: 'ORDER',
        customerId: 'customer-1',
        scheduledAt: '2026-10-14T15:00:00.000Z',
        notes: 'Llevar catálogo',
      },
      SELLER,
    );
    const october14 = { from: '2026-10-14', to: '2026-10-14' };
    const tasksOf = (day: string) =>
      repository.findByRange({ from: `${day}T05:00:00.000Z`, to: `${day}T23:59:59.999Z` });

    // Another time of the same day: the same visit, still a task of that day.
    const sameDay = await repository.reschedule(visit.id, {
      scheduledAt: '2026-10-14T20:00:00.000Z',
    });
    expect(sameDay.id).toBe(visit.id);
    expect(await repository.findRescheduledFrom(october14)).toEqual([]);

    const next = await repository.reschedule(visit.id, { scheduledAt: '2026-10-29T15:00:00.000Z' });
    expect(next.id).not.toBe(visit.id);
    expect(next).toMatchObject({ status: 'SCHEDULED', notes: 'Llevar catálogo', replacedBy: null });

    const [left, ...others] = await repository.findRescheduledFrom(october14);
    expect(others).toEqual([]);
    expect(left?.fromDay).toBe('2026-10-14');
    expect(left?.visit).toMatchObject({
      id: visit.id,
      status: 'RESCHEDULED',
      scheduledAt: '2026-10-14T20:00:00.000Z',
      replacedBy: { id: next.id, scheduledAt: '2026-10-29T15:00:00.000Z' },
    });
    // It is history, not a task: neither the list, the route nor the figures get it.
    expect(await tasksOf('2026-10-14')).toEqual([]);
    expect((await tasksOf('2026-10-29')).map(({ id }) => id)).toEqual([next.id]);
    await expect(repository.start(visit.id, {})).rejects.toThrow();
  });

  it('still shows what this phone moved before the old visit stayed on its day', async () => {
    const visit = await repository.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: '2026-10-29T15:00:00.000Z' },
      SELLER,
    );
    db.insert(visitReschedules).values({ visitId: visit.id, fromDay: '2026-10-14' }).run();

    const [left] = await repository.findRescheduledFrom({ from: '2026-10-14', to: '2026-10-14' });
    expect(left?.visit.scheduledAt).toBe('2026-10-29T15:00:00.000Z');
  });

  it('refuses a day more than one month ahead (API ADR 0059)', async () => {
    const visit = await repository.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: '2026-10-14T15:00:00.000Z' },
      SELLER,
    );
    await expect(
      repository.reschedule(visit.id, { scheduledAt: '2026-11-15T15:00:00.000Z' }),
    ).rejects.toBeInstanceOf(VisitRescheduleTooFarError);
    expect(outboxRows()).toHaveLength(1);
  });

  it('stops being left for later once rescheduled', async () => {
    const visit = await repository.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: '2026-10-14T15:00:00.000Z' },
      SELLER,
    );
    await repository.start(visit.id, {});
    await repository.postpone(visit.id, { notes: 'Está ocupado' });

    const moved = await repository.reschedule(visit.id, { scheduledAt: '2026-10-21T15:00:00Z' });

    expect(moved.postponedAt).toBeNull();
  });

  it('validates the state machine before queueing anything', async () => {
    const visit = await repository.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: '2026-10-14T15:00:00.000Z' },
      SELLER,
    );

    await expect(
      repository.complete(visit.id, { outcome: 'ORDER_TAKEN', notes: 'Sin novedad' }),
    ).rejects.toBeInstanceOf(VisitInvalidTransitionError);
    await repository.start(visit.id, {});
    await expect(
      repository.complete(visit.id, { outcome: 'COLLECTED', notes: 'Sin novedad' }),
    ).rejects.toBeInstanceOf(VisitOutcomeNotAllowedError);
    await expect(
      repository.reschedule(visit.id, { scheduledAt: '2026-10-20T15:00:00Z' }),
    ).rejects.toBeInstanceOf(VisitInvalidTransitionError);

    expect(outboxRows().map((row) => row.action)).toEqual(['SCHEDULE', 'START']);
  });

  it('requires the store photo to close the first opportunity visit', async () => {
    insertCustomer(db, { id: 'prospect-1', status: 'PROSPECT', storePhotoUrl: null });
    const visit = await repository.schedule(
      { type: 'OPPORTUNITY', customerId: 'prospect-1', scheduledAt: '2026-10-14T15:00:00.000Z' },
      SELLER,
    );
    await repository.start(visit.id, {});

    await expect(
      repository.complete(visit.id, { outcome: 'INTERESTED', notes: 'Sin novedad' }),
    ).rejects.toBeInstanceOf(VisitStorePhotoRequiredError);

    const completed = await repository.complete(visit.id, {
      outcome: 'INTERESTED',
      notes: 'Sin novedad',
      photoLocalUri: 'file:///documents/pending-photos/p.jpg',
    });
    expect(completed.photoLocalUri).toBe('file:///documents/pending-photos/p.jpg');

    // The photo waits for upload and the COMPLETE operation points at it
    const [photo] = db.select().from(pendingPhotos).all();
    expect(photo).toMatchObject({ localUri: 'file:///documents/pending-photos/p.jpg' });
    const complete = outboxRows().find((row) => row.action === 'COMPLETE');
    expect(complete).toMatchObject({ photoId: photo.id, photoField: 'photoUrl' });
    expect(complete?.payload).not.toHaveProperty('photoUrl');

    // The store photo is mirrored locally (the server replaces it with the visit photo)
    const prospect = db.select().from(customers).where(eq(customers.id, 'prospect-1')).get();
    expect(prospect?.storePhotoLocalUri).toBe('file:///documents/pending-photos/p.jpg');
  });

  it('never reschedules to a day already gone, even offline (API ADR 0054)', async () => {
    const visit = await repository.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: '2026-10-20T15:00:00.000Z' },
      SELLER,
    );

    await expect(
      repository.reschedule(visit.id, { scheduledAt: '2026-10-13T15:00:00.000Z' }),
    ).rejects.toBeInstanceOf(VisitRescheduleToPastError);
    // Today (Ecuador) and an earlier day still to come are fine.
    const earlier = await repository.reschedule(visit.id, {
      scheduledAt: '2026-10-17T15:00:00.000Z',
    });
    const today = await repository.reschedule(earlier.id, {
      scheduledAt: '2026-10-14T22:00:00.000Z',
    });
    expect(today.scheduledAt).toBe('2026-10-14T22:00:00.000Z');
  });

  it('reschedules and cancels with unique / deterministic idempotency keys', async () => {
    const visit = await repository.schedule(
      { type: 'COLLECTION', customerId: 'customer-1', scheduledAt: '2026-10-14T15:00:00.000Z' },
      SELLER,
    );
    // Another time of the same day, twice: the same visit.
    await repository.reschedule(visit.id, { scheduledAt: '2026-10-14T16:00:00.000Z' });
    await repository.reschedule(visit.id, { scheduledAt: '2026-10-14T17:00:00.000Z' });
    const cancelled = await repository.cancel(visit.id, {
      failureReason: 'NO_TIME_ON_ROUTE',
      reason: 'No alcancé a llegar',
    });

    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.cancellationReason).toBe('No alcancé a llegar');
    expect(cancelled.failureReason).toBe('NO_TIME_ON_ROUTE');
    expect(outboxRows().at(-1)?.payload).toMatchObject({
      failureReason: 'NO_TIME_ON_ROUTE',
      reason: 'No alcancé a llegar',
    });
    const keys = outboxRows().map((row) => row.idempotencyKey);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys[3]).toBe(`visit-cancel-${visit.id}`);
  });

  it('requires notes and the reason to close a visit, and queues the reason', async () => {
    const visit = await repository.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: '2026-10-14T15:00:00.000Z' },
      SELLER,
    );
    await repository.start(visit.id, {});

    await expect(
      repository.complete(visit.id, { outcome: 'NO_ORDER', notes: 'Sin novedad' }),
    ).rejects.toBeInstanceOf(VisitFailureReasonRequiredError);
    await expect(
      repository.complete(visit.id, {
        outcome: 'NO_ORDER',
        notes: 'Sin novedad',
        failureReason: 'NO_FUNDS',
      }),
    ).rejects.toBeInstanceOf(VisitInvalidFailureReasonError);
    await expect(
      repository.complete(visit.id, {
        outcome: 'NO_ORDER',
        notes: ' ok ',
        failureReason: 'HAS_STOCK',
      }),
    ).rejects.toBeInstanceOf(VisitNotesRequiredError);
    expect(outboxRows().map((row) => row.action)).toEqual(['SCHEDULE', 'START']);

    const completed = await repository.complete(visit.id, {
      outcome: 'NO_ORDER',
      notes: 'Tiene mercadería',
      failureReason: 'HAS_STOCK',
    });

    expect(completed.failureReason).toBe('HAS_STOCK');
    expect(outboxRows().at(-1)?.payload).toMatchObject({
      outcome: 'NO_ORDER',
      notes: 'Tiene mercadería',
      failureReason: 'HAS_STOCK',
    });
  });

  it('starts a visit only on its own day (API ADR 0048)', async () => {
    const tomorrow = await repository.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: '2026-10-15T15:00:00.000Z' },
      SELLER,
    );
    await expect(repository.start(tomorrow.id, {})).rejects.toBeInstanceOf(VisitNotForTodayError);

    ctx.setNow(new Date('2026-10-16T15:00:00.000Z'));
    expect(
      (await repository.findById(tomorrow.id))?.isOverdueOn('2026-10-16', (iso) =>
        iso.slice(0, 10),
      ),
    ).toBe(true);
    await expect(repository.start(tomorrow.id, {})).rejects.toBeInstanceOf(VisitNotForTodayError);
    expect(outboxRows().map((row) => row.action)).toEqual(['SCHEDULE']);
  });

  it('deactivates a customer who is not interested, from a collection too, with the reason', async () => {
    const visit = await repository.schedule(
      { type: 'COLLECTION', customerId: 'customer-1', scheduledAt: '2026-10-14T15:00:00.000Z' },
      SELLER,
    );
    await repository.start(visit.id, {});
    const close = (lost?: { reason: 'COMPETITION'; detail: string }) =>
      repository.complete(visit.id, {
        outcome: 'NOT_COLLECTED',
        notes: 'No compra más',
        failureReason: 'NOT_INTERESTED',
        lost,
      });

    await expect(close()).rejects.toBeInstanceOf(VisitLostReasonRequiredError);
    await close({ reason: 'COMPETITION', detail: '  Le compra a otro  ' });

    expect(outboxRows().at(-1)?.payload).toMatchObject({
      failureReason: 'NOT_INTERESTED',
      lost: { reason: 'COMPETITION', detail: 'Le compra a otro' },
    });
    const customer = db.select().from(customers).where(eq(customers.id, 'customer-1')).get();
    expect(customer?.lost).toBe(true);
  });

  it('removes the customer from a pending visit, with its other sales visits (API ADR 0055)', async () => {
    const schedule = (type: 'ORDER' | 'COLLECTION', day: string) =>
      repository.schedule(
        { type, customerId: 'customer-1', scheduledAt: `${day}T15:00:00.000Z` },
        SELLER,
      );
    const visit = await schedule('ORDER', '2026-10-15');
    const sale = await schedule('ORDER', '2026-10-22');
    const collection = await schedule('COLLECTION', '2026-10-23');
    // All of them pending, as the server may still send them (API ADR 0060).
    db.update(visits)
      .set({ status: 'SCHEDULED', replacedById: null, replacedByScheduledAt: null })
      .run();

    await expect(
      repository.removeCustomer(visit.id, { reason: 'BUSINESS_CLOSED', detail: ' no ' }),
    ).rejects.toBeInstanceOf(VisitLostReasonRequiredError);

    const removed = await repository.removeCustomer(visit.id, {
      reason: 'BUSINESS_CLOSED',
      detail: '  Cerró el local  ',
    });

    expect(removed.status).toBe('CANCELLED');
    expect(removed.cancellationReason).toBe('Cerró el local');
    expect(removed.removedCustomer()).toBe(true);
    // Only the visit itself is sent: the server cancels the others.
    expect(outboxRows().map((row) => row.action)).toEqual([
      'SCHEDULE',
      'SCHEDULE',
      'SCHEDULE',
      'CANCEL',
    ]);
    expect(outboxRows().at(-1)?.payload).toEqual({
      failureReason: 'NOT_INTERESTED',
      reason: 'Cerró el local',
      cancelledAt: '2026-10-14T09:00:00-05:00',
      lost: { reason: 'BUSINESS_CLOSED', detail: 'Cerró el local' },
    });

    const other = await repository.findById(sale.id);
    expect(other?.status).toBe('CANCELLED');
    expect(other?.removedCustomer()).toBe(false);
    expect((await repository.findById(collection.id))?.status).toBe('SCHEDULED');
    const customer = db.select().from(customers).where(eq(customers.id, 'customer-1')).get();
    expect(customer?.lost).toBe(true);
    await expect(schedule('ORDER', '2026-10-29')).rejects.toBeInstanceOf(CustomerDeactivatedError);
  });

  it('refuses a cancellation without reason or notes', async () => {
    const visit = await repository.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: '2026-10-14T15:00:00.000Z' },
      SELLER,
    );

    await expect(
      repository.cancel(visit.id, { failureReason: 'STORE_CLOSED', reason: 'Sin novedad' }),
    ).rejects.toBeInstanceOf(VisitInvalidFailureReasonError);
    await expect(
      repository.cancel(visit.id, { failureReason: 'OTHER', reason: '' }),
    ).rejects.toBeInstanceOf(VisitNotesRequiredError);
    expect(outboxRows().map((row) => row.action)).toEqual(['SCHEDULE']);
  });

  it('finds visits by range ordered by time and the one in progress', async () => {
    insertCustomer(db, { id: 'customer-2' });
    insertCustomer(db, { id: 'customer-3' });
    const late = await repository.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: '2026-10-14T20:00:00.000Z' },
      SELLER,
    );
    const early = await repository.schedule(
      { type: 'ORDER', customerId: 'customer-2', scheduledAt: '2026-10-14T13:00:00.000Z' },
      SELLER,
    );
    await repository.schedule(
      { type: 'ORDER', customerId: 'customer-3', scheduledAt: '2026-10-16T13:00:00.000Z' },
      SELLER,
    );

    const day = await repository.findByRange({
      from: '2026-10-14T05:00:00.000Z',
      to: '2026-10-15T04:59:59.999Z',
    });
    expect(day.map((visit) => visit.id)).toEqual([early.id, late.id]);

    expect(await repository.findInProgress(SELLER.userId)).toBeNull();
    await repository.start(early.id, {});
    expect((await repository.findInProgress(SELLER.userId))?.id).toBe(early.id);
  });

  it('leaves the customers awaiting their route out of the agenda (API ADR 0046)', async () => {
    const visit = await repository.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: '2026-10-14T13:00:00.000Z' },
      SELLER,
    );
    db.update(customers).set({ awaitingRoute: true }).run();
    const day = { from: '2026-10-14T05:00:00.000Z', to: '2026-10-15T04:59:59.999Z' };

    expect(await repository.findByRange(day)).toEqual([]);
    // Asking for that customer's visits still finds them.
    const own = await repository.findByRange({ ...day, customerId: 'customer-1' });
    expect(own.map((item) => item.id)).toEqual([visit.id]);
  });
});
