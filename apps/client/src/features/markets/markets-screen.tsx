import { useCallback, useState, type ReactElement } from 'react';
import { Platform, Pressable, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
} from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/shared/ui';
import { Unavailable } from '@/shared/ui/Unavailable';
import { Trace } from '@/shared/ui/Trace';
import { useMarkets, type Tab } from './hooks/use-markets';
import { EmptyWatchlist } from './sections/empty-watchlist';
import { MarketSearch } from './sections/market-search';
import { StockList } from './sections/stock-list';
import { Skeletons } from './sections/stock-row';
import { WatchlistSummary, PeriodMenu } from './sections/watchlist-summary';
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

  const {
    market,
    references,
    tab,
    selectTab,
    watchSymbols,
    emptyWatchlist,
    summary,
    period,
    setPeriod,
    query,
    changeQuery,
    closeSearch,
  } = useMarkets(width < 365 || window.fontScale > 1.1);
  const term = query.trim();
  const collapse = useDerivedValue(() =>
    Math.min(Math.max((tab === 'all' ? scrollY.value : watchY.value) / COLLAPSE_SCROLL, 0), 1),
  );

  const { setVisible, loadMore, refresh } = market;
  const headerHeight = summary ? HEADER_WATCHLIST : HEADER_ALL;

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
  const emphasis = t.dark ? '#A6E8C8' : '#085642';

  const unavailable =
    tab === 'all' && !term && !market.symbols.length && !!market.error && !market.loading;
  let empty: ReactElement | undefined;
  if (emptyWatchlist) empty = <EmptyWatchlist onBrowse={() => choose('all')} />;
  else if (tab === 'watchlist' && !term)
    empty = <Skeletons count={Math.min(market.watchlist.length, 8)} />;
  else if (tab === 'all' && market.loading) empty = <Skeletons />;
  else if (unavailable)
    empty = <Unavailable retry={refresh} offline={market.status !== 'online'} />;
  else if (tab === 'all' && market.error)
    empty = (
      <View style={styles.notice}>
        <Text style={[styles.noticeText, { color: t.muted }]}>{market.error}</Text>
        <Pressable accessibilityRole="button" onPress={refresh} hitSlop={12}>
          <Text style={[styles.retry, { color: emphasis }]}>Try again</Text>
        </Pressable>
      </View>
    );
  else if (term)
    empty = (
      <View style={styles.notice}>
        <Text style={[styles.noticeText, { color: t.muted }]}>
          No stocks match “{query.trim()}”
        </Text>
      </View>
    );

  const footer = market.loadingMore ? (
    <Trace />
  ) : market.savedResults && market.symbols.length > 0 ? (
    <Pressable
      accessibilityRole="button"
      onPress={refresh}
      style={{ width, alignItems: 'center', padding: 18, gap: 4 }}
    >
      <Text style={[styles.noticeText, { color: t.muted }]}>Showing saved matches</Text>
      <Text style={[styles.retry, { color: emphasis }]}>Try again</Text>
    </Pressable>
  ) : market.error && market.symbols.length && market.hasMore ? (
    <Pressable
      accessibilityRole="button"
      onPress={loadMore}
      style={{ width, alignItems: 'center', padding: 18, gap: 4 }}
    >
      <Text style={[styles.retry, { color: emphasis }]}>Retry loading more</Text>
    </Pressable>
  ) : undefined;

  return (
    <View
      style={[styles.root, { backgroundColor: t.bg }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {/* Keep the catalog viewport intact when the user checks their watchlist. */}
      {tab === 'watchlist' && (
        <StockList
          active
          mode={period}
          symbols={watchSymbols}
          references={references}
          top={top + headerHeight}
          scrollY={watchY}
          open={open}
          setVisible={setVisible}
          empty={watchSymbols.length ? undefined : empty}
        />
      )}
      <StockList
        active={tab === 'all'}
        mode="all"
        symbols={market.symbols}
        references={references}
        top={top + HEADER_ALL}
        scrollY={scrollY}
        open={open}
        setVisible={setVisible}
        loadMore={market.hasMore ? loadMore : undefined}
        footer={footer}
        empty={tab === 'all' && !market.symbols.length ? empty : undefined}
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
            onClose={closeSearch}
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

        {summary && (
          <WatchlistSummary
            top={top}
            collapse={collapse}
            summary={summary}
            menu={menu}
            onToggle={() => setMenu((shown) => !shown)}
          />
        )}
        {!emptyWatchlist && <View style={[styles.divider, { backgroundColor: t.divider }]} />}
      </Animated.View>

      {menu && summary && (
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
