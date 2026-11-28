import type { CustomerEntity } from '@/core/entities/customer.entity';
import type { ICustomerRepositoryPort } from '@/core/ports/customer.repository.port';
import type { GeoPoint } from '@/core/types/geo.types';
import { sqliteCustomerRepository } from '@/infrastructure/database/repositories/sqlite-customer.repository';
import { useOfflineMutation } from '../sync/use-offline-mutation';
import { visitsKeys } from '../visits/visits.keys';
import { customersKeys } from './customers.keys';

export interface SetCustomerLocationVariables {
  id: string;
  point: GeoPoint;
}

/**
 * The store's location from where the seller stands (API ADR 0049): saved on the device and
 * queued as CUSTOMER UPDATE; the server records who set it.
 */
export function useSetCustomerLocation(
  repository: ICustomerRepositoryPort = sqliteCustomerRepository,
) {
  const mutation = useOfflineMutation<CustomerEntity, SetCustomerLocationVariables>({
    mutationFn: ({ id, point }) =>
      repository.update(id, { latitude: point.latitude, longitude: point.longitude }),
    // Visits embed the customer (distance to the store, the map link).
    invalidates: () => [customersKeys.all, visitsKeys.all],
  });

  return { setLocation: mutation.mutateAsync, isPending: mutation.isPending };
}
