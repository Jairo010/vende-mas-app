import {
  followUpNeed,
  suggestNextVisitType,
  type FinishedVisitFacts,
} from '@/core/value-objects/next-visit';
import { allocatePayment } from '@/core/value-objects/payment-schedule';
import type { Installment } from '@/core/types/collection.types';

const installment = (number: number, dueDate: string, paidAmount = 0): Installment => ({
  id: `installment-${number}`,
  number,
  dueDate,
  amount: 50,
  paidAmount,
  status: paidAmount === 0 ? 'PENDING' : paidAmount >= 50 ? 'PAID' : 'PARTIAL',
});

describe('payment balances (API ADR 0044)', () => {
  it('applies $20 then $50 oldest first and keeps what each installment owed', () => {
    const start = [
      installment(1, '2026-11-20T17:00:00.000Z'),
      installment(2, '2026-11-27T17:00:00.000Z'),
    ];

    const first = allocatePayment(start, 20);
    expect(first.allocations).toEqual([
      { installmentId: 'installment-1', installmentNumber: 1, amount: 20, balanceBefore: 50 },
    ]);

    const second = allocatePayment(first.installments, 50);
    expect(second.allocations).toEqual([
      { installmentId: 'installment-1', installmentNumber: 1, amount: 30, balanceBefore: 30 },
      { installmentId: 'installment-2', installmentNumber: 2, amount: 20, balanceBefore: 50 },
    ]);
    expect(second.installments.map((item) => item.status)).toEqual(['PAID', 'PARTIAL']);
  });
});

describe('followUpNeed (app ADR 0022)', () => {
  const facts = (overrides: Partial<FinishedVisitFacts> = {}): FinishedVisitFacts => ({
    type: 'COLLECTION',
    outcome: 'PARTIALLY_COLLECTED',
    lost: false,
    ordersTaken: 0,
    owes: false,
    otherPendingCollections: 0,
    ...overrides,
  });

  it('asks nothing after a sale: its collection tasks come with it', () => {
    expect(followUpNeed(facts({ type: 'OPPORTUNITY', outcome: 'SALE_CLOSED' }))).toBe('NONE');
    expect(followUpNeed(facts({ type: 'ORDER', outcome: 'ORDER_TAKEN' }))).toBe('NONE');
    // A collection that also took a new order.
    expect(followUpNeed(facts({ outcome: 'COLLECTED', ordersTaken: 1 }))).toBe('NONE');
  });

  it('asks nothing while money is owed and a collection task is ahead', () => {
    expect(followUpNeed(facts({ owes: true, otherPendingCollections: 1 }))).toBe('NONE');
  });

  it('lets the server plan next week when the last task left money owed', () => {
    expect(followUpNeed(facts({ owes: true }))).toBe('AUTO_COLLECTION');
  });

  it('asks once everything is paid, and after a visit without a sale', () => {
    expect(followUpNeed(facts({ outcome: 'COLLECTED' }))).toBe('ASK');
    expect(followUpNeed(facts({ type: 'ORDER', outcome: 'NO_ORDER' }))).toBe('ASK');
  });

  it('asks nothing when the customer is lost', () => {
    expect(
      followUpNeed(facts({ type: 'OPPORTUNITY', outcome: 'NOT_INTERESTED', lost: true })),
    ).toBe('NONE');
  });

  it('holds the seller after a cash sale is collected in full, not while money is left', () => {
    // The visit after a SINGLE sale is its collection (API ADR 0047).
    expect(followUpNeed(facts({ outcome: 'COLLECTED', owes: false }))).toBe('ASK');
    expect(followUpNeed(facts({ outcome: 'PARTIALLY_COLLECTED', owes: true }))).not.toBe('ASK');
    expect(followUpNeed(facts({ outcome: 'NOT_COLLECTED', owes: true }))).not.toBe('ASK');
  });

  it('does not ask when one sale is paid but another one is still owed', () => {
    expect(
      followUpNeed(facts({ outcome: 'COLLECTED', owes: true, otherPendingCollections: 1 })),
    ).toBe('NONE');
  });

  it('lets a customer leave from a collection visit too (API ADR 0048)', () => {
    expect(followUpNeed(facts({ outcome: 'NOT_COLLECTED', owes: true, lost: true }))).toBe('NONE');
  });

  it('opens an order visit after a collection paid in full', () => {
    expect(suggestNextVisitType('COLLECTION')).toBe('ORDER');
    expect(suggestNextVisitType('OPPORTUNITY')).toBe('OPPORTUNITY');
  });
});
