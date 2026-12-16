import type { GeoPoint } from './geo.types';

export const VISIT_TYPES = ['OPPORTUNITY', 'ORDER', 'COLLECTION'] as const;
export type VisitType = (typeof VISIT_TYPES)[number];

export const VISIT_STATUSES = [
  'SCHEDULED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
  'RESCHEDULED',
  'REASSIGNED',
] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];

/** Another visit took its place: history of its day, never a task of it (API ADR 0059). */
export const REPLACED_VISIT_STATUSES: readonly VisitStatus[] = ['RESCHEDULED', 'REASSIGNED'];
export const isReplacedStatus = (status: VisitStatus): boolean =>
  REPLACED_VISIT_STATUSES.includes(status);

/** Reason the API writes on a generated visit another one takes the place of (API ADR 0060). */
export const MERGED_ON_SCHEDULE_NOTE = 'Unida a una visita agendada';

/** Furthest a visit is moved from today (API ADR 0059). */
export const MAX_RESCHEDULE_MONTHS = 1;

export const VISIT_OUTCOMES = [
  'INTERESTED',
  'NOT_INTERESTED',
  'FOLLOW_UP',
  'SALE_CLOSED',
  'ORDER_TAKEN',
  'NO_ORDER',
  'COLLECTED',
  'PARTIALLY_COLLECTED',
  'NOT_COLLECTED',
] as const;
export type VisitOutcome = (typeof VISIT_OUTCOMES)[number];

/** What a visit achieved, as the server classifies it (API ADR 0036). */
export type VisitResult = 'SUCCESS' | 'FAILED' | 'FOLLOW_UP' | 'PENDING' | 'EXCLUDED';

/** A visit reduced to what the percentages of its day need. */
export interface VisitResultItem {
  type: VisitType;
  status: VisitStatus;
  /** ISO instant. */
  scheduledAt: string;
  result: VisitResult;
}

/** Outcomes that make sense for each kind of visit (same rule as the API). */
export const OUTCOMES_BY_TYPE: Readonly<Record<VisitType, readonly VisitOutcome[]>> = {
  OPPORTUNITY: ['INTERESTED', 'NOT_INTERESTED', 'FOLLOW_UP', 'SALE_CLOSED'],
  ORDER: ['ORDER_TAKEN', 'NO_ORDER'],
  COLLECTION: ['COLLECTED', 'PARTIALLY_COLLECTED', 'NOT_COLLECTED'],
};

/** Why a visit failed: a fixed list, the same for every company (API ADR 0036). */
const ATTENTION_REASONS = ['STORE_CLOSED', 'CONTACT_UNAVAILABLE', 'WRONG_ADDRESS'] as const;
const SALES_REASONS = [
  'HAS_STOCK',
  'NO_BUDGET',
  'PRICE_TOO_HIGH',
  'BUYS_FROM_COMPETITOR',
  'PRODUCT_UNAVAILABLE',
  'NOT_INTERESTED',
] as const;
const COLLECTION_REASONS = [
  'PROMISED_LATER',
  'NO_FUNDS',
  'INVOICE_DISPUTED',
  'ALREADY_PAID',
] as const;
const CANCELLATION_REASONS = ['NO_TIME_ON_ROUTE', 'CUSTOMER_ASKED_OTHER_DATE'] as const;

export const VISIT_FAILURE_REASONS = [
  ...ATTENTION_REASONS,
  ...SALES_REASONS,
  ...COLLECTION_REASONS,
  ...CANCELLATION_REASONS,
  'OTHER',
] as const;
export type VisitFailureReason = (typeof VISIT_FAILURE_REASONS)[number];

/** Outcomes that say the visit achieved nothing: the seller must tell why (same rule as the API). */
export const FAILURE_REASONS_BY_OUTCOME: Readonly<
  Partial<Record<VisitOutcome, readonly VisitFailureReason[]>>
> = {
  NOT_INTERESTED: [...ATTENTION_REASONS, ...SALES_REASONS, 'OTHER'],
  NO_ORDER: [...ATTENTION_REASONS, ...SALES_REASONS, 'OTHER'],
  // In any visit the customer can say they want nothing more (API ADR 0048).
  NOT_COLLECTED: [...ATTENTION_REASONS, ...COLLECTION_REASONS, 'NOT_INTERESTED', 'OTHER'],
};

/**
 * Why the seller cancels a visit (app ADR 0032): anything that happened at the store is the result
 * of a visit, not a cancellation. The API still takes the longer list, for older apps and the CRM.
 */
