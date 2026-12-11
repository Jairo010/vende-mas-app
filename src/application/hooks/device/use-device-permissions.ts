import { useCallback } from 'react';
import type { IPermissionsPort } from '@/core/ports/permissions.port';
import {
  DEVICE_PERMISSIONS,
  type DevicePermission,
  type PermissionStatus,
} from '@/core/types/permission.types';
import { expoPermissionsAdapter } from '@/infrastructure/device/expo-permissions.adapter';

/**
 * The app's phone permissions (app ADR 0031): all of them are asked once after signing in, and
 * each action that needs one checks it first, asking again while the phone still can.
 */
export function useDevicePermissions(port: IPermissionsPort = expoPermissionsAdapter) {
  /** Granted already, or asked now when the phone can still show its dialog. */
  const ensure = useCallback(
    async (permission: DevicePermission): Promise<PermissionStatus> => {
      const current = await port.status(permission);
      if (current === 'granted' || current === 'blocked') return current;
      return port.request(permission);
    },
    [port],
  );

  /** The permissions never asked on this phone. */
  const unasked = useCallback(async (): Promise<DevicePermission[]> => {
    const statuses = await Promise.all(DEVICE_PERMISSIONS.map((p) => port.status(p)));
    return DEVICE_PERMISSIONS.filter((_, index) => statuses[index] === 'undetermined');
  }, [port]);

  /** Asks every permission not given yet, one dialog after the other. */
  const requestAll = useCallback(async (): Promise<void> => {
    for (const permission of DEVICE_PERMISSIONS) await ensure(permission);
  }, [ensure]);

  const openSettings = useCallback(() => port.openSettings(), [port]);

  return { ensure, unasked, requestAll, openSettings };
}
