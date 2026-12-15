/** Result of opening the camera or the gallery. */
export type CameraCaptureResult =
  { status: 'CAPTURED'; uri: string } | { status: 'CANCELLED' } | { status: 'PERMISSION_DENIED' };
