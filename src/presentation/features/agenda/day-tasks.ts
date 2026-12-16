import { isPostponedOn } from '@/application/route/route-plan';
import type { RescheduledVisit, VisitEntity } from '@/core/entities/visit.entity';
import type { VisitType } from '@/core/types/visit.types';
import type { DateKey } from '@/shared/utils/date';
import { TASK_TYPE_ORDER } from './task-type-count';
import { es } from '@/shared/i18n/es';

export interface DayTaskSection {
  type: VisitType;
  visits: VisitEntity[];
}

export interface DayTasks {
  /** What is still to do, by type (sales, collections, prospects); empty types left out. */
  sections: DayTaskSection[];
  /** Completed or cancelled, the last closed first. */
  done: VisitEntity[];
}

const byCustomer = (a: VisitEntity, b: VisitEntity) =>
  (a.customer?.tradeName ?? '').localeCompare(b.customer?.tradeName ?? '', 'es');

/**
 * The tasks of a day in one list: the one in progress first, then the rest by customer, and the
 * ones left for later at the end of their type (first asked first). There is no time order: the
 * route decides the order of the visits.
 */
export function splitDayTasks(visits: readonly VisitEntity[], date: DateKey): DayTasks {
  const rank = (visit: VisitEntity) => {
    if (visit.status === 'IN_PROGRESS') return 0;
    return isPostponedOn(visit, date) ? 2 : 1;
  };
  const compare = (a: VisitEntity, b: VisitEntity) =>
    rank(a) - rank(b) ||
    (rank(a) === 2 ? (a.postponedAt ?? '').localeCompare(b.postponedAt ?? '') : 0) ||
    byCustomer(a, b);

  const pending = visits.filter((visit) => !visit.isClosed());
  return {
    sections: TASK_TYPE_ORDER.map((type) => ({
      type,
      visits: pending.filter((visit) => visit.type === type).sort(compare),
    })).filter((section) => section.visits.length > 0),
    done: visits
      .filter((visit) => visit.isClosed())
      .sort((a, b) => (b.end?.at ?? b.updatedAt).localeCompare(a.end?.at ?? a.updatedAt)),
  };
}

/** What left the day, in the sections that show it: moved to another day, or to another seller. */
export function splitLeft(
  left: readonly RescheduledVisit[],
): { title: string; visits: VisitEntity[] }[] {
  const visits = left.map(({ visit }) => visit);
  return [
    {
      title: es.agenda.rescheduledSection,
      visits: visits.filter((visit) => visit.status !== 'REASSIGNED'),
    },
    {
      title: es.agenda.reassignedSection,
      visits: visits.filter((visit) => visit.status === 'REASSIGNED'),
    },
  ].filter((section) => section.visits.length > 0);
}
