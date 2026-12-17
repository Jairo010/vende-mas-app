import { useCallback } from 'react';
import { Alert } from 'react-native';
import { useDevicePermissions } from '@/application/hooks/device/use-device-permissions';
import type { DevicePermission } from '@/core/types/permission.types';
import { es } from '@/shared/i18n/es';

const t = es.permissions;
export type PermissionAction = keyof typeof t.actions;

/**
 * Lets an action through only with its permission (app ADR 0031). Without it, says why the
 * action needs it and offers to ask again, or to open the phone settings once the phone no longer
 * asks. Resolves true when the action can go on.
 */
export function usePermissionGate() {
  const { ensure, openSettings } = useDevicePermissions();

  return useCallback(
    async (permission: DevicePermission, action: PermissionAction): Promise<boolean> => {
      const status = await ensure(permission);
      if (status === 'granted') return true;

      const blocked = status === 'blocked';
      const message = (blocked ? t.blockedMessage : t.deniedMessage)(
        t.actions[action],
        t.names[permission],
      );
      Alert.alert(t.requiredTitle[permission], message, [
        { text: t.cancel, style: 'cancel' },
        blocked
          ? { text: t.openSettings, onPress: () => void openSettings() }
          : { text: t.allow, onPress: () => void ensure(permission) },
      ]);
      return false;
    },
    [ensure, openSettings],
  );
}
