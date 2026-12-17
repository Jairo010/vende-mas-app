import type { CameraCaptureResult } from '../types/media.types';

/** Device camera and gallery. The returned file lives in a temporary cache. */
export interface ICameraPort {
  takePhoto(): Promise<CameraCaptureResult>;
  /** A picture already on the phone, chosen in the system picker (asks for no permission). */
  pickPhoto(): Promise<CameraCaptureResult>;
}
