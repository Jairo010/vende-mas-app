import { eq, inArray, ne } from 'drizzle-orm';
import type { ISyncLocalStorePort, SyncChangeSet } from '@/core/ports/sync.ports';
import type { VisitEntity } from '@/core/entities/visit.entity';
import { CatalogRowMapper } from '../mappers/catalog-row.mapper';
import { CollectionRowMapper } from '../mappers/collection-row.mapper';
import { writeCollectionsSettings } from '../collections-settings.store';
import { writeCustomerReach } from '../customer-reach.store';
import { CustomerRowMapper } from '../mappers/customer-row.mapper';
import { OrderRowMapper } from '../mappers/order-row.mapper';
import { VisitRowMapper } from '../mappers/visit-row.mapper';
import { findEntityIdsWithPendingChanges, type DbExecutor } from '../outbox-writer';
import {
  categories,
  customerProducts,
  customers,
  orderItems,
  orders,
  outbox,
  payments,
  pendingPhotos,
  productFitments,
  products,
  promotions,
  receivableInstallments,
  receivables,
  routeDays,
  syncMeta,
  visitReschedules,
  visits,
  zones,
} from '../schema';
import { defaultRepositoryContext, type RepositoryContext } from './repository.context';

const META_CURSOR = 'pull_cursor';
const META_LAST_SYNCED_AT = 'last_synced_at';

/** Placeholder timestamp: any real customer row from the server overwrites it. */
const UNKNOWN_TIMESTAMP = '1970-01-01T00:00:00.000Z';

/** Drops the primary key from an upsert's SET clause. */
function withoutId<T extends { id: string }>(row: T): Omit<T, 'id'> {
  const { id: _id, ...rest } = row;
  return rest;
}

/**
 * Writes server state into the device database. Rows with operations still waiting in
 * the outbox are not overwritten: the seller's offline changes win until they are pushed
 * (check-in/out data always wins; the server then returns the merged row).
 */
export class SqliteSyncStoreRepository implements ISyncLocalStorePort {
  constructor(private readonly ctx: RepositoryContext = defaultRepositoryContext) {}

  public async applyPull(changes: SyncChangeSet): Promise<void> {
    this.ctx.db().transaction((tx) => {
      const pending = findEntityIdsWithPendingChanges(tx);

      for (const customer of changes.customers) {
        if (pending.has(customer.id)) continue;
        const row = CustomerRowMapper.toServerColumns(customer);
        tx.insert(customers)
          .values(row)
          .onConflictDoUpdate({ target: customers.id, set: withoutId(row) })
          .run();
      }

      const deletable = changes.deletedCustomerIds.filter((id) => !pending.has(id));
      if (deletable.length > 0) {
        tx.delete(customers).where(inArray(customers.id, deletable)).run();
      }

      for (const visit of changes.visits) {
        this.ensureCustomerSummary(tx, visit);
        if (pending.has(visit.id)) continue;
        const row = VisitRowMapper.toServerColumns(visit);
        tx.insert(visits)
          .values(row)
          .onConflictDoUpdate({ target: visits.id, set: withoutId(row) })
          .run();
      }

      for (const order of changes.orders) {
        if (pending.has(order.id)) continue;
        const row = OrderRowMapper.toServerColumns(order);
        tx.insert(orders)
          .values(row)
          .onConflictDoUpdate({ target: orders.id, set: withoutId(row) })
          .run();
        tx.delete(orderItems).where(eq(orderItems.orderId, order.id)).run();
        const items = OrderRowMapper.toItemRows(order);
        if (items.length > 0) tx.insert(orderItems).values(items).run();
      }

      for (const product of changes.products) {
        const row = CatalogRowMapper.fromProduct(product);
        tx.insert(products)
          .values(row)
          .onConflictDoUpdate({ target: products.id, set: withoutId(row) })
          .run();
        // The vehicles it fits always come whole with the product.
        tx.delete(productFitments).where(eq(productFitments.productId, product.id)).run();
        const fitments = CatalogRowMapper.toFitmentRows(product);
        if (fitments.length > 0) tx.insert(productFitments).values(fitments).run();
      }

      for (const category of changes.categories) {
        tx.insert(categories)
          .values(category)
          .onConflictDoUpdate({ target: categories.id, set: withoutId(category) })
          .run();
      }

      // Promotions always come as the full active list: replace the local one.
      tx.delete(promotions).run();
      if (changes.promotions.length > 0) tx.insert(promotions).values(changes.promotions).run();

      for (const row of changes.customerProducts) {
        tx.insert(customerProducts)
          .values(row)
          .onConflictDoUpdate({ target: customerProducts.id, set: withoutId(row) })
          .run();
      }
      if (changes.removedCustomerProductIds.length > 0) {
        tx.delete(customerProducts)
          .where(inArray(customerProducts.id, changes.removedCustomerProductIds))
          .run();
      }

      // Zones too (older servers send none: the local list is kept).
      if (changes.zones) {
        tx.delete(zones).run();
        if (changes.zones.length > 0) tx.insert(zones).values(changes.zones).run();
      }
      if (changes.routeDays) {
        tx.delete(routeDays).run();
        if (changes.routeDays.length > 0) tx.insert(routeDays).values(changes.routeDays).run();
      }

      // A receivable with payments not yet accepted keeps its local balance: the server's
      // copy does not include them yet (the seller must not collect twice).
      const withUnsentPayments = new Set(
        tx
          .select({ receivableId: payments.receivableId })
          .from(payments)
          .where(ne(payments.syncStatus, 'SYNCED'))
          .all()
          .map((row) => row.receivableId),
      );
      for (const receivable of changes.receivables) {
        if (pending.has(receivable.id) || withUnsentPayments.has(receivable.id)) continue;
        const row = CollectionRowMapper.toReceivableColumns(receivable);
        tx.insert(receivables)
          .values({ ...row, syncStatus: 'SYNCED' })
          .onConflictDoUpdate({
            target: receivables.id,
            set: { ...withoutId(row), syncStatus: 'SYNCED' },
          })
          .run();
        tx.delete(receivableInstallments)
          .where(eq(receivableInstallments.receivableId, receivable.id))
          .run();
        const installments = CollectionRowMapper.toInstallmentRows(receivable);
        if (installments.length > 0) tx.insert(receivableInstallments).values(installments).run();
      }

      for (const payment of changes.payments) {
        if (pending.has(payment.id) || pending.has(payment.receiptId)) continue;
        const row = CollectionRowMapper.toPaymentColumns(payment, payment.paidAt);
        tx.insert(payments)
          .values({ ...row, syncStatus: 'SYNCED' })
          .onConflictDoUpdate({
            target: payments.id,
            set: { ...withoutId(row), syncStatus: 'SYNCED' },
          })
          .run();
      }

      if (changes.settings) writeCollectionsSettings(tx, changes.settings);
      if (changes.customerReach) writeCustomerReach(tx, changes.customerReach);
    });
  }

