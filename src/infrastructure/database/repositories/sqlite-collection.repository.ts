import { and, asc, desc, eq, gte, inArray, isNull, lte, or, type SQL } from 'drizzle-orm';
import type { PaymentEntity } from '@/core/entities/payment.entity';
import type { ReceivableEntity } from '@/core/entities/receivable.entity';
import {
  InvalidPaymentError,
  PaymentExceedsBalanceError,
  ReceivableNotFoundError,
  ReceivableNotOpenError,
} from '@/core/errors/collection.errors';
import type { ICollectionRepositoryPort } from '@/core/ports/collection.repository.port';
import type { ActorContext } from '@/core/ports/visit.repository.port';
import {
  METHODS_REQUIRING_BANK,
  METHODS_REQUIRING_PHOTO,
  METHODS_REQUIRING_REFERENCE,
  PAYMENT_METHODS,
  type CollectionsSettings,
  type CustomerBalance,
  type PaymentFilter,
  type ReceivableFilter,
  type RegisterPaymentInput,
} from '@/core/types/collection.types';
import { billingDifferenceOf } from '@/core/value-objects/billing-difference';
import {
  splitCollection,
  totalDebt,
  type CollectionPart,
} from '@/core/value-objects/collection-split';
import { canCollectFrom } from '@/core/value-objects/customer-reach';
import {
  allocatePayment,
  fromCents,
  isValidAmount,
  toCents,
} from '@/core/value-objects/payment-schedule';
import type { RegisterPaymentRequestDto } from '@/infrastructure/api/dto/collection.dto';
import { toZonedIsoString } from '@/shared/utils/date';
import { readCollectionsSettings } from '../collections-settings.store';
import { readCustomerReach } from '../customer-reach.store';
import { CollectionRowMapper, type ReceivableRow } from '../mappers/collection-row.mapper';
import {
  buildIdempotencyKey,
  compactPayload,
  enqueueOperation,
  registerPendingPhoto,
  type DbExecutor,
} from '../outbox-writer';
import { customers, payments, receivableInstallments, receivables } from '../schema';
import { defaultRepositoryContext, type RepositoryContext } from './repository.context';

const PAYMENTS_LIMIT = 200;

/** A document with what tells who is in charge of it. */
const DEBT_COLUMNS = {
  receivable: receivables,
  customerName: customers.tradeName,
  zoneId: customers.zoneId,
  assignedSellerId: customers.assignedSellerId,
};

interface DebtRow {
  receivable: ReceivableRow;
  customerName: string | null;
  zoneId: string | null;
  assignedSellerId: string | null;
}

function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

const money = (amount: number) => `$${amount.toFixed(2)}`;

export class SqliteCollectionRepository implements ICollectionRepositoryPort {
  constructor(private readonly ctx: RepositoryContext = defaultRepositoryContext) {}

  public async findReceivables(filter: ReceivableFilter = {}): Promise<ReceivableEntity[]> {
    const conditions: SQL[] = [];
    if (filter.customerId) conditions.push(eq(receivables.customerId, filter.customerId));
    if (filter.onlyOpen) conditions.push(eq(receivables.status, 'OPEN'));
    // The collections list leaves out the customers awaiting their route (API ADR 0046).
    if (!filter.customerId) {
      conditions.push(
        or(isNull(customers.awaitingRoute), eq(customers.awaitingRoute, false)) as SQL,
      );
    }

    const db = this.ctx.db();
    const rows = db
      .select(DEBT_COLUMNS)
      .from(receivables)
      .leftJoin(customers, eq(customers.id, receivables.customerId))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(asc(receivables.issuedAt), asc(receivables.id))
      .all();
    const entities = this.withInstallments(
      db,
      filter.collectable ? this.collectableOf(db, rows) : rows,
    );
    return filter.onlyOpen ? entities.filter((receivable) => receivable.isOpen()) : entities;
  }

  public async findReceivableById(id: string): Promise<ReceivableEntity | null> {
    return this.load(this.ctx.db(), id);
  }

