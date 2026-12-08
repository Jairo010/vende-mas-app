import { VisitEntity, type VisitProps } from '@/core/entities/visit.entity';
import { summarizeDays, summarizeItems } from '@/presentation/features/agenda/day-summary';

const visit = (overrides: Partial<VisitProps>) =>
  VisitEntity.create({
    type: 'ORDER',
    status: 'SCHEDULED',
    scheduledAt: '2026-11-16T05:00:00.000Z',
    ...overrides,
  } as VisitProps);

describe('summarizeItems', () => {
  it('leaves what the system set aside out of the percentages, not out of the totals', () => {
    const summary = summarizeItems([
      { type: 'ORDER', status: 'COMPLETED', result: 'SUCCESS' },
      { type: 'ORDER', status: 'COMPLETED', result: 'FOLLOW_UP' },
      { type: 'COLLECTION', status: 'CANCELLED', result: 'FAILED' },
      { type: 'COLLECTION', status: 'CANCELLED', result: 'EXCLUDED' },
    ]);

    expect(summary).toMatchObject({
      byType: { ORDER: 2, COLLECTION: 2, OPPORTUNITY: 0 },
      planned: 3,
      compliance: 67,
      results: { success: 33, failed: 33 },
    });
  });
});

describe('summarizeDays', () => {
  const TODAY = '2026-11-16';

  it('shows totals without percentages for a past day whose results are unknown', () => {
    const days = summarizeDays(
      [visit({ scheduledAt: '2026-11-13T05:00:00.000Z' })],
      undefined,
      TODAY,
    );

    expect(days.get('2026-11-13')).toMatchObject({ total: 1, results: null });
  });

  it('takes past days from the server and today from the device', () => {
    const item = { type: 'ORDER', status: 'COMPLETED', result: 'SUCCESS' } as const;
    const days = summarizeDays(
      [visit({ scheduledAt: '2026-11-13T05:00:00.000Z' }), visit({})],
      [
        { ...item, scheduledAt: '2026-11-13T05:00:00.000Z' },
        { ...item, scheduledAt: '2026-11-16T05:00:00.000Z' },
      ],
      TODAY,
    );

    expect(days.get('2026-11-13')?.results).toEqual({ success: 100, failed: 0 });
    expect(days.get(TODAY)).toMatchObject({ total: 1, pending: 1, completed: 0 });
  });

  it('a cancellation without a reason is the system setting it aside', () => {
    const days = summarizeDays(
      [
        visit({ status: 'CANCELLED' }),
        visit({ status: 'CANCELLED', failureReason: 'STORE_CLOSED' }),
        visit({ status: 'COMPLETED' }),
      ],
      undefined,
      TODAY,
    );

    expect(days.get(TODAY)).toMatchObject({ total: 3, planned: 2, compliance: 50 });
  });
});
