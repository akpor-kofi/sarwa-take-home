import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Star } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { LinearTransition, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { useConnecting, useMarket, useStock } from '@/shared/hooks/use-market';
import { useHistory } from '@/shared/hooks/use-history';
import type { Period, Point, Stock } from '@/shared/data/types';
import { AnimatedPrice, Logo, useTheme } from '@/shared/ui';
import { HistoryLoading, QuoteLoading, Placeholder } from './Loading';
import { Chart } from './Chart';
import { changeLabel, money, periods, position } from './measurements';

export default function Detail() {
  const params = useLocalSearchParams<{ symbol: string }>();
  const symbol = /^[A-Za-z0-9.-]{1,12}$/.test(params.symbol) ? params.symbol.toUpperCase() : '';
  const router = useRouter();
  const { stock, loading, retry } = useStock(symbol);
  const connecting = useConnecting();
  const { watchlist, toggle } = useMarket();
  const saved = watchlist.some((item) => item.symbol === symbol);
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: Math.max(44, insets.top) }}>
      <View style={styles.header}>
        <Pressable
          accessibilityLabel="Back to Markets"
          accessibilityRole="button"
          style={styles.action}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        >
          <ArrowLeft size={24} color={t.ink} />
        </Pressable>
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          style={{ color: t.ink, fontFamily: bold, fontSize: 17, letterSpacing: -0.4 }}
        >
          {connecting && stock ? 'Connecting…' : symbol}
        </Text>
        {!stock ? (
          <View style={styles.action}>{loading && <Placeholder width={21} height={21} />}</View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: saved }}
            accessibilityLabel={saved ? 'Remove from Watchlist' : 'Add to Watchlist'}
            style={styles.action}
            onPress={() => toggle(stock)}
          >
            <Animated.View
              key={String(saved)}
              entering={reduced || !saved ? undefined : ZoomIn.duration(210)}
            >
              <Star
                size={23}
                strokeWidth={1.8}
                color={saved ? '#D99B27' : t.ink}
                fill={saved ? '#D99B27' : 'transparent'}
              />
            </Animated.View>
          </Pressable>
        )}
      </View>
      {stock || loading ? (
        <ScrollView contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 28) }}>
          <Quote key={symbol} stock={stock} />
          <DayRange stock={stock} />
        </ScrollView>
      ) : (
        <Pressable onPress={retry} disabled={!symbol} style={styles.notice}>
          <Text style={{ color: t.muted }}>
            {symbol ? 'Stock unavailable · Retry' : 'Stock unavailable'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

function Quote({ stock }: { stock?: Stock }) {
  const t = useTheme();
  const [period, setPeriod] = useState<Period>('1D');
  const [picked, setPicked] = useState<Point | null>(null);
  const { points, baselineMinor, loading, error, refresh } = useHistory(
    stock?.symbol ?? '',
    period,
  );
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
        <Pressable accessibilityRole="button" style={styles.notice} onPress={refresh}>
          <Text style={{ color: t.muted }}>{(error ?? 'No history available') + ' · Retry'}</Text>
        </Pressable>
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

function DayRange({ stock: s }: { stock?: Stock }) {
  const t = useTheme();
  const color =
    !s || s.priceMinor === s.previousCloseMinor
      ? t.muted
      : s.priceMinor > s.previousCloseMinor
        ? t.positive
        : t.negative;
  return (
    <View style={[styles.range, { borderColor: t.divider }]}>
      <Text
        style={{
          color: t.ink,
          fontFamily: bold,
          fontSize: 18,
          letterSpacing: -0.5,
          lineHeight: 32,
        }}
      >
        Day range
      </Text>
      <View style={[styles.row, { marginTop: 12 }]}>
        {[s?.lowMinor, s?.highMinor].map((v, i) =>
          v === undefined ? (
            <View key={i} style={{ height: 24, justifyContent: 'center' }}>
              <Placeholder width={59} height={13} />
            </View>
          ) : (
            <Text
              key={i}
              maxFontSizeMultiplier={1.3}
              style={{ color: t.ink, fontFamily: medium, fontSize: 15, lineHeight: 24 }}
            >
              {money(v)}
            </Text>
          ),
        )}
      </View>
      <View
        style={{
          marginTop: 12,
          height: 4,
          borderRadius: 2,
          backgroundColor: t.dark ? '#222B27' : '#F0F3F0',
        }}
      >
        {s && (
          <View
            style={{
              height: 4,
              width: `${position(s.priceMinor, s.lowMinor, s.highMinor) * 100}%`,
              borderRadius: 2,
              backgroundColor: color,
            }}
          >
            <View style={[styles.marker, { backgroundColor: color, borderColor: t.bg }]} />
          </View>
        )}
      </View>
      <View style={[styles.row, { marginTop: 27 }]}>
        {[s?.openMinor, s?.previousCloseMinor].map((v, i) => (
          <View key={i} style={{ alignItems: i ? 'flex-end' : 'flex-start' }}>
            <Text
              maxFontSizeMultiplier={1.3}
              style={{ color: t.muted, fontFamily: regular, fontSize: 13, lineHeight: 22 }}
            >
              {i ? 'Previous close' : 'Open'}
            </Text>
            {v === undefined ? (
              <View style={{ height: 26, justifyContent: 'center' }}>
                <Placeholder width={69} height={15} />
              </View>
            ) : (
              <Text
                maxFontSizeMultiplier={1.3}
                style={{ color: t.ink, fontFamily: medium, fontSize: 17, lineHeight: 26 }}
              >
                {money(v)}
              </Text>
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

const regular = 'Inter_400Regular',
  medium = 'Inter_500Medium',
  bold = 'Inter_600SemiBold';
const styles = StyleSheet.create({
  header: {
    height: 66,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  action: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  info: { paddingHorizontal: 22, paddingTop: 11 },
  company: { flexDirection: 'row', gap: 11, alignItems: 'center', minHeight: 34 },
  name: { flex: 1, fontFamily: medium, fontSize: 18, letterSpacing: -0.4 },
  performance: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 12,
    minHeight: 26,
  },
  pendingReturn: {
    columnGap: 14,
    left: 1,
    top: 4,
  },
  notice: { height: 280, justifyContent: 'center', alignItems: 'center' },
  periods: {
    marginHorizontal: 22,
    marginTop: 21,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  period: { width: '17%', minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  pill: { position: 'absolute', top: 3, width: '17%', height: 38, borderRadius: 20 },
  range: { marginTop: 23, borderTopWidth: 1, marginHorizontal: 22, paddingTop: 17 },
  row: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 },
  marker: {
    position: 'absolute',
    top: -6,
    right: -8,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 3,
  },
});
