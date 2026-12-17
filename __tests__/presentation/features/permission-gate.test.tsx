import { Alert } from 'react-native';
import { renderHook } from '@testing-library/react-native';
import type { PermissionStatus } from '@/core/types/permission.types';
import { usePermissionGate } from '@/presentation/features/permissions/use-permission-gate';
import { es } from '@/shared/i18n/es';

const mockEnsure = jest.fn<Promise<PermissionStatus>, [string]>();
const mockOpenSettings = jest.fn();
jest.mock('@/application/hooks/device/use-device-permissions', () => ({
  useDevicePermissions: () => ({ ensure: mockEnsure, openSettings: mockOpenSettings }),
}));

type AlertButtons = { text: string; onPress?: () => void }[];

describe('usePermissionGate', () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  afterEach(() => jest.clearAllMocks());

  it('lets the action through with the permission, without a message', async () => {
    mockEnsure.mockResolvedValueOnce('granted');
    const { result } = await renderHook(() => usePermissionGate());
    await expect(result.current('location', 'startVisit')).resolves.toBe(true);
    expect(alert).not.toHaveBeenCalled();
  });

  it('stops the action after a refusal and offers to ask again', async () => {
    mockEnsure.mockResolvedValueOnce('denied');
    const { result } = await renderHook(() => usePermissionGate());
    await expect(result.current('location', 'startVisit')).resolves.toBe(false);

    const [title, message, buttons] = alert.mock.calls[0] as [string, string, AlertButtons];
    expect(title).toBe(es.permissions.requiredTitle.location);
    expect(message).toContain(es.permissions.actions.startVisit);
    expect(buttons.map((button) => button.text)).toEqual([
      es.permissions.cancel,
      es.permissions.allow,
    ]);
    mockEnsure.mockResolvedValueOnce('granted');
    buttons[1].onPress?.();
    expect(mockEnsure).toHaveBeenLastCalledWith('location');
  });

  it('once the phone no longer asks, sends the seller to the settings', async () => {
    mockEnsure.mockResolvedValueOnce('blocked');
    const { result } = await renderHook(() => usePermissionGate());
    await expect(result.current('camera', 'photo')).resolves.toBe(false);

    const [title, message, buttons] = alert.mock.calls[0] as [string, string, AlertButtons];
    expect(title).toBe(es.permissions.requiredTitle.camera);
    expect(message).toContain(es.permissions.actions.photo);
    expect(buttons[1].text).toBe(es.permissions.openSettings);
    buttons[1].onPress?.();
    expect(mockOpenSettings).toHaveBeenCalledTimes(1);
  });
});
