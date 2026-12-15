import type { RescheduledVisit, VisitEntity } from '../entities/visit.entity';
import type {
  CancelVisitInput,
  CompleteVisitInput,
  PostponeVisitInput,
  RemoveCustomerInput,
  RescheduleVisitInput,
  ScheduleVisitInput,
  StartVisitInput,
  VisitFilter,
} from '../types/visit.types';

/** Who performs a local mutation (stamped on what gets created offline). */
export interface ActorContext {
  userId: string;
  userName?: string;
}

/**
 * Local-first visit store. Every write is applied to the device database and queued in
 * the outbox in the same transaction; the sync engine sends it to the API later.
 */
export interface IVisitRepositoryPort {
  findByRange(filter: VisitFilter): Promise<VisitEntity[]>;
  findById(id: string): Promise<VisitEntity | null>;
  /** Visits moved on this device from those local days (inclusive) to another one. */
  findRescheduledFrom(range: { from: string; to: string }): Promise<RescheduledVisit[]>;
  /** History of a customer, most recent first. */
  findByCustomer(customerId: string, limit?: number): Promise<VisitEntity[]>;
  /** The visit the seller is currently in (check-in done, no check-out yet). */
  findInProgress(sellerId: string): Promise<VisitEntity | null>;
  schedule(input: ScheduleVisitInput, actor: ActorContext): Promise<VisitEntity>;
  start(id: string, input: StartVisitInput): Promise<VisitEntity>;
  complete(id: string, input: CompleteVisitInput): Promise<VisitEntity>;
  reschedule(id: string, input: RescheduleVisitInput): Promise<VisitEntity>;
  cancel(id: string, input: CancelVisitInput): Promise<VisitEntity>;
  /** Cancels the pending visit and deactivates its customer (API ADR 0055). */
  removeCustomer(id: string, input: RemoveCustomerInput): Promise<VisitEntity>;
  postpone(id: string, input: PostponeVisitInput): Promise<VisitEntity>;
}
