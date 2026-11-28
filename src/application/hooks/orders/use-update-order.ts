import type { OrderEntity } from '@/core/entities/order.entity';
import type { IOrderRepositoryPort } from '@/core/ports/order.repository.port';
import type { UpdateOrderInput } from '@/core/types/order.types';
import { sqliteOrderRepository } from '@/infrastructure/database/repositories/sqlite-order.repository';
import { requireActor, useActor } from '../auth/use-actor';
import { useOfflineMutation } from '../sync/use-offline-mutation';
import { visitsKeys } from '../visits/visits.keys';
import { collectionsKeys } from '../collections/collections.keys';
import { ordersKeys } from './orders.keys';

/** Corrects a sale during its visit (API ADR 0048): saved on the device and queued. */
export function useUpdateOrder(repository: IOrderRepositoryPort = sqliteOrderRepository) {
  const actor = useActor();

  const mutation = useOfflineMutation<OrderEntity, { id: string; input: UpdateOrderInput }>({
    mutationFn: ({ id, input }) => repository.update(id, input, requireActor(actor)),
    // Its receivable and the visit's sales change with it.
    invalidates: () => [ordersKeys.all, visitsKeys.all, collectionsKeys.all],
  });

  return { updateOrder: mutation.mutateAsync, isPending: mutation.isPending };
}
