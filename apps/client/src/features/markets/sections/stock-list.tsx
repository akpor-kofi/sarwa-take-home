import { AnimatedLegendList } from '@legendapp/list/reanimated';
import { memo, useCallback, useLayoutEffect, useMemo, useRef, type ReactElement } from 'react';
import { Platform, type ScrollViewProps } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedProps,
  useAnimatedScrollHandler,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { WatchItem } from '@/shared/data/types';
import type { ListSwipe } from '../hooks/use-tab-swipe';
import { ROW, StockRow } from './stock-row';

const keyOf = (symbol: string) => symbol;
const rowHeight = () => ROW;
const viewability = { itemVisiblePercentThreshold: 10 };

// Legend List passes zero to the inner scroll view. On web that suppresses
// intermediate events, freezing both the collapsing title and row recycling.
const scrollEventThrottle = Platform.OS === 'web' ? 1 : 16;

function SwipeScroll({ scroll, swiping, ...props }: ScrollViewProps & ListSwipe) {
  const { scrollEnabled } = props;
  const lock = useAnimatedProps(() => ({ scrollEnabled: scrollEnabled && !swiping.value }));
  return (
    <GestureDetector gesture={scroll} touchAction="pan-y">
      <Animated.ScrollView
        {...props}
        animatedProps={lock}
        scrollEventThrottle={scrollEventThrottle}
      />
    </GestureDetector>
  );
}

// Chrome can expose an unpainted tile on sudden wheel jumps, even with
// all rows mounted. Apply those jumps in the same task as the wheel event.
function attachWheelGuard(list: { getScrollableNode(): unknown } | null) {
  const node = list?.getScrollableNode();
  if (!(node instanceof HTMLElement)) return;

  const onWheel = (event: WheelEvent) => {
    const { deltaX, deltaY } = event;
    if (
      !event.cancelable ||
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL ||
      Math.abs(deltaY) < 2 * ROW ||
      Math.abs(deltaX) >= Math.abs(deltaY)
    ) return;

    const before = node.scrollTop;
    node.scrollTop += deltaY;
    // Keep browser scroll chaining at the boundaries.
    if (node.scrollTop !== before) event.preventDefault();
  };
  node.addEventListener('wheel', onWheel, { passive: false });
  return () => node.removeEventListener('wheel', onWheel);
}

interface Props {
  active: boolean;
  symbols: string[];
  references: Map<string, WatchItem>;
  mode: 'all' | 'today' | 'since';
  top: number;
  scrollY: SharedValue<number>;
  swipe: ListSwipe;
  open: (symbol: string) => void;
  setVisible: (symbols: string[]) => void;
  loadMore?: () => void;
  empty?: ReactElement;
  footer?: ReactElement;
}

export const StockList = memo(function StockList({
  active,
  symbols,
  references,
  mode,
  top,
  scrollY,
  swipe,
  open,
  setVisible,
  loadMore,
  empty,
  footer,
}: Props) {
  const { bottom } = useSafeAreaInsets();
  const visible = useRef<string[]>([]);
  const showing = useRef(active);
  useLayoutEffect(() => {
    showing.current = active;
    if (active) setVisible(visible.current);
  }, [active, setVisible]);
  const onViewable = useCallback(
    ({ viewableItems }: { viewableItems: { item: string }[] }) => {
      visible.current = viewableItems.map(({ item }) => item);
      if (showing.current) setVisible(visible.current);
    },
    [setVisible],
  );
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
  });
  const renderScroll = useCallback(
    (props: ScrollViewProps) => <SwipeScroll {...props} {...swipe} />,
    [swipe],
  );
  const rowState = useMemo(
    () => ({ references, mode, last: symbols.length - 1 }),
    [references, mode, symbols.length],
  );
  return (
    <AnimatedLegendList
      ref={Platform.OS === 'web' ? attachWheelGuard : undefined}
      data={symbols}
      extraData={rowState}
      keyExtractor={keyOf}
      renderItem={({ item, index }) => (
        <StockRow
          symbol={item}
          starred={mode === 'all' && references.has(item)}
          saved={mode === 'since' ? references.get(item) : undefined}
          last={index === symbols.length - 1}
          onPress={open}
        />
      )}
      ListEmptyComponent={empty}
      ListFooterComponent={footer}
      contentContainerStyle={{ paddingTop: top, paddingBottom: bottom + 32 }}
      renderScrollComponent={renderScroll}
      onScroll={onScroll}
      // A list that fits stays still, and so does the header above it.
      alwaysBounceVertical={false}
      // Rows have one height. Without this, a header that grows would scroll them under it.
      maintainVisibleContentPosition={false}
      scrollEnabled={active}
      onEndReached={active ? loadMore : undefined}
      // Give the next page time to arrive during a sustained wheel scroll.
      onEndReachedThreshold={Platform.OS === 'web' ? 1.2 : 0.4}
      onViewableItemsChanged={onViewable}
      viewabilityConfig={viewability}
      recycleItems
      drawDistance={ROW * 6}
      estimatedItemSize={ROW}
      getFixedItemSize={rowHeight}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
    />
  );
});
