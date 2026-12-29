import { Text } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router, Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import type { VisitEntity } from '@/core/entities/visit.entity';
import NewVisitScreen from '../../app/(app)/visit/new';
import { resetNavigationLock } from '@/shared/hooks/use-app-router';
import { useVisitDraftStore } from '@/stores/visit-draft.store';

const mockText = (value: string | null) => (value ? <Text>{value}</Text> : null);
const mockSchedule = jest.fn(async () => undefined);
const mockCustomer = { id: 'customer-1', tradeName: 'El Pana', status: 'PROSPECT', zoneId: null };

// The real navigation: the shared setup replaces the router and the safe area with stubs.
jest.mock('expo-router', () => jest.requireActual('expo-router'));
jest.mock('react-native-safe-area-context', () => {
  const { createContext } = jest.requireActual('react');
  const insets = { top: 0, bottom: 0, left: 0, right: 0 };
  const frame = { x: 0, y: 0, width: 360, height: 640 };
  const Plain = ({ children }: { children: React.ReactNode }) => children;
  return {
    SafeAreaProvider: Plain,
    SafeAreaView: Plain,
    SafeAreaInsetsContext: createContext(insets),
    SafeAreaFrameContext: createContext(frame),
    initialWindowMetrics: { insets, frame },
    useSafeAreaInsets: () => insets,
    useSafeAreaFrame: () => frame,
  };
});
jest.mock('@/application/hooks/auth/use-auth-session', () => ({
  useAuthSession: () => ({ user: { id: 'juan' }, isAdmin: false, isSupervisor: false }),
}));
jest.mock('@/application/hooks/customers/use-customer', () => ({
  useCustomer: () => ({ customer: mockCustomer }),
}));
jest.mock('@/application/hooks/team/use-team-sellers', () => ({
  useTeamSellers: () => ({ sellers: [], isError: false }),
}));
jest.mock('@/application/hooks/route/use-route-days', () => ({
  useRouteDays: () => ({ routeDays: [] }),
}));
let mockActive: VisitEntity[] = [];
jest.mock('@/application/hooks/visits/use-active-visits', () => ({
  useActiveVisits: () => ({ activeVisits: mockActive }),
}));
jest.mock('@/application/hooks/visits/use-visit', () => ({ useVisit: () => ({ visit: null }) }));
jest.mock('@/presentation/components/ui/bottom-sheet', () => ({
  BottomSheet: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? children : null,
}));
jest.mock('@/application/hooks/visits/use-schedule-visit', () => ({
  useScheduleVisit: () => ({ scheduleVisit: mockSchedule, isPending: false }),
}));
jest.mock('@/presentation/features/visits/new-visit/customer-step', () => ({
  CustomerStep: () => null,
  isSelectionAllowed: () => true,
}));
jest.mock('@/presentation/features/visits/new-visit/schedule-step', () => ({
  ScheduleStep: ({ error }: { error: string | null }) => mockText(error),
}));
// The router's testing library puts its own Reanimated mock, which the animated button lacks.
jest.mock('@/presentation/components/ui/button', () => {
  const { Pressable } = jest.requireActual('react-native');
  return {
    Button: ({ testID, onPress }: { testID?: string; onPress: () => void }) => (
      <Pressable testID={testID} onPress={onPress} />
    ),
  };
});
jest.mock('@/presentation/components/feedback/toast', () => ({
  notify: { success: jest.fn(), error: jest.fn(), warning: jest.fn() },
}));

const page = (name: string) =>
  function Page() {
    return <Text>{name}</Text>;
  };

/** The route helpers live on what `renderRouter` returns, before it is awaited. */
const openTasks = async () => {
  const app = renderRouter(
    {
      _layout: () => <Stack screenOptions={{ headerShown: false }} />,
      '(app)/(tabs)/agenda': page('agenda'),
      '(app)/day/[date]': page('tasks'),
      '(app)/visit/[id]': page('visit'),
      '(app)/visit/new': NewVisitScreen,
    },
    { initialUrl: '/agenda' },
  );
  await app;
  await act(async () => router.push('/day/2026-12-15'));
  return () => app.getPathname();
};

describe('scheduling a visit', () => {
  beforeEach(() => {
    resetNavigationLock();
    mockSchedule.mockClear();
    mockActive = [];
    useVisitDraftStore.setState({ pendingFollowUpId: null });
  });

  it('goes back to the tasks after scheduling again a cancelled visit', async () => {
    const pathname = await openTasks();
    await act(async () => router.push('/visit/cancelled-1'));
    await act(async () =>
      router.push('/visit/new?customerId=customer-1&type=OPPORTUNITY&parentVisitId=cancelled-1'),
    );

    await fireEvent.press(screen.getByTestId('new-visit-next'));

    await waitFor(() => expect(mockSchedule).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(pathname()).toBe('/day/2026-12-15'));
  });

  it('tells first that the customer has an active visit (app ADR 0037)', async () => {
    mockActive = [
      {
        id: 'active',
        type: 'ORDER',
        status: 'SCHEDULED',
        // The week the screen suggests, with another seller.
        scheduledAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        sellerId: 'ana',
        sellerName: 'Ana',
        isGenerated: () => true,
      } as unknown as VisitEntity,
    ];
    const pathname = await openTasks();
    await act(async () =>
      router.push('/visit/new?customerId=customer-1&type=OPPORTUNITY&parentVisitId=none'),
    );

    await fireEvent.press(screen.getByTestId('new-visit-next'));
    expect(mockSchedule).not.toHaveBeenCalled();
    expect(screen.getByText(/Venta · .* · Ana/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId('active-visit-confirm'));
    await waitFor(() => expect(mockSchedule).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(pathname()).not.toBe('/visit/new'));
  });

  it('asks for another day when the seller already visits the customer that day (app ADR 0042)', async () => {
    // Every day the screen may suggest.
    mockActive = Array.from({ length: 30 }, (_, days) => ({
      id: `active-${days}`,
      type: 'COLLECTION',
      status: 'SCHEDULED',
      scheduledAt: new Date(Date.now() + days * 86_400_000).toISOString(),
      sellerId: 'juan',
      sellerName: 'Juan',
      isGenerated: () => true,
    })) as unknown as VisitEntity[];
    await openTasks();
    await act(async () =>
      router.push('/visit/new?customerId=customer-1&type=ORDER&parentVisitId=none'),
    );

    await fireEvent.press(screen.getByTestId('new-visit-next'));

    expect(screen.getByText(/ya tiene una tarea para ese día/)).toBeTruthy();
    expect(screen.queryByTestId('active-visit-confirm')).toBeNull();
    expect(mockSchedule).not.toHaveBeenCalled();
  });
});
