import { Text } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { QkwiLogo } from '@/presentation/components/common/qkwi-logo';
import { es } from '@/shared/i18n/es';

export function AuthHeader() {
  return (
    <Animated.View entering={FadeInDown.duration(600)} className="items-center justify-center mb-8">
      <QkwiLogo testID="auth-logo" variant="stacked" height={112} />

      <Text className="mt-4 text-center text-sm text-muted-foreground max-w-xs leading-5">
        {es.auth.loginSubtitle}
      </Text>
    </Animated.View>
  );
}
