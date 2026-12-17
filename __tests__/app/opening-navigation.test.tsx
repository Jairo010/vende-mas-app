import { Text } from 'react-native';
import { act, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import AppLayout from '../../app/(app)/_layout';
import IndexScreen from '../../app/index';
import type { AuthUser } from '@/core/types/auth.types';
import { useAuthStore } from '@/stores/auth.store';
import { useThemeStore } from '@/stores/theme.store';

// The router's testing library puts its own Reanimated mock, without the logger the layout sets.
Object.assign(jest.requireMock('react-native-reanimated'), {
  configureReanimatedLogger: jest.fn(),
  ReanimatedLogLevel: { warn: 1 },
});
// eslint-disable-next-line @typescript-eslint/no-require-imports
const RootLayout = require('../../app/_layout').default as () => React.JSX.Element;

/** Never asked; after many reads it gives up, so a loop fails the test instead of hanging it. */
const neverAsked = async () => (mockStatus.mock.calls.length > 20 ? 'granted' : 'undetermined');
const mockStatus: jest.Mock<Promise<string>, []> = jest.fn(neverAsked);
let mockPermissionScreens = 0;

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
jest.mock('../../global.css', () => ({}));
jest.mock('@/shared/providers/app-providers', () => ({
  AppProviders: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/application/hooks/sync/use-sync-runner', () => ({ useSyncRunner: jest.fn() }));
jest.mock('@/infrastructure/device/expo-permissions.adapter', () => ({
  expoPermissionsAdapter: {
    status: () => mockStatus(),
    request: jest.fn(),
    openSettings: jest.fn(),
  },
}));

const page = (name: string) =>
  function Page() {
    return <Text>{name}</Text>;
  };

const branch = (id: string) => ({ id, name: id, code: id, isMain: false });
const user = (branches: ReturnType<typeof branch>[]) =>
  ({
    id: 'seller-1',
    name: 'Mateo',
    email: 'seller@test.ec',
    role: 'SELLER',
    companyId: null,
    company: null,
    branches,
  }) as unknown as AuthUser;

/** The route helpers live on what `renderRouter` returns, before it is awaited. */
let pathname: () => string;
const openApp = async (initialUrl = '/') => {
  const app = renderRouter(
    {
      _layout: RootLayout,
      index: IndexScreen,
      branch: page('branch'),
      '(auth)/login': page('login'),
      '(app)/_layout': AppLayout,
      '(app)/(tabs)/agenda': page('agenda'),
      '(app)/permissions': function Permissions() {
        mockPermissionScreens += 1;
        return <Text>permissions</Text>;
      },
    },
    { initialUrl },
  );
  pathname = () => app.getPathname();
  await app;
};

/** Answers every pending permission read at once. */
const chain = (a: (s: string) => void, b: (s: string) => void) => (status: string) => {
  a(status);
  b(status);
};

/** Time for the permission status and any further redirect. */
const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(300)));

describe('Opening the app (app ADR 0031)', () => {
  beforeEach(() => {
    // The layout names screens this test does not mount.
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockPermissionScreens = 0;
    mockStatus.mockClear();
    mockStatus.mockImplementation(neverAsked);
    useThemeStore.setState({ isHydrated: true });
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      isHydrated: true,
      activeBranchId: null,
    });
  });

  it('stays on the login without a session, with permissions never asked', async () => {
    await openApp();
    await settle();

    expect(pathname()).toBe('/login');
    expect(mockPermissionScreens).toBe(0);
  });

  it('asks for the permissions once, after signing in', async () => {
    await openApp();
    await settle();
    await act(async () => useAuthStore.getState().setUser(user([branch('b1')])));

    await waitFor(() => expect(pathname()).toBe('/permissions'));
    await settle();
    expect(pathname()).toBe('/permissions');
  });

  it('asks for them when it opens with a session', async () => {
    useAuthStore.getState().setUser(user([branch('b1')]));
    await openApp();

    await waitFor(() => expect(pathname()).toBe('/permissions'));
  });

  it('lets the seller choose the branch before asking for them', async () => {
    useAuthStore.getState().setUser(user([branch('b1'), branch('b2')]));
    await openApp();
    await settle();

    expect(pathname()).toBe('/branch');
    expect(mockPermissionScreens).toBe(0);
  });

  it('stays on the login when the session is read after the first render', async () => {
    useAuthStore.setState({ isHydrated: false });
    await openApp();
    await act(async () => useAuthStore.setState({ isHydrated: true }));
    await settle();

    expect(pathname()).toBe('/login');
    expect(mockPermissionScreens).toBe(0);
  });

  it('stays on the login when the app opens on an inner screen without a session', async () => {
    await openApp('/agenda');
    await settle();

    expect(pathname()).toBe('/login');
    expect(mockPermissionScreens).toBe(0);
  });

  it('stays on the login when the session ends while the permissions are being read', async () => {
    let answer = (_status: string) => {};
    mockStatus.mockImplementation(
      () => new Promise<string>((resolve) => (answer = chain(answer, resolve))),
    );
    useAuthStore.getState().setUser(user([branch('b1')]));
    await openApp();
    await act(async () => useAuthStore.getState().clearSession('SESSION_EXPIRED'));
    mockStatus.mockImplementation(neverAsked);
    await act(async () => answer('undetermined'));
    await settle();

    expect(pathname()).toBe('/login');
    expect(mockPermissionScreens).toBe(0);
  });
});
