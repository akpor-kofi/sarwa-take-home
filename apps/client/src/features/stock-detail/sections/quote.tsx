import { useCallback, useState } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import { PeriodSelector } from './period-selector';
import type { Period, Point, Stock } from '@/shared/data/types';
import { money } from '@/shared/format/money';
import { useHistory } from '@/shared/hooks/use-history';
import { AnimatedPrice, Logo, trendColor, useTheme } from '@/shared/ui';
import { Unavailable } from '@/shared/ui/Unavailable';
import { changeLabel, periods } from '../model/measurements';
import { styles } from '../styles';
import { Chart } from './chart';
import { HistoryLoading, QuoteLoading, Placeholder } from './loading';
import { layout, space, typography } from '@/shared/ui/foundations';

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
  const color = baseline ? trendColor(t, price, baseline) : t.muted;
  const { width } = useWindowDimensions();
  const headline = money(price);
  const waitingForReturn = !stock || (loading && period !== '1D');
  const hasChart = points.length > 0 || (period === '1D' && !!stock?.sparkline.length);
  const changePeriod = useCallback((next: Period) => {
    setPicked(null);
    setPeriod(next);
  }, []);
  function renderChart() {
    if (!stock) return <HistoryLoading />;
    if (hasChart) {
      return (
        <Chart
          key={period}
          points={points}
          preview={stock.sparkline}
          period={period}
          baseline={baseline}
          onSelect={setPicked}
        />
      );
    }
    if (loading) return <HistoryLoading />;
    return <Unavailable chart title={unavailableTitle[period]} retry={refresh} />;
  }

  return (
    <>
      <View style={styles.info}>
        {!stock ? (
          <QuoteLoading />
        ) : (
          <>
            <View style={styles.company}>
              <Logo symbol={stock.symbol} size={layout.detailLogoSize} />
              <Text numberOfLines={1} style={[styles.name, { color: t.ink }]}>
                {stock.symbol === 'AAPL' ? 'Apple Inc.' : stock.name}
              </Text>
            </View>
            <View style={{ marginTop: space.sm, marginLeft: -2 }}>
              <AnimatedPrice
                text={headline}
                animate={!picked}
                maxFontSizeMultiplier={1.15}
                style={{
                  ...typography.displayPrice,
                  fontSize: Math.min(
                    typography.displayPrice.fontSize,
                    (width - layout.gutter * 2) / (0.76 * headline.length),
                  ),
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
            <Text maxFontSizeMultiplier={1.3} style={{ ...typography.performance, color }}>
              {changeLabel(price, baseline)}
            </Text>
          )}
          <Text maxFontSizeMultiplier={1.3} style={{ ...typography.supporting, color: t.muted }}>
            {picked ? (period === '1D' ? 'vs previous close' : 'vs period start') : periods[period]}
          </Text>
        </View>
      </View>
      {renderChart()}
      <PeriodSelector value={period} onChange={changePeriod} />
    </>
  );
}
