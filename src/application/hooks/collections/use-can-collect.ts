import { useMemo } from 'react';
import { useReceivables } from './use-receivables';

/**
 * Whether the user may collect something from a customer: during their visit, always; outside one,
 * only the debts they are in charge of (API ADR 0065).
 */
export function useCanCollect(customerId: string | undefined, visitId?: string | null): boolean {
  const filter = useMemo(() => ({ customerId, onlyOpen: true, collectable: true }), [customerId]);
  const { receivables, isLoading } = useReceivables(filter, Boolean(customerId) && !visitId);
  return Boolean(visitId) || isLoading || receivables.length > 0;
}
