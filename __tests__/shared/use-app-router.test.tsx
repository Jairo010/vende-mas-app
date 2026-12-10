import { renderHook } from '@testing-library/react-native';
import {
  NAVIGATION_LOCK_MS,
  resetNavigationLock,
  useAppRouter,
} from '@/shared/hooks/use-app-router';

const mockRouter = {
  push: jest.fn(),
  navigate: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  dismiss: jest.fn(),
  dismissTo: jest.fn(),
  dismissAll: jest.fn(),
  canGoBack: jest.fn(() => true),
};

const mockNavigation = { isFocused: jest.fn(() => true) };

jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useNavigation: () => mockNavigation,
}));

describe('useAppRouter (app ADR 0029)', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-10T15:00:00Z') });
    resetNavigationLock();
    jest.clearAllMocks();
  });
  afterEach(() => jest.useRealTimers());

  const router = async () => (await renderHook(() => useAppRouter())).result.current;

  it('opens a screen once for a double tap', async () => {
    const { push } = await router();

    push('/(app)/history');
    push('/(app)/history');

    expect(mockRouter.push).toHaveBeenCalledTimes(1);
  });

  it('does not go back two screens, nor open while going back', async () => {
    const { back, push } = await router();

    back();
    back();
    push('/(app)/sync');

    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('ignores a slower second tap once the screen asking is no longer in front', async () => {
    const { push } = await router();

    push('/(app)/history');
    jest.advanceTimersByTime(NAVIGATION_LOCK_MS * 2);
    mockNavigation.isFocused.mockReturnValueOnce(false);
    push('/(app)/history');

    expect(mockRouter.push).toHaveBeenCalledTimes(1);
  });

  it('lets the next move through once the screen is in', async () => {
    const { push, back } = await router();

    push('/(app)/history');
    jest.advanceTimersByTime(NAVIGATION_LOCK_MS);
    back();

    expect(mockRouter.push).toHaveBeenCalledTimes(1);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('leaves alone what only asks, and the moves the app makes in a row', async () => {
    const appRouter = await router();

    appRouter.back();
    appRouter.direct.replace('/(app)/(tabs)/agenda');

    expect(appRouter.canGoBack()).toBe(true);
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
  });
});