  public async findPayments(filter: PaymentFilter = {}): Promise<PaymentEntity[]> {
    const conditions: SQL[] = [];
    if (filter.customerId) conditions.push(eq(payments.customerId, filter.customerId));
    if (filter.visitId) conditions.push(eq(payments.visitId, filter.visitId));
    if (filter.from) conditions.push(gte(payments.paidAt, filter.from));
    if (filter.to) conditions.push(lte(payments.paidAt, filter.to));

    return this.ctx
      .db()
      .select({
        payment: payments,
        customerName: customers.tradeName,
        documentNumber: receivables.documentNumber,
      })
      .from(payments)
      .leftJoin(customers, eq(customers.id, payments.customerId))
      .leftJoin(receivables, eq(receivables.id, payments.receivableId))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(payments.paidAt))
      .limit(PAYMENTS_LIMIT)
      .all()
      .map((row) =>
        CollectionRowMapper.toPayment(row.payment, row.customerName, row.documentNumber),
      );
  }

  public async findPaymentById(id: string): Promise<PaymentEntity | null> {
    const row = this.ctx
      .db()
      .select({
        payment: payments,
        customerName: customers.tradeName,
        documentNumber: receivables.documentNumber,
      })
      .from(payments)
      .leftJoin(customers, eq(customers.id, payments.customerId))
      .leftJoin(receivables, eq(receivables.id, payments.receivableId))
      .where(eq(payments.id, id))
      .get();
    return row
      ? CollectionRowMapper.toPayment(row.payment, row.customerName, row.documentNumber)
      : null;
  }

  public async getCustomerBalance(
    customerId: string,
    asOf: Date = this.ctx.now(),
  ): Promise<CustomerBalance> {
    const settings = readCollectionsSettings(this.ctx.db());
    const all = await this.findReceivables({ customerId });
    const open = all.filter((receivable) => receivable.isOpen());
    const balanceCents = open.reduce((sum, receivable) => sum + toCents(receivable.balance), 0);
    const overdueCents = open.reduce(
      (sum, receivable) => sum + toCents(receivable.overdueAmount(asOf, settings.overdueGraceDays)),
      0,
    );
    return {
      balance: fromCents(balanceCents),
      overdue: fromCents(overdueCents),
      openReceivables: open.length,
      // The documents paid here count too: the accounting system may still list them.
      billingDifference: billingDifferenceOf(all),
    };
  }

  public async findReceiptPayments(receiptId: string): Promise<PaymentEntity[]> {
    const rows = this.ctx
      .db()
      .select({
        payment: payments,
        customerName: customers.tradeName,
        documentNumber: receivables.documentNumber,
      })
      .from(payments)
      .leftJoin(customers, eq(customers.id, payments.customerId))
      .leftJoin(receivables, eq(receivables.id, payments.receivableId))
      .where(or(eq(payments.receiptId, receiptId), eq(payments.id, receiptId)))
      .all()
      .map((row) =>
        CollectionRowMapper.toPayment(row.payment, row.customerName, row.documentNumber),
      )
      .filter((payment) => payment.receiptId === receiptId);
    // In the order the money was applied: the customer's debt only goes down.
    return rows.sort(
      (a, b) => (b.balances?.customerBefore ?? 0) - (a.balances?.customerBefore ?? 0),
    );
  }

  /**
   * Applies the money now and queues one PAYMENT CREATE. One document (`receivableId`), or the
   * customer's debt (`customerId`): split the oldest first, one payment per document,
   * all in one collection with one receipt (API ADR 0053). Returns the first payment.
   */
  public async registerPayment(
    input: RegisterPaymentInput,
    actor: ActorContext,
  ): Promise<PaymentEntity> {
    SqliteCollectionRepository.validate(input);
    const photoId = input.photoLocalUri ? this.ctx.newId() : null;
    const now = this.ctx.now();
    const nowIso = now.toISOString();
    const reference = clean(input.reference);
    const bankName = clean(input.bankName);
    const notes = clean(input.notes);
    const checkDate = input.method === 'CHECK' ? (input.checkDate ?? null) : null;

    return this.ctx.db().transaction((tx) => {
      const parts = this.partsOf(tx, input);
      const customerId = parts[0]!.receivable.customerId;
      const single = Boolean(input.receivableId);
      const ids = parts.map(() => this.ctx.newId());
      const receiptId = single ? ids[0]! : this.ctx.newId();

      // The customer's whole debt before (API ADR 0044), going down document by document.
      let customerCents = this.openReceivablesOf(tx, customerId).reduce(
        (sum, item) => sum + toCents(item.balance),
        0,
      );
      parts.forEach(({ receivable, amount }, index) => {
        const amountCents = toCents(amount);
        const balances = {
          receivableBefore: receivable.balance,
          receivableAfter: fromCents(toCents(receivable.balance) - amountCents),
          customerBefore: fromCents(customerCents),
          customerAfter: fromCents(Math.max(0, customerCents - amountCents)),
        };
        customerCents = Math.max(0, customerCents - amountCents);

        // Same rule as the server: oldest installment first.
        const { installments, allocations } = allocatePayment(receivable.installments, amount);
        for (const installment of installments) {
          tx.update(receivableInstallments)
            .set({ paidAmount: installment.paidAmount, status: installment.status })
            .where(eq(receivableInstallments.id, installment.id))
            .run();
        }
        const paidAmount = fromCents(toCents(receivable.paidAmount) + amountCents);
        const settled = amountCents === toCents(receivable.balance);
        tx.update(receivables)
          .set({
            paidAmount,
            status: settled ? 'PAID' : receivable.status,
            // The accounting system does not have it yet (API ADR 0068).
            ...(receivable.billing && {
              billingToRecord: fromCents(toCents(receivable.billing.toRecord) + amountCents),
            }),
            updatedAt: nowIso,
          })
          .where(eq(receivables.id, receivable.id))
          .run();

        tx.insert(payments)
          .values({
            id: ids[index]!,
            receiptId,
            receivableId: receivable.id,
            customerId,
            sellerId: actor.userId,
            visitId: input.visitId ?? null,
            amount,
            method: input.method,
            reference: reference ?? null,
            bankName: bankName ?? null,
            checkDate,
            photoLocalUri: input.photoLocalUri ?? null,
            notes: notes ?? null,
            paidAt: nowIso,
            allocations,
            balances,
            syncStatus: 'PENDING',
            createdAt: nowIso,
          })
          .run();
      });

      if (photoId && input.photoLocalUri) {
        registerPendingPhoto(tx, photoId, input.photoLocalUri, nowIso);
      }

      const common = {
        amount: input.amount,
        method: input.method,
        reference,
        bankName,
        checkDate: checkDate ?? undefined,
        notes,
        visitId: input.visitId,
        paidAt: toZonedIsoString(now),
      };
      // One document: the same operation as always. Several: the split this phone made.
      const payload: RegisterPaymentRequestDto = single
        ? { id: receiptId, receivableId: parts[0]!.receivable.id, ...common }
        : {
            id: receiptId,
            customerId,
            receiptId,
            parts: parts.map(({ receivable, amount }, index) => ({
              id: ids[index]!,
              receivableId: receivable.id,
              amount,
            })),
            ...common,
          };
      enqueueOperation(
        tx,
        {
          idempotencyKey: buildIdempotencyKey('PAYMENT', 'CREATE', receiptId, this.ctx.newId()),
          entityType: 'PAYMENT',
          entityId: receiptId,
          action: 'CREATE',
          payload: compactPayload(payload),
          clientTimestamp: toZonedIsoString(now),
          ...(photoId && { photoId, photoField: 'photoUrl' }),
        },
        nowIso,
      );

      const row = tx
        .select({
          payment: payments,
          customerName: customers.tradeName,
        })
        .from(payments)
        .leftJoin(customers, eq(customers.id, payments.customerId))
        .where(eq(payments.id, ids[0]!))
        .get();
      if (!row) throw new ReceivableNotFoundError();
      return CollectionRowMapper.toPayment(
        row.payment,
        row.customerName,
        parts[0]!.receivable.documentNumber,
      );
    });
  }

  /** Where the money goes: the document chosen, or the customer's documents, the oldest first. */
  private partsOf(db: DbExecutor, input: RegisterPaymentInput): CollectionPart[] {
    if (input.receivableId) {
      const receivable = this.load(db, input.receivableId);
      if (!receivable) throw new ReceivableNotFoundError();
      if (!receivable.isOpen()) throw new ReceivableNotOpenError();
      if (toCents(input.amount) > toCents(receivable.balance)) {
        throw new PaymentExceedsBalanceError(money(receivable.balance));
      }
      return [{ receivable, amount: input.amount }];
    }
    if (!input.customerId) throw new InvalidPaymentError('Elige el documento o el cliente');
    // Outside a visit, never on a document another seller is in charge of (API ADR 0065).
    const open = this.openReceivablesOf(db, input.customerId, !input.visitId);
    if (open.length === 0) throw new ReceivableNotOpenError();
    const debt = totalDebt(open);
    if (toCents(input.amount) > toCents(debt)) throw new PaymentExceedsBalanceError(money(debt));
    return splitCollection(open, input.amount);
  }

  public async getSettings(): Promise<CollectionsSettings> {
    return readCollectionsSettings(this.ctx.db());
  }

  /** Same data rules as the API, and the photo of a transfer (app ADR 0034). */
  private static validate(input: RegisterPaymentInput): void {
    if (!PAYMENT_METHODS.includes(input.method)) {
      throw new InvalidPaymentError('Forma de pago no válida');
    }
    if (!isValidAmount(input.amount)) {
      throw new InvalidPaymentError('El monto debe ser mayor a 0, con hasta 2 decimales');
    }
    if (METHODS_REQUIRING_REFERENCE.includes(input.method) && !clean(input.reference)) {
      throw new InvalidPaymentError('Ingresa el número de referencia, cheque o voucher', {
        field: 'reference',
      });
    }
    if (METHODS_REQUIRING_BANK.includes(input.method) && !clean(input.bankName)) {
      throw new InvalidPaymentError('Ingresa el banco', { field: 'bankName' });
    }
    if (METHODS_REQUIRING_PHOTO.includes(input.method) && !input.photoLocalUri) {
      throw new InvalidPaymentError('Falta la foto del comprobante', { field: 'photo' });
    }
  }

  /** The customer's open documents (sync driver: usable inside a transaction). */
  private openReceivablesOf(
    db: DbExecutor,
    customerId: string,
    collectable = false,
  ): ReceivableEntity[] {
    const rows = db
      .select(DEBT_COLUMNS)
      .from(receivables)
      .leftJoin(customers, eq(customers.id, receivables.customerId))
      .where(and(eq(receivables.customerId, customerId), eq(receivables.status, 'OPEN')))
      .all();
    return this.withInstallments(db, collectable ? this.collectableOf(db, rows) : rows).filter(
      (receivable) => receivable.isOpen(),
    );
  }

  private collectableOf(db: DbExecutor, rows: DebtRow[]): DebtRow[] {
    const reach = readCustomerReach(db);
    return rows.filter(({ receivable, zoneId, assignedSellerId }) =>
      canCollectFrom(reach, receivable, { zoneId, assignedSellerId }),
    );
  }

  private load(db: DbExecutor, id: string): ReceivableEntity | null {
    const row = db
      .select({ receivable: receivables, customerName: customers.tradeName })
      .from(receivables)
      .leftJoin(customers, eq(customers.id, receivables.customerId))
      .where(eq(receivables.id, id))
      .get();
    return row ? (this.withInstallments(db, [row])[0] ?? null) : null;
  }

  private withInstallments(
    db: DbExecutor,
    rows: { receivable: ReceivableRow; customerName: string | null }[],
  ): ReceivableEntity[] {
    if (rows.length === 0) return [];
    const installments = db
      .select()
      .from(receivableInstallments)
      .where(
        inArray(
          receivableInstallments.receivableId,
          rows.map((row) => row.receivable.id),
        ),
      )
      .all();
    return rows.map((row) =>
      CollectionRowMapper.toReceivable(
        row.receivable,
        installments.filter((installment) => installment.receivableId === row.receivable.id),
        row.customerName,
      ),
    );
  }
}

export const sqliteCollectionRepository = new SqliteCollectionRepository();
