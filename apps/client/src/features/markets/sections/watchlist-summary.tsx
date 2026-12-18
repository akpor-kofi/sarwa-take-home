import { Pressable, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import { Check, ChevronDown, ChevronUp } from 'lucide-react-native';
import { useTheme } from '@/shared/ui';
import type { watchlistSummary, WatchPeriod } from '../model/watchlist-summary';
import { styles, CAPSULE_LIFT } from '../styles';

interface Position {
  top: number;
  collapse: SharedValue<number>;
}
interface SummaryProps extends Position {
  summary: ReturnType<typeof watchlistSummary>;
  menu: boolean;
  onToggle: () => void;
}
export function WatchlistSummary({ summary, menu, onToggle, top, collapse }: SummaryProps) {
  const { up, down, flat, summaryLabel, periodLabel } = summary;
  const t = useTheme();
  const emphasis = t.dark ? '#A6E8C8' : '#085642';
  const periodStyle = useAnimatedStyle(() => ({ top: top + 117 - CAPSULE_LIFT * collapse.value }));
  const barsStyle = useAnimatedStyle(() => ({ top: top + 161 - CAPSULE_LIFT * collapse.value }));
  return (
    <>
      <Animated.View style={[styles.period, periodStyle]}>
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
            style={[styles.breadth, { color: t.dark ? '#B8C4BF' : '#45534C' }]}
          >
            {summaryLabel}
          </Text>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.15}
            style={[styles.breadth, styles.breadthPeriod, { color: emphasis }]}
          >
            {periodLabel}
          </Text>
          {menu ? (
            <ChevronUp size={16} color={emphasis} />
          ) : (
            <ChevronDown size={16} color={emphasis} />
          )}
        </Pressable>
      </Animated.View>
      <Animated.View accessible={false} style={[styles.bars, barsStyle]}>
        {up > 0 && <View style={[styles.bar, { flex: up, backgroundColor: t.positive }]} />}
        {flat > 0 && <View style={[styles.bar, { flex: flat, backgroundColor: t.muted }]} />}
        {down > 0 && <View style={[styles.bar, { flex: down, backgroundColor: t.negative }]} />}
      </Animated.View>
    </>
  );
}
interface MenuProps extends Position {
  period: WatchPeriod;
  setPeriod: (value: WatchPeriod) => void;
  onClose: () => void;
}
export function PeriodMenu({ period, setPeriod, onClose, top, collapse }: MenuProps) {
  const t = useTheme();
  const chosen = t.dark ? '#B2EED1' : '#073E32';
  const menuStyle = useAnimatedStyle(() => ({ top: top + 172 - CAPSULE_LIFT * collapse.value }));
  return (
    <>
      <Pressable accessibilityLabel="Close period menu" style={styles.backdrop} onPress={onClose} />
      <Animated.View
        entering={FadeIn.duration(140)}
        exiting={FadeOut.duration(100)}
        accessibilityRole="menu"
        style={[
          styles.menu,
          {
            backgroundColor: t.dark ? '#29322E' : '#FFFFFF',
            borderColor: t.dark ? '#414B46' : '#E8ECE9',
            shadowColor: t.dark ? '#000000' : '#0F251F',
            shadowOpacity: t.dark ? 0.44 : 0.15,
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
                  ? [styles.optionLabel, styles.optionChosen, { color: chosen }]
                  : [styles.optionLabel, { color: t.ink }]
              }
            >
              {name === 'today' ? 'Today' : 'Since added'}
            </Text>
            {period === name && <Check size={19} color={chosen} />}
          </Pressable>
        ))}
        <View style={[styles.menuDivider, { backgroundColor: t.divider }]} />
      </Animated.View>
    </>
  );
}
