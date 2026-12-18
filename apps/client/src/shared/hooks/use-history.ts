import { client } from '../data/query';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { withQuote } from '../data/series';
import { history } from '../data/api';
import { useStore } from '../data/state';
import * as storage from '../data/storage';
import type { History, Period } from '../data/types';

const budget = 10 * 1024 * 1024;
let writes = Promise.resolve();
type File = { key: string; bytes: number };

// History JSON contains only timestamps, numbers and ASCII field names.
function cache(key: string, history: History) {
  writes = writes
    .then(async () => {
      const value = JSON.stringify(history);
      const files: File[] = JSON.parse((await storage.read('history-index')) ?? '[]');
      const next = files.filter((file) => file.key !== key);
      next.push({ key, bytes: value.length });
      let total = next.reduce((size, file) => size + file.bytes, 0);
      while (total > budget) {
        const file = next.shift();
        if (!file) break;
        await storage.remove(file.key);
        total -= file.bytes;
      }
      await storage.write('history-index', JSON.stringify(next));
      if (value.length <= budget) await storage.write(key, value);
    })
    .catch(() => {
      /* Market data can be fetched again. */
    });
}

export function useHistory(symbol: string, period: Period, since?: string) {
  const quote = useStore((s) => s.quotes[symbol]);
  const status = useStore((s) => s.status);
  const key = ['bars', symbol, period, since].join('/');
  const [cached, setCached] = useState<{ key: string; data: History }>();
  const query = useQuery(
    {
      queryKey: [key],
      enabled: !!symbol,
      queryFn: async () => {
        const data = await history(symbol, period, since);
        cache(key, data);
        return data;
      },
      retry: false,
      networkMode: 'always',
      gcTime: 60000,
      refetchInterval: status === 'online' ? 60000 : false,
    },
    client,
  );
  useEffect(() => {
    if (!symbol) return;
    let mounted = true;
    void storage
      .read(key)
      .then((raw) => {
        if (mounted && raw) setCached({ key, data: JSON.parse(raw) });
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [key, symbol]);
  const reload = query.refetch;
  const day = quote?.quotedAt.slice(0, 10);
  useEffect(() => {
    if (symbol && status === 'online') void reload({ cancelRefetch: false });
  }, [status, day, symbol, reload]);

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
