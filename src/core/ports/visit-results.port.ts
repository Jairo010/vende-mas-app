import type { VisitResultItem } from '../types/visit.types';

/**
 * What the user's own visits of a date window achieved, as the server classifies them (API
 * ADR 0036), so the phone and the CRM agenda show the same percentages. Read online, with the
 * last answer kept for offline use.
 */
export interface IVisitResultsPort {
  /** `from` and `to`: inclusive ISO instants, at most 62 days apart. */
  findOwn(sellerId: string, from: string, to: string): Promise<VisitResultItem[]>;
}
