import { useMemo } from 'react';
import { useNavigation, useRouter } from 'expo-router';

/**
 * Longer than a screen takes to slide in: a second tap before that is the same tap repeated
 * (app ADR 0029). A slower second tap is caught by the screen no longer being in front.
 */
export const NAVIGATION_LOCK_MS = 500;

let lockedUntil = 0;

/**
 * Runs `go` unless another move ran a moment ago, anywhere in the app, or the screen asking is
 * no longer the one in front (the first tap already took the seller away from it).
 */
function once(inFront: () => boolean, go: () => void) {
  if (!inFront()) return;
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
  const navigation = useNavigation();
  return useMemo(() => {
    const inFront = () => navigation.isFocused();
    return {
      ...router,
      direct: router,
      push: (...args: Parameters<typeof router.push>) => once(inFront, () => router.push(...args)),
      navigate: (...args: Parameters<typeof router.navigate>) =>
        once(inFront, () => router.navigate(...args)),
      replace: (...args: Parameters<typeof router.replace>) =>
        once(inFront, () => router.replace(...args)),
      back: () => once(inFront, () => router.back()),
      dismiss: (...args: Parameters<typeof router.dismiss>) =>
        once(inFront, () => router.dismiss(...args)),
      dismissTo: (...args: Parameters<typeof router.dismissTo>) =>
        once(inFront, () => router.dismissTo(...args)),
      dismissAll: () => once(inFront, () => router.dismissAll()),
    };
  }, [router, navigation]);
}
