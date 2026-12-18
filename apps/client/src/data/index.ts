import { useQuery } from '@tanstack/react-query';
import { client } from './query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import * as storage from './storage';
import { fetchStock, observe, start, useStore } from './state';
import type { Market } from './types';

export * from './types';
export { useHistory } from './history';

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

export function useQuote(symbol: string) {
  return useStore((state) => state.quotes[symbol]);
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

export function useWatchStocks() {
  useBootstrap();
  return useStore(
    useShallow(({ quotes, watchlist }) =>
      watchlist.map((item) => quotes[item.symbol]).filter(Boolean),
    ),
  );
}

export function usePreference<T extends string>(key: string, fallback: T): [T, (value: T) => void] {
  const [value, set] = useState<T>(fallback);
  const touched = useRef(false);
  useEffect(() => {
    let mounted = true;
    void storage
      .read('preference/' + key)
      .then((raw) => {
        if (mounted && !touched.current && raw !== null) set(raw as T);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [key]);
  const persist = useCallback(
    (next: T) => {
      touched.current = true;
      set(next);
      void storage.write('preference/' + key, next).catch(() => {});
    },
    [key],
  );
  return [value, persist];
}
