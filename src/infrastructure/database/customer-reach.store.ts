import { eq } from 'drizzle-orm';
import type { CustomerReach } from '@/core/value-objects/customer-reach';
import type { DbExecutor } from './outbox-writer';
import { syncMeta } from './schema';

const META_CUSTOMER_REACH = 'customer_reach';

/** What the last pull said; null until one says it. */
export function readCustomerReach(db: DbExecutor): CustomerReach | null {
  const row = db.select().from(syncMeta).where(eq(syncMeta.key, META_CUSTOMER_REACH)).get();
  if (!row) return null;
  try {
    return JSON.parse(row.value) as CustomerReach;
  } catch {
    return null;
  }
}

export function writeCustomerReach(db: DbExecutor, reach: CustomerReach): void {
  const value = JSON.stringify(reach);
  db.insert(syncMeta)
    .values({ key: META_CUSTOMER_REACH, value })
    .onConflictDoUpdate({ target: syncMeta.key, set: { value } })
    .run();
}
