import { SqliteOrderRepository } from '@/infrastructure/database/repositories/sqlite-order.repository';
import { eq } from 'drizzle-orm';
import { outbox, receivableInstallments, receivables } from '@/infrastructure/database/schema';
import type { AppDatabase } from '@/infrastructure/database/database.types';
import {
  OrderCustomerNotActiveError,
  OrderCustomerOverdueError,
  OrderEmptyError,
  OrderNotEditableError,
  OrderProductUnavailableError,
} from '@/core/errors/order.errors';
import { SqliteVisitRepository } from '@/infrastructure/database/repositories/sqlite-visit.repository';
import { createTestContext, createTestDatabase } from '../../helpers/test-database';
import { insertCustomer, insertProduct, SELLER } from '../../helpers/fixtures';

describe('SqliteOrderRepository', () => {
  let db: AppDatabase;
  let repository: SqliteOrderRepository;
  let ctx: ReturnType<typeof createTestContext>;

  beforeEach(async () => {
    db = await createTestDatabase();
    ctx = createTestContext(db);
    repository = new SqliteOrderRepository(ctx);
    insertCustomer(db);
    insertProduct(db);
    insertProduct(db, {
      id: 'product-2',
      code: 'FIL-010',
      name: 'Filtro de aceite',
      basePrice: 3.25,
    });
  });

  it('creates an offline order with estimated totals (IVA 15%) and no official number', async () => {
    const order = await repository.create(
      {
        customerId: 'customer-1',
        visitId: 'visit-1',
        items: [
          { productId: 'product-1', quantity: 12 },
          { productId: 'product-2', quantity: 3 },
        ],
      },
      SELLER,
    );

    expect(order.orderNumber).toBeNull();
    expect(order.isPendingSync()).toBe(true);
    expect(order.customerName).toBe('Lubricadora El Pana');
    expect(order.subtotal).toBe(103.35); // 12 × 7.80 + 3 × 3.25
    expect(order.taxTotal).toBe(15.5); // 14.04 + 1.46
    expect(order.total).toBe(118.85);
    expect(order.items).toHaveLength(2);

    const [operation] = db.select().from(outbox).all();
    expect(operation).toMatchObject({
      idempotencyKey: `order-create-${order.id}`,
      entityType: 'ORDER',
      action: 'CREATE',
    });
    // The server recalculates prices; the app sends what it displayed
    expect(operation.payload).toEqual({
      id: order.id,
      customerId: 'customer-1',
      visitId: 'visit-1',
      items: [
        { productId: 'product-1', quantity: 12, expectedUnitPrice: 7.8 },
        { productId: 'product-2', quantity: 3, expectedUnitPrice: 3.25 },
      ],
      // Explicit dates so the server builds exactly the same installments.
      estimatedDeliveryDate: '2026-10-21T09:30:00-05:00',
      // Collected the week after the delivery; without a route, a week later (API ADR 0046).
      paymentPlan: { type: 'SINGLE', firstDueDate: '2026-10-28T12:00:00-05:00' },
    });

    const [listed] = await repository.findAll({ visitId: 'visit-1' });
    expect(listed.items.map((item) => item.productCode)).toEqual(['LUB-001', 'FIL-010']);
  });

  it('corrects a sale during its visit and queues ORDER UPDATE after the CREATE (API ADR 0048)', async () => {
    const visits = new SqliteVisitRepository(ctx);
    const visit = await visits.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: ctx.now().toISOString() },
      SELLER,
    );
    await visits.start(visit.id, {});
    const order = await repository.create(
      {
        customerId: 'customer-1',
        visitId: visit.id,
        items: [{ productId: 'product-1', quantity: 1 }],
      },
      SELLER,
    );

    const edited = await repository.update(
      order.id,
      {
        items: [{ productId: 'product-2', quantity: 4 }],
        estimatedDeliveryDate: ctx.now().toISOString(),
        paymentPlan: { type: 'WEEKLY', installments: 2 },
      },
      SELLER,
    );

    expect(edited.items.map((item) => [item.productId, item.quantity])).toEqual([['product-2', 4]]);
    expect(edited.total).toBe(14.95); // 4 × 3.25 = 13.00 + IVA 1.95
    const installments = db
      .select()
      .from(receivableInstallments)
      .where(eq(receivableInstallments.receivableId, order.id))
      .all();
    expect(installments.map((item) => item.amount)).toEqual([7.47, 7.48]);
    const operations = db.select().from(outbox).orderBy(outbox.seq).all();
    expect(operations.map((row) => `${row.entityType} ${row.action}`).slice(-2)).toEqual([
      'ORDER CREATE',
      'ORDER UPDATE',
    ]);
    expect(operations.at(-1)?.payload).toMatchObject({
      items: [{ productId: 'product-2', quantity: 4 }],
      paymentPlan: { type: 'WEEKLY', installments: 2 },
    });

    await visits.complete(visit.id, { outcome: 'ORDER_TAKEN', notes: 'Pidió filtros' });
    await expect(
      repository.update(order.id, { items: [{ productId: 'product-1', quantity: 1 }] }, SELLER),
    ).rejects.toBeInstanceOf(OrderNotEditableError);
  });

  it('only takes orders for ACTIVE customers', async () => {
    insertCustomer(db, { id: 'prospect-1', status: 'PROSPECT' });
    await expect(
      repository.create(
        { customerId: 'prospect-1', items: [{ productId: 'product-1', quantity: 1 }] },
        SELLER,
      ),
    ).rejects.toBeInstanceOf(OrderCustomerNotActiveError);
  });

  describe('customer with an overdue balance (API ADR 0070)', () => {
    const sale = { customerId: 'customer-1', items: [{ productId: 'product-1', quantity: 1 }] };
    const insertOverdueInvoice = () => {
      db.insert(receivables)
        .values({
          id: 'invoice-1',
          customerId: 'customer-1',
          sellerId: SELLER.userId,
          source: 'BILLING',
          documentNumber: '001-900',
          planType: 'SINGLE',
          issuedAt: '2026-09-01T17:00:00.000Z',
          total: 80,
          status: 'OPEN',
          syncStatus: 'SYNCED',
          updatedAt: '2026-09-01T17:00:00.000Z',
        })
        .run();
      db.insert(receivableInstallments)
        .values({
          id: 'invoice-1-1',
          receivableId: 'invoice-1',
          number: 1,
          dueDate: '2026-10-01T17:00:00.000Z',
          amount: 80,
          status: 'PENDING',
        })
        .run();
    };
    const queuedPayload = () => db.select().from(outbox).get()?.payload;

    it('stops the sale until the seller accepts it, and tells the server', async () => {
      insertOverdueInvoice();

      await expect(repository.create(sale, SELLER)).rejects.toBeInstanceOf(
        OrderCustomerOverdueError,
      );
      expect(queuedPayload()).toBeUndefined();

      await repository.create({ ...sale, acceptOverdueBalance: true }, SELLER);
      expect(queuedPayload()).toMatchObject({ acceptOverdueBalance: true });
    });

    it('sends nothing about it when the customer is up to date', async () => {
      await repository.create({ ...sale, acceptOverdueBalance: true }, SELLER);
      expect(queuedPayload()).not.toHaveProperty('acceptOverdueBalance');
    });
  });

  it('rejects empty orders and unavailable products without queueing', async () => {
    insertProduct(db, { id: 'product-off', code: 'OFF', isActive: false });

    await expect(
      repository.create({ customerId: 'customer-1', items: [] }, SELLER),
    ).rejects.toBeInstanceOf(OrderEmptyError);
    await expect(
      repository.create(
        { customerId: 'customer-1', items: [{ productId: 'product-off', quantity: 1 }] },
        SELLER,
      ),
    ).rejects.toBeInstanceOf(OrderProductUnavailableError);
    expect(db.select().from(outbox).all()).toHaveLength(0);
  });
});
