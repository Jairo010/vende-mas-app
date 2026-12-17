import type { ReactNode } from 'react';
import { Pressable, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';

/** Room between the button and the end of the screen (or the top of the phone's buttons). */
const MARGIN = 24;
/** Height of the button, for the room a list leaves under its last row. */
export const FLOATING_BUTTON_HEIGHT = 56;

export interface FloatingActionButtonProps {
  /** What the button does: written on it, or only read aloud when `iconOnly`. */
  label: string;
  icon: ReactNode;
  onPress: () => void;
  /** Just the icon, round: for a list where a wide button would hide too much. */
  iconOnly?: boolean;
  /**
   * On a screen that reaches the bottom of the phone (no tab bar under it): stays above the
   * phone's own buttons.
   */
  overSystemBar?: boolean;
  testID?: string;
}

/** Main action of a screen, over its list, always in the same corner. */
export function FloatingActionButton({
  label,
  icon,
  onPress,
  iconOnly = false,
  overSystemBar = false,
  testID,
}: FloatingActionButtonProps) {
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        onPress();
      }}
      style={{
        bottom: MARGIN + (overSystemBar ? insets.bottom : 0),
        height: FLOATING_BUTTON_HEIGHT,
      }}
      className={`absolute right-5 flex-row items-center bg-primary shadow-lg active:opacity-90 ${
        iconOnly ? 'w-14 justify-center rounded-full' : 'rounded-2xl pl-4 pr-5'
      }`}
    >
      {icon}
      {iconOnly ? null : (
        <Text className="ml-2 text-base font-semibold text-primary-foreground">{label}</Text>
      )}
    </Pressable>
  );
}
