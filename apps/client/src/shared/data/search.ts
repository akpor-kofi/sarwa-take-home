import type { Stock } from './types';

export const pageSize = 25;

export function searchTerms(query: string) {
  return query.toLowerCase().trim().split(/\s+/);
}

export function searchLabel({ symbol, name }: Pick<Stock, 'symbol' | 'name'>) {
  return (symbol + ' ' + name).toLowerCase();
}

export function matches(label: string, terms: string[]) {
  if (terms.length === 1) return label.includes(terms[0]);
  for (const term of terms) if (!label.includes(term)) return false;
  return true;
}

// Only metadata lives here. Price ticks don't invalidate the search index.
export class StockIndex {
  private entries: { symbol: string; label: string }[] = [];

  update(stock: Pick<Stock, 'symbol' | 'name'>, previous?: Pick<Stock, 'name'>) {
    if (previous?.name === stock.name) return;
    const entry = { symbol: stock.symbol, label: searchLabel(stock) };
    const renamed = previous && this.entries.find((item) => item.symbol === stock.symbol);
    if (renamed) renamed.label = entry.label;
    else this.entries.push(entry);
  }

  page(query: string, start = 0, exclude?: Set<string>) {
    const terms = searchTerms(query);
    const symbols: string[] = [];
    for (let i = start; i < this.entries.length; i++) {
      const { symbol, label } = this.entries[i];
      if (exclude?.has(symbol) || !matches(label, terms)) continue;
      if (symbols.length === pageSize) return { symbols, next: i };
      symbols.push(symbol);
    }
    return { symbols, next: null };
  }
}
