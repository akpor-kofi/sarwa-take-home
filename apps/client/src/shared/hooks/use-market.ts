import { useQuery } from '@tanstack/react-query';
import { client } from '../data/query';
import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { fetchStock, observe, start, useStore } from '../data/state';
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

export function useWatchStocks(enabled: boolean) {
  useBootstrap();
  return useStore(
    useShallow(({ quotes, watchlist }) =>
      enabled ? watchlist.map((item) => quotes[item.symbol]).filter(Boolean) : [],
    ),
  );
}
