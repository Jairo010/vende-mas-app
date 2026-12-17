import { eq } from 'drizzle-orm';
import { SqliteCollectionRepository } from '@/infrastructure/database/repositories/sqlite-collection.repository';
import { SqliteOutboxRepository } from '@/infrastructure/database/repositories/sqlite-outbox.repository';
import {
  outbox,
  payments,
  receivableInstallments,
  receivables,
} from '@/infrastructure/database/schema';
import type { AppDatabase } from '@/infrastructure/database/database.types';
import { PaymentExceedsBalanceError } from '@/core/errors/collection.errors';
import { writeCustomerReach } from '@/infrastructure/database/customer-reach.store';
import { createTestContext, createTestDatabase } from '../../helpers/test-database';
import { insertCustomer, SELLER } from '../../helpers/fixtures';

/** An invoice of one installment, due `dueDate`. */
function insertInvoice(db: AppDatabase, id: string, total: number, dueDate: string) {
  db.insert(receivables)
    .values({
      id,
      customerId: 'customer-1',
      sellerId: SELLER.userId,
      source: 'BILLING',
      documentNumber: `001-${id}`,
      planType: 'SINGLE',
      issuedAt: '2026-09-01T17:00:00.000Z',
      total,
      status: 'OPEN',
      syncStatus: 'SYNCED',
      updatedAt: '2026-09-01T17:00:00.000Z',
    })
    .run();
  db.insert(receivableInstallments)
    .values({
      id: `${id}-1`,
      receivableId: id,
      number: 1,
      dueDate,
      amount: total,
      status: 'PENDING',
    })
    .run();
}

