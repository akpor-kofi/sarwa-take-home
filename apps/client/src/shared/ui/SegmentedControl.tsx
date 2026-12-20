import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { clamp, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { fixed, font, layout, radius, space, typography } from './foundations';
import { useTheme } from './theme';

type Props<T extends string> = {
  options: readonly [{ value: T; label: string }, ...{ value: T; label: string }[]];
  value: NoInfer<T>;
  onChange: (value: T) => void;
  /** Position between options, so the pill can follow a swipe. */
  progress: SharedValue<number>;
  width: number;
};

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  progress,
  width,
}: Props<T>) {
  const t = useTheme();
  const last = options.length - 1;
  const pillWidth = (width - 2 * space.xs) / options.length;
  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: clamp(progress.value, 0, last) * pillWidth }],
  }));
  return (
    <View accessibilityRole="tablist" style={[styles.capsule, { width, backgroundColor: t.track }]}>
      <Animated.View
        pointerEvents="none"
        style={[styles.pill, { width: pillWidth, backgroundColor: t.selected }, pillStyle]}
      />
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            aria-selected={selected}
            onPress={() => onChange(option.value)}
            style={styles.tab}
          >
            <Text
              maxFontSizeMultiplier={1.3}
              style={[
                styles.tabLabel,
                selected && styles.tabActive,
                { color: selected ? t.segmentActive : t.segmentInactive },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  capsule: {
    height: layout.controlHeight,
    borderRadius: radius.control,
    padding: space.xs,
    flexDirection: 'row',
  },
  pill: {
    position: 'absolute',
    left: space.xs,
    top: space.xs,
    height: layout.controlHeight - 2 * space.xs,
    borderRadius: 18,
    shadowColor: fixed.segmentShadow,
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabLabel: { ...typography.tab },
  tabActive: { fontFamily: font.semibold },
});
