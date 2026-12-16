import type { VisitResultItem } from '@/core/types/visit.types';

/** Wire format of the API visits module (`/api/v1/visits`, also used by sync). */

export interface CheckpointLocationDto {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
}

export interface VisitCheckpointDto {
  at: string;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
}

export interface VisitCustomerSummaryDto {
  id: string;
  tradeName: string;
  status: string;
  contactName: string | null;
  phone: string | null;
  address: string | null;
  addressReference: string | null;
  latitude: number | null;
  longitude: number | null;
  storePhotoUrl: string | null;
}

export interface VisitSellerSummaryDto {
  id: string;
  name: string;
}

export interface VisitResponseDto {
  id: string;
  type: string;
  status: string;
  outcome: string | null;
  scheduledAt: string;
  /** Missing on servers that predate the optional time (always timed there). */
  hasScheduledTime?: boolean;
  notes: string | null;
  start: VisitCheckpointDto | null;
  end: VisitCheckpointDto | null;
  distanceToCustomerMeters: number | null;
  durationMinutes: number | null;
  photoUrl: string | null;
  cancellationReason: string | null;
  failureReason?: string | null;
  postponedAt?: string | null;
  postponedUntil?: string | null;
  sellerId: string;
  createdById: string;
  customerId: string;
  parentVisitId: string | null;
  /** Missing on servers that predate API ADR 0059. */
  replacedBy?: { id: string; scheduledAt: string; sellerName: string } | null;
  /** Local day the weekly route, or the sale's payments, planned it for (API ADR 0060). */
  routeDate?: string | null;
  collection?: { date: string } | null;
  customer: VisitCustomerSummaryDto | null;
  seller: VisitSellerSummaryDto | null;
  createdAt: string;
  updatedAt: string;
}

/** `POST /visits` (sync: VISIT SCHEDULE). */
export interface ScheduleVisitRequestDto {
  id: string;
  type: string;
  customerId: string;
  scheduledAt: string;
  hasScheduledTime: boolean;
  notes?: string;
  sellerId?: string;
  parentVisitId?: string;
}

/** `POST /visits/:id/start` (sync: VISIT START). */
export interface StartVisitRequestDto {
  startedAt?: string;
  location?: CheckpointLocationDto;
}

/** `POST /visits/:id/complete` (sync: VISIT COMPLETE). */
export interface CompleteVisitRequestDto {
  outcome: string;
  endedAt?: string;
  location?: CheckpointLocationDto;
  notes: string;
  failureReason?: string;
  photoUrl?: string;
  /** With the NOT_INTERESTED reason (API ADR 0048). */
  lost?: { reason: string; detail: string };
}

/** `PATCH /visits/:id/reschedule` (sync: VISIT RESCHEDULE). */
export interface RescheduleVisitRequestDto {
  scheduledAt: string;
  hasScheduledTime: boolean;
  notes?: string;
  /** Id of the visit that takes its place: another day, never another time of the same one. */
  newVisitId?: string;
}

/** `POST /visits/:id/postpone` (sync: VISIT POSTPONE). */
export interface PostponeVisitRequestDto {
  /** Required for a visit in progress (API ADR 0052). */
  notes?: string;
  returnAt?: string;
  postponedAt?: string;
}

/** `POST /visits/:id/cancel` (sync: VISIT CANCEL). */
export interface CancelVisitRequestDto {
  failureReason: string;
  reason: string;
  cancelledAt?: string;
  /** With the NOT_INTERESTED reason: the customer is removed (API ADR 0055). */
  lost?: { reason: string; detail: string };
}

/** `GET /api/v1/visits/calendar` response (only what the app reads). */
export interface VisitCalendarResponseDto {
  visits: VisitResultItem[];
  truncated: boolean;
}
