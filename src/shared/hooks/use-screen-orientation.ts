import { useCallback, useEffect, useRef } from 'react';
import { requireOptionalNativeModule } from 'expo';
import { useFocusEffect } from 'expo-router';

type ScreenOrientationModule = typeof import('expo-screen-orientation');

/**
 * The orientation library, or null on an install built before it was added (app ADR 0028): there
 * the screen simply stays upright instead of the app failing.
 */
function orientationModule(): ScreenOrientationModule | null {
  if (!requireOptionalNativeModule('ExpoScreenOrientation')) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-screen-orientation') as ScreenOrientationModule;
}

/** Whether this install can turn the screen. */
export const canRotateScreen = (): boolean => orientationModule() !== null;

function lock(landscape: boolean) {
  const module = orientationModule();
  if (!module) return;
  const { lockAsync, OrientationLock } = module;
  lockAsync(landscape ? OrientationLock.LANDSCAPE : OrientationLock.PORTRAIT_UP).catch(() => {});
}

/**
 * While the screen is in focus, shows it lying down (`landscape`) or upright; on leaving it, the
 * app is upright again, as everywhere else. Switching while in focus turns it once, without going
 * upright in between.
 */
export function useScreenOrientation(landscape: boolean) {
  const focused = useRef(false);
  const wanted = useRef(landscape);
  wanted.current = landscape;

  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      lock(wanted.current);
      return () => {
        focused.current = false;
        lock(false);
      };
    }, []),
  );

  useEffect(() => {
    if (focused.current) lock(landscape);
  }, [landscape]);
}
