import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { Star } from 'lucide-react-native';
import { ActionButton } from '@/shared/ui/ActionButton';
import { useOnScreen } from '@/shared/hooks/use-market';
import { useTheme } from '@/shared/ui';
import { duration, font, layout, radius, space, typography } from '@/shared/ui/foundations';

const SESSION =
  'M2 52L10 48L17 55L25 44L32 49L40 38L47 45L55 41L62 47L70 34L78 40L85 30L93 37L101 33L108 41L116 28L124 35L131 24L139 31L147 26L154 34L162 20L170 27L177 17L185 25L193 19L200 23L208 14L215 18L221 12';

/** Shows a small stock detail card and taps its star twice, then rests. */
export function EmptyWatchlist({ onBrowse }: { onBrowse: () => void }) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const onScreen = useOnScreen();
  const time = useSharedValue(0);
  useEffect(() => {
    if (reduced || !onScreen) return;
    time.value = 0;
    time.value = withDelay(
      500,
      withRepeat(withTiming(1, { duration: duration.watchlistDemo, easing: Easing.linear }), 2),
    );
  }, [reduced, onScreen, time]);

  const saved = useAnimatedStyle(() => ({
    opacity: interpolate(time.value, [0.38, 0.42, 0.86, 0.94], [0, 1, 1, 0], 'clamp'),
    transform: [{ scale: interpolate(time.value, [0.38, 0.44, 0.5], [0.7, 1.15, 1], 'clamp') }],
  }));
  const ripple = useAnimatedStyle(() => ({
    opacity: interpolate(time.value, [0.36, 0.4, 0.6], [0, 1, 0], 'clamp'),
    transform: [{ scale: interpolate(time.value, [0.36, 0.6], [0.7, 1.15], 'clamp') }],
  }));
  const touch = useAnimatedStyle(() => {
    const away = interpolate(time.value, [0.08, 0.32], [22, 0], 'clamp');
    return {
      opacity: interpolate(time.value, [0.08, 0.2, 0.44, 0.54], [0, 1, 1, 0], 'clamp'),
      transform: [
        { translateX: away },
        { translateY: away },
        { scale: interpolate(time.value, [0.32, 0.37, 0.44], [1, 0.82, 1], 'clamp') },
      ],
    };
  });

  return (
    <View style={styles.root}>
      <View
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        style={[styles.card, { backgroundColor: t.bg, borderColor: t.traceTrack }]}
      >
        <Text style={[styles.symbol, { color: t.ink }]}>AAPL</Text>
        <Text style={[styles.price, { color: t.ink }]}>$224.62</Text>
        <Text style={[styles.change, { color: t.traceStroke }]}>+$4.06 (+1.84%)</Text>
        <Svg width={226} height={70} viewBox="0 0 226 70" style={styles.session}>
          <Path
            d={SESSION}
            fill="none"
            stroke={t.traceStroke}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
        <View style={[styles.marker, { backgroundColor: t.traceStroke }]} />
        <View style={[styles.starSurface, { backgroundColor: t.skeleton }]}>
          <Star size={24} strokeWidth={1.7} color={t.emptyDescription} />
          <Animated.View style={[StyleSheet.absoluteFill, styles.center, saved]}>
            <Star size={24} strokeWidth={1.7} color="#E6A124" fill="#E6A124" />
          </Animated.View>
        </View>
        <Animated.View style={[styles.ripple, ripple]} />
        <Animated.View
          style={[styles.touch, { backgroundColor: t.touchIndicator, borderColor: t.bg }, touch]}
        />
      </View>
      <Text accessibilityRole="header" style={[styles.title, { color: t.ink }]}>
        Keep an eye on stocks
      </Text>
      <Text style={[styles.body, { color: t.emptyDescription }]}>
        {'Open a stock and tap the star in the\ntop right to track its price here.'}
      </Text>
      <ActionButton
        label="Browse stocks"
        variant="browse"
        onPress={onBrowse}
        style={styles.button}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', paddingTop: 96, paddingHorizontal: 15, paddingBottom: 32 },
  center: { alignItems: 'center', justifyContent: 'center' },
  card: { width: 228, height: 192, borderRadius: 24, borderWidth: 1 },
  symbol: {
    position: 'absolute',
    left: 17,
    top: 14,
    ...typography.action,
    lineHeight: 23,
  },
  price: {
    position: 'absolute',
    left: 17,
    top: 42,
    fontFamily: font.semibold,
    fontSize: 27,
    lineHeight: 36,
  },
  change: {
    position: 'absolute',
    left: 17,
    top: 78,
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 19,
  },
  session: { position: 'absolute', left: 0, top: 109 },
  marker: { position: 'absolute', left: 217, top: 117, width: 8, height: 8, borderRadius: 4 },
  starSurface: {
    position: 'absolute',
    left: 177,
    top: 5,
    width: layout.controlHeight,
    height: layout.controlHeight,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ripple: {
    position: 'absolute',
    left: 172,
    top: 0,
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 2,
    borderColor: '#E6A12499',
  },
  touch: {
    position: 'absolute',
    left: 195,
    top: 23,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 3,
  },
  title: {
    marginTop: 27,
    fontFamily: font.semibold,
    fontSize: 23,
    lineHeight: 34,
    textAlign: 'center',
  },
  body: {
    marginTop: 9,
    ...typography.body,
    textAlign: 'center',
  },
  button: { width: 170, marginTop: space.xl },
});
