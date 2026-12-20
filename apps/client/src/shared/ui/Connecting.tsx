import { useEffect, useState } from 'react';
import { AppState, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useStore } from '../data/state';
import { useTheme } from './theme';
import { duration, fixed, font, layout, radius, space, typography } from './foundations';

const label = 'Connecting';
const cycle = duration.connecting;

function Link({ phase, right = false }: { phase: SharedValue<number>; right?: boolean }) {
  const { link } = useTheme();
  const style = useAnimatedStyle(() => {
    const gap = interpolate(phase.value, [0, 0.24, 0.73, 1], [1, 0, 0, 1]);
    return {
      opacity: 1 - gap * 0.52,
      transform: [{ translateX: (right ? 2.5 : -2.5) * gap }],
    };
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 26 24">
        <Path
          d={right ? 'M14 8h3a4 4 0 0 1 0 8h-3M17 12h-5' : 'M12 8H9a4 4 0 0 0 0 8h3M9 12h5'}
          fill="none"
          stroke={link}
          strokeWidth={2.1}
          strokeLinecap="round"
        />
      </Svg>
    </Animated.View>
  );
}

function Letter({
  phase,
  index,
  base,
  highlight,
}: {
  phase: SharedValue<number>;
  index: number;
  base: string;
  highlight: string;
}) {
  // Move a band of ink across the stationary letters after the links meet.
  const style = useAnimatedStyle(() => {
    const center = interpolate(phase.value, [0.24, 0.76], [-3, label.length + 2]);
    const strength = Math.max(0, 1 - Math.abs(center - index) / 3);
    return {
      color: interpolateColor(strength, [0, 1], [base, highlight]),
    };
  });
  return (
    <Animated.Text maxFontSizeMultiplier={1.2} style={[styles.letter, style]}>
      {label[index]}
    </Animated.Text>
  );
}

export function Connecting() {
  const t = useTheme();
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const phase = useSharedValue(0.25);
  const [open, setOpen] = useState(false);
  const refresh = useStore((s) => s.refresh);

  useEffect(() => {
    if (reduced || !focused || open) return;
    const update = (state: string) => {
      cancelAnimation(phase);
      if (state === 'active') {
        phase.value = 0;
        phase.value = withRepeat(withTiming(1, { duration: cycle, easing: Easing.linear }), -1);
      }
    };
    const listener = AppState.addEventListener('change', update);
    update(AppState.currentState ?? 'active');
    return () => {
      listener.remove();
      cancelAnimation(phase);
      phase.value = 0.25;
    };
  }, [phase, reduced, focused, open]);

  if (!focused) return null;
  const close = () => setOpen(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Show connection details and retry"
        accessibilityLiveRegion="polite"
        style={styles.status}
        onPress={() => setOpen(true)}
      >
        <View aria-hidden style={styles.links}>
          <Link phase={phase} />
          <Link phase={phase} right />
        </View>
        <View aria-hidden style={styles.word}>
          {Array.from(label, (_, index) => (
            <Letter
              key={index}
              index={index}
              phase={phase}
              base={t.shimmerBase}
              highlight={t.shimmerHighlight}
            />
          ))}
        </View>
      </Pressable>
      {open && (
        <Modal transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={close}>
          <View style={styles.overlay}>
            <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={close} />
            <View style={[styles.panel, { backgroundColor: t.bg, borderColor: t.divider }]}>
              <Text style={[styles.heading, { color: t.ink }]}>Live prices paused</Text>
              <Text style={{ color: t.muted }}>We’ll keep trying to reconnect.</Text>
              <View style={styles.actions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    close();
                    refresh();
                  }}
                >
                  <Text style={[styles.action, { color: t.accent, backgroundColor: t.track }]}>
                    Retry now
                  </Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={close}>
                  <Text style={[styles.action, { color: t.accent }]}>Dismiss</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minWidth: 128,
    minHeight: layout.controlHeight,
  },
  links: { width: 20, height: 18 },
  word: { flexDirection: 'row' },
  letter: { ...typography.status },
  overlay: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: fixed.dialogOverlay,
    paddingTop: 108,
    paddingHorizontal: space.lg,
  },
  panel: { width: '100%', maxWidth: 358, borderRadius: 19, padding: 17, gap: 6 },
  heading: { fontFamily: font.semibold, fontSize: 16 },
  actions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  action: {
    fontFamily: font.semibold,
    paddingHorizontal: space.lg,
    lineHeight: layout.controlHeight,
    borderRadius: radius.control,
    overflow: 'hidden',
  },
});
