import { useQuery } from '@tanstack/react-query';
import type { PaymentEntity } from '@/core/entities/payment.entity';
import type { ICollectionRepositoryPort } from '@/core/ports/collection.repository.port';
import { sqliteCollectionRepository } from '@/infrastructure/database/repositories/sqlite-collection.repository';
import { collectionsKeys } from './collections.keys';

const NONE: PaymentEntity[] = [];

/** Every payment of one collection, one per document it settled (API ADR 0053). */
export function useReceiptPayments(
  receiptId: string | undefined,
  repository: ICollectionRepositoryPort = sqliteCollectionRepository,
) {
  const query = useQuery<PaymentEntity[], Error>({
    queryKey: collectionsKeys.receipt(receiptId ?? ''),
    queryFn: () => repository.findReceiptPayments(receiptId as string),
    enabled: Boolean(receiptId),
  });

  return { payments: query.data ?? NONE, isLoading: query.isLoading };
}
