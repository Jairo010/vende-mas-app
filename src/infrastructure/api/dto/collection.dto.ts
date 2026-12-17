/** Wire format of the API collections module (`/api/v1/collections`, also used by sync). */

export interface ReceivableInstallmentDto {
  id: string;
  number: number;
  dueDate: string;
  amount: number;
  paidAmount: number;
  status: string;
}

export interface ReceivableResponseDto {
  id: string;
  customerId: string;
  sellerId: string | null;
  orderId: string | null;
  source: string;
  documentNumber: string;
  externalId: string | null;
  planType: string;
  issuedAt: string;
  total: number;
  paidAmount: number;
  externalPaidAmount: number;
  balance: number;
  /** Absent on servers older than API ADR 0068. */
  billing?: { balance: number; toRecord: number; mismatch: number } | null;
  status: string;
  installments: ReceivableInstallmentDto[];
  createdAt: string;
  updatedAt: string;
}

export interface PaymentAllocationDto {
  installmentId: string;
  installmentNumber: number;
  amount: number;
  /** What the installment owed before (API ADR 0044); absent on older servers / payments. */
  balanceBefore?: number | null;
}

/** Balances before / after the payment (API ADR 0044). */
export interface PaymentBalancesDto {
  receivableBefore: number;
  receivableAfter: number;
  customerBefore?: number | null;
  customerAfter?: number | null;
}

export interface CollectionPaymentResponseDto {
  id: string;
  /** Absent on servers older than API ADR 0053: the payment is its own collection. */
  receiptId?: string;
  receivableId: string;
  customerId: string;
  sellerId: string;
  visitId: string | null;
  amount: number;
  method: string;
  reference: string | null;
  bankName: string | null;
  checkDate: string | null;
  photoUrl: string | null;
  notes: string | null;
  paidAt: string;
  billingSyncStatus: string;
  externalId: string | null;
  allocations: PaymentAllocationDto[];
  balances?: PaymentBalancesDto | null;
  createdAt: string;
  updatedAt: string;
}

/** One document's share of a collection the phone split (API ADR 0053). */
export interface RegisterPaymentPartDto {
  id: string;
  receivableId: string;
  amount: number;
}

/**
 * `POST /collections/payments` (sync: PAYMENT CREATE). One document (`receivableId`, `id` = the
 * payment) or the customer's debt (`customerId`, `id` = `receiptId`, with the split in `parts`).
 */
export interface RegisterPaymentRequestDto {
  id: string;
  receivableId?: string;
  customerId?: string;
  receiptId?: string;
  parts?: RegisterPaymentPartDto[];
  amount: number;
  method: string;
  reference?: string;
  bankName?: string;
  checkDate?: string;
  photoUrl?: string;
  notes?: string;
  visitId?: string;
  paidAt?: string;
}

export interface SyncSettingsDto {
  blockOrdersWhenOverdue: boolean;
  overdueGraceDays: number;
}
