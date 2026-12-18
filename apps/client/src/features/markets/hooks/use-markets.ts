import { useMemo, useState } from 'react';
import { useMarket, useWatchStocks } from '@/shared/hooks/use-market';
import { usePreference } from '@/shared/hooks/use-preference';
import { watchlistSummary, type WatchPeriod } from '../model/watchlist-summary';

export type Tab = 'all' | 'watchlist';

export function useMarkets(compact: boolean) {
  const market = useMarket();
  const [tab, setTab] = useState<Tab>('all');
  const watched = useWatchStocks(tab === 'watchlist');
  const [period, setPeriod] = usePreference<WatchPeriod>('watchlist-period', 'today');
  const [query, setQuery] = useState('');
  const references = useMemo(
    () => new Map(market.watchlist.map((item) => [item.symbol, item])),
    [market.watchlist],
  );

  const term = query.trim().toLowerCase();
  const watchSymbols = useMemo(() => {
    return watched
      .filter((s) => !term || (s.name + ' ' + s.symbol).toLowerCase().includes(term))
      .map((s) => s.symbol);
  }, [term, watched]);
  const emptyWatchlist = tab === 'watchlist' && market.watchlist.length === 0;

  const summary = watched.length ? watchlistSummary(watched, references, period, compact) : null;
  function selectTab(next: Tab) {
    if (next === 'all') market.setSearch(query);
    setTab(next);
  }
  function changeQuery(text: string) {
    setQuery(text);
    if (tab === 'all') market.setSearch(text);
  }
  function closeSearch() {
    setQuery('');
    market.setSearch('');
  }
  return {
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
  };
}
