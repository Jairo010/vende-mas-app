import { isPostponedOn } from '@/application/route/route-plan';
import { VisitEntity, type VisitProps } from '@/core/entities/visit.entity';
import {
  VisitInvalidTransitionError,
  VisitRescheduleToPastError,
  VisitRescheduleTooFarError,
  VisitNotesRequiredError,
  VisitNotForTodayError,
  VisitOutcomeNotAllowedError,
} from '@/core/errors/visit.errors';
import { calculateOrderLine, calculateOrderTotals, roundMoney } from '@/core/value-objects/money';
import { distanceInMeters } from '@/core/value-objects/geo-distance';

function visit(overrides: Partial<VisitProps> = {}): VisitEntity {
  return VisitEntity.create({
    id: 'visit-1',
    type: 'OPPORTUNITY',
    status: 'SCHEDULED',
    outcome: null,
    scheduledAt: '2026-10-14T14:30:00.000Z',
    hasScheduledTime: true,
    notes: null,
    start: null,
    end: null,
    distanceToCustomerMeters: null,
    durationMinutes: null,
    photoUrl: null,
    photoLocalUri: null,
    cancellationReason: null,
    sellerId: 'seller-1',
    sellerName: null,
    createdById: 'seller-1',
    customerId: 'customer-1',
    parentVisitId: null,
    customer: null,
    syncStatus: 'SYNCED',
    createdAt: '2026-10-14T12:00:00.000Z',
    updatedAt: '2026-10-14T12:00:00.000Z',
    ...overrides,
  });
}

const dayOf = (instant: string) => instant.slice(0, 10);

describe('VisitEntity day of the visit (API ADR 0048)', () => {
  const dayOf = (iso: string) => iso.slice(0, 10);

  it('starts only on its own day and is overdue once that day is gone', () => {
    const scheduled = visit();
    expect(scheduled.canStartOn('2026-10-14', dayOf)).toBe(true);
    expect(scheduled.canStartOn('2026-10-13', dayOf)).toBe(false);
    expect(scheduled.canStartOn('2026-10-15', dayOf)).toBe(false);
    expect(scheduled.isOverdueOn('2026-10-15', dayOf)).toBe(true);
    expect(scheduled.isOverdueOn('2026-10-14', dayOf)).toBe(false);
    expect(visit({ status: 'COMPLETED' }).isOverdueOn('2026-10-15', dayOf)).toBe(false);
    expect(() => scheduled.assertCanStartOn('2026-10-15', dayOf)).toThrow(VisitNotForTodayError);
  });
});

describe('VisitEntity come back later', () => {
  const dayOf = (iso: string) => iso.slice(0, 10);

  it('needs notes once started', () => {
    const inProgress = visit({ status: 'IN_PROGRESS' });
    expect(inProgress.canPostpone()).toBe(true);
    expect(() => inProgress.assertCanPostpone('no', '2026-10-14', dayOf)).toThrow(
      VisitNotesRequiredError,
    );
    expect(() => inProgress.assertCanPostpone('Está ocupado', '2026-10-14', dayOf)).not.toThrow();
    expect(() =>
      visit({ status: 'COMPLETED' }).assertCanPostpone('Está ocupado', '2026-10-14', dayOf),
    ).toThrow(VisitInvalidTransitionError);
  });

  it('can be left for later before starting, on its own day and once (API ADR 0052)', () => {
    const scheduled = visit();
    expect(scheduled.canLeaveForLaterOn('2026-10-14', dayOf)).toBe(true);
    expect(scheduled.canLeaveForLaterOn('2026-10-15', dayOf)).toBe(false);
    expect(() => scheduled.assertCanPostpone(undefined, '2026-10-14', dayOf)).not.toThrow();
    expect(() => scheduled.assertCanPostpone(undefined, '2026-10-15', dayOf)).toThrow(
      VisitNotForTodayError,
    );
    const later = visit({ postponedAt: '2026-10-14T16:00:00.000Z' });
    expect(later.canLeaveForLaterOn('2026-10-14', dayOf)).toBe(false);
  });

  it('counts only on the local day it was asked, and only while it is open', () => {
    // 23:30 in Ecuador on the 14th, already the 15th in UTC.
    const postponed = { postponedAt: '2026-10-15T04:30:00.000Z' };
    expect(isPostponedOn(visit(postponed), '2026-10-14')).toBe(true);
    expect(isPostponedOn(visit(postponed), '2026-10-15')).toBe(false);
    expect(isPostponedOn(visit(), '2026-10-14')).toBe(false);
    expect(isPostponedOn(visit({ ...postponed, status: 'COMPLETED' }), '2026-10-14')).toBe(false);
  });
});

