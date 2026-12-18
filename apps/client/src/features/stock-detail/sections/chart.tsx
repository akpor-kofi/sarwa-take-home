import { useCallback, useRef, useLayoutEffect, useId, useMemo, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  useReducedMotion,
  useDerivedValue,
  useAnimatedProps,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Line, Path, Rect, Stop } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import type { Period, Point } from '@/shared/data/types';
import { useTheme } from '@/shared/ui';
import { money } from '@/shared/format/money';
import { chartLayout, dateLabel, tickLabels } from '../model/measurements';

const LivePath = Animated.createAnimatedComponent(Path);
const LiveDot = Animated.createAnimatedComponent(Circle);

interface Props {
  points: Point[];
  preview: number[];
  period: Period;
  baseline: number;
  onSelect: (point: Point | null) => void;
}

// A selection keeps the observations and scale from gesture activation until release.
type Selection = { points: Point[]; index: number };

export function Chart({ points, preview, period, baseline, onSelect }: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const [selection, setSelection] = useState<Selection | null>(null);

  const latest = useRef(points);
  const held = useRef<Selection | null>(null);
  useLayoutEffect(() => {
    latest.current = points;
  }, [points]);
  const visible = selection?.points ?? points;
  const prices = useMemo(
    () => (visible.length ? visible.map((p) => p.priceMinor) : preview),
    [visible, preview],
  );
  const { prefix, coords, last, referenceY } = useMemo(
    () => chartLayout(prices, baseline, width),
    [prices, baseline, width],
  );
  const color =
    prices.at(-1) === baseline
      ? theme.muted
      : (prices.at(-1) ?? 0) > baseline
        ? theme.positive
        : theme.negative;
  const cursor = selection && coords[selection.index];
  const selected = selection && visible[selection.index];
  // Only the live segment moves. Keep all historical samples fixed while the price rolls.
  const immediate = reduced || !!cursor || prices.length < 2;
  const y = useDerivedValue(() => (immediate ? last.y : withTiming(last.y, { duration: 220 })));
  const line = useDerivedValue(() => prefix + y.value + ' H' + width);
  const stroke = useAnimatedProps(() => ({ d: line.value }));
  const area = useAnimatedProps(() => ({ d: line.value + ' V230 H0 Z' }));
  const dot = useAnimatedProps(() => ({ cy: y.value }));
  const halo = useAnimatedProps(() => ({ cy: y.value }));
  const gradient = 'shade' + useId().replace(/[^a-z0-9]/gi, '');
  const labels = useMemo(() => tickLabels(visible, period, width), [visible, period, width]);
  const select = useCallback(
    (index: number) => {
      const current = held.current;
      const series = current?.points ?? latest.current;
      if (!series.length) return;
      const next = Math.max(0, Math.min(series.length - 1, index));
      if (current?.index === next) return;
      if (!current && !reduced && Platform.OS !== 'web')
        void Haptics.selectionAsync().catch(() => {});
      held.current = { points: series, index: next };
      setSelection(held.current);
      onSelect(series[next]);
    },
    [onSelect, reduced],
  );
  const clear = useCallback(() => {
    held.current = null;
    setSelection(null);
    onSelect(null);
  }, [onSelect]);
  const enabled = points.length > 0;
  const pan = useMemo(() => {
    const inspect = ({ x }: { x: number }) =>
      select(
        Math.round(
          (x / Math.max(1, width - 14)) * ((held.current?.points ?? latest.current).length - 1),
        ),
      );
    // Gesture registration stores these handlers. Only pointer events read the refs.
    /* eslint-disable react-hooks/refs */
    return Gesture.Pan()
      .runOnJS(true)
      .enabled(enabled)
      .hitSlop({ left: -24 })
      .activeOffsetX([-4, 4])
      .failOffsetY([-10, 10])
      .maxPointers(1)
      .onStart(inspect)
      .onUpdate(inspect)
      .onFinalize(clear);
    /* eslint-enable react-hooks/refs */
  }, [width, enabled, select, clear]);
  const markerWidth = period === '1W' ? 168 : 120;
  return (
    <Animated.View
      entering={reduced ? undefined : FadeIn.duration(240)}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ height: 280 }}
    >
      {cursor && selected && (
        <Text
          maxFontSizeMultiplier={1.25}
          style={{
            left: Math.max(0, Math.min(width - markerWidth, cursor.x - markerWidth / 2)),
            width: markerWidth,
            position: 'absolute',
            textAlign: 'center',
            fontFamily: 'Inter_600SemiBold',
            fontSize: 13,
            color: theme.ink,
            top: 8,
          }}
        >
          {dateLabel(selected.time, period, true)}
        </Text>
      )}
      <GestureDetector gesture={pan} touchAction="pan-y">
        <View
          style={{ marginTop: 34, height: 230 }}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Historical prices"
          accessibilityHint="Adjust to inspect prices. Activate to return to the latest price."
          accessibilityValue={{
            text: selected
              ? dateLabel(selected.time, period, true) + ' ' + money(selected.priceMinor)
              : money(prices.at(-1) ?? 0),
          }}
          accessibilityActions={[
            { name: 'increment' },
            { name: 'decrement' },
            { name: 'activate' },
          ]}
          onAccessibilityAction={({ nativeEvent: { actionName } }) =>
            actionName === 'activate'
              ? clear()
              : select(
                  (selection?.index ?? points.length - 1) + (actionName === 'increment' ? 1 : -1),
                )
          }
        >
          {width > 0 && (
            <Svg width={width} height={230}>
              <Defs>
                <LinearGradient id={gradient} x1="0%" x2="0%" y1="0%" y2="100%">
                  <Stop offset="0" stopColor={color} stopOpacity={0.25} />
                  <Stop offset="1" stopColor={color} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <LivePath animatedProps={area} fill={'url(#' + gradient + ')'} />
              <Line
                x1={0}
                x2={width}
                y1={referenceY}
                y2={referenceY}
                stroke={theme.muted}
                strokeOpacity={0.52}
                strokeDasharray="3 4"
              />
              <LivePath
                animatedProps={stroke}
                fill="none"
                stroke={color}
                strokeWidth={2.25}
                strokeLinejoin="round"
              />
              {!cursor && (
                <LiveDot cx={last.x} animatedProps={halo} r={10} fill={color} opacity={0.19} />
              )}
              <LiveDot cx={last.x} animatedProps={dot} r={4} fill={color} />
              {cursor && (
                <>
                  <Rect
                    x={cursor.x}
                    width={width - cursor.x}
                    height={230}
                    fill={theme.bg}
                    opacity={0.67}
                  />
                  <Line
                    x1={cursor.x}
                    x2={cursor.x}
                    y1={0}
                    y2={216}
                    stroke={theme.ink}
                    strokeOpacity={0.46}
                  />
                  <Circle
                    cx={cursor.x}
                    cy={cursor.y}
                    r={7}
                    fill={theme.ink}
                    stroke={theme.bg}
                    strokeWidth={3}
                  />
                </>
              )}
            </Svg>
          )}
        </View>
      </GestureDetector>
      {labels.map(({ text, ratio }) => (
        <Text
          key={text}
          maxFontSizeMultiplier={1.15}
          style={{
            position: 'absolute',
            top: 261,
            left: ratio === 0 ? 20 : ratio === 1 ? width - 90 : ratio * (width - 14) - 35,
            width: 70,
            fontSize: 12,
            fontFamily: 'Inter_400Regular',
            color: theme.muted,
            textAlign: ratio === 0 ? 'left' : ratio === 1 ? 'right' : 'center',
          }}
        >
          {text}
        </Text>
      ))}
    </Animated.View>
  );
}