export const CANCELLATION_FAILURE_REASONS: readonly VisitFailureReason[] = [
  'NO_TIME_ON_ROUTE',
  'OTHER',
];

/**
 * The customer does not want to be sold to (API ADR 0038): the visit needs no next one and the
 * customer is lost. Any other reason, even with a "not interested" outcome, leaves the door open.
 */
export function losesCustomer(reason: VisitFailureReason | null | undefined): boolean {
  return reason === 'NOT_INTERESTED';
}

/** Why a customer stops buying: a fixed list plus a detail (API ADR 0048). */
export const CUSTOMER_LOST_REASONS = [
  'PRICE',
  'COMPETITION',
  'BUSINESS_CLOSED',
  'BAD_SERVICE',
  'NO_NEED',
  'OTHER',
] as const;
export type CustomerLostReason = (typeof CUSTOMER_LOST_REASONS)[number];

/** What the server writes on the pending sales visits of a customer who leaves (API ADR 0038). */
export const CUSTOMER_LOST_NOTE = 'El cliente ya no está interesado';

/** Fewest characters (without surrounding spaces) of the detail. */
export const MIN_LOST_DETAIL_LENGTH = 5;

export interface CustomerLoss {
  reason: CustomerLostReason;
  detail: string;
}

export function isValidLoss(loss: CustomerLoss | null | undefined): loss is CustomerLoss {
  return (
    Boolean(loss) &&
    CUSTOMER_LOST_REASONS.includes(loss!.reason) &&
    loss!.detail.trim().length >= MIN_LOST_DETAIL_LENGTH
  );
}

/** Fewest characters (without surrounding spaces) that count as notes when closing a visit. */
export const MIN_VISIT_NOTES_LENGTH = 5;

export function hasValidVisitNotes(notes: string | null | undefined): boolean {
  return (notes?.trim().length ?? 0) >= MIN_VISIT_NOTES_LENGTH;
}

/** Only invoiceable (ACTIVE) customers can receive order or collection visits (API rule). */
export const VISIT_TYPES_REQUIRING_ACTIVE_CUSTOMER: readonly VisitType[] = ['ORDER', 'COLLECTION'];

/** Closing a sale needs billing data: the prospect must be promoted first (API rule). */
export const OUTCOMES_REQUIRING_ACTIVE_CUSTOMER: readonly VisitOutcome[] = ['SALE_CLOSED'];

/** Local replication state of an entity (see the outbox). */
export type LocalSyncStatus = 'SYNCED' | 'PENDING' | 'REJECTED';

export interface VisitCheckpoint {
  /** ISO instant. */
  at: string;
  location: GeoPoint | null;
}

export interface VisitFilter {
  /** Inclusive range of `scheduledAt` (ISO instants). */
  from: string;
  to: string;
  statuses?: VisitStatus[];
  customerId?: string;
}

export interface ScheduleVisitInput {
  type: VisitType;
  customerId: string;
  /** ISO instant; the local midnight of the day when there is no agreed time. */
  scheduledAt: string;
  /** false = planned for the day only. Defaults to true. */
  hasScheduledTime?: boolean;
  notes?: string;
  /** SUPERVISOR / ADMIN: seller who performs the visit. Defaults to the current user. */
  sellerId?: string;
  parentVisitId?: string;
}

export interface StartVisitInput {
  location?: GeoPoint;
}

export interface CompleteVisitInput {
  outcome: VisitOutcome;
  location?: GeoPoint;
  /** Always required, whatever the outcome. */
  notes: string;
  /** Required for the outcomes in `FAILURE_REASONS_BY_OUTCOME`, refused for any other. */
  failureReason?: VisitFailureReason;
  /** Photo taken on the device (store front); uploaded before the push. */
  photoLocalUri?: string;
  /** Required with the NOT_INTERESTED reason: the customer is deactivated (API ADR 0048). */
  lost?: CustomerLoss;
}

export interface RescheduleVisitInput {
  /** ISO instant; the local midnight of the day when there is no agreed time. */
  scheduledAt: string;
  /** false = moved to a day without an agreed time. Defaults to true. */
  hasScheduledTime?: boolean;
  notes?: string;
}

export interface PostponeVisitInput {
  /** Why the seller must come back: required once started, optional before. */
  notes?: string;
  /** ISO instant the customer mentioned, if any: only a reminder. */
  returnAt?: string;
}

export interface CancelVisitInput {
  failureReason: VisitFailureReason;
  /** The notes of the cancellation: what happened, in words. */
  reason: string;
}

/** The seller removes the customer from a pending visit (API ADR 0055). */
export type RemoveCustomerInput = CustomerLoss;
