import { Pressable, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import { Check, ChevronDown, ChevronUp } from 'lucide-react-native';
import { useTheme } from '@/shared/ui';
import type { WatchItem } from '@/shared/data/types';
import { useWatchStocks } from '@/shared/hooks/use-market';
import { watchlistSummary, type WatchPeriod } from '../model/watchlist-summary';
import { styles, CAPSULE_LIFT, HEADER_LIFT, HEADER_WATCHLIST } from '../styles';
import { duration } from '@/shared/ui/foundations';

interface Position {
  top: number;
  collapse: SharedValue<number>;
}
interface SummaryProps extends Position {
  references: Map<string, WatchItem>;
  period: WatchPeriod;
  compact: boolean;
  menu: boolean;
  onToggle: () => void;
}
export function WatchlistSummary({
  references,
  period,
  compact,
  menu,
  onToggle,
  top,
  collapse,
}: SummaryProps) {
  const watched = useWatchStocks();
  const { up, down, flat, summaryLabel, periodLabel } = watchlistSummary(
    watched,
    references,
    period,
    compact,
  );
  const t = useTheme();
  const stripStyle = useAnimatedStyle(() => ({
    height: top + HEADER_WATCHLIST - HEADER_LIFT * collapse.value,
  }));
  const periodStyle = useAnimatedStyle(() => ({ top: top + 117 - CAPSULE_LIFT * collapse.value }));
  const barsStyle = useAnimatedStyle(() => ({ top: top + 161 - CAPSULE_LIFT * collapse.value }));
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.strip, { backgroundColor: t.bg }, stripStyle]}
    >
      <Animated.View pointerEvents="box-none" style={[styles.period, periodStyle]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${summaryLabel} ${periodLabel}. Change period`}
          accessibilityState={{ expanded: menu }}
          onPress={onToggle}
          style={styles.periodButton}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.15}
            style={[styles.breadth, { color: t.summaryText }]}
          >
            {summaryLabel}
          </Text>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.15}
            style={[styles.breadth, styles.breadthPeriod, { color: t.emphasis }]}
          >
            {periodLabel}
          </Text>
          {menu ? (
            <ChevronUp size={16} color={t.emphasis} />
          ) : (
            <ChevronDown size={16} color={t.emphasis} />
          )}
        </Pressable>
      </Animated.View>
      <Animated.View accessible={false} style={[styles.bars, barsStyle]}>
        {up > 0 && <View style={[styles.bar, { flex: up, backgroundColor: t.positive }]} />}
        {flat > 0 && <View style={[styles.bar, { flex: flat, backgroundColor: t.muted }]} />}
        {down > 0 && <View style={[styles.bar, { flex: down, backgroundColor: t.negative }]} />}
      </Animated.View>
      <View style={[styles.divider, { backgroundColor: t.divider }]} />
    </Animated.View>
  );
}
interface MenuProps extends Position {
  period: WatchPeriod;
  setPeriod: (value: WatchPeriod) => void;
  onClose: () => void;
}
export function PeriodMenu({ period, setPeriod, onClose, top, collapse }: MenuProps) {
  const t = useTheme();
  const menuStyle = useAnimatedStyle(() => ({ top: top + 172 - CAPSULE_LIFT * collapse.value }));
  return (
    <>
      <Pressable accessibilityLabel="Close period menu" style={styles.backdrop} onPress={onClose} />
      <Animated.View
        entering={FadeIn.duration(duration.menuEnter)}
        exiting={FadeOut.duration(duration.menuExit)}
        accessibilityRole="menu"
        style={[
          styles.menu,
          {
            backgroundColor: t.menu,
            borderColor: t.menuBorder,
            shadowColor: t.menuShadow,
            shadowOpacity: t.menuShadowOpacity,
          },
          menuStyle,
        ]}
      >
        {(['today', 'since'] as const).map((name, i) => (
          <Pressable
            key={name}
            accessibilityRole="menuitem"
            accessibilityState={{ selected: period === name }}
            onPress={() => {
              setPeriod(name);
              onClose();
            }}
            style={[styles.option, { top: 5 + i * 49 }]}
          >
            <Text
              maxFontSizeMultiplier={1.3}
              style={
                period === name
                  ? [styles.optionLabel, styles.optionChosen, { color: t.selection }]
                  : [styles.optionLabel, { color: t.ink }]
              }
            >
              {name === 'today' ? 'Today' : 'Since added'}
            </Text>
            {period === name && <Check size={19} color={t.selection} />}
          </Pressable>
        ))}
        <View style={[styles.menuDivider, { backgroundColor: t.divider }]} />
      </Animated.View>
    </>
  );
}
