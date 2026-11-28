import type { OrderEntity } from '../entities/order.entity';
import type { CreateOrderInput, OrderFilter, UpdateOrderInput } from '../types/order.types';
import type { ActorContext } from './visit.repository.port';

/** Local-first order store: orders are created offline and numbered by the server. */
export interface IOrderRepositoryPort {
  findAll(filter?: OrderFilter): Promise<OrderEntity[]>;
  findById(id: string): Promise<OrderEntity | null>;
  create(input: CreateOrderInput, actor: ActorContext): Promise<OrderEntity>;
  /**
   * Corrects a sale during its visit (API ADR 0048): new lines, totals, plan, delivery and notes,
   * and its receivable's installments; queued as ORDER / UPDATE.
   */
  update(id: string, input: UpdateOrderInput, actor: ActorContext): Promise<OrderEntity>;
}
