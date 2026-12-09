import type { ReceivableEntity } from '../entities/receivable.entity';
import { fromCents, toCents } from './payment-schedule';

/** The share of one collection that goes to one document (API ADR 0053). */
export interface CollectionPart {
  readonly receivable: ReceivableEntity;
  readonly amount: number;
}

/** First unpaid installment of an open document: the debt that is due the soonest. */
function firstDueDate(receivable: ReceivableEntity): number {
  const unpaid = receivable.installments
    .filter((installment) => toCents(installment.amount) > toCents(installment.paidAmount))
    .map((installment) => new Date(installment.dueDate).getTime());
  return unpaid.length > 0 ? Math.min(...unpaid) : new Date(receivable.issuedAt).getTime();
}

/** Open documents in the order a collection pays them: what falls due first, then the oldest. */
export function collectionOrder(receivables: readonly ReceivableEntity[]): ReceivableEntity[] {
  return receivables
    .filter((receivable) => receivable.isOpen())
    .sort(
      (a, b) =>
        firstDueDate(a) - firstDueDate(b) ||
        new Date(a.issuedAt).getTime() - new Date(b.issuedAt).getTime() ||
        a.id.localeCompare(b.id),
    );
}

/** What the customer owes on all their open documents. */
export function totalDebt(receivables: readonly ReceivableEntity[]): number {
  return fromCents(
    receivables
      .filter((receivable) => receivable.isOpen())
      .reduce((sum, receivable) => sum + toCents(receivable.balance), 0),
  );
}

/**
 * Splits money collected from a customer across their open documents, the same rule as the
 * server (API ADR 0053): the one due first is settled before the next gets anything. $60 on
 * invoices of $40 and $200 settles the first and leaves $180 on the second. Whatever is above
 * the whole debt is left out: the caller checks the amount first.
 */
export function splitCollection(
  receivables: readonly ReceivableEntity[],
  amount: number,
): CollectionPart[] {
  let remaining = toCents(amount);
  const parts: CollectionPart[] = [];
  for (const receivable of collectionOrder(receivables)) {
    if (remaining <= 0) break;
    const applied = Math.min(remaining, toCents(receivable.balance));
    parts.push({ receivable, amount: fromCents(applied) });
    remaining -= applied;
  }
  return parts;
}
