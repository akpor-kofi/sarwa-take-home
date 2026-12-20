import type { Stock, WatchItem } from '@/shared/data/types';
import { breadth } from './format';

export type WatchPeriod = 'today' | 'since';

function describePeriod(period: WatchPeriod, count: number, compact: boolean) {
  if (period === 'today') return 'today';
  if (compact) return 'since added';
  return count === 1 ? 'since you added it' : 'since you added them';
}

export function watchlistSummary(
  watched: readonly Pick<Stock, 'symbol' | 'priceMinor' | 'previousCloseMinor'>[],
  references: ReadonlyMap<string, WatchItem>,
  period: WatchPeriod,
  compact: boolean,
) {
  let up = 0;
  let down = 0;
  for (const stock of watched) {
    const savedPrice =
      period === 'since' ? references.get(stock.symbol)?.referencePriceMinor : undefined;
    const change = stock.priceMinor - (savedPrice ?? stock.previousCloseMinor);
    if (change > 0) up++;
    if (change < 0) down++;
  }
  const flat = watched.length - up - down;

  const compactSummary = compact || watched.length >= 100;
  const summaryLabel = compactSummary
    ? `${up} of ${watched.length} up`
    : breadth(up, watched.length);
  const periodLabel = describePeriod(period, watched.length, compactSummary);
  return { up, down, flat, summaryLabel, periodLabel };
}
