import { memo } from 'react';
import { Pressable, useWindowDimensions, StyleSheet, Text, View } from 'react-native';
import { Star } from 'lucide-react-native';
import { useHistory } from '@/shared/hooks/use-history';
import { useQuote } from '@/shared/hooks/use-market';
import type { Stock, WatchItem } from '@/shared/data/types';
import { AnimatedPrice, Logo, Sparkline, useTheme } from '@/shared/ui';
import { money } from '@/shared/format/money';
import { percent } from '../model/format';
import { fixed, layout, typography } from '@/shared/ui/foundations';

export const ROW = layout.stockRowHeight;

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
  const sparkWidth = Math.max(36, Math.min(layout.sparkWidth, width - 278));
  const change = percent(live.priceMinor, base);
  const price = money(live.priceMinor);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${live.name}, ${price}, ${change}${starred ? ', in watchlist' : ''}`}
      onPress={() => onPress(live.symbol)}
      style={({ pressed }) => [styles.row, { backgroundColor: t.bg, opacity: pressed ? 0.6 : 1 }]}
    >
      <StockIdentity symbol={live.symbol} name={live.name} starred={starred} />
      <View style={[styles.spark, { width: sparkWidth }]}>
        {saved ? (
          <SavedSpark stock={live} saved={saved} width={sparkWidth} />
        ) : (
          live.sparkline.length > 1 && (
            <Sparkline values={live.sparkline} baseline={base} width={sparkWidth} />
          )
        )}
      </View>
      {/* Recycled rows must never animate from the previous symbol's price. */}
      <PriceChange key={symbol} price={price} change={change} compact={width < 350} />
      {!last && <View style={[styles.divider, { backgroundColor: t.divider }]} />}
    </Pressable>
  );
});

// Price ticks leave these props unchanged, even when the quote object changes.
const StockIdentity = memo(function StockIdentity({
  symbol,
  name,
  starred,
}: Pick<Stock, 'symbol' | 'name'> & { starred: boolean }) {
  const t = useTheme();
  return (
    <>
      <View style={styles.logo}>
        <Logo symbol={symbol} />
      </View>
      <View style={styles.names}>
        <View style={styles.symbolLine}>
          <Text
            maxFontSizeMultiplier={1.15}
            numberOfLines={1}
            style={[styles.symbol, { color: t.ink }]}
          >
            {symbol}
          </Text>
          {starred && <Star size={13} color={fixed.star} fill={fixed.star} style={styles.star} />}
        </View>
        <Text
          maxFontSizeMultiplier={1.2}
          numberOfLines={1}
          style={[styles.name, { color: t.muted }]}
        >
          {name}
        </Text>
      </View>
    </>
  );
});

function PriceChange({
  price,
  change,
  compact,
}: {
  price: string;
  change: string;
  compact: boolean;
}) {
  const t = useTheme();
  const color = change.startsWith('−') ? t.negative : change.startsWith('+') ? t.positive : t.muted;
  return (
    <View style={[styles.quote, compact && { width: 91 }]}>
      <AnimatedPrice
        maxFontSizeMultiplier={1.1}
        text={price}
        style={[
          styles.price,
          {
            color: t.ink,
            fontSize: Math.min(typography.rowValue.fontSize, (compact ? 119 : 138) / price.length),
          },
        ]}
      />
      <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[styles.change, { color }]}>
        {change}
      </Text>
    </View>
  );
}

function SavedSpark({ stock, saved, width }: { stock: Stock; saved: WatchItem; width: number }) {
  const { points } = useHistory(stock.symbol, '1D', saved.addedAt);
  const values = [saved.referencePriceMinor, ...points.map((p) => p.priceMinor)];
  if (values.length === 1) values.push(stock.priceMinor);
  return <Sparkline values={values} baseline={saved.referencePriceMinor} width={width} />;
}

const styles = StyleSheet.create({
  row: { height: ROW, flexDirection: 'row' },
  logo: { position: 'absolute', left: 21, top: 17.5 },
  names: { marginLeft: 74, flex: 1, paddingRight: 3, paddingTop: 12.5 },
  symbolLine: { flexDirection: 'row', alignItems: 'center', height: 25 },
  symbol: {
    ...typography.rowValue,
    flexShrink: 1,
  },
  star: { marginLeft: 6, marginBottom: 1 },
  name: { ...typography.caption },
  spark: { width: layout.sparkWidth, height: layout.sparkHeight, marginTop: 19.5 },
  quote: { width: 105, marginRight: layout.gutter, paddingTop: 12.5, alignItems: 'flex-end' },
  price: {
    ...typography.rowValue,
    height: typography.rowValue.lineHeight,
    textAlign: 'right',
  },
  change: {
    ...typography.rowChange,
    textAlign: 'right',
  },
  divider: { position: 'absolute', left: 74, right: layout.gutter, bottom: 0, height: 1 },
});
