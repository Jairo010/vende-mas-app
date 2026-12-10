import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { SlideInRight } from 'react-native-reanimated';
import { X } from 'lucide-react-native';
import { es } from '@/shared/i18n/es';
import { formatDayLabel } from '@/shared/utils/date';
import { useThemeColors } from '@/theme';
import { AgendaDayDetails, type AgendaDayDetailsProps } from './agenda-day-sheet';
import { dayTense } from './day-summary';

/** Wide enough for a task card, narrow enough to leave most of the month in view. */
export const DAY_PANEL_WIDTH = 300;

export interface AgendaDayPanelProps extends AgendaDayDetailsProps {
  onClose: () => void;
}

/**
 * The day pressed in the month view lying down (app ADR 0028): there is no room under the month
 * nor height for a sheet, so it opens beside the month, which narrows and stays in view.
 */
export function AgendaDayPanel({ date, today, onClose, ...rest }: AgendaDayPanelProps) {
  const colors = useThemeColors();
  return (
    <Animated.View
      testID="agenda-day-panel"
      entering={SlideInRight.duration(200)}
      className="border-l border-border bg-card"
      style={{ width: DAY_PANEL_WIDTH }}
    >
      <View className="flex-row items-start justify-between gap-2 px-4 pb-2 pt-3">
        <View className="flex-1">
          <Text className="text-base font-bold text-foreground" numberOfLines={1}>
            {formatDayLabel(date)}
          </Text>
          <Text className="text-xs text-muted-foreground">
            {es.agenda.month.sheet.tense[dayTense(date, today)]}
          </Text>
        </View>
        <Pressable
          testID="agenda-day-panel-close"
          accessibilityRole="button"
          accessibilityLabel={es.common.close}
          onPress={onClose}
          hitSlop={8}
          className="h-8 w-8 items-center justify-center rounded-full active:bg-muted"
        >
          <X size={18} color={colors.mutedForeground} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        <AgendaDayDetails date={date} today={today} {...rest} />
      </ScrollView>
    </Animated.View>
  );
}
