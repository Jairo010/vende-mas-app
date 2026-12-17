import { fireEvent, render, screen } from '@testing-library/react-native';
import { VisitEntity, type VisitProps } from '@/core/entities/visit.entity';
import { AgendaDayPanel } from '@/presentation/features/agenda/agenda-day-panel';
import { AgendaDaySheet } from '@/presentation/features/agenda/agenda-day-sheet';
import { canRotateScreen } from '@/shared/hooks/use-screen-orientation';
import { AgendaMonthGrid } from '@/presentation/features/agenda/agenda-month-grid';
import { summarizeItems, type DaySummary } from '@/presentation/features/agenda/day-summary';
import {
  capZoom,
  LANDSCAPE_MAX_ZOOM,
  stepZoom,
  zoomFromPinch,
  type MonthZoom,
} from '@/presentation/features/agenda/month-zoom';

jest.mock('react-native-gesture-handler', () => {
  const chain: Record<string, unknown> = {};
  for (const name of [
    'runOnJS',
    'maxPointers',
    'activeOffsetX',
    'failOffsetY',
    'onUpdate',
    'onEnd',
    'onFinalize',
  ]) {
    chain[name] = () => chain;
  }
  return {
    Gesture: { Pan: () => chain, Pinch: () => chain, Simultaneous: () => chain },
    GestureDetector: ({ children }: { children: unknown }) => children,
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ScrollView: require('react-native').ScrollView,
  };
});

// The sheet itself is tested on its own: here, only what it holds.
jest.mock('@/presentation/components/ui/bottom-sheet', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('../../helpers/bottom-sheet-mock'),
);

const TODAY = '2026-11-16'; // Monday

const SUMMARIES = new Map<string, DaySummary>([
  [
    '2026-11-13',
    summarizeItems([
      { type: 'ORDER', status: 'COMPLETED', result: 'SUCCESS' },
      { type: 'ORDER', status: 'COMPLETED', result: 'SUCCESS' },
      { type: 'COLLECTION', status: 'SCHEDULED', result: 'FAILED' },
    ]),
  ],
  [
    TODAY,
    summarizeItems([
      { type: 'ORDER', status: 'COMPLETED', result: null },
      { type: 'ORDER', status: 'SCHEDULED', result: null },
    ]),
  ],
  ['2026-11-18', summarizeItems([{ type: 'OPPORTUNITY', status: 'SCHEDULED', result: null }])],
]);

function visit(overrides: Partial<VisitProps> & Pick<VisitProps, 'id'>): VisitEntity {
  return VisitEntity.create({
    type: 'ORDER',
    status: 'SCHEDULED',
    outcome: null,
    scheduledAt: '2026-11-13T15:00:00.000Z',
    hasScheduledTime: false,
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
    customer: {
      id: overrides.id,
      tradeName: `Local ${overrides.id}`,
      status: 'ACTIVE',
      contactName: null,
      phone: null,
      address: null,
      latitude: null,
      longitude: null,
      storePhotoUrl: null,
    },
    syncStatus: 'SYNCED',
    createdAt: '2026-11-01T12:00:00.000Z',
    updatedAt: '2026-11-01T12:00:00.000Z',
    ...overrides,
  });
}

const renderGrid = async (
  zoom: MonthZoom = 'normal',
  tasksByDay: ReadonlyMap<string, readonly VisitEntity[]> = new Map(),
) => {
  const onPressDay = jest.fn();
  await render(
    <AgendaMonthGrid
      month="2026-11"
      today={TODAY}
      summaries={SUMMARIES}
      direction={1}
      zoom={zoom}
      tasksByDay={tasksByDay}
      onSwipe={jest.fn()}
      onZoom={jest.fn()}
      onPressDay={onPressDay}
    />,
  );
  return { onPressDay };
};

describe('AgendaMonthGrid (app ADR 0028)', () => {
  it('shows the full weeks of the month, Monday to Sunday', async () => {
    await renderGrid();

    expect(screen.getByTestId('agenda-month-cell-2026-10-26')).toBeTruthy();
    expect(screen.getByTestId('agenda-month-cell-2026-12-06')).toBeTruthy();
    expect(screen.queryByTestId('agenda-month-cell-2026-12-07')).toBeNull();
  });

  it('tells each day its tasks by type and how it went, is going or what waits', async () => {
    await renderGrid();

    expect(screen.getAllByText('2V')).toHaveLength(2);
    expect(screen.getByText('1C')).toBeTruthy();
    expect(screen.getByText('✓67%')).toBeTruthy();
    expect(screen.getByText('✗33%')).toBeTruthy();
    expect(screen.getByText('50%')).toBeTruthy();
    expect(screen.getByText('1 pend.')).toBeTruthy();
  });

  it('hands the day pressed', async () => {
    const { onPressDay } = await renderGrid();

    await fireEvent.press(screen.getByTestId('agenda-month-cell-2026-11-18'));

    expect(onPressDay).toHaveBeenCalledWith('2026-11-18');
  });
});

