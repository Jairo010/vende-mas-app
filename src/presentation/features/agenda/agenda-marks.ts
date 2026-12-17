import type { VisitEntity } from '@/core/entities/visit.entity';
import { addDays, startOfWeek, type DateKey } from '@/shared/utils/date';

/**
 * Days loaded for the calendar: the full weeks that cover the month of `day`, so the leading and
 * trailing days of the months around it are right too.
 */
export function visibleMonthRange(day: DateKey): { from: DateKey; to: DateKey } {
  const firstOfMonth = `${day.slice(0, 7)}-01`;
  const [year, month] = firstOfMonth.split('-').map(Number);
  const nextMonth =
    month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const lastOfMonth = addDays(nextMonth, -1);
  return { from: startOfWeek(firstOfMonth), to: addDays(startOfWeek(lastOfMonth), 6) };
}

export interface StatusCounts {
  scheduled: number;
  inProgress: number;
  completed: number;
}

export function countStatuses(visits: readonly VisitEntity[]): StatusCounts {
  return visits.reduce<StatusCounts>(
    (summary, visit) => {
      if (visit.status === 'SCHEDULED') summary.scheduled += 1;
      else if (visit.status === 'IN_PROGRESS') summary.inProgress += 1;
      else if (visit.status === 'COMPLETED') summary.completed += 1;
      return summary;
    },
    { scheduled: 0, inProgress: 0, completed: 0 },
  );
}
