import { useCallback, useDeferredValue, useState } from 'react';
import { Platform, Text, View, useWindowDimensions } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  clamp,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
} from 'react-native-reanimated';
import { useNavigation, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHasWatchQuotes } from '@/shared/hooks/use-market';
import { usePreference } from '@/shared/hooks/use-preference';
import { useTheme } from '@/shared/ui';
import { useMarkets, type Tab } from './hooks/use-markets';
import { useTabSwipe } from './hooks/use-tab-swipe';
import { MarketSearch } from './sections/market-search';
import { AllStocks } from './sections/all-stocks';
import { TabPage } from './sections/tab-page';
import { WatchlistStocks } from './sections/watchlist-stocks';
import { WatchlistSummary, PeriodMenu } from './sections/watchlist-summary';
import type { WatchPeriod } from './model/watchlist-summary';
import { styles, CAPSULE_LIFT, HEADER_ALL, HEADER_LIFT, HEADER_WATCHLIST } from './styles';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { layout } from '@/shared/ui/foundations';

const tabs = [
  { value: 'all', label: 'All' },
  { value: 'watchlist', label: 'Watchlist' },
] as const;

const COLLAPSE_SCROLL = 80;
const CAPSULE_TOP = 68;

export function MarketsScreen() {
  const t = useTheme();
  const router = useRouter();
  const navigation = useNavigation();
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
  const term = query.trim();
  // Prepare Watchlist after the first render, so a swipe never reveals an empty page.
  const prepared = useDeferredValue(true, false);

  const land = useCallback((page: number) => selectTab(tabs[page].value), [selectTab]);
  const { progress, pan, lists, goTo } = useTabSwipe(width, !menu, land);
  const choose = (next: Tab) => {
    if (next === tab) return;

    goTo(next === 'all' ? 0 : 1);
    selectTab(next);
  };

  // Each tab keeps its own scroll position. The shared header blends between them.
  const watchCollapse = useDerivedValue(() => clamp(watchY.value / COLLAPSE_SCROLL, 0, 1));
  const collapse = useDerivedValue(() => {
    const all = clamp(scrollY.value / COLLAPSE_SCROLL, 0, 1);
    return all + (watchCollapse.value - all) * clamp(progress.value, 0, 1);
  });

  const open = useCallback(
    (symbol: string) => {
      // On web a drag can end in a click on the row it started from.
      if (progress.get() % 1) return;
      // A second quick tap lands while the stock is still sliding in.
      if (!navigation.isFocused()) return;
      router.navigate({ pathname: '/stocks/[symbol]', params: { symbol } });
    },
    [router, navigation, progress],
  );

  const top = Platform.OS === 'web' ? 44 : insets.top;

  const headerStyle = useAnimatedStyle(() => ({
    height: top + HEADER_ALL - HEADER_LIFT * collapse.value,
  }));
  const capsuleStyle = useAnimatedStyle(() => ({
    top: top + CAPSULE_TOP - CAPSULE_LIFT * collapse.value,
  }));
  // Watchlist draws its own divider below the summary.
  const dividerStyle = useAnimatedStyle(() => ({
    opacity: !hasWatchQuotes && references.size > 0 ? 1 : 1 - clamp(progress.value, 0, 1),
  }));
  const unavailable =
    showingAll && !term && !market.symbols.length && !!market.error && !market.loading;

  return (
    <View
      style={[styles.root, { backgroundColor: t.bg }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      <GestureDetector gesture={pan} touchAction="pan-y">
        <View style={styles.pages}>
          <TabPage index={0} active={showingAll} progress={progress} width={width}>
            <AllStocks
              active={showingAll}
              market={market}
              references={references}
              term={term}
              width={width}
              top={top + HEADER_ALL}
              scrollY={scrollY}
              swipe={lists[0]}
              open={open}
            />
          </TabPage>
          {(prepared || !showingAll) && (
            <TabPage index={1} active={!showingAll} progress={progress} width={width}>
              <WatchlistStocks
                active={!showingAll}
                references={references}
                term={term}
                period={period}
                top={top + (hasWatchQuotes ? HEADER_WATCHLIST : HEADER_ALL)}
                scrollY={watchY}
                swipe={lists[1]}
                open={open}
                setVisible={market.setVisible}
                onBrowse={() => choose('all')}
              />
              {hasWatchQuotes && (
                <WatchlistSummary
                  top={top}
                  collapse={watchCollapse}
                  references={references}
                  period={period}
                  compact={width < 365 || window.fontScale > 1.1}
                  menu={menu}
                  onToggle={() => setMenu((shown) => !shown)}
                />
              )}
            </TabPage>
          )}
        </View>
      </GestureDetector>

      <Animated.View
        pointerEvents="box-none"
        style={[styles.header, { backgroundColor: t.bg }, headerStyle]}
      >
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
            progress={progress}
            width={width - 2 * layout.gutter}
          />
        </Animated.View>
        <Animated.View style={[styles.divider, { backgroundColor: t.divider }, dividerStyle]} />
      </Animated.View>

      {menu && !showingAll && hasWatchQuotes && (
        <PeriodMenu
          top={top}
          collapse={watchCollapse}
          period={period}
          setPeriod={setPeriod}
          onClose={() => setMenu(false)}
        />
      )}
    </View>
  );
}
