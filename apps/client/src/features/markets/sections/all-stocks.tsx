import type { SharedValue } from 'react-native-reanimated';
import type { Market, WatchItem } from '@/shared/data/types';
import { Unavailable } from '@/shared/ui/Unavailable';
import { catalogFooter, NoMatches, Notice } from './list-states';
import { StockList } from './stock-list';
import { Skeletons } from './stock-skeletons';

interface Props {
  active: boolean;
  market: Market;
  references: Map<string, WatchItem>;
  term: string;
  width: number;
  top: number;
  scrollY: SharedValue<number>;
  open: (symbol: string) => void;
}

export function AllStocks({ active, market, references, term, width, top, scrollY, open }: Props) {
  return (
    <StockList
      active={active}
      mode="all"
      symbols={market.symbols}
      references={references}
      top={top}
      scrollY={scrollY}
      open={open}
      setVisible={market.setVisible}
      loadMore={market.hasMore ? market.loadMore : undefined}
      footer={catalogFooter(market, width)}
      empty={
        active && !market.symbols.length ? <EmptyCatalog market={market} term={term} /> : undefined
      }
    />
  );
}

function EmptyCatalog({ market, term }: { market: Market; term: string }) {
  if (market.loading) return <Skeletons />;
  if (market.error && !term)
    return <Unavailable retry={market.refresh} offline={market.status !== 'online'} />;
  if (market.error) return <Notice message={market.error} retry={market.refresh} />;
  if (term) return <NoMatches term={term} />;
  return null;
}
