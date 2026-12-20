import { AnimatedLegendList } from '@legendapp/list/reanimated';
import { memo, useCallback, useLayoutEffect, useMemo, useRef, type ReactElement } from 'react';
import { Platform, StyleSheet, View, type ScrollViewProps } from 'react-native';
import Animated, { useAnimatedScrollHandler, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { WatchItem } from '@/shared/data/types';
import { ROW, StockRow } from './stock-row';

// Preserve the virtualized viewport while excluding hidden rows from web tab order.
const hidden = Platform.OS === 'web' ? { opacity: 0, visibility: 'hidden' } : { opacity: 0 };
const keyOf = (symbol: string) => symbol;
const rowHeight = () => ROW;
const viewability = { itemVisiblePercentThreshold: 10 };

// Legend List passes zero to the inner scroll view. On web that suppresses
// intermediate events, freezing both the collapsing title and row recycling.
function renderWebScroll(props: ScrollViewProps) {
  return <Animated.ScrollView {...props} scrollEventThrottle={1} />;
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
    scrollY.value = event.contentOffset.y;
  });
  const rowState = useMemo(
    () => ({ references, mode, last: symbols.length - 1 }),
    [references, mode, symbols.length],
  );
  return (
    <View
      style={[StyleSheet.absoluteFill, !active && hidden]}
      pointerEvents={active ? 'auto' : 'none'}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      aria-hidden={!active}
    >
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
        renderScrollComponent={Platform.OS === 'web' ? renderWebScroll : undefined}
        onScroll={onScroll}
        scrollEventThrottle={16}
        scrollEnabled={active && (mode === 'all' || symbols.length > 0)}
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
    </View>
  );
});
