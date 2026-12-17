import { eq } from 'drizzle-orm';
import { SqliteOutboxRepository } from '@/infrastructure/database/repositories/sqlite-outbox.repository';
import { SqlitePendingPhotoRepository } from '@/infrastructure/database/repositories/sqlite-pending-photo.repository';
import { SqliteOrderRepository } from '@/infrastructure/database/repositories/sqlite-order.repository';
import { SqliteVisitRepository } from '@/infrastructure/database/repositories/sqlite-visit.repository';
import { orders, visits } from '@/infrastructure/database/schema';
import type { AppDatabase } from '@/infrastructure/database/database.types';
import { createTestContext, createTestDatabase } from '../../helpers/test-database';
import { insertCustomer, insertProduct, SELLER } from '../../helpers/fixtures';

describe('SqliteOutboxRepository', () => {
  let db: AppDatabase;
  let outboxRepository: SqliteOutboxRepository;
  let visitRepository: SqliteVisitRepository;

  beforeEach(async () => {
    db = await createTestDatabase();
    const ctx = createTestContext(db);
    outboxRepository = new SqliteOutboxRepository(ctx);
    visitRepository = new SqliteVisitRepository(ctx);
    insertCustomer(db);
  });

  const visitSyncStatus = (id: string) =>
    db.select({ s: visits.syncStatus }).from(visits).where(eq(visits.id, id)).get()?.s;

  it('lists pending operations in the order they happened', async () => {
    const visit = await visitRepository.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: '2026-10-14T15:00:00Z' },
      SELLER,
    );
    await visitRepository.start(visit.id, {});

    const pending = await outboxRepository.listPending(10);
    expect(pending.map((op) => op.action)).toEqual(['SCHEDULE', 'START']);
    expect(await outboxRepository.countPending()).toBe(2);
    expect(await outboxRepository.listPending(1)).toHaveLength(1);
  });

  it('marks the entity SYNCED only when its last operation is accepted', async () => {
    const visit = await visitRepository.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: '2026-10-14T15:00:00Z' },
      SELLER,
    );
    await visitRepository.start(visit.id, {});
    const [schedule, start] = await outboxRepository.listPending(10);

    await outboxRepository.markAccepted(schedule.seq);
    expect(visitSyncStatus(visit.id)).toBe('PENDING');

    await outboxRepository.markAccepted(start.seq);
    expect(visitSyncStatus(visit.id)).toBe('SYNCED');
    expect(await outboxRepository.countPending()).toBe(0);
  });

  it('keeps rejected operations with the reason, out of the pending queue', async () => {
    const visit = await visitRepository.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: '2026-10-14T15:00:00Z' },
      SELLER,
    );
    const [operation] = await outboxRepository.listPending(10);

    await outboxRepository.markRejected(operation.seq, {
      code: 'CUSTOMER_NOT_FOUND',
      message: 'El cliente no existe',
    });

    expect(await outboxRepository.countPending()).toBe(0);
    const [rejected] = await outboxRepository.listRejected();
    expect(rejected.lastError).toEqual({
      code: 'CUSTOMER_NOT_FOUND',
      message: 'El cliente no existe',
    });
    expect(visitSyncStatus(visit.id)).toBe('REJECTED');

    await outboxRepository.discard(rejected.seq);
    expect(await outboxRepository.listRejected()).toHaveLength(0);
    expect(visitSyncStatus(visit.id)).toBe('SYNCED');
  });

  it('counts retry attempts and keeps the operation pending', async () => {
    await visitRepository.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: '2026-10-14T15:00:00Z' },
      SELLER,
    );
    const [operation] = await outboxRepository.listPending(10);

    await outboxRepository.markRetry(operation.seq, { code: 'BILLING_DOWN', message: 'x' });
    await outboxRepository.markRetry(operation.seq, null);

    const [retried] = await outboxRepository.listPending(10);
    expect(retried.attempts).toBe(2);
    expect(retried.lastError?.code).toBe('BILLING_DOWN');
  });

  it('stores price adjustments returned for an accepted order', async () => {
    insertProduct(db);
    const ctx = createTestContext(db);
    const order = await new SqliteOrderRepository(ctx).create(
      { customerId: 'customer-1', items: [{ productId: 'product-1', quantity: 2 }] },
      SELLER,
    );
    const [operation] = await outboxRepository.listPending(10);

    await outboxRepository.markAccepted(operation.seq, {
      orderId: order.id,
      orderNumber: 'ORD-000123',
      priceAdjustments: [{ productId: 'product-1', expectedUnitPrice: 7.8, unitPrice: 8.1 }],
    });

    const row = db.select().from(orders).where(eq(orders.id, order.id)).get();
    expect(row?.priceAdjustments).toEqual([
      { productId: 'product-1', expectedUnitPrice: 7.8, unitPrice: 8.1 },
    ]);
    expect(row?.syncStatus).toBe('SYNCED');
  });
});

