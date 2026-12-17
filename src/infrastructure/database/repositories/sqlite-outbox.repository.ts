import { and, asc, count, eq, or, sql } from 'drizzle-orm';
import { OrderMapper } from '@/application/mappers/order.mapper';
import type { IOutboxPort } from '@/core/ports/sync.ports';
import type { OutboxOperation, SyncEntityType, SyncError } from '@/core/types/sync.types';
import { OutboxRowMapper } from '../mappers/outbox-row.mapper';
import { fromCents, toCents } from '@/core/value-objects/payment-schedule';
import { refreshEntitySyncStatus, setEntitySyncStatus, type DbExecutor } from '../outbox-writer';
import { orders, outbox, payments, receivableInstallments, receivables, visits } from '../schema';
import { defaultRepositoryContext, type RepositoryContext } from './repository.context';

/** The visit a queued reschedule created on the phone (API ADR 0059), if it did. */
function replacementOf(row: typeof outbox.$inferSelect): string | null {
  if (row.entityType !== 'VISIT' || row.action !== 'RESCHEDULE') return null;
  const { newVisitId } = row.payload as { newVisitId?: unknown };
  return typeof newVisitId === 'string' ? newVisitId : null;
}

export class SqliteOutboxRepository implements IOutboxPort {
  constructor(private readonly ctx: RepositoryContext = defaultRepositoryContext) {}

  public async listPending(limit: number): Promise<OutboxOperation[]> {
    return this.ctx
      .db()
      .select()
      .from(outbox)
      .where(eq(outbox.status, 'PENDING'))
      .orderBy(asc(outbox.seq))
      .limit(limit)
      .all()
      .map(OutboxRowMapper.toDomain);
  }

  public async listRejected(): Promise<OutboxOperation[]> {
    return this.ctx
      .db()
      .select()
      .from(outbox)
      .where(eq(outbox.status, 'REJECTED'))
      .orderBy(asc(outbox.seq))
      .all()
      .map(OutboxRowMapper.toDomain);
  }

  public async countPending(): Promise<number> {
    const row = this.ctx
      .db()
      .select({ value: count() })
      .from(outbox)
      .where(eq(outbox.status, 'PENDING'))
      .get();
    return row?.value ?? 0;
  }

  public async markAccepted(seq: number, data?: unknown): Promise<void> {
    this.ctx.db().transaction((tx) => {
      const row = tx.select().from(outbox).where(eq(outbox.seq, seq)).get();
      if (!row) return;

      if (row.entityType === 'ORDER' && row.action === 'CREATE') {
        const adjustments = OrderMapper.toPriceAdjustments(data);
        // The official numbers right away, so the receipt can be shared before the next pull.
        const numbers = OrderMapper.toNumbers(data);
        if (adjustments.length > 0 || numbers) {
          tx.update(orders)
            .set({
              ...(adjustments.length > 0 && { priceAdjustments: adjustments }),
              ...numbers,
            })
            .where(eq(orders.id, row.entityId))
            .run();
        }
      }

      tx.delete(outbox).where(eq(outbox.seq, seq)).run();
      refreshEntitySyncStatus(tx, row.entityType as SyncEntityType, row.entityId);
      const replacement = replacementOf(row);
      if (replacement) refreshEntitySyncStatus(tx, 'VISIT', replacement);
    });
  }

  public async markRejected(seq: number, error: SyncError): Promise<void> {
    this.ctx.db().transaction((tx) => {
      const row = tx.select().from(outbox).where(eq(outbox.seq, seq)).get();
      if (!row) return;
      tx.update(outbox)
        .set({
          status: 'REJECTED',
          attempts: row.attempts + 1,
          lastErrorCode: error.code,
          lastErrorMessage: error.message,
        })
        .where(eq(outbox.seq, seq))
        .run();
      refreshEntitySyncStatus(tx, row.entityType as SyncEntityType, row.entityId);
      // The server does not know the new visit either: the seller sees it on the one they open.
      const replacement = replacementOf(row);
      if (replacement) setEntitySyncStatus(tx, 'VISIT', replacement, 'REJECTED');
    });
  }

  public async markRetry(seq: number, error: SyncError | null): Promise<void> {
    this.ctx
      .db()
      .update(outbox)
      .set({
        attempts: sql`${outbox.attempts} + 1`,
        ...(error && { lastErrorCode: error.code, lastErrorMessage: error.message }),
      })
      .where(eq(outbox.seq, seq))
      .run();
  }

