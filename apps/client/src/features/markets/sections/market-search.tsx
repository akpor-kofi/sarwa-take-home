import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, TextInput } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { ArrowLeft, Search } from 'lucide-react-native';
import { useConnecting } from '@/shared/hooks/use-market';
import { Connecting } from '@/shared/ui/Connecting';
import { useTheme } from '@/shared/ui';
import { SearchInput } from '@/shared/ui/SearchInput';
import { slide } from '@/shared/ui/slide';
import { styles } from '../styles';
import { duration, layout, radius, typography } from '@/shared/ui/foundations';

interface Props {
  width: number;
  top: number;
  collapse: SharedValue<number>;
  query: string;
  onChange: (value: string) => void;
  onClose: () => void;
}

export function MarketSearch({ width, top, collapse, query, onChange, onClose }: Props) {
  const t = useTheme();
  const [searching, setSearching] = useState(false);
  const slow = useConnecting();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const search = useSharedValue(0);
  const connecting = useSharedValue(0);
  const titleWidth = useSharedValue(127);
  useEffect(() => {
    connecting.value = withTiming(slow ? 1 : 0, { duration: duration.connectionFade });
  }, [slow, connecting]);

  // Start the reveal on touch-down, but only focus after a confirmed press.
  const opening = useRef(false);
  const previewSearch = () => {
    opening.current = true;
    search.value = withTiming(1, slide);
  };
  const cancelPreview = () => {
    requestAnimationFrame(() => {
      if (opening.current) {
        opening.current = false;
        search.value = withTiming(0, slide);
      }
    });
  };
  const openSearch = () => {
    if (!opening.current) search.value = withTiming(1, slide);
    opening.current = false;
    setSearching(true);
    input.current?.focus();
  };
  const closeSearch = () => {
    search.value = withTiming(0, slide);
    input.current?.blur();
    setSearching(false);
    onClose();
  };
  const titleStyle = useAnimatedStyle(() => {
    const p = collapse.value;
    const scale = interpolate(
      p,
      [0, 1],
      [1, typography.navigationTitle.fontSize / typography.screenTitle.fontSize],
    );
    return {
      opacity: (1 - search.value) * (1 - connecting.value),
      transform: [
        { translateX: p * (width / 2 - layout.gutter - titleWidth.value / 2) },
        { translateY: -13.5 * p - 4 * search.value },
        { scale },
      ],
    };
  });
  const connectingStyle = useAnimatedStyle(() => ({
    opacity: connecting.value * (1 - search.value),
    transform: [{ translateY: -13.5 * collapse.value }],
  }));
  const surfaceStyle = useAnimatedStyle(() => {
    const p = collapse.value;
    const closed = 42 - 6 * p;
    const height = closed + search.value * (layout.controlHeight - 8 * p - closed);
    return {
      height,
      top: top + 34 - 14 * p - height / 2,
    };
  });
  // Slide a full-width background under a rounded clip. The input never changes width.
  const reveal = useDerivedValue(
    () => (1 - search.value) * (width - layout.gutter * 2 - 42 + 6 * collapse.value),
  );
  const backgroundStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: reveal.value }],
  }));
  const iconStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: reveal.value + interpolate(search.value, [0, 1], [11 - 3 * collapse.value, 14]),
      },
    ],
  }));
  const magnifierStyle = useAnimatedStyle(() => ({ opacity: 1 - search.value }));
  const backStyle = useAnimatedStyle(() => ({ opacity: search.value }));
  const fieldStyle = useAnimatedStyle(() => ({ opacity: Math.max(0, search.value * 3 - 2) }));
  return (
    <>
      <Animated.Text
        accessibilityRole="header"
        aria-hidden={slow || searching}
        onLayout={(e) => (titleWidth.value = e.nativeEvent.layout.width)}
        maxFontSizeMultiplier={1.2}
        style={[styles.title, { top: top + 10, color: t.ink }, titleStyle]}
      >
        Markets
      </Animated.Text>
      {slow && !searching && (
        <Animated.View style={[styles.connecting, { top: top + 10 }, connectingStyle]}>
          <Connecting />
        </Animated.View>
      )}

      <Animated.View pointerEvents="box-none" style={[styles.surface, surfaceStyle]}>
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: t.subtleSurface, borderRadius: radius.control },
            backgroundStyle,
          ]}
        />
        <Animated.View pointerEvents="none" style={[styles.icon, iconStyle]}>
          <Animated.View style={magnifierStyle}>
            <Search size={20} color={t.ink} />
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, { justifyContent: 'center' }, backStyle]}>
            <ArrowLeft size={20} color={t.ink} />
          </Animated.View>
        </Animated.View>
        <SearchInput
          ref={input}
          active={searching}
          value={query}
          onChangeText={onChange}
          placeholder="Search stocks or symbols"
          fieldStyle={fieldStyle}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={searching ? 'Close search' : 'Search'}
          hitSlop={6}
          onPressIn={searching ? undefined : previewSearch}
          onPressOut={searching ? undefined : cancelPreview}
          onPress={searching ? closeSearch : openSearch}
          style={searching ? styles.back : styles.open}
        />
      </Animated.View>
    </>
  );
}
