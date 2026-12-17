import {
  canCollectFrom,
  canManageCustomer,
  type CustomerReach,
} from '@/core/value-objects/customer-reach';

const byZone: CustomerReach = {
  everyone: false,
  byZone: true,
  userIds: ['me'],
  zoneIds: ['mine'],
  otherZoneIds: ['theirs'],
};
const bySeller: CustomerReach = { ...byZone, byZone: false, zoneIds: [], otherZoneIds: [] };
const customer = (zoneId: string | null, assignedSellerId: string | null = null) => ({
  zoneId,
  assignedSellerId,
  createdById: null,
});

describe('customer reach: the same rules as the API (ADR 0065)', () => {
  it('by zone, the route decides and not the stored seller', () => {
    expect(canManageCustomer(byZone, customer('mine', 'other'))).toBe(true);
    expect(canManageCustomer(byZone, customer('theirs', 'me'))).toBe(false);
    // On nobody's route: open to anyone.
    expect(canManageCustomer(byZone, customer('nobody'))).toBe(true);
    expect(canManageCustomer(byZone, customer(null, 'other'))).toBe(false);
  });

  it('by seller, the customer is of who has it assigned or, without one, registered it', () => {
    expect(canManageCustomer(bySeller, customer('theirs', 'me'))).toBe(true);
    expect(canManageCustomer(bySeller, customer('mine', 'other'))).toBe(false);
    expect(canManageCustomer(bySeller, { ...customer(null), createdById: 'other' })).toBe(false);
    expect(canManageCustomer(bySeller, customer(null))).toBe(true);
  });

  it('collects in their zones and the debts they are in charge of', () => {
    expect(canCollectFrom(byZone, { sellerId: 'other' }, customer('mine'))).toBe(true);
    expect(canCollectFrom(byZone, { sellerId: 'other' }, customer('theirs'))).toBe(false);
    // Their own sale to a customer of another route.
    expect(canCollectFrom(byZone, { sellerId: 'me' }, customer('theirs'))).toBe(true);
    expect(canCollectFrom(bySeller, { sellerId: null }, customer(null, 'me'))).toBe(true);
    expect(canCollectFrom(bySeller, { sellerId: null }, customer(null))).toBe(false);
  });

  it('has no limits for an admin, nor with a server that does not say', () => {
    for (const reach of [{ ...byZone, everyone: true }, null]) {
      expect(canManageCustomer(reach, customer('theirs', 'other'))).toBe(true);
      expect(canCollectFrom(reach, { sellerId: 'other' }, customer('theirs'))).toBe(true);
    }
  });
});
