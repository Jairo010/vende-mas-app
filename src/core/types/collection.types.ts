export const PAYMENT_METHODS = ['CASH', 'TRANSFER', 'DEPOSIT', 'CHECK', 'CARD'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** What the seller can register now (app ADR 0033); the others stay for older payments. */
export const COLLECTION_METHODS: readonly PaymentMethod[] = ['CASH', 'TRANSFER', 'CHECK'];
/** Methods with a receipt to photograph. */
export const METHODS_WITH_PHOTO: readonly PaymentMethod[] = ['TRANSFER', 'CHECK'];
/** Not registered without it: the office validates the payment with the photo. */
export const METHODS_REQUIRING_PHOTO: readonly PaymentMethod[] = ['TRANSFER'];

/**
 * What each method needs so the office can reconcile it (same rule as the API). A transfer needs
 * neither: its photo shows both (app ADR 0035).
 */
export const METHODS_REQUIRING_REFERENCE: readonly PaymentMethod[] = ['DEPOSIT', 'CHECK', 'CARD'];
export const METHODS_REQUIRING_BANK: readonly PaymentMethod[] = ['DEPOSIT', 'CHECK'];

/** SINGLE: everything at once. WEEKLY: equal payments every 7 days. */
export const PAYMENT_PLAN_TYPES = ['SINGLE', 'WEEKLY'] as const;
export type PaymentPlanType = (typeof PAYMENT_PLAN_TYPES)[number];
export const MIN_WEEKLY_INSTALLMENTS = 2;
export const MAX_WEEKLY_INSTALLMENTS = 52;

export type ReceivableStatus = 'OPEN' | 'PAID' | 'CANCELLED';
export type ReceivableSource = 'ORDER' | 'BILLING';
export type InstallmentStatus = 'PENDING' | 'PARTIAL' | 'PAID';

export interface Installment {
  id: string;
  number: number;
  /** ISO instant. */
  dueDate: string;
  amount: number;
  paidAmount: number;
  status: InstallmentStatus;
}

/** How the customer pays an order (chosen when the order is taken). */
export interface PaymentPlanInput {
  type: PaymentPlanType;
  /** WEEKLY: number of payments. */
  installments?: number;
  /** ISO instant of the first (or only) payment; the server defaults it from the delivery. */
  firstDueDate?: string;
}

export interface PaymentPlan {
  type: PaymentPlanType;
  installments: number;
  firstDueDate: string | null;
}

/**
 * Money collected: for one document (`receivableId`), or for the customer's debt (`customerId`),
 * split across their open documents, the oldest first (API ADR 0056).
 */
export interface RegisterPaymentInput {
  receivableId?: string;
  customerId?: string;
  amount: number;
  method: PaymentMethod;
  reference?: string;
  bankName?: string;
  /** ISO instant: date written on the check. */
  checkDate?: string;
  /** Photo of the receipt or the check, taken on the device. */
  photoLocalUri?: string;
  notes?: string;
  visitId?: string;
}

export interface ReceivableFilter {
  customerId?: string;
  /** Only receivables with a balance to collect. */
  onlyOpen?: boolean;
  /** Only what the user may collect outside a visit (API ADR 0065). */
  collectable?: boolean;
}

export interface PaymentFilter {
  customerId?: string;
  visitId?: string;
  /** Inclusive range of `paidAt` (ISO instants). */
  from?: string;
  to?: string;
}

/** What the accounting system said about a document in its last reading (API ADR 0068). */
export interface BillingReading {
  balance: number;
  /** Collected here and not recorded there yet. */
  toRecord: number;
}

/** A document whose balance there nothing explains. */
export interface DocumentMismatch {
  receivableId: string;
  documentNumber: string;
  /** Positive when it owes more there. */
  amount: number;
}

/** Why a customer's debt is not the one of the accounting system. */
export interface BillingDifference {
  toRecord: number;
  mismatches: DocumentMismatch[];
}

export interface CustomerBalance {
  balance: number;
  overdue: number;
  openReceivables: number;
  /** Null when both agree, or the accounting system does not know the documents yet. */
  billingDifference: BillingDifference | null;
}

/** Credit rules sent by the server in every pull (applied offline too). */
export interface CollectionsSettings {
  blockOrdersWhenOverdue: boolean;
  overdueGraceDays: number;
}

export const DEFAULT_COLLECTIONS_SETTINGS: CollectionsSettings = {
  blockOrdersWhenOverdue: true,
  overdueGraceDays: 0,
};
