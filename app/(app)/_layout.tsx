import { useEffect, useRef } from 'react';
import { Stack, useRootNavigationState, useRouter } from 'expo-router';
import { useDevicePermissions } from '@/application/hooks/device/use-device-permissions';
import { useSyncRunner } from '@/application/hooks/sync/use-sync-runner';
import { useVisitDraftStore } from '@/stores/visit-draft.store';

/**
 * Once navigation is ready, on entering the signed-in area:
 * - a finished visit without its next one holds the seller (app ADR 0015): the app takes them
 *   back to it;
 * - then, while a phone permission was never asked, the permissions screen comes on top
 *   (app ADR 0031).
 */
function useOpeningScreens() {
  const router = useRouter();
  const ready = Boolean(useRootNavigationState()?.key);
  const opened = useRef(false);
  const { unasked } = useDevicePermissions();

  useEffect(() => {
    if (!ready || opened.current) return;
    opened.current = true;
    const visitId = useVisitDraftStore.getState().pendingFollowUpId;
    if (visitId) router.push({ pathname: '/(app)/visit/[id]', params: { id: visitId } });
    void unasked().then((permissions) => {
      if (permissions.length > 0) router.push('/(app)/permissions');
    });
  }, [ready, router, unasked]);
}

/**
 * Signed-in area: bottom tabs plus the stack screens opened from them. Keeps the device
 * in sync while it is mounted.
 */
export default function AppLayout() {
  useSyncRunner();
  useOpeningScreens();

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="day/[date]" />
      <Stack.Screen name="month" options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="history" />
      <Stack.Screen name="visit/[id]" />
      <Stack.Screen name="visit/new" options={{ presentation: 'modal' }} />
      <Stack.Screen name="order/new" options={{ presentation: 'modal' }} />
      <Stack.Screen name="order/[id]" />
      <Stack.Screen name="customer/[id]/index" />
      <Stack.Screen name="customer/[id]/billing" />
      <Stack.Screen name="route" />
      <Stack.Screen name="sync" />
      <Stack.Screen name="collections" />
      <Stack.Screen name="payment/new" options={{ presentation: 'modal' }} />
      <Stack.Screen name="payment/[id]" />
      <Stack.Screen name="permissions" options={{ presentation: 'modal', gestureEnabled: false }} />
    </Stack>
  );
}
