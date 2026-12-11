import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDevicePermissions } from '@/application/hooks/device/use-device-permissions';
import { DEVICE_PERMISSIONS } from '@/core/types/permission.types';
import { Button } from '@/presentation/components/ui/button';
import { PermissionsIntro } from '@/presentation/features/permissions/permissions-intro';
import { useAppRouter } from '@/shared/hooks/use-app-router';
import { es } from '@/shared/i18n/es';

/**
 * Shown after signing in while a permission was never asked (app ADR 0031): says what each one
 * is for, then the phone asks them one after the other. A refusal does not stop the app here:
 * the action that needs the permission asks again.
 */
export default function PermissionsScreen() {
  const router = useAppRouter();
  const insets = useSafeAreaInsets();
  const { requestAll } = useDevicePermissions();
  const [asking, setAsking] = useState(false);

  const proceed = async () => {
    setAsking(true);
    try {
      await requestAll();
    } finally {
      setAsking(false);
      router.back();
    }
  };

  return (
    <View
      className="flex-1 bg-background"
      style={{ paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }}
    >
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, flexGrow: 1 }}>
        <PermissionsIntro permissions={DEVICE_PERMISSIONS} />
      </ScrollView>
      <View className="px-5 pt-3">
        <Button testID="permissions-continue" isLoading={asking} onPress={() => void proceed()}>
          {es.permissions.onboarding.continue}
        </Button>
      </View>
    </View>
  );
}
