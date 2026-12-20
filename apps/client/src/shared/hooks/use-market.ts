import { useQuery } from '@tanstack/react-query';
import { client } from '../data/query';
import { useIsFocused } from 'expo-router';
import { createContext, use, useEffect, useState, useSyncExternalStore } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { fetchStock, observe, start, useStore } from '../data/state';
import { matches, searchLabel, searchTerms } from '../data/search';
import type { Market } from '../data/types';

function useBootstrap() {
  useEffect(() => {
    void start();
  }, []);
}

export function useMarket(): Market {
  useBootstrap();
  return useStore(useShallow(({ quotes, ...market }) => market));
}

export function useStock(symbol: string) {
  useBootstrap();
  useEffect(() => {
    if (symbol) return observe(symbol);
  }, [symbol]);
  const stock = useQuote(symbol);
  const query = useQuery(
    {
      queryKey: ['stock', symbol],
      queryFn: () => fetchStock(symbol),
      enabled: !!symbol && !stock,
      retry: false,
      networkMode: 'always',
    },
    client,
  );
  return {
    stock,
    loading: !!symbol && !stock && query.isPending,
    retry: () => void query.refetch(),
  };
}

const ignore = () => () => {};

// False inside a tab that is off screen.
export const OnScreen = createContext(true);

export function useOnScreen() {
  const focused = useIsFocused();
  return use(OnScreen) && focused;
}

// Markets stays mounted behind an open stock, and both tabs stay mounted for swiping.
// Stop following prices while they are hidden, then catch up on return.
function useLive<T>(select: (state: ReturnType<typeof useStore.getState>) => T) {
  return useSyncExternalStore(useOnScreen() ? useStore.subscribe : ignore, () =>
    select(useStore.getState()),
  );
}

export function useQuote(symbol: string) {
  return useLive((state) => state.quotes[symbol]);
}

export function useConnecting() {
  const pending = useStore((state) => state.status !== 'online');
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setWaited(true), 2000);
    return () => {
      clearTimeout(timer);
      setWaited(false);
    };
  }, [pending]);
  return pending && waited;
}

// Live quotes for saved stocks. Subscribe where they are drawn, since every tick re-renders.
export function useWatchStocks() {
  return useLive(
    useShallow(({ quotes, watchlist }) =>
      watchlist.map((item) => quotes[item.symbol]).filter(Boolean),
    ),
  );
}

// Which saved stocks to list. A price tick leaves this unchanged.
export function useWatchSymbols(term: string) {
  const terms = searchTerms(term);
  return useStore(
    useShallow(({ quotes, watchlist }) =>
      watchlist
        .map((item) => quotes[item.symbol])
        .filter((stock) => stock && (!term || matches(searchLabel(stock), terms)))
        .map((stock) => stock.symbol),
    ),
  );
}

export function useHasWatchQuotes() {
  return useStore(({ quotes, watchlist }) => watchlist.some((item) => quotes[item.symbol]));
}
