import { useEffect, type ReactNode } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

const FADE_MS = 240;

export interface FadeInViewProps {
  children: ReactNode;
  className?: string;
}

/**
 * Content that takes the place of its skeleton: it fades in instead of popping up. A plain opacity,
 * not an entering animation, which may leave the view unseen when the screen turns. Without motion
 * when the phone asks for it.
 */
export function FadeInView({ children, className = '' }: FadeInViewProps) {
  const opacity = useSharedValue(0);

  useEffect(() => {
    opacity.value = withTiming(1, { duration: FADE_MS });
  }, [opacity]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View style={animatedStyle} className={className}>
      {children}
    </Animated.View>
  );
}
