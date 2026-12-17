import { eq } from 'drizzle-orm';
import type { AppDatabase } from '@/infrastructure/database/database.types';
import { SqliteCollectionRepository } from '@/infrastructure/database/repositories/sqlite-collection.repository';
import { SqliteOutboxRepository } from '@/infrastructure/database/repositories/sqlite-outbox.repository';
import { receivableInstallments, receivables } from '@/infrastructure/database/schema';
import { insertCustomer, SELLER } from '../../helpers/fixtures';
import { createTestContext, createTestDatabase } from '../../helpers/test-database';

describe('difference with the accounting system (API ADR 0068)', () => {
  let db: AppDatabase;
  let repository: SqliteCollectionRepository;
  let outbox: SqliteOutboxRepository;

  const insertInvoice = (id: string, billing: { balance: number; toRecord: number } | null) => {
    db.insert(receivables)
      .values({
        id,
        customerId: 'customer-1',
        sellerId: SELLER.userId,
        source: 'BILLING',
        documentNumber: `001-${id}`,
        planType: 'SINGLE',
        issuedAt: '2026-09-01T17:00:00.000Z',
        total: 100,
        billingBalance: billing?.balance ?? null,
        billingToRecord: billing?.toRecord ?? 0,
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
        dueDate: '2026-10-01T17:00:00.000Z',
        amount: 100,
        status: 'PENDING',
      })
      .run();
  };
  const difference = async () =>
    (await repository.getCustomerBalance('customer-1')).billingDifference;

  beforeEach(async () => {
    db = await createTestDatabase();
    const ctx = createTestContext(db);
    repository = new SqliteCollectionRepository(ctx);
    outbox = new SqliteOutboxRepository(ctx);
    insertCustomer(db);
  });

  it('says nothing when both agree or the document is not there yet', async () => {
    insertInvoice('a', { balance: 100, toRecord: 0 });
    insertInvoice('b', null);
    expect(await difference()).toBeNull();
  });

  it('counts what was just collected without connection, even if it paid the invoice', async () => {
    insertInvoice('a', { balance: 100, toRecord: 0 });
    await repository.registerPayment({ receivableId: 'a', amount: 100, method: 'CASH' }, SELLER);
    expect(await difference()).toEqual({ toRecord: 100, mismatches: [] });

    // The server refused it and the seller discarded it: both agree again.
    const [operation] = await outbox.listPending(10);
    await outbox.markRejected(operation!.seq, { code: 'X', message: 'No' });
    await outbox.discard(operation!.seq);
    expect(await difference()).toBeNull();
  });

  it('names the document off by something else, and still lets collect', async () => {
    insertInvoice('a', { balance: 120, toRecord: 5 });
    const mismatches = [{ receivableId: 'a', documentNumber: '001-a', amount: 15 }];
    expect(await difference()).toEqual({ toRecord: 5, mismatches });

    await repository.registerPayment({ receivableId: 'a', amount: 40, method: 'CASH' }, SELLER);
    expect(await difference()).toEqual({ toRecord: 45, mismatches });
    const row = db.select().from(receivables).where(eq(receivables.id, 'a')).get()!;
    expect(row.paidAmount).toBe(40);
  });
});
