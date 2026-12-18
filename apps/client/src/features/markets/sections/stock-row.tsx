import { memo, useEffect } from 'react';
import { Pressable, useWindowDimensions, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Star } from 'lucide-react-native';
import { useHistory } from '@/shared/hooks/use-history';
import { useQuote } from '@/shared/hooks/use-market';
import type { Stock, WatchItem } from '@/shared/data/types';
import { AnimatedPrice, Logo, Sparkline, useTheme } from '@/shared/ui';
import { money } from '@/shared/format/money';
import { percent } from '../model/format';

export const ROW = 75;

type Props = {
  symbol: string;
  /** Price the stock had when it was added. Set only for "Since added". */
  saved?: WatchItem;
  starred: boolean;
  last: boolean;
  onPress: (symbol: string) => void;
};

export const StockRow = memo(function StockRow({ symbol, saved, starred, last, onPress }: Props) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const live = useQuote(symbol);
  if (!live) return null;
  const base = saved?.referencePriceMinor ?? live.previousCloseMinor;
  const sparkWidth = Math.max(36, Math.min(73, width - 278));
  const change = percent(live.priceMinor, base);
  const price = money(live.priceMinor);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${live.name}, ${price}, ${change}${starred ? ', in watchlist' : ''}`}
      onPress={() => onPress(live.symbol)}
      style={({ pressed }) => [styles.row, { backgroundColor: t.bg, opacity: pressed ? 0.6 : 1 }]}
    >
      <View style={styles.logo}>
        <Logo symbol={live.symbol} size={40} />
      </View>
      <View style={styles.names}>
        <View style={styles.symbolLine}>
          <Text
            maxFontSizeMultiplier={1.15}
            numberOfLines={1}
            style={[styles.symbol, { color: t.ink }]}
          >
            {live.symbol}
          </Text>
          {starred && <Star size={13} color="#D99B27" fill="#D99B27" style={styles.star} />}
        </View>
        <Text
          maxFontSizeMultiplier={1.2}
          numberOfLines={1}
          style={[styles.name, { color: t.muted }]}
        >
          {live.name}
        </Text>
      </View>
      <View style={[styles.spark, { width: sparkWidth }]}>
        {saved ? (
          <SavedSpark stock={live} saved={saved} width={sparkWidth} />
        ) : (
          live.sparkline.length > 1 && (
            <Sparkline values={live.sparkline} baseline={base} width={sparkWidth} height={36} />
          )
        )}
      </View>
      <View style={[styles.quote, width < 350 && { width: 91 }]}>
        {/* A recycled row must never animate from the previous stock's price. */}
        <AnimatedPrice
          key={symbol}
          maxFontSizeMultiplier={1.1}
          text={price}
          style={[
            styles.price,
            { color: t.ink, fontSize: Math.min(17, (width < 350 ? 119 : 138) / price.length) },
          ]}
        />
        <Text
          maxFontSizeMultiplier={1.2}
          numberOfLines={1}
          style={[
            styles.change,
            {
              color: change.startsWith('−')
                ? t.negative
                : change.startsWith('+')
                  ? t.positive
                  : t.muted,
            },
          ]}
        >
          {change}
        </Text>
      </View>
      {!last && <View style={[styles.divider, { backgroundColor: t.divider }]} />}
    </Pressable>
  );
});

function SavedSpark({ stock, saved, width }: { stock: Stock; saved: WatchItem; width: number }) {
  const { points } = useHistory(stock.symbol, '1D', saved.addedAt);
  const values = [saved.referencePriceMinor, ...points.map((p) => p.priceMinor)];
  if (values.length === 1) values.push(stock.priceMinor);
  return <Sparkline values={values} baseline={saved.referencePriceMinor} width={width} />;
}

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
      withTiming(0.45, { duration: 800, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [pulse]);
  const style = useAnimatedStyle(() => ({ opacity: pulse.value }));
  const fill = { backgroundColor: t.dark ? '#232B28' : '#EDF0EE', borderRadius: 20 };
  return (
    <Animated.View accessibilityLabel="Loading stocks" style={style}>
      {Array.from({ length: count }, (_, i) => {
        const [symbol, name] = NAME_WIDTHS[i % 3];
        return (
          <View key={i} style={styles.row}>
            <View
              style={[fill, { position: 'absolute', left: 21, top: 17, width: 40, height: 40 }]}
            />
            <View
              style={[fill, { position: 'absolute', left: 74, top: 20, width: symbol, height: 13 }]}
            />
            <View
              style={[fill, { position: 'absolute', left: 74, top: 43, width: name, height: 10 }]}
            />
            <View
              style={[fill, { position: 'absolute', right: 22, top: 20, width: 67, height: 13 }]}
            />
            <View
              style={[fill, { position: 'absolute', right: 22, top: 43, width: 47, height: 10 }]}
            />
          </View>
        );
      })}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { height: ROW, flexDirection: 'row' },
  logo: { position: 'absolute', left: 21, top: 17.5 },
  names: { marginLeft: 74, flex: 1, paddingRight: 3, paddingTop: 12.5 },
  symbolLine: { flexDirection: 'row', alignItems: 'center', height: 25 },
  symbol: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 17,
    lineHeight: 25,
    letterSpacing: -0.45,
    flexShrink: 1,
  },
  star: { marginLeft: 6, marginBottom: 1 },
  name: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 22 },
  spark: { width: 73, height: 36, marginTop: 19.5 },
  quote: { width: 105, marginRight: 22, paddingTop: 12.5, alignItems: 'flex-end' },
  price: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 17,
    lineHeight: 25,
    height: 25,
    letterSpacing: -0.45,
    textAlign: 'right',
  },
  change: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
    lineHeight: 22,
    letterSpacing: -0.2,
    textAlign: 'right',
  },
  divider: { position: 'absolute', left: 74, right: 22, bottom: 0, height: 1 },
});
