import { useMemo } from 'react';
import { useAuthSession } from '@/application/hooks/auth/use-auth-session';
import { useRescheduledVisits } from '@/application/hooks/visits/use-rescheduled-visits';
import { useVisitResults } from '@/application/hooks/visits/use-visit-results';
import { useVisits } from '@/application/hooks/visits/use-visits';
import { useNow } from '@/shared/hooks/use-now';
import { addDays, dayRange, todayKey, type DateKey, type MonthKey } from '@/shared/utils/date';
import { visibleMonthRange } from './agenda-marks';
import { summarizeDays } from './day-summary';

/** The part of a range already gone, whose results the server can tell. */
function pastWindow(range: { from: DateKey; to: DateKey }, today: DateKey) {
  const yesterday = addDays(today, -1);
  if (range.from > yesterday) return null;
  const last = range.to < yesterday ? range.to : yesterday;
  return { from: dayRange(range.from).from, to: dayRange(last).to };
}

/**
 * The user's own tasks of the full weeks of a month and the summary of each day: counts from the
 * device database (works offline), results of past days from the server (the same figures as the
 * CRM). Shared by the home calendar and the month view.
 */
export function useAgendaMonth(month: MonthKey) {
  const today = todayKey(useNow(60_000));
  const { user } = useAuthSession();

  const range = useMemo(() => visibleMonthRange(`${month}-01`), [month]);
  const filter = useMemo(
    () => ({ from: dayRange(range.from).from, to: dayRange(range.to).to }),
    [range],
  );
  const { visits: monthVisits, isLoading } = useVisits(filter);
  const { results, refetch } = useVisitResults(
    useMemo(() => pastWindow(range, today), [range, today]),
  );

  const visits = useMemo(
    () => monthVisits.filter((visit) => visit.isAssignedTo(user?.id)),
    [monthVisits, user?.id],
  );
  const { rescheduled: moved } = useRescheduledVisits(range);
  const rescheduled = useMemo(
    () => moved.filter(({ visit }) => visit.isAssignedTo(user?.id)),
    [moved, user?.id],
  );
  const summaries = useMemo(() => summarizeDays(visits, results, today), [visits, results, today]);

  return { today, range, visits, rescheduled, summaries, isLoading, refetchResults: refetch };
}
