import type { DevicePermission, PermissionStatus } from '../types/permission.types';

/** The phone's permission dialogs and settings. Never throws: a failure reads as not granted. */
export interface IPermissionsPort {
  /** Where the permission stands, without asking. */
  status(permission: DevicePermission): Promise<PermissionStatus>;
  /** Shows the phone's dialog when it still can; otherwise returns the status as it is. */
  request(permission: DevicePermission): Promise<PermissionStatus>;
  /** Opens this app's page in the phone settings. */
  openSettings(): Promise<void>;
}
