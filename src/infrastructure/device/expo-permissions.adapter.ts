import { Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import type { IPermissionsPort } from '@/core/ports/permissions.port';
import type { DevicePermission, PermissionStatus } from '@/core/types/permission.types';

interface ExpoPermission {
  granted: boolean;
  canAskAgain: boolean;
  status: string;
}

function toStatus(permission: ExpoPermission): PermissionStatus {
  if (permission.granted) return 'granted';
  if (permission.status === 'undetermined') return 'undetermined';
  return permission.canAskAgain ? 'denied' : 'blocked';
}

const get: Record<DevicePermission, () => Promise<ExpoPermission>> = {
  location: () => Location.getForegroundPermissionsAsync(),
  camera: () => ImagePicker.getCameraPermissionsAsync(),
};

const ask: Record<DevicePermission, () => Promise<ExpoPermission>> = {
  location: () => Location.requestForegroundPermissionsAsync(),
  camera: () => ImagePicker.requestCameraPermissionsAsync(),
};

/** Location (foreground only) through expo-location, camera through expo-image-picker. */
export const expoPermissionsAdapter: IPermissionsPort = {
  status: async (permission) => {
    try {
      return toStatus(await get[permission]());
    } catch {
      return 'denied';
    }
  },
  request: async (permission) => {
    try {
      return toStatus(await ask[permission]());
    } catch {
      return 'denied';
    }
  },
  openSettings: async () => {
    await Linking.openSettings().catch(() => {});
  },
};
