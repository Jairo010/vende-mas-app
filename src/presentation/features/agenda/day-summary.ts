import type { VisitEntity } from '@/core/entities/visit.entity';
import {
  isReplacedStatus,
  type VisitResult,
  type VisitResultItem,
  type VisitStatus,
  type VisitType,
} from '@/core/types/visit.types';
import { toDateKey, type DateKey } from '@/shared/utils/date';

/** Where a day sits against today: what its summary can say. */
export type DayTense = 'past' | 'today' | 'future';

export function dayTense(day: DateKey, today: DateKey): DayTense {
  if (day === today) return 'today';
  return day < today ? 'past' : 'future';
}

/**
 * How the seller's day is going, or went. Same math as the CRM agenda (`sellerDaySummary` in
 * the web), so both show the same figures. Percentages are 0 to 100, over what was planned: the
 * tasks the system set aside (EXCLUDED) do not count in them.
 */
export interface DaySummary {
  byType: Readonly<Record<VisitType, number>>;
  total: number;
  planned: number;
  completed: number;
  pending: number;
  compliance: number;
  /** Null until the server's results of the day are known. */
  results: { success: number; failed: number } | null;
}

interface DayItem {
  type: VisitType;
  status: VisitStatus;
  /** Null: not known on the device. */
  result: VisitResult | null;
}

export function summarizeItems(items: readonly DayItem[]): DaySummary {
  const byType: Record<VisitType, number> = { ORDER: 0, COLLECTION: 0, OPPORTUNITY: 0 };
  for (const item of items) byType[item.type] += 1;

  const planned = items.filter((item) => item.result !== 'EXCLUDED');
  const count = (matches: (item: DayItem) => boolean) => planned.filter(matches).length;
  const percent = (value: number) =>
    planned.length > 0 ? Math.round((value / planned.length) * 100) : 0;

  const completed = count((item) => item.status === 'COMPLETED');
  return {
    byType,
    total: items.length,
    planned: planned.length,
    completed,
    pending: count((item) => item.status === 'SCHEDULED' || item.status === 'IN_PROGRESS'),
    compliance: percent(completed),
    results:
      planned.length > 0 && planned.every((item) => item.result !== null)
        ? {
            success: percent(count((item) => item.result === 'SUCCESS')),
            failed: percent(count((item) => item.result === 'FAILED')),
          }
        : null,
  };
}

/** A person always gives a reason to cancel: without one, it was the system (API ADR 0036). */
const fromVisit = (visit: VisitEntity): DayItem => ({
  type: visit.type,
  status: visit.status,
  result: visit.status === 'CANCELLED' && !visit.failureReason ? 'EXCLUDED' : null,
});

function groupByDay<T extends { scheduledAt: string }>(items: readonly T[]): Map<DateKey, T[]> {
  const days = new Map<DateKey, T[]>();
  for (const item of items) {
    const key = toDateKey(item.scheduledAt);
    const day = days.get(key);
    if (day) day.push(item);
    else days.set(key, [item]);
  }
  return days;
}

/**
 * Summary of each day with tasks. Past days come from the server's results when known; today
 * and later (and past days until then) from the device database.
 */
export function summarizeDays(
  visits: readonly VisitEntity[],
  results: readonly VisitResultItem[] | undefined,
  today: DateKey,
): Map<DateKey, DaySummary> {
  const summaries = new Map<DateKey, DaySummary>();
  for (const [day, items] of groupByDay(visits)) {
    summaries.set(day, summarizeItems(items.map(fromVisit)));
  }
  // The ones another visit took the place of are not counted on any side (API ADR 0059).
  const counted = (results ?? []).filter((item) => !isReplacedStatus(item.status));
  for (const [day, items] of groupByDay(counted)) {
    if (day < today) summaries.set(day, summarizeItems(items));
  }
  return summaries;
}
