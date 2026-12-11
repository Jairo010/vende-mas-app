/** Phone permissions the app needs: GPS for visits and the route, the camera for photos. */
export const DEVICE_PERMISSIONS = ['location', 'camera'] as const;
export type DevicePermission = (typeof DEVICE_PERMISSIONS)[number];

/**
 * Where a permission stands: never asked, given, refused but the phone can still ask again, or
 * refused for good (only the phone settings can give it now).
 */
export type PermissionStatus = 'undetermined' | 'granted' | 'denied' | 'blocked';
