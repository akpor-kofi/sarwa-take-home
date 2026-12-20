import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useSharedValue,
  useReducedMotion,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from './theme';
import { duration } from './foundations';

const AnimatedPath = Animated.createAnimatedComponent(Path);

// A flat line with one pulse, 70 × 32. The highlight travels along it.
const TRACE = 'M2 16H23C27 16 28 6 32 6C37 6 36 27 41 27C45 27 45 16 49 16H68';
const LENGTH = 92;
const DASH = 26;

export function Trace({ label = 'Loading more stocks' }: { label?: string }) {
  const reduced = useReducedMotion();
  const t = useTheme();
  const travel = useSharedValue(0);
  useEffect(() => {
    if (reduced) {
      travel.value = 0.5;
      return;
    }
    travel.value = withRepeat(
      withTiming(1, { duration: duration.trace, easing: Easing.inOut(Easing.cubic) }),
      -1,
    );
    return () => cancelAnimation(travel);
  }, [travel, reduced]);
  const props = useAnimatedProps(() => ({
    strokeDashoffset: DASH - travel.value * (LENGTH + DASH),
  }));
  return (
    <View
      accessible
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      style={{ height: 68, alignItems: 'center', paddingTop: 18 }}
    >
      <Svg width={70} height={32} viewBox="0 0 70 32">
        <Path
          d={TRACE}
          fill="none"
          stroke={t.traceTrack}
          strokeWidth={2.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <AnimatedPath
          d={TRACE}
          fill="none"
          stroke={t.traceStroke}
          strokeWidth={2.7}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={[DASH, LENGTH + DASH]}
          animatedProps={props}
        />
      </Svg>
    </View>
  );
}
