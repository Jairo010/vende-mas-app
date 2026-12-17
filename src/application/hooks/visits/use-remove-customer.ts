import type { VisitEntity } from '@/core/entities/visit.entity';
import type { IVisitRepositoryPort } from '@/core/ports/visit.repository.port';
import type { RemoveCustomerInput } from '@/core/types/visit.types';
import { sqliteVisitRepository } from '@/infrastructure/database/repositories/sqlite-visit.repository';
import { customersKeys } from '../customers/customers.keys';
import { useOfflineMutation } from '../sync/use-offline-mutation';
import { visitsKeys } from './visits.keys';

export interface RemoveCustomerVariables extends RemoveCustomerInput {
  visitId: string;
}

/** Deactivates the customer of a pending visit, which is cancelled with it (works offline). */
export function useRemoveCustomer(repository: IVisitRepositoryPort = sqliteVisitRepository) {
  const mutation = useOfflineMutation<VisitEntity, RemoveCustomerVariables>({
    mutationFn: ({ visitId, ...input }) => repository.removeCustomer(visitId, input),
    invalidates: () => [visitsKeys.all, customersKeys.all],
  });

  return { removeCustomer: mutation.mutateAsync, isPending: mutation.isPending };
}
