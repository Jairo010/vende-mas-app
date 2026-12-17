import * as ImagePicker from 'expo-image-picker';
import type { ICameraPort } from '@/core/ports/camera.port';
import type { CameraCaptureResult } from '@/core/types/media.types';

/** Store photos are evidence, not art: compressed to keep uploads light on mobile data. */
const PHOTO_QUALITY = 0.6;

const OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  quality: PHOTO_QUALITY,
  allowsEditing: false,
  exif: false,
};

const toResult = (result: ImagePicker.ImagePickerResult): CameraCaptureResult => {
  const asset = result.canceled ? undefined : result.assets[0];
  return asset ? { status: 'CAPTURED', uri: asset.uri } : { status: 'CANCELLED' };
};

export const imagePickerCameraAdapter: ICameraPort = {
  takePhoto: async (): Promise<CameraCaptureResult> => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return { status: 'PERMISSION_DENIED' };

    return toResult(await ImagePicker.launchCameraAsync(OPTIONS));
  },
  // Compressed too: the picker then hands over JPEG or PNG, whatever the original was.
  pickPhoto: async (): Promise<CameraCaptureResult> =>
    toResult(await ImagePicker.launchImageLibraryAsync(OPTIONS)),
};
