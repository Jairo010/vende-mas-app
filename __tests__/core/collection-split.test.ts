import { ReceivableEntity } from '@/core/entities/receivable.entity';
import { collectionOrder, splitCollection, totalDebt } from '@/core/value-objects/collection-split';

const invoice = (
  id: string,
  total: number,
  dueDate: string,
  paidAmount = 0,
  issuedAt = '2026-09-01T17:00:00.000Z',
) =>
  ReceivableEntity.create({
    id,
    customerId: 'customer-1',
    customerName: null,
    sellerId: null,
    orderId: null,
    source: 'BILLING',
    documentNumber: id,
    planType: 'SINGLE',
    issuedAt,
    total,
    paidAmount,
    externalPaidAmount: 0,
    status: paidAmount >= total ? 'PAID' : 'OPEN',
    installments: [
      {
        id: `${id}-1`,
        number: 1,
        dueDate,
        amount: total,
        paidAmount,
        status: paidAmount >= total ? 'PAID' : paidAmount > 0 ? 'PARTIAL' : 'PENDING',
      },
    ],
    syncStatus: 'SYNCED',
    updatedAt: '2026-09-01T17:00:00.000Z',
  });

describe('splitCollection (API ADR 0053)', () => {
  it('settles $40 first and leaves $180 on the $200 invoice when $60 is collected', () => {
    const big = invoice('big', 200, '2026-12-20T17:00:00.000Z');
    const small = invoice('small', 40, '2026-12-01T17:00:00.000Z');

    expect(
      splitCollection([big, small], 60).map((part) => [part.receivable.id, part.amount]),
    ).toEqual([
      ['small', 40],
      ['big', 20],
    ]);
  });

  it('pays the oldest invoice first, even if a newer one falls due before (API ADR 0056)', () => {
    const newer = invoice('newer', 40, '2026-11-15T17:00:00.000Z', 0, '2026-11-01T17:00:00.000Z');
    const oldest = invoice(
      'oldest',
      100,
      '2026-12-20T17:00:00.000Z',
      0,
      '2026-10-01T17:00:00.000Z',
    );

    expect(
      splitCollection([newer, oldest], 110).map((part) => [part.receivable.id, part.amount]),
    ).toEqual([
      ['oldest', 100],
      ['newer', 10],
    ]);
  });

  it('leaves paid documents out and adds up what is owed', () => {
    const paid = invoice('paid', 30, '2026-11-01T17:00:00.000Z', 30);
    const half = invoice('half', 50, '2026-12-01T17:00:00.000Z', 20.5);

    expect(collectionOrder([paid, half]).map((item) => item.id)).toEqual(['half']);
    expect(totalDebt([paid, half])).toBe(29.5);
  });
});
