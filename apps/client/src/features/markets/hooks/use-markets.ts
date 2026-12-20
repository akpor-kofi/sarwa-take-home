import { useCallback, useMemo, useState } from 'react';
import { useMarket } from '@/shared/hooks/use-market';

export type Tab = 'all' | 'watchlist';

// Both tabs share the search text. Only All sends it to the server.
export function useMarkets() {
  const market = useMarket();
  const [tab, setTab] = useState<Tab>('all');
  const [query, setQuery] = useState('');
  const references = useMemo(
    () => new Map(market.watchlist.map((item) => [item.symbol, item])),
    [market.watchlist],
  );

  const { setSearch } = market;
  const selectTab = useCallback(
    (next: Tab) => {
      setSearch(next === 'all' ? query : null);
      setTab(next);
    },
    [setSearch, query],
  );
  function changeQuery(text: string) {
    setQuery(text);
    if (tab === 'all') setSearch(text);
  }
  return { market, references, tab, selectTab, query, changeQuery };
}
