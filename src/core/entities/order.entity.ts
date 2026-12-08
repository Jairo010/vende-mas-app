import type { PaymentPlan } from '../types/collection.types';
import type { BillingSyncStatus } from '../types/customer.types';
import type { OrderStatus, PriceAdjustment } from '../types/order.types';
import type { LocalSyncStatus } from '../types/visit.types';

export interface OrderItem {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  quantity: number;
  /** Unit price without VAT (USD). */
  unitPrice: number;
  discount: number;
  /** Line amount after discount, before VAT. */
  totalPrice: number;
  taxRate: number;
  taxAmount: number;
  promotionName: string | null;
}

export interface OrderProps {
  id: string;
  /** Company number (ORD-000231): internal reference. Null until the server accepts it. */
  orderNumber: string | null;
  /** The seller's own number shown to customers (JP-00015, API ADR 0042). */
  sellerOrderNumber: string | null;
  customerId: string;
  customerName: string | null;
  visitId: string | null;
  sellerId: string;
  status: OrderStatus;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
  estimatedDeliveryDate: string | null;
  paymentPlan: PaymentPlan;
  notes: string | null;
  billingSyncStatus: BillingSyncStatus;
  /** Set by the office when the sale is invoiced; it can be replaced if the invoice is voided. */
  invoiceNumber: string | null;
  /** When the invoice was issued (ISO). */
  invoicedAt: string | null;
  priceAdjustments: PriceAdjustment[];
  items: OrderItem[];
  syncStatus: LocalSyncStatus;
  createdAt: string;
  updatedAt: string;
}

/** Sales order. Created offline with estimated totals; the server sets the official ones. */
export class OrderEntity {
  public readonly id: string;
  public readonly orderNumber: string | null;
  public readonly sellerOrderNumber: string | null;
  public readonly customerId: string;
  public readonly customerName: string | null;
  public readonly visitId: string | null;
  public readonly sellerId: string;
  public readonly status: OrderStatus;
  public readonly subtotal: number;
  public readonly discountTotal: number;
  public readonly taxTotal: number;
  public readonly total: number;
  public readonly estimatedDeliveryDate: string | null;
  public readonly paymentPlan: PaymentPlan;
  public readonly notes: string | null;
  public readonly billingSyncStatus: BillingSyncStatus;
  public readonly invoiceNumber: string | null;
  public readonly invoicedAt: string | null;
  public readonly priceAdjustments: PriceAdjustment[];
  public readonly items: OrderItem[];
  public readonly syncStatus: LocalSyncStatus;
  public readonly createdAt: string;
  public readonly updatedAt: string;

  constructor(props: OrderProps) {
    this.id = props.id;
    this.orderNumber = props.orderNumber;
    this.sellerOrderNumber = props.sellerOrderNumber;
    this.customerId = props.customerId;
    this.customerName = props.customerName;
    this.visitId = props.visitId;
    this.sellerId = props.sellerId;
    this.status = props.status;
    this.subtotal = props.subtotal;
    this.discountTotal = props.discountTotal;
    this.taxTotal = props.taxTotal;
    this.total = props.total;
    this.estimatedDeliveryDate = props.estimatedDeliveryDate;
    this.paymentPlan = props.paymentPlan;
    this.notes = props.notes;
    this.billingSyncStatus = props.billingSyncStatus;
    this.invoiceNumber = props.invoiceNumber;
    this.invoicedAt = props.invoicedAt;
    this.priceAdjustments = props.priceAdjustments;
    this.items = props.items;
    this.syncStatus = props.syncStatus;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  public static create(props: OrderProps): OrderEntity {
    return new OrderEntity(props);
  }

  /**
   * Whether the sale is invoiced: INVOICED with an invoice number, PENDING without one; null
   * for drafts, cancelled orders and orders the server has not accepted yet.
   */
  public invoiceState(): 'INVOICED' | 'PENDING' | null {
    if (this.status === 'DRAFT' || this.status === 'CANCELLED' || this.isPendingSync()) {
      return null;
    }
    return this.invoiceNumber ? 'INVOICED' : 'PENDING';
  }

  /** The number people use: the seller's (JP-00015), else the company's; null before syncing. */
  public saleNumber(): string | null {
    return this.sellerOrderNumber ?? this.orderNumber;
  }

  /**
   * The seller can still correct it (API ADR 0048): taken in a visit that is still in progress,
   * not invoiced, not cancelled and with nothing collected.
   */
  public canBeEdited(visitInProgress: boolean, collected: boolean): boolean {
    return (
      this.visitId !== null &&
      visitInProgress &&
      !collected &&
      !this.invoiceNumber &&
      this.status !== 'CANCELLED'
    );
  }

  /** A real sale: neither cancelled nor refused by the server before getting its number. */
  public isStanding(): boolean {
    const refused = this.syncStatus === 'REJECTED' && this.orderNumber === null;
    return this.status !== 'CANCELLED' && !refused;
  }

  /** Still waiting for the server (no official number yet). */
  public isPendingSync(): boolean {
    return this.orderNumber === null || this.syncStatus !== 'SYNCED';
  }

  public itemCount(): number {
    return this.items.reduce((sum, item) => sum + item.quantity, 0);
  }
}
