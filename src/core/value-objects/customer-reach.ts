/**
 * Whose customers the user takes care of, as the last sync said (API ADR 0065). Every customer of
 * the company is on the phone; these are the API's rules for which ones the user may edit and
 * collect from, so a change the server would refuse is never offered.
 */
export interface CustomerReach {
  /** An admin: no limits. */
  everyone: boolean;
  /** Customers belong to the sellers of their zone (API ADR 0032). */
  byZone: boolean;
  /** The user and, for a supervisor, their team. */
  userIds: string[];
  /** Zones on the route of one of them. */
  zoneIds: string[];
  /** Zones only on the route of other sellers. */
  otherZoneIds: string[];
}

interface ReachableCustomer {
  zoneId: string | null;
  assignedSellerId: string | null;
  createdById: string | null;
}

/**
 * Edit its data or location. Null reach (a server from before it, which only sends the user's
 * customers): allowed, and the server has the last word.
 */
export function canManageCustomer(
  reach: CustomerReach | null,
  customer: ReachableCustomer,
): boolean {
  if (!reach || reach.everyone) return true;
  if (reach.byZone && customer.zoneId) return !reach.otherZoneIds.includes(customer.zoneId);
  const ownerId = customer.assignedSellerId ?? customer.createdById;
  return ownerId === null || reach.userIds.includes(ownerId);
}

/** Collect a debt outside a visit: during their own visit anyone collects (API ADR 0020). */
export function canCollectFrom(
  reach: CustomerReach | null,
  debt: { sellerId: string | null },
  customer: Pick<ReachableCustomer, 'zoneId' | 'assignedSellerId'>,
): boolean {
  if (!reach || reach.everyone) return true;
  if (reach.byZone && customer.zoneId && reach.zoneIds.includes(customer.zoneId)) return true;
  const responsibleId = debt.sellerId ?? customer.assignedSellerId;
  return responsibleId !== null && reach.userIds.includes(responsibleId);
}
