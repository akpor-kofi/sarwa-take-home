export type Period = '1D' | '1W' | '1M' | 'YTD' | '1Y';

export interface Point {
  time: string;
  priceMinor: number;
}

export interface Stock {
  symbol: string;
  name: string;
  priceMinor: number;
  previousCloseMinor: number;
  openMinor: number;
  highMinor: number;
  lowMinor: number;
  sparkline: number[];
  quotedAt: string;
  sequence: number;
}

export interface WatchItem {
  symbol: string;
  referencePriceMinor: number;
  addedAt: string;
}

export interface History {
  points: Point[];
  baselineMinor: number;
}

export type Connection = 'online' | 'connecting' | 'offline';

export interface Market {
  symbols: string[];
  watchlist: WatchItem[];
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  savedResults: boolean;
  status: Connection;
  error: string | null;
  loadMore: () => void;
  refresh: () => void;
  setSaved: (stock: Stock, saved: boolean) => void;
  setVisible: (symbols: string[]) => void;
  setSearch: (query: string | null) => void;
}
