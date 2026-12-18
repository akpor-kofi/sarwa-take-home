import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactElement,
} from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Check, ChevronDown, ChevronUp, Search, X } from 'lucide-react-native';
import { useMarket, usePreference, useWatchStocks, type Stock } from '../data';
import { useTheme } from '../ui';
import { EmptyWatchlist } from './Empty';
import { Row, Skeletons } from './Row';
import { Trace } from './Trace';
import { styles, GUTTER, TITLE_SIZE } from './styles';
import { breadth } from './format';

type Tab = 'all' | 'watchlist';
type WatchPeriod = 'today' | 'since';

// Vertical positions are measured from the bottom of the status bar.

const DOCKED_TITLE_SIZE = 17;
const COLLAPSE_SCROLL = 80;
const CAPSULE_TOP = 68;
const CAPSULE_LIFT = 22;
const HEADER_LIFT = 26;
const HEADER_ALL = 129;
const HEADER_WATCHLIST = 180;
const CONNECTING_DELAY = 2000;

const keyOf = (stock: Stock) => stock.symbol;
const viewability = { itemVisiblePercentThreshold: 10 };

export default function Markets() {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const market = useMarket();
  const watched = useWatchStocks();
  const [period, setPeriod] = usePreference<WatchPeriod>('watchlist-period', 'today');

  const window = useWindowDimensions();
  const [width, setWidth] = useState(
    Platform.OS === 'web' ? Math.min(window.width, 520) : window.width,
  );
  const [tab, setTab] = useState<Tab>('all');
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [menu, setMenu] = useState(false);
  const [waited, setWaited] = useState(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  const scrollY = useSharedValue(0);
  const search = useSharedValue(0);
  const pill = useSharedValue(0);
  const connecting = useSharedValue(0);
  const titleWidth = useSharedValue(127);
  const collapse = useDerivedValue(() => Math.min(Math.max(scrollY.value / COLLAPSE_SCROLL, 0), 1));

  const { setSearch, setVisible, loadMore, refresh, status } = market;

  useEffect(() => {
    if (status === 'online') return;
    const timer = setTimeout(() => setWaited(true), CONNECTING_DELAY);
    return () => {
      clearTimeout(timer);
      setWaited(false);
    };
  }, [status]);
  const slow = waited && status !== 'online';
  useEffect(() => {
    connecting.value = withTiming(slow ? 1 : 0, { duration: 220 });
  }, [slow, connecting]);

  const references = useMemo(
    () => new Map(market.watchlist.map((item) => [item.symbol, item])),
    [market.watchlist],
  );

  const term = query.trim().toLowerCase();
  const data = useMemo(() => {
    if (tab === 'all') return market.stocks;
    if (!term) return watched;
    return watched.filter((s) => (s.name + ' ' + s.symbol).toLowerCase().includes(term));
  }, [tab, term, market.stocks, watched]);

  let up = 0,
    down = 0;
  for (const stock of watched) {
    const savedPrice =
      period === 'since' ? references.get(stock.symbol)?.referencePriceMinor : undefined;
    const change = stock.priceMinor - (savedPrice ?? stock.previousCloseMinor);
    if (change > 0) up++;
    if (change < 0) down++;
  }
  const flat = watched.length - up - down;

  const emptyWatchlist = tab === 'watchlist' && market.watchlist.length === 0;
  const compactSummary = width < 365 || watched.length >= 100 || window.fontScale > 1.1;
  const summaryLabel = compactSummary
    ? `${up} of ${watched.length} up`
    : breadth(up, watched.length);
  const periodLabel =
    period === 'today'
      ? 'today'
      : compactSummary
        ? 'since added'
        : watched.length === 1
          ? 'since you added it'
          : 'since you added them';
  const summary = tab === 'watchlist' && watched.length > 0;
  const headerHeight = summary ? HEADER_WATCHLIST : HEADER_ALL;

  const choose = (next: Tab) => {
    if (next === tab) return;
    setMenu(false);
    scrollY.value = 0;
    pill.value = withTiming(next === 'all' ? 0 : 1, { duration: 220 });
    setTab(next);
  };

  const openSearch = () => {
    setSearching(true);
    search.value = withTiming(1, { duration: 240 });
  };
  const closeSearch = () => {
    input.current?.blur();
    setSearching(false);
    setQuery('');
    setSearch('');
    search.value = withTiming(0, { duration: 240 });
  };
  const type = (text: string) => {
    setQuery(text);
    setSearch(text);
  };

  const open = useCallback(
    (symbol: string) => router.push({ pathname: '/stocks/[symbol]', params: { symbol } }),
    [router],
  );

  const onViewable = useCallback(
    ({ viewableItems }: { viewableItems: { item: Stock }[] }) =>
      setVisible(viewableItems.map((token) => token.item.symbol)),
    [setVisible],
  );

  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });

  const pillWidth = (width - GUTTER * 2 - 8) / 2;
  const top = Platform.OS === 'web' ? 44 : insets.top;

  const headerStyle = useAnimatedStyle(() => ({
    height: top + headerHeight - HEADER_LIFT * collapse.value,
  }));
  const titleStyle = useAnimatedStyle(() => {
    const p = collapse.value;
    const scale = interpolate(p, [0, 1], [1, DOCKED_TITLE_SIZE / TITLE_SIZE]);
    return {
      opacity: (1 - search.value) * (1 - connecting.value),
      transform: [
        { translateX: p * (width / 2 - GUTTER - titleWidth.value / 2) },
        { translateY: -13.5 * p - 4 * search.value },
        { scale },
      ],
    };
  });
  const connectingStyle = useAnimatedStyle(() => ({
    opacity: connecting.value * (1 - search.value),
    transform: [{ translateY: -13.5 * collapse.value }],
  }));
  const surfaceStyle = useAnimatedStyle(() => {
    const p = collapse.value;
    const closed = 42 - 6 * p;
    const height = closed + search.value * (44 - 8 * p - closed);
    return {
      width: closed + search.value * (width - GUTTER * 2 - closed),
      height,
      top: top + 34 - 14 * p - height / 2,
    };
  });
  const iconStyle = useAnimatedStyle(() => ({
    left: interpolate(search.value, [0, 1], [(42 - 6 * collapse.value - 20) / 2, 14]),
  }));
  const magnifierStyle = useAnimatedStyle(() => ({ opacity: 1 - search.value }));
  const backStyle = useAnimatedStyle(() => ({ opacity: search.value }));
  const fieldStyle = useAnimatedStyle(() => ({ opacity: search.value }));
  const capsuleStyle = useAnimatedStyle(() => ({
    top: top + CAPSULE_TOP - CAPSULE_LIFT * collapse.value,
  }));
  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pill.value * pillWidth }],
  }));
  const periodStyle = useAnimatedStyle(() => ({ top: top + 117 - CAPSULE_LIFT * collapse.value }));
  const barsStyle = useAnimatedStyle(() => ({ top: top + 161 - CAPSULE_LIFT * collapse.value }));
  const menuStyle = useAnimatedStyle(() => ({ top: top + 172 - CAPSULE_LIFT * collapse.value }));

  const active = t.dark ? '#FFFFFF' : '#073E32';
  const inactive = t.dark ? '#C0C9C5' : '#56635D';
  const emphasis = t.dark ? '#A6E8C8' : '#085642';
  const chosen = t.dark ? '#B2EED1' : '#073E32';
  const surface = t.dark ? '#222B27' : '#F0F3F0';
  const caret = t.dark ? '#6CDBB9' : '#006552';

  let empty: ReactElement | undefined;
  if (emptyWatchlist) empty = <EmptyWatchlist onBrowse={() => choose('all')} />;
  else if (tab === 'watchlist' && !term)
    empty = <Skeletons count={Math.min(market.watchlist.length, 8)} />;
  else if (tab === 'all' && market.loading) empty = <Skeletons />;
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

  return (
    <View
      style={[styles.root, { backgroundColor: t.bg }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      <Animated.FlatList
        key={tab}
        data={data}
        keyExtractor={keyOf}
        renderItem={({ item, index }) => (
          <Row
            stock={item}
            saved={
              tab === 'watchlist' && period === 'since' ? references.get(item.symbol) : undefined
            }
            starred={tab === 'all' && references.has(item.symbol)}
            last={index === data.length - 1}
            onPress={open}
          />
        )}
        ListEmptyComponent={empty}
        ListFooterComponent={
          tab !== 'all' ? undefined : market.loadingMore ? (
            <Trace />
          ) : market.error && data.length && market.hasMore ? (
            <Pressable
              accessibilityRole="button"
              onPress={loadMore}
              style={{ alignItems: 'center', padding: 18 }}
            >
              <Text style={[styles.retry, { color: emphasis }]}>Retry loading more</Text>
            </Pressable>
          ) : undefined
        }
        contentContainerStyle={{
          paddingTop: top + headerHeight,
          paddingBottom: insets.bottom + 32,
        }}
        onScroll={onScroll}
        scrollEventThrottle={16}
        scrollEnabled={!emptyWatchlist}
        onEndReached={() => tab === 'all' && market.hasMore && loadMore()}
        onEndReachedThreshold={0.4}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={viewability}
        windowSize={7}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      />

      <Animated.View style={[styles.header, { backgroundColor: t.bg }, headerStyle]}>
        <Animated.Text
          accessibilityRole="header"
          onLayout={(e) => (titleWidth.value = e.nativeEvent.layout.width)}
          maxFontSizeMultiplier={1.2}
          style={[styles.title, { top: top + 10, color: t.ink }, titleStyle]}
        >
          Markets
        </Animated.Text>
        <Animated.Text
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          maxFontSizeMultiplier={1.2}
          style={[
            styles.connecting,
            { top: top + 10, color: t.dark ? '#B9C6BF' : '#53645B' },
            connectingStyle,
          ]}
        >
          {slow ? 'Connecting…' : ''}
        </Animated.Text>

        <Animated.View style={[styles.surface, { backgroundColor: surface }, surfaceStyle]}>
          <Animated.View pointerEvents="none" style={[styles.icon, iconStyle]}>
            <Animated.View style={magnifierStyle}>
              <Search size={20} color={t.ink} />
            </Animated.View>
            <Animated.View
              style={[StyleSheet.absoluteFill, { justifyContent: 'center' }, backStyle]}
            >
              <ArrowLeft size={20} color={t.ink} />
            </Animated.View>
          </Animated.View>
          {searching && (
            <Animated.View style={[styles.field, fieldStyle]}>
              <TextInput
                ref={input}
                autoFocus
                value={query}
                onChangeText={type}
                placeholder="Search stocks or symbols"
                placeholderTextColor={t.muted}
                selectionColor={caret}
                cursorColor={caret}
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="search"
                accessibilityLabel="Search stocks or symbols"
                style={[styles.input, { color: t.ink }]}
              />
            </Animated.View>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={searching ? 'Close search' : 'Search'}
            hitSlop={6}
            onPress={searching ? closeSearch : openSearch}
            style={searching ? styles.back : StyleSheet.absoluteFill}
          />
          {searching && query.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              hitSlop={13}
              onPress={() => type('')}
              style={[styles.clear, { backgroundColor: t.muted }]}
            >
              <X size={12} strokeWidth={2.6} color={t.track} />
            </Pressable>
          )}
        </Animated.View>

        <Animated.View
          accessibilityRole="tablist"
          style={[styles.capsule, { backgroundColor: t.track }, capsuleStyle]}
        >
          <Animated.View
            style={[styles.pill, { width: pillWidth, backgroundColor: t.selected }, pillStyle]}
          />
          {(['all', 'watchlist'] as const).map((name) => (
            <Pressable
              key={name}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === name }}
              onPress={() => choose(name)}
              style={styles.tab}
            >
              <Text
                maxFontSizeMultiplier={1.3}
                style={
                  tab === name
                    ? [styles.tabLabel, styles.tabActive, { color: active }]
                    : [styles.tabLabel, { color: inactive }]
                }
              >
                {name === 'all' ? 'All' : 'Watchlist'}
              </Text>
            </Pressable>
          ))}
        </Animated.View>

        {summary && (
          <>
            <Animated.View style={[styles.period, periodStyle]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${summaryLabel} ${periodLabel}. Change period`}
                accessibilityState={{ expanded: menu }}
                onPress={() => setMenu((shown) => !shown)}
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
              {down > 0 && (
                <View style={[styles.bar, { flex: down, backgroundColor: t.negative }]} />
              )}
            </Animated.View>
          </>
        )}
        {!emptyWatchlist && <View style={[styles.divider, { backgroundColor: t.divider }]} />}
      </Animated.View>

      {menu && summary && (
        <>
          <Pressable
            accessibilityLabel="Close period menu"
            style={styles.backdrop}
            onPress={() => setMenu(false)}
          />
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
                  setMenu(false);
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
      )}
    </View>
  );
}
