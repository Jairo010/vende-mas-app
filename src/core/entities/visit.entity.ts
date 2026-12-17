import {
  VisitCustomerNotInvoiceableError,
  VisitFailureReasonRequiredError,
  VisitInvalidFailureReasonError,
  VisitInvalidTransitionError,
  VisitNotesRequiredError,
  VisitNotForTodayError,
  VisitRescheduleToPastError,
  VisitRescheduleTooFarError,
  VisitOutcomeNotAllowedError,
} from '../errors/visit.errors';
import {
  CANCELLATION_FAILURE_REASONS,
  FAILURE_REASONS_BY_OUTCOME,
  hasValidVisitNotes,
  isReplacedStatus,
  losesCustomer,
  MIN_VISIT_NOTES_LENGTH,
  OUTCOMES_BY_TYPE,
  OUTCOMES_REQUIRING_ACTIVE_CUSTOMER,
  type LocalSyncStatus,
  type VisitCheckpoint,
  type VisitFailureReason,
  type VisitOutcome,
  type VisitStatus,
  type VisitType,
} from '../types/visit.types';

/** What the agenda needs to show about the visited customer or prospect. */
export interface VisitCustomerSummary {
  id: string;
  tradeName: string;
  status: 'PROSPECT' | 'ACTIVE';
  contactName: string | null;
  phone: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  storePhotoUrl: string | null;
  /** Zone of the store: where it is when there is no address. */
  zoneId?: string | null;
}

/** The visit that took the place of another: where and with whom it went (API ADR 0059). */
export interface VisitReplacement {
  id: string;
  /** ISO instant. */
  scheduledAt: string;
  sellerName: string | null;
}

export interface VisitProps {
  id: string;
  type: VisitType;
  status: VisitStatus;
  outcome: VisitOutcome | null;
  scheduledAt: string;
  /** false = planned for the local day of `scheduledAt` only (no agreed time). */
  hasScheduledTime: boolean;
  notes: string | null;
  start: VisitCheckpoint | null;
  end: VisitCheckpoint | null;
  distanceToCustomerMeters: number | null;
  durationMinutes: number | null;
  photoUrl: string | null;
  photoLocalUri: string | null;
  cancellationReason: string | null;
  /** Why it failed; null if it did not fail or was closed before reasons existed. */
  failureReason?: VisitFailureReason | null;
  /** The customer asked to come back: last on that day's route (ISO instant). */
  postponedAt?: string | null;
  /** Time the customer mentioned (ISO instant): only a reminder. */
  postponedUntil?: string | null;
  sellerId: string;
  sellerName: string | null;
  createdById: string;
  customerId: string;
  parentVisitId: string | null;
  /** RESCHEDULED / REASSIGNED: the visit that took its place. */
  replacedBy?: VisitReplacement | null;
  /** Local day the system planned it for; null when a person scheduled it. */
  plannedDay?: string | null;
  customer: VisitCustomerSummary | null;
  syncStatus: LocalSyncStatus;
  createdAt: string;
  updatedAt: string;
}

/** A visit that left a day, or went to another seller, as that day remembers it (app ADR 0036). */
export interface RescheduledVisit {
  /**
   * The visit that stayed on that day, closed. Moved on this phone before API ADR 0059: the visit
   * itself, whose date is the new one.
   */
  visit: VisitEntity;
  /** Local day it left (YYYY-MM-DD). */
  fromDay: string;
}

const assertAllowedReason = (
  reason: VisitFailureReason | null | undefined,
  allowed: readonly VisitFailureReason[],
): void => {
  if (!reason) throw new VisitFailureReasonRequiredError(allowed);
  if (!allowed.includes(reason)) throw new VisitInvalidFailureReasonError(reason, allowed);
};

const assertNotes = (notes: string | null | undefined): void => {
  if (!hasValidVisitNotes(notes)) throw new VisitNotesRequiredError(MIN_VISIT_NOTES_LENGTH);
};

/**
 * Unit of work of a seller (ADR 0016 in the API). Holds the same state machine as the
 * server, so offline actions are validated before they are queued:
 * SCHEDULED → IN_PROGRESS → COMPLETED, SCHEDULED → CANCELLED, and IN_PROGRESS → SCHEDULED when
 * the customer asks the seller to come back later.
 */
