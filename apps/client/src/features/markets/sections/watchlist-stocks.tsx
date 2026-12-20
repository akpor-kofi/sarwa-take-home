import type { SharedValue } from 'react-native-reanimated';
import type { WatchItem } from '@/shared/data/types';
import { useWatchSymbols } from '@/shared/hooks/use-market';
import type { ListSwipe } from '../hooks/use-tab-swipe';
import type { WatchPeriod } from '../model/watchlist-summary';
import { EmptyWatchlist } from './empty-watchlist';
import { NoMatches } from './list-states';
import { StockList } from './stock-list';
import { Skeletons } from './stock-skeletons';

interface Props {
  active: boolean;
  references: Map<string, WatchItem>;
  term: string;
  period: WatchPeriod;
  top: number;
  scrollY: SharedValue<number>;
  swipe: ListSwipe;
  open: (symbol: string) => void;
  setVisible: (symbols: string[]) => void;
  onBrowse: () => void;
}

export function WatchlistStocks({ references, term, onBrowse, period, ...list }: Props) {
  const symbols = useWatchSymbols(term);
  return (
    <StockList
      {...list}
      mode={period}
      symbols={symbols}
      references={references}
      empty={
        symbols.length ? undefined : (
          <EmptyResults saved={references.size} term={term} onBrowse={onBrowse} />
        )
      }
    />
  );
}

function EmptyResults({
  saved,
  term,
  onBrowse,
}: {
  saved: number;
  term: string;
  onBrowse: () => void;
}) {
  if (!saved) return <EmptyWatchlist onBrowse={onBrowse} />;
  if (term) return <NoMatches term={term} />;
  return <Skeletons count={Math.min(saved, 8)} />;
}
