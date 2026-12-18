export const ORDER_STATUSES = [
  'DRAFT',
  'CONFIRMED',
  'PROCESSING',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

import type { PaymentPlanInput } from './collection.types';

export interface OrderFilter {
  customerId?: string;
  visitId?: string;
  limit?: number;
}

export interface CreateOrderLineInput {
  productId: string;
  quantity: number;
}

export interface CreateOrderInput {
  customerId: string;
  visitId?: string;
  items: CreateOrderLineInput[];
  /** ISO instant; the server defaults it to one week after the order. */
  estimatedDeliveryDate?: string;
  notes?: string;
  /** Defaults to a single payment on the delivery date. */
  paymentPlan?: PaymentPlanInput;
  /** The seller saw the customer's overdue balance and sells anyway (API ADR 0070). */
  acceptOverdueBalance?: boolean;
}

/** A sale corrected during its visit: same lines, delivery, plan and notes (API ADR 0048). */
export type UpdateOrderInput = Omit<
  CreateOrderInput,
  'customerId' | 'visitId' | 'acceptOverdueBalance'
>;

export interface PriceAdjustment {
  productId: string;
  /** Price the app displayed. */
  expectedUnitPrice: number;
  /** Price applied by the server. */
  unitPrice: number;
}
