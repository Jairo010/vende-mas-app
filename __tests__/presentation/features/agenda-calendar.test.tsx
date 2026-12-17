import { fireEvent, render, screen } from '@testing-library/react-native';
import { AgendaCalendar } from '@/presentation/features/agenda/agenda-calendar';
import { AgendaDayOverview } from '@/presentation/features/agenda/agenda-day-overview';
import { summarizeItems, type DaySummary } from '@/presentation/features/agenda/day-summary';

const TODAY = '2026-11-16'; // Monday

const SUMMARIES = new Map<string, DaySummary>([
  [
    '2026-11-13',
    summarizeItems([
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

async function renderCalendar(month = '2026-11') {
  const onMonthChange = jest.fn();
  const onSelectDay = jest.fn();
  const onOpenMonth = jest.fn();
  await render(
    <AgendaCalendar
      month={month}
      today={TODAY}
      summaries={SUMMARIES}
      onMonthChange={onMonthChange}
      selectedDate={TODAY}
      onSelectDay={onSelectDay}
      onOpenMonth={onOpenMonth}
    />,
  );
  return { onMonthChange, onSelectDay, onOpenMonth };
}

describe('AgendaCalendar', () => {
  it('shows the whole weeks of the month as cards', async () => {
    await renderCalendar();

    expect(screen.getByText('Noviembre 2026')).toBeTruthy();
    expect(screen.getByTestId('agenda-day-2026-10-26')).toBeTruthy();
    expect(screen.getByTestId('agenda-day-2026-12-06')).toBeTruthy();
    expect(screen.queryByTestId('agenda-day-2026-12-07')).toBeNull();
  });

  it('tells success and failure in the past, compliance today and what waits later', async () => {
    await renderCalendar();

    expect(screen.getByText('✓ 50% éxito')).toBeTruthy();
    expect(screen.getByText('✗ 50% falla')).toBeTruthy();
    expect(screen.getByText('50% cumplido')).toBeTruthy();
    expect(screen.getByText('1 pendiente')).toBeTruthy();
    expect(screen.getByText('2V')).toBeTruthy();
  });

  it('selects the day that is pressed, and today again from "Hoy"', async () => {
    const { onSelectDay } = await renderCalendar();

    await fireEvent.press(screen.getByTestId('agenda-day-2026-11-18'));
    await fireEvent.press(screen.getByTestId('agenda-go-today'));

    expect(onSelectDay.mock.calls.flat()).toEqual(['2026-11-18', TODAY]);
  });

  it('moves a month at a time and back to the one of today', async () => {
    const { onMonthChange } = await renderCalendar('2026-12');

    await fireEvent.press(screen.getByTestId('agenda-calendar-next'));
    await fireEvent.press(screen.getByTestId('agenda-calendar-previous'));
    await fireEvent.press(screen.getByTestId('agenda-go-today'));

    expect(onMonthChange.mock.calls.flat()).toEqual(['2027-01', '2026-11', '2026-11']);
  });

  it('opens the whole month from its title and from its button (app ADR 0028)', async () => {
    const { onOpenMonth } = await renderCalendar();

    await fireEvent.press(screen.getByTestId('agenda-calendar-title'));
    await fireEvent.press(screen.getByTestId('agenda-open-month'));

    expect(onOpenMonth.mock.calls.flat()).toEqual(['2026-11', '2026-11']);
    expect(screen.getByTestId('agenda-day-strip')).toBeTruthy();
  });
});

describe('AgendaDayOverview (app ADR 0028)', () => {
  it('sums up a past day and leads to its summary', async () => {
    const onOpenDay = jest.fn();
    await render(
      <AgendaDayOverview
        date="2026-11-13"
        today={TODAY}
        summary={SUMMARIES.get('2026-11-13')}
        onOpenDay={onOpenDay}
      />,
    );

    expect(screen.getByText('Resumen del día')).toBeTruthy();
    expect(screen.getAllByText('50%')).toHaveLength(2);
    await fireEvent.press(screen.getByText('Ver resumen'));
    expect(onOpenDay).toHaveBeenCalledWith('2026-11-13');
  });

  it('tells what waits on a later day and leads to its tasks', async () => {
    await render(
      <AgendaDayOverview
        date="2026-11-18"
        today={TODAY}
        summary={SUMMARIES.get('2026-11-18')}
        onOpenDay={jest.fn()}
      />,
    );

    expect(screen.getByText('Tareas del día')).toBeTruthy();
    expect(screen.getByText('1 pendiente')).toBeTruthy();
    expect(screen.getByText('Ver la tarea')).toBeTruthy();
  });

  it('says so for a day without tasks, with nothing to open', async () => {
    await render(
      <AgendaDayOverview
        date="2026-11-20"
        today={TODAY}
        summary={undefined}
        onOpenDay={jest.fn()}
      />,
    );

    expect(screen.getByText('Sin tareas')).toBeTruthy();
    expect(screen.queryByTestId('agenda-open-day')).toBeNull();
  });
});
