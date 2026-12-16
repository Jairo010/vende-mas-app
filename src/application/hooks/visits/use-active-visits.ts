import { useQuery } from '@tanstack/react-query';
import type { VisitEntity } from '@/core/entities/visit.entity';
import type { IVisitRepositoryPort } from '@/core/ports/visit.repository.port';
import { sqliteVisitRepository } from '@/infrastructure/database/repositories/sqlite-visit.repository';
import { visitsKeys } from './visits.keys';

const NONE: VisitEntity[] = [];

/** The customer's visits under way, or pending from today on, that are on this phone. */
export function useActiveVisits(
  customerId: string | undefined,
  repository: IVisitRepositoryPort = sqliteVisitRepository,
): { activeVisits: VisitEntity[] } {
  const query = useQuery<VisitEntity[], Error>({
    queryKey: visitsKeys.active(customerId ?? ''),
    queryFn: () => repository.findActiveByCustomer(customerId as string),
    enabled: Boolean(customerId),
  });
  return { activeVisits: query.data ?? NONE };
}