describe('VisitEntity state machine', () => {
  it('allows SCHEDULED → IN_PROGRESS → COMPLETED', () => {
    expect(visit().canStart()).toBe(true);
    expect(visit({ status: 'IN_PROGRESS' }).canComplete()).toBe(true);
    expect(visit({ status: 'COMPLETED' }).isClosed()).toBe(true);
  });

  it('rejects invalid transitions', () => {
    expect(() => visit({ status: 'COMPLETED' }).assertCanStart()).toThrow(
      VisitInvalidTransitionError,
    );
    expect(() => visit().assertCanComplete('INTERESTED')).toThrow(VisitInvalidTransitionError);
    expect(() => visit({ status: 'CANCELLED' }).assertCanCancel()).toThrow(
      VisitInvalidTransitionError,
    );
    expect(() =>
      visit({ status: 'IN_PROGRESS' }).assertCanRescheduleTo(
        '2026-10-20',
        '2026-10-14',
        '2026-11-14',
        dayOf,
      ),
    ).toThrow(VisitInvalidTransitionError);
  });

  it('reschedules to today or later, never to a day already gone (API ADR 0054)', () => {
    const pending = visit();
    expect(() =>
      pending.assertCanRescheduleTo('2026-10-13', '2026-10-14', '2026-11-14', dayOf),
    ).toThrow(VisitRescheduleToPastError);
    expect(() =>
      pending.assertCanRescheduleTo('2026-10-14', '2026-10-14', '2026-11-14', dayOf),
    ).not.toThrow();
    expect(() =>
      pending.assertCanRescheduleTo('2026-10-12', '2026-10-10', '2026-11-10', dayOf),
    ).not.toThrow();
  });

  it('reschedules at most one month ahead, except another time of its own day (API ADR 0059)', () => {
    const limits = ['2026-10-14', '2026-11-14', dayOf] as const;
    expect(() => visit().assertCanRescheduleTo('2026-11-14', ...limits)).not.toThrow();
    expect(() => visit().assertCanRescheduleTo('2026-11-15', ...limits)).toThrow(
      VisitRescheduleTooFarError,
    );
    const farInstallment = visit({ scheduledAt: '2026-12-20T05:00:00.000Z' });
    expect(() =>
      farInstallment.assertCanRescheduleTo('2026-12-20T15:00:00.000Z', ...limits),
    ).not.toThrow();
  });

  it('is closed once another visit took its place', () => {
    for (const status of ['RESCHEDULED', 'REASSIGNED'] as const) {
      const replaced = visit({ status });
      expect(replaced.isReplaced()).toBe(true);
      expect(replaced.isClosed()).toBe(true);
      expect(replaced.canStart() || replaced.canReschedule() || replaced.canCancel()).toBe(false);
    }
  });

  it('only accepts outcomes of its type', () => {
    const inProgress = visit({ status: 'IN_PROGRESS' });
    expect(() => inProgress.assertCanComplete('SALE_CLOSED')).not.toThrow();
    expect(() => inProgress.assertCanComplete('ORDER_TAKEN')).toThrow(VisitOutcomeNotAllowedError);
  });

  it('measures elapsed minutes since check-in', () => {
    const started = visit({
      status: 'IN_PROGRESS',
      start: { at: '2026-10-14T14:30:00.000Z', location: null },
    });
    expect(started.elapsedMinutes(new Date('2026-10-14T14:42:00.000Z'))).toBe(12);
    expect(visit().elapsedMinutes()).toBeNull();
  });
});

describe('money and distance value objects', () => {
  it('rounds to cents and computes IVA per line', () => {
    expect(roundMoney(1.005)).toBe(1.01);
    expect(calculateOrderLine(3, 3.25, 0.15)).toEqual({ totalPrice: 9.75, taxAmount: 1.46 });
    expect(
      calculateOrderTotals([
        { quantity: 12, unitPrice: 7.8, discount: 0, taxAmount: 14.04 },
        { quantity: 3, unitPrice: 3.25, discount: 0, taxAmount: 1.46 },
      ]),
    ).toEqual({ subtotal: 103.35, discountTotal: 0, taxTotal: 15.5, total: 118.85 });
  });

  it('computes haversine distances in meters', () => {
    const store = { latitude: -0.2799, longitude: -78.5446 };
    expect(distanceInMeters(store, store)).toBe(0);
    // ~0.001° of latitude ≈ 111 m
    expect(distanceInMeters(store, { latitude: -0.2809, longitude: -78.5446 })).toBeCloseTo(
      111,
      -1,
    );
  });
});