describe('a queued reschedule (API ADR 0059)', () => {
  const setup = async () => {
    const db = await createTestDatabase();
    const ctx = createTestContext(db);
    const visitRepository = new SqliteVisitRepository(ctx);
    const outboxRepository = new SqliteOutboxRepository(ctx);
    insertCustomer(db);
    const visit = await visitRepository.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: '2026-10-14T15:00:00Z' },
      SELLER,
    );
    const [schedule] = await outboxRepository.listPending(10);
    await outboxRepository.markAccepted(schedule.seq);
    const next = await visitRepository.reschedule(visit.id, {
      scheduledAt: '2026-10-16T15:00:00Z',
    });
    const [operation] = await outboxRepository.listPending(10);
    return { visitRepository, outboxRepository, visit, next, operation };
  };

  it('marks both visits as sent once accepted, or refused', async () => {
    const { visitRepository, outboxRepository, visit, next, operation } = await setup();
    const statuses = async () =>
      Promise.all(
        [visit.id, next.id].map(async (id) => (await visitRepository.findById(id))?.syncStatus),
      );
    expect(await statuses()).toEqual(['PENDING', 'PENDING']);

    await outboxRepository.markRejected(operation.seq, { code: 'X', message: 'No' });
    expect(await statuses()).toEqual(['REJECTED', 'REJECTED']);
    await outboxRepository.requeue(operation.seq);
    expect(await statuses()).toEqual(['PENDING', 'PENDING']);
    await outboxRepository.markAccepted(operation.seq);
    expect(await statuses()).toEqual(['SYNCED', 'SYNCED']);
  });

  it('puts the visit back on its day when discarded, with everything that came after', async () => {
    const { visitRepository, outboxRepository, visit, next, operation } = await setup();
    const last = await visitRepository.reschedule(next.id, { scheduledAt: '2026-10-20T15:00:00Z' });
    await outboxRepository.markRejected(operation.seq, { code: 'X', message: 'No' });

    await outboxRepository.discard(operation.seq);

    expect(await visitRepository.findById(visit.id)).toMatchObject({
      status: 'SCHEDULED',
      replacedBy: null,
      syncStatus: 'SYNCED',
    });
    expect(await visitRepository.findById(next.id)).toBeNull();
    expect(await visitRepository.findById(last.id)).toBeNull();
    expect(await outboxRepository.countPending()).toBe(0);
  });
});

describe('a queued visit that replaces another (API ADR 0060)', () => {
  it('leaves the replaced one pending again when discarded', async () => {
    const db = await createTestDatabase();
    const ctx = createTestContext(db);
    const visitRepository = new SqliteVisitRepository(ctx);
    const outboxRepository = new SqliteOutboxRepository(ctx);
    insertCustomer(db);
    const schedule = (scheduledAt: string) =>
      visitRepository.schedule({ type: 'ORDER', customerId: 'customer-1', scheduledAt }, SELLER);
    const first = await schedule('2099-10-16T15:00:00Z');
    await schedule('2099-10-17T15:00:00Z');
    expect((await visitRepository.findById(first.id))?.status).toBe('RESCHEDULED');
    const [, second] = await outboxRepository.listPending(10);
    await outboxRepository.markRejected(second.seq, { code: 'X', message: 'No' });

    await outboxRepository.discard(second.seq);

    expect(await visitRepository.findById(first.id)).toMatchObject({
      status: 'SCHEDULED',
      replacedBy: null,
    });
  });
});

describe('SqlitePendingPhotoRepository', () => {
  it('lists photos until they are uploaded and returns their server URL', async () => {
    const db = await createTestDatabase();
    const ctx = createTestContext(db);
    const visitRepository = new SqliteVisitRepository(ctx);
    const photos = new SqlitePendingPhotoRepository(ctx);
    insertCustomer(db);
    const visit = await visitRepository.schedule(
      { type: 'ORDER', customerId: 'customer-1', scheduledAt: '2026-10-14T15:00:00Z' },
      SELLER,
    );
    await visitRepository.start(visit.id, {});
    await visitRepository.complete(visit.id, {
      outcome: 'NO_ORDER',
      notes: 'Tiene mercadería',
      failureReason: 'HAS_STOCK',
      photoLocalUri: 'file:///p.jpg',
    });

    const [photo] = await photos.listToUpload();
    expect(await photos.findRemoteUrl(photo.id)).toBeNull();

    await photos.markFailed(photo.id, 'timeout');
    expect((await photos.listToUpload())[0].attempts).toBe(1);

    await photos.markUploaded(photo.id, '/api/v1/files/photos/p.jpg');
    expect(await photos.listToUpload()).toHaveLength(0);
    expect(await photos.findRemoteUrl(photo.id)).toBe('/api/v1/files/photos/p.jpg');
  });
});
