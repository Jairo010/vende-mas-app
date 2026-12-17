import { fireEvent, render, screen } from '@testing-library/react-native';
import { VisitEntity, type VisitProps } from '@/core/entities/visit.entity';
import { DayTaskCard } from '@/presentation/features/agenda/day-task-card';
import { splitDayTasks } from '@/presentation/features/agenda/day-tasks';

const DAY = '2026-12-09';

const customer = (tradeName: string, address: string | null = null) => ({
  id: tradeName,
  tradeName,
  status: 'ACTIVE' as const,
  contactName: null,
  phone: null,
  address,
  latitude: null,
  longitude: null,
  storePhotoUrl: null,
});

function visit(overrides: Partial<VisitProps> & Pick<VisitProps, 'id'>): VisitEntity {
  return VisitEntity.create({
    type: 'ORDER',
    status: 'SCHEDULED',
    outcome: null,
    scheduledAt: '2026-12-09T05:00:00.000Z',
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
    customer: customer(overrides.id),
    syncStatus: 'SYNCED',
    createdAt: '2026-12-08T12:00:00.000Z',
    updatedAt: '2026-12-08T12:00:00.000Z',
    ...overrides,
  });
}

describe('splitDayTasks', () => {
  it('lists sales, then collections, then prospects, with the done ones apart', () => {
    const { sections, done } = splitDayTasks(
      [
        visit({ id: 'p', type: 'OPPORTUNITY' }),
        visit({ id: 'c', type: 'COLLECTION' }),
        visit({ id: 'v' }),
        visit({ id: 'x', status: 'CANCELLED' }),
        visit({
          id: 'ok',
          status: 'COMPLETED',
          end: { at: '2026-12-09T16:00:00.000Z', location: null },
        }),
      ],
      DAY,
    );

    expect(sections.map((section) => section.type)).toEqual(['ORDER', 'COLLECTION', 'OPPORTUNITY']);
    expect(done.map((item) => item.id)).toEqual(['ok', 'x']);
  });

  it('puts the one in progress first and the ones left for later at the end', () => {
    const [orders] = splitDayTasks(
      [
        visit({ id: 'later', postponedAt: '2026-12-09T15:00:00.000Z', customer: customer('Alfa') }),
        visit({ id: 'zeta', customer: customer('Zeta') }),
        visit({ id: 'beta', customer: customer('Beta') }),
        visit({ id: 'now', status: 'IN_PROGRESS', customer: customer('Omega') }),
      ],
      DAY,
    ).sections;

    expect(orders?.visits.map((item) => item.id)).toEqual(['now', 'beta', 'zeta', 'later']);
  });
});

describe('DayTaskCard', () => {
  it('shows the store and its place, and opens the task', async () => {
    const onPress = jest.fn();
    const task = visit({ id: 'v', customer: customer('El Pana', 'Av. Quito y Loja') });
    await render(<DayTaskCard visit={task} onPress={onPress} />);

    expect(screen.getByText('El Pana')).toBeTruthy();
    expect(screen.getByText('Av. Quito y Loja')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('day-task-v'));
    expect(onPress).toHaveBeenCalledWith(task);
  });

  it('names the zone when the store has no address', async () => {
    await render(<DayTaskCard visit={visit({ id: 'v' })} zoneName="Norte" />);

    expect(screen.getByText('Norte')).toBeTruthy();
  });

  it('does not open a done task', async () => {
    await render(<DayTaskCard visit={visit({ id: 'v', status: 'COMPLETED' })} />);

    expect(screen.getByTestId('day-task-v')).toHaveAccessibilityState({ disabled: true });
  });
});

describe('A task moved to another day (app ADR 0033)', () => {
  it('says where it went and does not open', async () => {
    await render(
      <DayTaskCard
        visit={visit({ id: 'moved', scheduledAt: '2026-12-24T05:00:00.000Z' })}
        rescheduled
      />,
    );

    expect(screen.getByText(/^Reprogramada · .*24/)).toBeTruthy();
    expect(screen.getByTestId('day-rescheduled-moved')).toBeDisabled();
  });

  it('says which day or seller took it, from the visit left behind (API ADR 0059)', async () => {
    const replacedBy = {
      id: 'new',
      scheduledAt: '2026-12-24T05:00:00.000Z',
      sellerName: 'Pedro Ruiz',
    };
    await render(
      <>
        <DayTaskCard visit={visit({ id: 'a', status: 'RESCHEDULED', replacedBy })} rescheduled />
        <DayTaskCard visit={visit({ id: 'b', status: 'REASSIGNED', replacedBy })} rescheduled />
      </>,
    );

    expect(screen.getByText(/^Reprogramada · .*24/)).toBeTruthy();
    expect(screen.getByText('Reasignada · Pedro Ruiz')).toBeTruthy();
  });
});