  public async requeue(seq: number): Promise<void> {
    this.ctx.db().transaction((tx) => {
      const row = tx.select().from(outbox).where(eq(outbox.seq, seq)).get();
      if (!row || row.status !== 'REJECTED') return;
      // Keeps its seq (original order) and its key: the API re-evaluates a rejected key.
      tx.update(outbox)
        .set({ status: 'PENDING', lastErrorCode: null, lastErrorMessage: null })
        .where(eq(outbox.seq, seq))
        .run();
      refreshEntitySyncStatus(tx, row.entityType as SyncEntityType, row.entityId);
      const replacement = replacementOf(row);
      if (replacement) setEntitySyncStatus(tx, 'VISIT', replacement, 'PENDING');
    });
  }

  public async discard(seq: number): Promise<void> {
    this.ctx.db().transaction((tx) => {
      const row = tx.select().from(outbox).where(eq(outbox.seq, seq)).get();
      if (!row) return;
      tx.delete(outbox).where(eq(outbox.seq, seq)).run();
      if (row.entityType === 'PAYMENT' && row.action === 'CREATE') {
        // The server never accepted it: give the money back to the installments, on every
        // document the collection paid (API ADR 0053).
        const queued = tx
          .select({ id: payments.id })
          .from(payments)
          .where(or(eq(payments.id, row.entityId), eq(payments.receiptId, row.entityId)))
          .all();
        for (const payment of queued) SqliteOutboxRepository.revertPayment(tx, payment.id);
        return;
      }
      const replacement = replacementOf(row);
      if (replacement) SqliteOutboxRepository.revertReplacement(tx, row.entityId, replacement);
      if (row.entityType === 'VISIT' && row.action === 'SCHEDULE') {
        SqliteOutboxRepository.restoreReplaced(tx, row.entityId);
      }
      refreshEntitySyncStatus(tx, row.entityType as SyncEntityType, row.entityId);
    });
  }

  /**
   * The server never moved the visit: the one that took its place goes away, with whatever was
   * queued for it (moved again included), and the old one is pending on its day once more. If the
   * server changed it meanwhile (the office moved it), what the server says stays.
   */
  private static revertReplacement(tx: DbExecutor, visitId: string, newVisitId: string): void {
    const queued = tx.select().from(outbox).where(eq(outbox.entityId, newVisitId)).all();
    for (const row of queued) {
      const next = replacementOf(row);
      if (next) SqliteOutboxRepository.revertReplacement(tx, newVisitId, next);
      tx.delete(outbox).where(eq(outbox.seq, row.seq)).run();
    }
    tx.delete(visits).where(eq(visits.id, newVisitId)).run();
    SqliteOutboxRepository.restoreReplaced(tx, newVisitId, visitId);
  }

  /** The visits this one took the place of, or only one of them, are pending once more. */
  private static restoreReplaced(tx: DbExecutor, newVisitId: string, visitId?: string): void {
    tx.update(visits)
      .set({
        status: 'SCHEDULED',
        cancellationReason: null,
        replacedById: null,
        replacedByScheduledAt: null,
        replacedBySellerName: null,
      })
      .where(
        and(
          eq(visits.replacedById, newVisitId),
          visitId === undefined ? undefined : eq(visits.id, visitId),
        ),
      )
      .run();
  }

  private static revertPayment(tx: DbExecutor, paymentId: string): void {
    const payment = tx.select().from(payments).where(eq(payments.id, paymentId)).get();
    if (!payment) return;
    for (const allocation of payment.allocations) {
      const installment = tx
        .select()
        .from(receivableInstallments)
        .where(eq(receivableInstallments.id, allocation.installmentId))
        .get();
      if (!installment) continue;
      const paidCents = Math.max(0, toCents(installment.paidAmount) - toCents(allocation.amount));
      tx.update(receivableInstallments)
        .set({
          paidAmount: fromCents(paidCents),
          status:
            paidCents >= toCents(installment.amount)
              ? 'PAID'
              : paidCents > 0
                ? 'PARTIAL'
                : 'PENDING',
        })
        .where(eq(receivableInstallments.id, installment.id))
        .run();
    }
    const receivable = tx
      .select()
      .from(receivables)
      .where(eq(receivables.id, payment.receivableId))
      .get();
    if (receivable) {
      tx.update(receivables)
        .set({
          paidAmount: fromCents(
            Math.max(0, toCents(receivable.paidAmount) - toCents(payment.amount)),
          ),
          status: receivable.status === 'PAID' ? 'OPEN' : receivable.status,
          billingToRecord: fromCents(
            Math.max(0, toCents(receivable.billingToRecord) - toCents(payment.amount)),
          ),
        })
        .where(eq(receivables.id, receivable.id))
        .run();
    }
    tx.delete(payments).where(eq(payments.id, paymentId)).run();
  }
}

export const sqliteOutboxRepository = new SqliteOutboxRepository();