export class VisitEntity {
  public readonly id: string;
  public readonly type: VisitType;
  public readonly status: VisitStatus;
  public readonly outcome: VisitOutcome | null;
  public readonly scheduledAt: string;
  public readonly hasScheduledTime: boolean;
  public readonly notes: string | null;
  public readonly start: VisitCheckpoint | null;
  public readonly end: VisitCheckpoint | null;
  public readonly distanceToCustomerMeters: number | null;
  public readonly durationMinutes: number | null;
  public readonly photoUrl: string | null;
  public readonly photoLocalUri: string | null;
  public readonly cancellationReason: string | null;
  public readonly failureReason: VisitFailureReason | null;
  public readonly postponedAt: string | null;
  public readonly postponedUntil: string | null;
  public readonly sellerId: string;
  public readonly sellerName: string | null;
  public readonly createdById: string;
  public readonly customerId: string;
  public readonly parentVisitId: string | null;
  public readonly replacedBy: VisitReplacement | null;
  public readonly plannedDay: string | null;
  public readonly customer: VisitCustomerSummary | null;
  public readonly syncStatus: LocalSyncStatus;
  public readonly createdAt: string;
  public readonly updatedAt: string;

  constructor(props: VisitProps) {
    this.id = props.id;
    this.type = props.type;
    this.status = props.status;
    this.outcome = props.outcome;
    this.scheduledAt = props.scheduledAt;
    this.hasScheduledTime = props.hasScheduledTime;
    this.notes = props.notes;
    this.start = props.start;
    this.end = props.end;
    this.distanceToCustomerMeters = props.distanceToCustomerMeters;
    this.durationMinutes = props.durationMinutes;
    this.photoUrl = props.photoUrl;
    this.photoLocalUri = props.photoLocalUri;
    this.cancellationReason = props.cancellationReason;
    this.failureReason = props.failureReason ?? null;
    this.postponedAt = props.postponedAt ?? null;
    this.postponedUntil = props.postponedUntil ?? null;
    this.sellerId = props.sellerId;
    this.sellerName = props.sellerName;
    this.createdById = props.createdById;
    this.customerId = props.customerId;
    this.parentVisitId = props.parentVisitId;
    this.replacedBy = props.replacedBy ?? null;
    this.plannedDay = props.plannedDay ?? null;
    this.customer = props.customer;
    this.syncStatus = props.syncStatus;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  public static create(props: VisitProps): VisitEntity {
    return new VisitEntity(props);
  }

  public canStart(): boolean {
    return this.status === 'SCHEDULED';
  }

  /**
   * Started on its own day only (API ADR 0048). `today` and `dayOf` speak the business calendar
   * (`todayKey` / `toDateKey`).
   */
  public canStartOn(today: string, dayOf: (instant: string) => string): boolean {
    return this.canStart() && dayOf(this.scheduledAt) === today;
  }

  /** Still pending on a day already gone: it must be rescheduled to be done (API ADR 0048). */
  /** Planned by the system for that day, and nobody moved it, gave it a time or postponed it. */
  public isGenerated(dayOf: (instant: string) => string): boolean {
    return (
      this.plannedDay === dayOf(this.scheduledAt) && !this.hasScheduledTime && !this.postponedAt
    );
  }

  public isOverdueOn(today: string, dayOf: (instant: string) => string): boolean {
    return this.status === 'SCHEDULED' && dayOf(this.scheduledAt) < today;
  }

  public canComplete(): boolean {
    return this.status === 'IN_PROGRESS';
  }

  /** Same rule as the API. A visit in progress is closed with its outcome and reason instead. */
  public canCancel(): boolean {
    return this.status === 'SCHEDULED';
  }

  public canReschedule(): boolean {
    return this.status === 'SCHEDULED';
  }

  /** The customer is busy: back to pending after the check-in, with the reason (API ADR 0037). */
  public canPostpone(): boolean {
    return this.status === 'IN_PROGRESS';
  }

  /** Left for later on that local day: it goes last on that day's route. */
  public isPostponedOn(day: string, dayOf: (instant: string) => string): boolean {
    return this.postponedAt !== null && !this.isClosed() && dayOf(this.postponedAt) === day;
  }

  /**
   * The seller chooses to go later, before starting (API ADR 0052): on the visit's own day, and
   * not twice (it is already last).
   */
  public canLeaveForLaterOn(today: string, dayOf: (instant: string) => string): boolean {
    return this.canStartOn(today, dayOf) && !this.isPostponedOn(today, dayOf);
  }

  public isClosed(): boolean {
    return this.status === 'COMPLETED' || this.status === 'CANCELLED' || this.isReplaced();
  }

  /** Another visit took its place, on another day or with another seller (API ADR 0059). */
  public isReplaced(): boolean {
    return isReplacedStatus(this.status);
  }

  /** The customer was deactivated with this visit, finishing it or removing it (API ADR 0055). */
  public removedCustomer(): boolean {
    return this.isClosed() && losesCustomer(this.failureReason);
  }

  public allowedOutcomes(): readonly VisitOutcome[] {
    return OUTCOMES_BY_TYPE[this.type];
  }

  /** Only the assigned seller checks in and out (supervisors follow it up). */
  public isAssignedTo(userId: string | null | undefined): boolean {
    return Boolean(userId) && this.sellerId === userId;
  }

  /** Opportunity visits must leave the store with a photo when the customer has none. */
  public needsStorePhoto(customerHasPhoto: boolean): boolean {
    return this.type === 'OPPORTUNITY' && !customerHasPhoto;
  }

  /** The outcome needs an ACTIVE (invoiceable) customer, e.g. closing a sale. */
  public static outcomeRequiresActiveCustomer(outcome: VisitOutcome): boolean {
    return OUTCOMES_REQUIRING_ACTIVE_CUSTOMER.includes(outcome);
  }

  public assertCanStart(): void {
    if (!this.canStart()) throw new VisitInvalidTransitionError(this.status, 'IN_PROGRESS');
  }

  public assertCanStartOn(today: string, dayOf: (instant: string) => string): void {
    this.assertCanStart();
    const day = dayOf(this.scheduledAt);
    if (day !== today) throw new VisitNotForTodayError(day);
  }

  /** `customerIsActive` enables the "sale needs billing data" rule (omit to skip it). */
  public assertCanComplete(outcome: VisitOutcome, customerIsActive?: boolean): void {
    if (!this.canComplete()) throw new VisitInvalidTransitionError(this.status, 'COMPLETED');
    if (!this.allowedOutcomes().includes(outcome)) {
      throw new VisitOutcomeNotAllowedError(this.type, outcome);
    }
    if (customerIsActive === false && VisitEntity.outcomeRequiresActiveCustomer(outcome)) {
      throw new VisitCustomerNotInvoiceableError();
    }
  }

  /** Reasons the outcome asks for; null when it did not fail and takes none. */
  public static failureReasonsFor(outcome: VisitOutcome): readonly VisitFailureReason[] | null {
    return FAILURE_REASONS_BY_OUTCOME[outcome] ?? null;
  }

  /** Notes are always required; the reason only on outcomes that achieved nothing. */
  public static assertCompletionDetails(
    outcome: VisitOutcome,
    notes: string | null | undefined,
    failureReason: VisitFailureReason | null | undefined,
  ): void {
    const reasons = VisitEntity.failureReasonsFor(outcome);
    if (!reasons && failureReason) throw new VisitInvalidFailureReasonError(failureReason, []);
    if (reasons) assertAllowedReason(failureReason, reasons);
    assertNotes(notes);
  }

  public assertCanCancel(): void {
    if (!this.canCancel()) throw new VisitInvalidTransitionError(this.status, 'CANCELLED');
  }

  public static assertCancellationDetails(
    failureReason: VisitFailureReason | null | undefined,
    notes: string | null | undefined,
  ): void {
    assertAllowedReason(failureReason, CANCELLATION_FAILURE_REASONS);
    assertNotes(notes);
  }

  /**
   * Pending, and to today or later (API ADR 0054): an earlier day still to come is fine (the
   * 15th to the 12th), a day already gone is not. Another day is at most `lastDay` (API ADR 0059);
   * another time of its own day is always fine.
   */
  public assertCanRescheduleTo(
    scheduledAt: string,
    today: string,
    lastDay: string,
    dayOf: (instant: string) => string,
  ): void {
    if (!this.canReschedule()) throw new VisitInvalidTransitionError(this.status, 'SCHEDULED');
    const day = dayOf(scheduledAt);
    if (day < today) throw new VisitRescheduleToPastError(day);
    if (day > lastDay && day !== dayOf(this.scheduledAt)) {
      throw new VisitRescheduleTooFarError(day, lastDay);
    }
  }

  /** Started: notes required. Not started: on its own day only, notes optional (API ADR 0052). */
  public assertCanPostpone(
    notes: string | null | undefined,
    today: string,
    dayOf: (instant: string) => string,
  ): void {
    if (this.status === 'SCHEDULED') {
      const day = dayOf(this.scheduledAt);
      if (day !== today) throw new VisitNotForTodayError(day);
      return;
    }
    if (!this.canPostpone()) throw new VisitInvalidTransitionError(this.status, 'SCHEDULED');
    assertNotes(notes);
  }

  /** Minutes elapsed since check-in (for the "visit in progress" banner). */
  public elapsedMinutes(now: Date = new Date()): number | null {
    if (!this.start) return null;
    const until = this.end ? new Date(this.end.at) : now;
    return Math.max(0, Math.round((until.getTime() - new Date(this.start.at).getTime()) / 60_000));
  }
}
