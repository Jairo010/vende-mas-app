import { useQuery } from '@tanstack/react-query';
import type { IVisitResultsPort } from '@/core/ports/visit-results.port';
import type { VisitResultItem } from '@/core/types/visit.types';
import { visitResultsApiService } from '@/infrastructure/api/services/visit-results-api.service';
import { useAuthStore } from '@/stores/auth.store';

/** Results of days gone rarely change: an order cancelled later, a payment undone. */
const REFRESH_INTERVAL_MS = 15 * 60_000;

/**
 * What the user's visits of past days achieved. Kept out of the `visits` queries on purpose:
 * this one goes to the network, so local changes must not repeat it.
 */
export function useVisitResults(
  window: { from: string; to: string } | null,
  port: IVisitResultsPort = visitResultsApiService,
) {
  const userId = useAuthStore((state) => state.user?.id);

  const query = useQuery<VisitResultItem[], Error>({
    queryKey: ['visit-results', userId, window],
    queryFn: () => port.findOwn(userId!, window!.from, window!.to),
    enabled: Boolean(userId) && window !== null,
    refetchInterval: REFRESH_INTERVAL_MS,
  });

  /** Undefined until they are known (offline and never read before). */
  return { results: query.data, refetch: query.refetch };
}
