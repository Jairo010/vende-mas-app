/** Wire format of the API sales module (`/api/v1/sales/orders`, also used by sync). */

export interface OrderItemResponseDto {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  totalPrice: number;
  taxRate: number;
  taxAmount: number;
  promotionName: string | null;
}

export interface OrderCustomerSummaryDto {
  id: string;
  identification: string | null;
  name: string;
}

export interface OrderResponseDto {
  id: string;
  orderNumber: string;
  /** Older servers did not send it. */
  sellerOrderNumber?: string | null;
  userId: string;
  customerId: string;
  visitId?: string | null;
  status: string;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
  estimatedDeliveryDate?: string | null;
  /** Older servers did not send it: a single payment on delivery. */
  paymentPlan?: { type: string; installments: number; firstDueDate: string } | null;
  notes?: string | null;
  items: OrderItemResponseDto[];
  customer?: OrderCustomerSummaryDto | null;
  billingSyncStatus: string;
  externalId: string | null;
  invoiceNumber: string | null;
  /** Older servers did not send it. */
  invoicedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PriceAdjustmentDto {
  productId: string;
  expectedUnitPrice: number;
  unitPrice: number;
}

/** `POST /sales/orders` (sync: ORDER CREATE). */
/** `PUT /sales/orders/:id` and the ORDER / UPDATE sync payload (API ADR 0048). */
export interface UpdateOrderRequestDto {
  items: { productId: string; quantity: number; expectedUnitPrice?: number }[];
  estimatedDeliveryDate: string;
  notes?: string;
  paymentPlan?: { type: string; installments?: number };
}

export interface CreateOrderRequestDto {
  id: string;
  customerId: string;
  visitId?: string;
  items: { productId: string; quantity: number; expectedUnitPrice?: number }[];
  estimatedDeliveryDate?: string;
  notes?: string;
  paymentPlan?: { type: string; installments?: number; firstDueDate?: string };
  /** Only sent when the seller accepted it: servers before API ADR 0070 reject the field. */
  acceptOverdueBalance?: true;
}
