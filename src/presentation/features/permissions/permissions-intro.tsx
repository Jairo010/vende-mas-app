import { Text, View } from 'react-native';
import { Camera, MapPin } from 'lucide-react-native';
import type { DevicePermission } from '@/core/types/permission.types';
import { es } from '@/shared/i18n/es';
import { useThemeColors } from '@/theme';

const t = es.permissions;
const ICONS = { location: MapPin, camera: Camera } as const;

/** What each permission is for, before the phone asks for it. */
export function PermissionsIntro({ permissions }: { permissions: readonly DevicePermission[] }) {
  const colors = useThemeColors();
  return (
    <View className="gap-4">
      <Text className="text-2xl font-bold text-foreground">{t.onboarding.title}</Text>
      <Text className="text-base leading-6 text-muted-foreground">{t.onboarding.description}</Text>
      {permissions.map((permission) => {
        const Icon = ICONS[permission];
        return (
          <View
            key={permission}
            testID={`permission-${permission}`}
            className="flex-row items-start gap-3 rounded-2xl border border-border bg-card p-4"
          >
            <View className="h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
              <Icon size={20} color={colors.primary} />
            </View>
            <View className="flex-1">
              <Text className="text-base font-semibold text-foreground">
                {t.items[permission].title}
              </Text>
              <Text className="mt-0.5 text-sm leading-5 text-muted-foreground">
                {t.items[permission].description}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}