describe('month zoom (app ADR 0028)', () => {
  it('moves a level at a time and stops at the ends', () => {
    expect(stepZoom('normal', 1)).toBe('detail');
    expect(stepZoom('detail', 1)).toBe('detail');
    expect(stepZoom('normal', -1)).toBe('glance');
    expect(stepZoom('glance', -1)).toBe('glance');
  });

  it('lying down, stops at the counts and figures, without store names', () => {
    expect(capZoom('detail', LANDSCAPE_MAX_ZOOM)).toBe('normal');
    expect(capZoom('glance', LANDSCAPE_MAX_ZOOM)).toBe('glance');
    expect(stepZoom('normal', 1, LANDSCAPE_MAX_ZOOM)).toBe('normal');
    expect(zoomFromPinch('normal', 1.5, LANDSCAPE_MAX_ZOOM)).toBe('normal');
  });

  it('changes level only on a clear pinch', () => {
    expect(zoomFromPinch('normal', 1.5)).toBe('detail');
    expect(zoomFromPinch('normal', 0.6)).toBe('glance');
    expect(zoomFromPinch('normal', 1.1)).toBe('normal');
    expect(zoomFromPinch('normal', 0.9)).toBe('normal');
  });

  it('far away, only marks the days with work', async () => {
    await renderGrid('glance');

    expect(screen.queryByText('2V')).toBeNull();
    expect(screen.queryByText('✓67%')).toBeNull();
    expect(screen.getByTestId('agenda-month-cell-2026-11-13')).toBeTruthy();
  });

  it('close up, names the stores of each day, the done ones last', async () => {
    const tasks = ['a', 'b', 'c', 'd', 'e'].map((id) => visit({ id }));
    tasks.push(visit({ id: 'f', status: 'COMPLETED' }));
    await renderGrid('detail', new Map([['2026-11-13', tasks]]));

    expect(screen.getByTestId('agenda-month-scroll')).toBeTruthy();
    expect(screen.getByText('Local a')).toBeTruthy();
    expect(screen.getByText('Local c')).toBeTruthy();
    expect(screen.queryByText('Local d')).toBeNull();
    expect(screen.getByText('+3 más')).toBeTruthy();
  });
});

describe('AgendaDaySheet (app ADR 0028)', () => {
  const VISITS = [
    visit({ id: 'pending', type: 'COLLECTION' }),
    visit({ id: 'done', status: 'COMPLETED' }),
    visit({ id: 'other-day', scheduledAt: '2026-11-20T15:00:00.000Z' }),
  ];

  const renderSheet = async (date: string) => {
    const onOpenDay = jest.fn();
    const onOpenVisit = jest.fn();
    await render(
      <AgendaDaySheet
        date={date}
        today={TODAY}
        summary={SUMMARIES.get(date)}
        visits={VISITS}
        onClose={jest.fn()}
        onOpenDay={onOpenDay}
        onOpenVisit={onOpenVisit}
      />,
    );
    return { onOpenDay, onOpenVisit };
  };

  it('shows how a past day went and its tasks, the pending ones open', async () => {
    const { onOpenDay, onOpenVisit } = await renderSheet('2026-11-13');

    expect(screen.getByText('Día pasado')).toBeTruthy();
    expect(screen.getByText('67%')).toBeTruthy();
    expect(screen.getByText('33%')).toBeTruthy();
    expect(screen.getByText('2 tareas')).toBeTruthy();
    expect(screen.queryByText('Local other-day')).toBeNull();

    await fireEvent.press(screen.getByTestId('day-task-pending'));
    await fireEvent.press(screen.getByTestId('agenda-day-sheet-open'));

    expect(screen.getByText('Ver resumen')).toBeTruthy();
    expect(onOpenVisit).toHaveBeenCalledWith(expect.objectContaining({ id: 'pending' }));
    expect(onOpenDay).toHaveBeenCalledWith('2026-11-13');
  });

  it("leads to today's tasks, and tells what waits later", async () => {
    await renderSheet(TODAY);
    expect(screen.getByText('Ver tareas de hoy')).toBeTruthy();
    expect(screen.getByText('1 de 2 hechas · 50% cumplido')).toBeTruthy();
  });

  it('tells what waits on a later day', async () => {
    await renderSheet('2026-11-18');
    expect(screen.getByText('Próximo día')).toBeTruthy();
    expect(screen.getByText('1 pendiente')).toBeTruthy();
    expect(screen.getByText('Ver la tarea')).toBeTruthy();
  });
});

describe('lying down (app ADR 0028)', () => {
  it('shows the day pressed beside the month, closing on its X', async () => {
    const onClose = jest.fn();
    await render(
      <AgendaDayPanel
        date="2026-11-18"
        today={TODAY}
        summary={SUMMARIES.get('2026-11-18')}
        visits={[]}
        onClose={onClose}
        onOpenDay={jest.fn()}
        onOpenVisit={jest.fn()}
      />,
    );

    expect(screen.getByText('Próximo día')).toBeTruthy();
    expect(screen.getByText('1 pendiente')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('agenda-day-panel-close'));
    expect(onClose).toHaveBeenCalled();
  });

  it('turns only on an install that has the orientation library', () => {
    expect(canRotateScreen()).toBe(true);

    jest.isolateModules(() => {
      jest.doMock('expo', () => ({ requireOptionalNativeModule: () => null }));
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const older = require('@/shared/hooks/use-screen-orientation');
      expect(older.canRotateScreen()).toBe(false);
    });
  });
});

describe('AgendaDayDetails of an empty day (app ADR 0028)', () => {
  it('has nothing to open', async () => {
    await render(
      <AgendaDaySheet
        date="2026-11-20"
        today={TODAY}
        summary={undefined}
        visits={[]}
        onClose={jest.fn()}
        onOpenDay={jest.fn()}
        onOpenVisit={jest.fn()}
      />,
    );

    expect(screen.getByText('Sin tareas')).toBeTruthy();
    expect(screen.queryByTestId('agenda-day-sheet-open')).toBeNull();
  });
});
