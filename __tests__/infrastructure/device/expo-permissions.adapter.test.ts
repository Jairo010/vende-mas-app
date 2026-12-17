import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { expoPermissionsAdapter } from '@/infrastructure/device/expo-permissions.adapter';

const getLocation = Location.getForegroundPermissionsAsync as jest.Mock;
const askCamera = ImagePicker.requestCameraPermissionsAsync as jest.Mock;

describe('expoPermissionsAdapter', () => {
  afterEach(() => jest.clearAllMocks());

  it.each([
    [{ status: 'granted', granted: true, canAskAgain: true }, 'granted'],
    [{ status: 'undetermined', granted: false, canAskAgain: true }, 'undetermined'],
    [{ status: 'denied', granted: false, canAskAgain: true }, 'denied'],
    [{ status: 'denied', granted: false, canAskAgain: false }, 'blocked'],
  ])('reads %j as %s', async (answer, expected) => {
    getLocation.mockResolvedValueOnce(answer);
    await expect(expoPermissionsAdapter.status('location')).resolves.toBe(expected);
  });

  it('asks the camera through the image picker', async () => {
    askCamera.mockResolvedValueOnce({ status: 'denied', granted: false, canAskAgain: false });
    await expect(expoPermissionsAdapter.request('camera')).resolves.toBe('blocked');
    expect(askCamera).toHaveBeenCalledTimes(1);
  });

  it('reads a failure as not given, never throws', async () => {
    getLocation.mockRejectedValueOnce(new Error('no module'));
    await expect(expoPermissionsAdapter.status('location')).resolves.toBe('denied');
  });
});
