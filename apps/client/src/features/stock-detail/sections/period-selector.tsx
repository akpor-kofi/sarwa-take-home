import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { LinearTransition, useReducedMotion } from 'react-native-reanimated';
import type { Period } from '@/shared/data/types';
import { useTheme } from '@/shared/ui';
import { duration, layout, typography } from '@/shared/ui/foundations';
import { periods } from '../model/measurements';

const options = Object.keys(periods) as Period[];
const pillPercent = 17;
const step = (100 - pillPercent) / (options.length - 1);

type Props = { value: Period; onChange: (period: Period) => void };

// Prices and chart scrubbing re-render the quote, but never change the period.
export const PeriodSelector = memo(function PeriodSelector({ value, onChange }: Props) {
  const t = useTheme();
  const reduced = useReducedMotion();
  return (
    <View style={styles.periods}>
      <Animated.View
        pointerEvents="none"
        layout={reduced ? undefined : LinearTransition.duration(duration.period)}
        style={[
          styles.pill,
          {
            left: `${options.indexOf(value) * step}%`,
            backgroundColor: t.selection,
          },
        ]}
      />
      {options.map((id) => {
        const active = value === id;
        return (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityLabel={periods[id]}
            accessibilityState={{ selected: active }}
            onPress={() => onChange(id)}
            style={styles.period}
          >
            <Text
              maxFontSizeMultiplier={1.4}
              style={{
                color: active ? t.onSelection : t.muted,
                ...typography.action,
              }}
            >
              {id}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  periods: {
    marginHorizontal: layout.gutter,
    marginTop: 21,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  period: {
    width: `${pillPercent}%`,
    minHeight: layout.controlHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: { position: 'absolute', top: 3, width: `${pillPercent}%`, height: 38, borderRadius: 20 },
});
