import { useState, type ReactNode } from 'react';
import { Platform, StyleSheet } from 'react-native';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { OnScreen } from '@/shared/hooks/use-market';

interface Props {
  index: number;
  active: boolean;
  progress: SharedValue<number>;
  width: number;
  children: ReactNode;
}

/** Keeps its list and scroll position, and pauses prices while it is off screen. */
export function TabPage({ index, active, progress, width, children }: Props) {
  const [onScreen, setOnScreen] = useState(active);
  useAnimatedReaction(
    () => Math.abs(progress.value - index) < 1,
    (showing, before) => {
      if (showing !== before) scheduleOnRN(setOnScreen, showing);
    },
  );
  const style = useAnimatedStyle(() => {
    const offset = index - progress.value;
    const transform = [{ translateX: offset * width }];
    if (Platform.OS !== 'web') return { transform };
    // Exclude the other page from the browser's tab order.
    return { transform, visibility: Math.abs(offset) < 1 ? 'visible' : 'hidden' };
  });
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, style]}
      pointerEvents={active ? 'auto' : 'none'}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      aria-hidden={!active}
    >
      <OnScreen value={onScreen}>{children}</OnScreen>
    </Animated.View>
  );
}