describe('SqliteCollectionRepository: one collection across documents (API ADR 0053)', () => {
  let db: AppDatabase;
  let repository: SqliteCollectionRepository;
  let ctx: ReturnType<typeof createTestContext>;

  beforeEach(async () => {
    db = await createTestDatabase();
    ctx = createTestContext(db);
    repository = new SqliteCollectionRepository(ctx);
    insertCustomer(db);
    insertInvoice(db, 'big', 200, '2026-10-30T17:00:00.000Z');
    insertInvoice(db, 'small', 40, '2026-10-01T17:00:00.000Z');
  });

  const balanceOf = (id: string) => {
    const row = db.select().from(receivables).where(eq(receivables.id, id)).get()!;
    return { paid: row.paidAmount, status: row.status };
  };

  describe('with every customer of the company on the phone (API ADR 0065)', () => {
    beforeEach(() => {
      writeCustomerReach(db, {
        everyone: false,
        byZone: false,
        userIds: [SELLER.userId],
        zoneIds: [],
        otherZoneIds: [],
      });
      // `small` is the oldest, but another seller is in charge of it.
      db.update(receivables)
        .set({ sellerId: 'other-seller' })
        .where(eq(receivables.id, 'small'))
        .run();
    });

    it('shows the whole debt and offers only what the seller may collect', async () => {
      expect((await repository.getCustomerBalance('customer-1')).balance).toBe(240);
      const collectable = await repository.findReceivables({
        customerId: 'customer-1',
        onlyOpen: true,
        collectable: true,
      });
      expect(collectable.map((receivable) => receivable.id)).toEqual(['big']);
    });

    it('never puts money on a document of another seller, except during a visit', async () => {
      const collect = (amount: number, visitId?: string) =>
        repository.registerPayment(
          { customerId: 'customer-1', amount, method: 'CASH', visitId },
          SELLER,
        );

      await collect(60);
      expect(balanceOf('small').paid).toBe(0);
      expect(balanceOf('big').paid).toBe(60);
      await expect(collect(150)).rejects.toThrow(PaymentExceedsBalanceError);

      await collect(40, 'visit-1');
      expect(balanceOf('small')).toEqual({ paid: 40, status: 'PAID' });
    });
  });

  it('settles the invoice due first and leaves the rest on the next, in one queued operation', async () => {
    const first = await repository.registerPayment(
      { customerId: 'customer-1', amount: 60, method: 'CASH' },
      SELLER,
    );

    expect(balanceOf('small')).toEqual({ paid: 40, status: 'PAID' });
    expect(balanceOf('big')).toEqual({ paid: 20, status: 'OPEN' });

    const parts = await repository.findReceiptPayments(first.receiptId);
    expect(parts.map((part) => [part.receivableId, part.amount])).toEqual([
      ['small', 40],
      ['big', 20],
    ]);
    expect(parts.map((part) => part.balances)).toEqual([
      { receivableBefore: 40, receivableAfter: 0, customerBefore: 240, customerAfter: 200 },
      { receivableBefore: 200, receivableAfter: 180, customerBefore: 200, customerAfter: 180 },
    ]);

    const operations = db.select().from(outbox).all();
    expect(operations).toHaveLength(1);
    expect(operations[0]).toMatchObject({
      entityType: 'PAYMENT',
      action: 'CREATE',
      entityId: first.receiptId,
    });
    expect(operations[0]!.payload).toMatchObject({
      id: first.receiptId,
      customerId: 'customer-1',
      receiptId: first.receiptId,
      amount: 60,
      parts: parts.map((part) => ({
        id: part.id,
        receivableId: part.receivableId,
        amount: part.amount,
      })),
    });
  });

  it('keeps the old operation for one document chosen', async () => {
    const payment = await repository.registerPayment(
      { receivableId: 'big', amount: 30, method: 'CASH' },
      SELLER,
    );

    expect(payment.receiptId).toBe(payment.id);
    const [operation] = db.select().from(outbox).all();
    expect(operation!.entityId).toBe(payment.id);
    expect(operation!.payload).toMatchObject({ id: payment.id, receivableId: 'big', amount: 30 });
    expect(operation!.payload).not.toHaveProperty('parts');
  });

  it('needs the photo of a transfer, kept in the payment of each invoice (app ADR 0034)', async () => {
    const transfer = {
      customerId: 'customer-1',
      amount: 60,
      method: 'TRANSFER' as const,
    };
    await expect(repository.registerPayment(transfer, SELLER)).rejects.toThrow(
      'Falta la foto del comprobante',
    );
    expect(db.select().from(payments).all()).toHaveLength(0);

    await repository.registerPayment({ ...transfer, photoLocalUri: 'file:///r.png' }, SELLER);
    expect(
      db
        .select()
        .from(payments)
        .all()
        .map((row) => row.photoLocalUri),
    ).toEqual(['file:///r.png', 'file:///r.png']);
    expect(db.select().from(outbox).all()[0]).toMatchObject({ photoField: 'photoUrl' });
  });

  it('never takes more than the whole debt', async () => {
    await expect(
      repository.registerPayment(
        { customerId: 'customer-1', amount: 240.01, method: 'CASH' },
        SELLER,
      ),
    ).rejects.toBeInstanceOf(PaymentExceedsBalanceError);
    expect(db.select().from(payments).all()).toHaveLength(0);
  });

  it('marks every payment synced, and gives all the money back when discarded', async () => {
    const outboxRepository = new SqliteOutboxRepository(ctx);
    const first = await repository.registerPayment(
      { customerId: 'customer-1', amount: 60, method: 'CASH' },
      SELLER,
    );
    const [operation] = db.select().from(outbox).all();

    await outboxRepository.discard(operation!.seq);

    expect(db.select().from(payments).all()).toHaveLength(0);
    expect(balanceOf('small')).toEqual({ paid: 0, status: 'OPEN' });
    expect(balanceOf('big')).toEqual({ paid: 0, status: 'OPEN' });

    const again = await repository.registerPayment(
      { customerId: 'customer-1', amount: 60, method: 'CASH' },
      SELLER,
    );
    const [queued] = db.select().from(outbox).all();
    await outboxRepository.markAccepted(queued!.seq);
    const synced = await repository.findReceiptPayments(again.receiptId);
    expect(synced.map((part) => part.syncStatus)).toEqual(['SYNCED', 'SYNCED']);
    expect(first.receiptId).not.toBe(again.receiptId);
  });
});
