import { client } from '../data/query';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { marketDay, withQuote } from '../data/series';
import { history } from '../data/api';
import { useStore } from '../data/state';
import * as storage from '../data/storage';
import { useOnScreen, useQuote } from './use-market';
import type { History, Period } from '../data/types';
import { createHistoryCache } from '../data/historyCache';

const cache = createHistoryCache(storage);

export function useHistory(symbol: string, period: Period, since?: string) {
  const quote = useQuote(symbol);
  const onScreen = useOnScreen();
  const status = useStore((s) => s.status);
  const key = ['bars', symbol, period, since].join('/');
  const [cached, setCached] = useState<{ key: string; data: History }>();
  const query = useQuery(
    {
      queryKey: [key],
      enabled: !!symbol && onScreen,
      queryFn: async () => {
        const data = await history(symbol, period, since);
        void cache(key, data);
        return data;
      },
      retry: false,
      networkMode: 'always',
      gcTime: 60000,
      refetchInterval: status === 'online' ? 60000 : false,
    },
    client,
  );
  const hasData = query.data !== undefined;
  if (cached && (cached.key !== key || hasData)) setCached(undefined);
  useEffect(() => {
    if (!symbol || hasData) return;
    let mounted = true;
    void storage
      .read(key)
      .then((raw) => {
        if (mounted && raw && !client.getQueryData([key]))
          setCached({ key, data: JSON.parse(raw) });
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [key, symbol, hasData]);
  const reload = query.refetch;
  const day = quote && marketDay(quote.quotedAt);
  useEffect(() => {
    if (symbol && onScreen && status === 'online') void reload({ cancelRefetch: false });
  }, [status, day, symbol, onScreen, reload]);

  const bars = query.data ?? (cached?.key === key ? cached.data : undefined);
  const points = withQuote(bars?.points ?? [], quote, period, since);
  return {
    points,
    baselineMinor: bars?.baselineMinor ?? quote?.previousCloseMinor ?? 0,
    loading: !!symbol && !bars && query.isPending,
    error: query.isError ? 'Could not refresh price history.' : null,
    refresh: () => {
      void reload();
    },
  };
}
