import type { VisitOutcome, VisitType } from '../types/visit.types';

/** Outcomes that mean a sale was taken in the visit. */
const SALE_OUTCOMES: readonly VisitOutcome[] = ['SALE_CLOSED', 'ORDER_TAKEN'];

export interface FinishedVisitFacts {
  type: VisitType;
  outcome: VisitOutcome | null;
  /** The customer said they are not interested: no next visit (app ADR 0015). */
  lost: boolean;
  /** Sales taken in this visit (orders linked to it). */
  ordersTaken: number;
  /** The customer still owes something after the visit. */
  owes: boolean;
  /** Other collection visits of the customer still pending (tasks of its sales). */
  otherPendingCollections: number;
}

/**
 * Whether the seller must schedule the next visit (app ADR 0022, API ADR 0047):
 * - NONE: the customer is lost; or a sale was taken (its collection tasks come with it); or the
 *   customer still owes and has a collection task ahead;
 * - AUTO_COLLECTION: the customer still owes and this was its last task: the server plans the
 *   next one for next week by itself;
 * - ASK: nothing is planned for the customer: the seller schedules the next visit.
 */
export type FollowUpNeed = 'NONE' | 'AUTO_COLLECTION' | 'ASK';

export function followUpNeed(facts: FinishedVisitFacts): FollowUpNeed {
  if (facts.lost) return 'NONE';
  const saleTaken =
    facts.ordersTaken > 0 || (facts.outcome !== null && SALE_OUTCOMES.includes(facts.outcome));
  if (saleTaken) return 'NONE';
  if (facts.owes) return facts.otherPendingCollections > 0 ? 'NONE' : 'AUTO_COLLECTION';
  return 'ASK';
}

/**
 * Type the next visit opens with, when the seller has to schedule it: after a collection that
 * left nothing owed, an order visit; otherwise the same type.
 */
export function suggestNextVisitType(type: VisitType): VisitType {
  return type === 'COLLECTION' ? 'ORDER' : type;
}
