import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useThemeColors } from '@/theme';

/** How tall the fade over the phone's buttons is. */
export const BOTTOM_FADE_HEIGHT = 28;

/**
 * Room a scroll needs at its end so its last row clears the phone's buttons and the fade
 * (`extra` adds air, or the height of a floating button).
 */
export function useBottomScrollPadding(extra = 16): number {
  return useSafeAreaInsets().bottom + BOTTOM_FADE_HEIGHT + extra;
}

/**
 * The end of a screen without a footer (app ADR 0031): the background covers the phone's own
 * buttons, and the list fades out just above them, so rows seem to leave through the bottom of the
 * screen instead of sliding under the buttons. Goes last, over the scroll; never takes touches.
 */
export function BottomEdge() {
  const { bottom } = useSafeAreaInsets();
  const colors = useThemeColors();
  return (
    <View
      pointerEvents="none"
      testID="bottom-edge"
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}
    >
      <Svg width="100%" height={BOTTOM_FADE_HEIGHT}>
        <Defs>
          <LinearGradient id="bottom-edge-fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.background} stopOpacity={0} />
            <Stop offset="1" stopColor={colors.background} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height={BOTTOM_FADE_HEIGHT} fill="url(#bottom-edge-fade)" />
      </Svg>
      <View style={{ height: bottom, backgroundColor: colors.background }} />
    </View>
  );
}
