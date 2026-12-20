import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '@/shared/ui';
import { duration, layout } from '@/shared/ui/foundations';

const NAME_WIDTHS = [
  [42, 65],
  [51, 77],
  [60, 89],
] as const;

export function Skeletons({ count = 8 }: { count?: number }) {
  const t = useTheme();
  const pulse = useSharedValue(1);
  useEffect(() => {
    pulse.value = withRepeat(
      withTiming(0.45, { duration: duration.pulse, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [pulse]);
  const style = useAnimatedStyle(() => ({ opacity: pulse.value }));
  const fill = { backgroundColor: t.skeleton, borderRadius: 20 };
  return (
    <Animated.View accessibilityLabel="Loading stocks" style={style}>
      {Array.from({ length: count }, (_, i) => {
        const [symbol, name] = NAME_WIDTHS[i % NAME_WIDTHS.length];
        return (
          <View key={i} style={{ height: layout.stockRowHeight }}>
            <View
              style={[
                fill,
                {
                  position: 'absolute',
                  left: 21,
                  top: 17,
                  width: layout.logoSize,
                  height: layout.logoSize,
                },
              ]}
            />
            <View
              style={[fill, { position: 'absolute', left: 74, top: 20, width: symbol, height: 13 }]}
            />
            <View
              style={[fill, { position: 'absolute', left: 74, top: 43, width: name, height: 10 }]}
            />
            <View
              style={[
                fill,
                { position: 'absolute', right: layout.gutter, top: 20, width: 67, height: 13 },
              ]}
            />
            <View
              style={[
                fill,
                { position: 'absolute', right: layout.gutter, top: 43, width: 47, height: 10 },
              ]}
            />
          </View>
        );
      })}
    </Animated.View>
  );
}
