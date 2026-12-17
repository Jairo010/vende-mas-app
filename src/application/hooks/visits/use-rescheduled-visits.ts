import { useQuery } from '@tanstack/react-query';
import type { RescheduledVisit } from '@/core/entities/visit.entity';
import type { IVisitRepositoryPort } from '@/core/ports/visit.repository.port';
import { sqliteVisitRepository } from '@/infrastructure/database/repositories/sqlite-visit.repository';
import { visitsKeys } from './visits.keys';

/** Visits moved away from those local days (inclusive), read from the device database. */
export function useRescheduledVisits(
  range: { from: string; to: string },
  repository: IVisitRepositoryPort = sqliteVisitRepository,
) {
  const query = useQuery<RescheduledVisit[], Error>({
    queryKey: visitsKeys.rescheduled(range),
    queryFn: () => repository.findRescheduledFrom(range),
  });

  return { rescheduled: query.data ?? [] };
}
