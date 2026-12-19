import { useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import Animated, { LinearTransition, useReducedMotion } from 'react-native-reanimated';
import type { Period, Point, Stock } from '@/shared/data/types';
import { money } from '@/shared/format/money';
import { useHistory } from '@/shared/hooks/use-history';
import { AnimatedPrice, Logo, useTheme } from '@/shared/ui';
import { Unavailable } from '@/shared/ui/Unavailable';
import { changeLabel, periods } from '../model/measurements';
import { bold, regular, styles } from '../styles';
import { Chart } from './chart';
import { HistoryLoading, QuoteLoading, Placeholder } from './loading';

const unavailableTitle: Record<Period, string> = {
  '1D': 'Today’s chart unavailable',
  '1W': 'Weekly chart unavailable',
  '1M': 'Monthly chart unavailable',
  YTD: 'Year-to-date chart unavailable',
  '1Y': 'Yearly chart unavailable',
};

export function Quote({ stock }: { stock?: Stock }) {
  const t = useTheme();
  const [period, setPeriod] = useState<Period>('1D');
  const [picked, setPicked] = useState<Point | null>(null);
  const { points, baselineMinor, loading, refresh } = useHistory(stock?.symbol ?? '', period);
  const price = picked?.priceMinor ?? stock?.priceMinor ?? 0;
  const baseline =
    period === '1D' ? (stock?.previousCloseMinor ?? 0) : points.length ? baselineMinor : 0;
  const color =
    price === baseline || !baseline ? t.muted : price > baseline ? t.positive : t.negative;
  const { width } = useWindowDimensions();
  const headline = money(price);
  const waitingForReturn = !stock || (loading && period !== '1D');
  const hasChart = points.length > 0 || (period === '1D' && !!stock?.sparkline.length);
  const reduced = useReducedMotion();
  return (
    <>
      <View style={styles.info}>
        {!stock ? (
          <QuoteLoading />
        ) : (
          <>
            <View style={styles.company}>
              <Logo symbol={stock.symbol} size={32} />
              <Text numberOfLines={1} style={[styles.name, { color: t.ink }]}>
                {stock.symbol === 'AAPL' ? 'Apple Inc.' : stock.name}
              </Text>
            </View>
            <View style={{ marginTop: 8, marginLeft: -2 }}>
              <AnimatedPrice
                text={headline}
                animate={!picked}
                maxFontSizeMultiplier={1.15}
                style={{
                  fontSize: Math.min(49, (width - 44) / (0.76 * headline.length)),
                  lineHeight: 61,
                  fontFamily: bold,
                  letterSpacing: -2.1,
                  color: t.ink,
                }}
              />
            </View>
          </>
        )}
        <View style={[styles.performance, waitingForReturn && styles.pendingReturn]}>
          {waitingForReturn ? (
            <Placeholder width={126} height={14} />
          ) : (
            <Text
              maxFontSizeMultiplier={1.3}
              style={{ fontFamily: bold, fontSize: 16, letterSpacing: -0.3, color }}
            >
              {changeLabel(price, baseline)}
            </Text>
          )}
          <Text
            maxFontSizeMultiplier={1.3}
            style={{ fontFamily: regular, fontSize: 15, color: t.muted }}
          >
            {picked ? (period === '1D' ? 'vs previous close' : 'vs period start') : periods[period]}
          </Text>
        </View>
      </View>
      {stock && hasChart ? (
        <Chart
          key={period}
          points={points}
          preview={stock.sparkline}
          period={period}
          baseline={baseline}
          onSelect={setPicked}
        />
      ) : !stock || loading ? (
        <HistoryLoading />
      ) : (
        <Unavailable chart title={unavailableTitle[period]} retry={refresh} />
      )}
      <View style={styles.periods}>
        <Animated.View
          pointerEvents="none"
          layout={reduced ? undefined : LinearTransition.duration(200)}
          style={[
            styles.pill,
            {
              left: `${Object.keys(periods).indexOf(period) * 20.75}%`,
              backgroundColor: t.dark ? '#B2EED1' : t.accent,
            },
          ]}
        />
        {(Object.keys(periods) as Period[]).map((id) => {
          const active = period === id;
          return (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityLabel={periods[id]}
              accessibilityState={{ selected: active }}
              onPress={() => {
                setPicked(null);
                setPeriod(id);
              }}
              style={styles.period}
            >
              <Text
                maxFontSizeMultiplier={1.4}
                style={{
                  color: active ? (t.dark ? '#123F30' : '#FFFFFF') : t.muted,
                  fontFamily: bold,
                  fontSize: 15,
                }}
              >
                {id}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}
