import { useCallback, useState } from 'react';
import { Platform, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
} from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHasWatchQuotes } from '@/shared/hooks/use-market';
import { usePreference } from '@/shared/hooks/use-preference';
import { useTheme } from '@/shared/ui';
import { useMarkets, type Tab } from './hooks/use-markets';
import { MarketSearch } from './sections/market-search';
import { AllStocks } from './sections/all-stocks';
import { WatchlistStocks } from './sections/watchlist-stocks';
import { WatchlistSummary, PeriodMenu } from './sections/watchlist-summary';
import type { WatchPeriod } from './model/watchlist-summary';
import { styles, CAPSULE_LIFT } from './styles';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { layout } from '@/shared/ui/foundations';

const tabs = [
  { value: 'all', label: 'All' },
  { value: 'watchlist', label: 'Watchlist' },
] as const;

// Vertical positions are measured from the bottom of the status bar.
const COLLAPSE_SCROLL = 80;
const CAPSULE_TOP = 68;
const HEADER_LIFT = 26;
const HEADER_ALL = 129;
const HEADER_WATCHLIST = 180;

export function MarketsScreen() {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [width, setWidth] = useState(
    Platform.OS === 'web' ? Math.min(window.width, layout.maxWidth) : window.width,
  );
  const [menu, setMenu] = useState(false);
  const scrollY = useSharedValue(0);
  const watchY = useSharedValue(0);

  const { market, references, tab, selectTab, query, changeQuery } = useMarkets();
  const [period, setPeriod] = usePreference<WatchPeriod>('watchlist-period', 'today');
  const hasWatchQuotes = useHasWatchQuotes();
  const showingAll = tab === 'all';
  const showingSummary = !showingAll && hasWatchQuotes;
  const term = query.trim();
  const activeY = showingAll ? scrollY : watchY;
  const collapse = useDerivedValue(() => Math.min(Math.max(activeY.value / COLLAPSE_SCROLL, 0), 1));

  const headerHeight = showingSummary ? HEADER_WATCHLIST : HEADER_ALL;

  const choose = (next: Tab) => {
    if (next === tab) return;

    setMenu(false);
    watchY.value = 0;
    selectTab(next);
  };
  const open = useCallback(
    (symbol: string) => router.push({ pathname: '/stocks/[symbol]', params: { symbol } }),
    [router],
  );

  const top = Platform.OS === 'web' ? 44 : insets.top;

  const headerStyle = useAnimatedStyle(() => ({
    height: top + headerHeight - HEADER_LIFT * collapse.value,
  }));
  const capsuleStyle = useAnimatedStyle(() => ({
    top: top + CAPSULE_TOP - CAPSULE_LIFT * collapse.value,
  }));
  const unavailable =
    showingAll && !term && !market.symbols.length && !!market.error && !market.loading;

  return (
    <View
      style={[styles.root, { backgroundColor: t.bg }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {/* Keep the catalog viewport intact when the user checks their watchlist. */}
      {!showingAll && (
        <WatchlistStocks
          references={references}
          term={term}
          period={period}
          top={top + headerHeight}
          scrollY={watchY}
          open={open}
          setVisible={market.setVisible}
          onBrowse={() => choose('all')}
        />
      )}
      <AllStocks
        active={showingAll}
        market={market}
        references={references}
        term={term}
        width={width}
        top={top + HEADER_ALL}
        scrollY={scrollY}
        open={open}
      />

      <Animated.View style={[styles.header, { backgroundColor: t.bg }, headerStyle]}>
        {unavailable ? (
          <Text style={[styles.title, { top: top + 10, color: t.ink }]}>Markets</Text>
        ) : (
          <MarketSearch
            width={width}
            top={top}
            collapse={collapse}
            query={query}
            onChange={changeQuery}
            onClose={() => changeQuery('')}
          />
        )}
        <Animated.View style={[styles.capsule, capsuleStyle]}>
          <SegmentedControl
            options={tabs}
            value={tab}
            onChange={choose}
            width={width - 2 * layout.gutter}
          />
        </Animated.View>

        {showingSummary && (
          <WatchlistSummary
            top={top}
            collapse={collapse}
            references={references}
            period={period}
            compact={width < 365 || window.fontScale > 1.1}
            menu={menu}
            onToggle={() => setMenu((shown) => !shown)}
          />
        )}
        {(showingAll || references.size > 0) && (
          <View style={[styles.divider, { backgroundColor: t.divider }]} />
        )}
      </Animated.View>

      {menu && showingSummary && (
        <PeriodMenu
          top={top}
          collapse={collapse}
          period={period}
          setPeriod={setPeriod}
          onClose={() => setMenu(false)}
        />
      )}
    </View>
  );
}
