import type { ReceivableEntity } from '../entities/receivable.entity';
import type { BillingDifference } from '../types/collection.types';
import { fromCents, toCents } from './payment-schedule';

/**
 * Why what a customer owes here is not what the accounting system says (API ADR 0068): payments
 * still to record there, and the documents off by something else. Null when both agree.
 */
export function billingDifferenceOf(
  receivables: readonly ReceivableEntity[],
): BillingDifference | null {
  const known = receivables.filter(
    (receivable) => receivable.billing !== null && receivable.status !== 'CANCELLED',
  );
  const toRecord = fromCents(
    known.reduce((sum, receivable) => sum + toCents(receivable.billing?.toRecord ?? 0), 0),
  );
  const mismatches = known
    .filter((receivable) => toCents(receivable.billingMismatch) !== 0)
    .map((receivable) => ({
      receivableId: receivable.id,
      documentNumber: receivable.documentNumber,
      amount: receivable.billingMismatch,
    }));
  return toRecord > 0 || mismatches.length > 0 ? { toRecord, mismatches } : null;
}
