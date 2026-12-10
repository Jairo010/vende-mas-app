import { useMemo } from 'react';
import { useRouter } from 'expo-router';

/**
 * Longer than a screen takes to slide in: a second tap before that is the same tap repeated
 * (app ADR 0029).
 */
export const NAVIGATION_LOCK_MS = 500;

let lockedUntil = 0;

/** Runs `go` unless another move ran a moment ago, anywhere in the app. */
function once(go: () => void) {
  const now = Date.now();
  if (now < lockedUntil) return;
  lockedUntil = now + NAVIGATION_LOCK_MS;
  go();
}

/** Lets the next move through at once (tests). */
export function resetNavigationLock() {
  lockedUntil = 0;
}

/**
 * The router of every screen: the same as Expo Router's, but a quick second tap (on a day, a
 * card, a button or back) does not open the screen twice or go back two screens (app ADR 0029).
 * Only the root layouts, which redirect by themselves and not on a tap, use Expo Router's own.
 */
export function useAppRouter(): ReturnType<typeof useRouter> & {
  /** Expo Router's own, for a move the app makes right after another one (not a tap). */
  direct: ReturnType<typeof useRouter>;
} {
  const router = useRouter();
  return useMemo(
    () => ({
      ...router,
      direct: router,
      push: (...args: Parameters<typeof router.push>) => once(() => router.push(...args)),
      navigate: (...args: Parameters<typeof router.navigate>) =>
        once(() => router.navigate(...args)),
      replace: (...args: Parameters<typeof router.replace>) => once(() => router.replace(...args)),
      back: () => once(() => router.back()),
      dismiss: (...args: Parameters<typeof router.dismiss>) => once(() => router.dismiss(...args)),
      dismissTo: (...args: Parameters<typeof router.dismissTo>) =>
        once(() => router.dismissTo(...args)),
      dismissAll: () => once(() => router.dismissAll()),
    }),
    [router],
  );
}
