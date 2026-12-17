import { act, renderHook } from '@testing-library/react-native';
import { useDevicePermissions } from '@/application/hooks/device/use-device-permissions';
import type { IPermissionsPort } from '@/core/ports/permissions.port';
import type { DevicePermission, PermissionStatus } from '@/core/types/permission.types';

function fakePort(
  statuses: Record<DevicePermission, PermissionStatus>,
  answers: Partial<Record<DevicePermission, PermissionStatus>> = {},
): jest.Mocked<IPermissionsPort> {
  return {
    status: jest.fn(async (permission) => statuses[permission]),
    request: jest.fn(async (permission) => answers[permission] ?? statuses[permission]),
    openSettings: jest.fn(async () => {}),
  };
}

describe('useDevicePermissions', () => {
  it('does not ask again for a permission already given', async () => {
    const port = fakePort({ location: 'granted', camera: 'granted' });
    const { result } = await renderHook(() => useDevicePermissions(port));
    await expect(result.current.ensure('location')).resolves.toBe('granted');
    expect(port.request).not.toHaveBeenCalled();
  });

  it('asks when never asked, and again after a refusal the phone can still ask', async () => {
    const port = fakePort(
      { location: 'undetermined', camera: 'denied' },
      { location: 'granted', camera: 'denied' },
    );
    const { result } = await renderHook(() => useDevicePermissions(port));
    await expect(result.current.ensure('location')).resolves.toBe('granted');
    await expect(result.current.ensure('camera')).resolves.toBe('denied');
    expect(port.request).toHaveBeenCalledTimes(2);
  });

  it('does not ask once the phone no longer can: only the settings give it', async () => {
    const port = fakePort({ location: 'blocked', camera: 'granted' });
    const { result } = await renderHook(() => useDevicePermissions(port));
    await expect(result.current.ensure('location')).resolves.toBe('blocked');
    expect(port.request).not.toHaveBeenCalled();
  });

  it('lists the permissions never asked and asks them one after the other', async () => {
    const port = fakePort({ location: 'undetermined', camera: 'undetermined' });
    const { result } = await renderHook(() => useDevicePermissions(port));
    await expect(result.current.unasked()).resolves.toEqual(['location', 'camera']);
    await act(() => result.current.requestAll());
    expect(port.request.mock.calls.map(([permission]) => permission)).toEqual([
      'location',
      'camera',
    ]);
  });

  it('lists nothing once every permission was answered, even if refused', async () => {
    const port = fakePort({ location: 'denied', camera: 'blocked' });
    const { result } = await renderHook(() => useDevicePermissions(port));
    await expect(result.current.unasked()).resolves.toEqual([]);
  });
});