  public async getCursor(): Promise<string | null> {
    return this.getMeta(META_CURSOR);
  }

  public async setCursor(cursor: string | null): Promise<void> {
    this.setMeta(META_CURSOR, cursor);
  }

  public async getLastSyncedAt(): Promise<string | null> {
    return this.getMeta(META_LAST_SYNCED_AT);
  }

  public async setLastSyncedAt(at: string): Promise<void> {
    this.setMeta(META_LAST_SYNCED_AT, at);
  }

  public async clearAll(): Promise<void> {
    this.ctx.db().transaction((tx) => {
      for (const table of [
        payments,
        receivableInstallments,
        receivables,
        orderItems,
        orders,
        visits,
        visitReschedules,
        customers,
        products,
        productFitments,
        categories,
        promotions,
        zones,
        routeDays,
        customerProducts,
        outbox,
        pendingPhotos,
        syncMeta,
      ]) {
        tx.delete(table).run();
      }
    });
  }

  /**
   * A supervisor may schedule a visit to a customer outside the seller's working set:
   * keep the summary that comes with the visit so the agenda can show it. It is not listed among
   * the customers (inactive) until the customer itself arrives: one deleted on the server only
   * comes back inside its cancelled visits.
   */
  private ensureCustomerSummary(tx: DbExecutor, visit: VisitEntity): void {
    const summary = visit.customer;
    if (!summary) return;
    tx.insert(customers)
      .values({
        id: summary.id,
        status: summary.status,
        tradeName: summary.tradeName,
        contactName: summary.contactName,
        phone: summary.phone,
        address: summary.address,
        latitude: summary.latitude,
        longitude: summary.longitude,
        storePhotoUrl: summary.storePhotoUrl,
        isActive: false,
        createdAt: UNKNOWN_TIMESTAMP,
        updatedAt: UNKNOWN_TIMESTAMP,
      })
      .onConflictDoNothing()
      .run();
  }

  private getMeta(key: string): string | null {
    const row = this.ctx.db().select().from(syncMeta).where(eq(syncMeta.key, key)).get();
    return row?.value ?? null;
  }

  private setMeta(key: string, value: string | null): void {
    const db = this.ctx.db();
    if (value === null) {
      db.delete(syncMeta).where(eq(syncMeta.key, key)).run();
      return;
    }
    db.insert(syncMeta)
      .values({ key, value })
      .onConflictDoUpdate({ target: syncMeta.key, set: { value } })
      .run();
  }
}

export const sqliteSyncStoreRepository = new SqliteSyncStoreRepository();
