import { Alert, AppState, Platform } from 'react-native';
import { create } from 'zustand';
import * as api from './api';
import * as storage from './storage';
import { StockIndex } from './search';
import { Feed } from './stream';
import { Watchlist } from './watchlist';
import type { Market, Stock } from './types';

interface State extends Market {
  quotes: Record<string, Stock>;
}
let query = '';
let cursor: string | null = '';
const index = new StockIndex();
let savedPage: { offset: number; exclude?: Set<string> } | undefined;
let searchingAll = true;
let pending: AbortController | undefined;
let debounce: ReturnType<typeof setTimeout> | undefined;
let visible: string[] | undefined;
let catalog: string[] = [];
let nextPage: string | null = '';
let dirty = false;
const selected = new Map<string, number>();

export const useStore = create<State>((set, get) => ({
  symbols: [],
  quotes: {},
  watchlist: [],

  loading: true,
  loadingMore: false,
  hasMore: false,
  savedResults: false,
  status: 'connecting',
  error: null,
  setSaved: (stock, saved) => void ledger.setSaved(stock, saved),
  refresh: () => {
    if (get().status === 'offline') feed.start();
    void fetchPage(false);
    ledger.resume();
  },
  loadMore: () => {
    if (get().loadingMore || get().loading) return;
    if (!get().savedResults) {
      if (cursor) void fetchPage(true);
      return;
    }
    if (!savedPage) return;
    const { offset, exclude } = savedPage;
    showSavedMatches(get().symbols, offset, exclude);
  },
  setVisible: (names) => {
    visible = names;
    subscribe();
  },
  setSearch: (term) => {
    // A hidden All tab keeps its viewport, but must not issue searches.
    const wasActive = searchingAll;
    searchingAll = term !== null;
    if (term === null) {
      if (query) cancelPage();
      return;
    }
    const next = term.trim();
    if (query === next && (wasActive || !query)) return;
    cancelPage();
    query = next;
    cursor = next ? null : nextPage;
    const local = next ? index.page(next) : null;
    savedPage = undefined;
    set({
      symbols: local?.symbols ?? catalog,
      loading: true,
      loadingMore: false,
      savedResults: false,
      hasMore: false,
      error: null,
    });
    if (!next) return void fetchPage(false);
    debounce = setTimeout(() => {
      debounce = undefined;
      void fetchPage(false);
    }, 180);
  },
}));
const { getState: get, setState: set } = useStore;

function merge(items: Stock[]) {
  const current = get().quotes;
  let quotes = current;
  for (const item of items) {
    const existing = quotes[item.symbol];
    if (existing && existing.sequence >= item.sequence) continue;
    if (quotes === current) quotes = { ...current };
    index.update(item, existing);
    quotes[item.symbol] = item;
  }
  if (quotes !== current) {
    dirty = true;
    set({ quotes });
  }
}

const ledger = new Watchlist(
  api,
  storage,
  (watchlist, items) => {
    merge(items);
    set({ watchlist });
    subscribe();
  },
  (message) => (Platform.OS === 'web' ? window.alert(message) : Alert.alert('Watchlist', message)),
);

const feed = new Feed(merge, (status) => {
  const last = get().status;
  if (last === status) return;
  set({ status });
  if (status !== 'online') return flush();

  ledger.resume();
  // Successful HTTP search results remain valid across socket reconnects.
  const { savedResults, symbols, loading } = get();
  const needsRefresh = query ? savedResults : last === 'offline' || (!symbols.length && !loading);
  if (needsRefresh) void fetchPage(false);
  void refreshFavourites();
});

function subscribe() {
  const names = visible ?? get().symbols.slice(0, 15);
  feed.subscribe([...selected.keys(), ...names, ...get().watchlist.map((w) => w.symbol)]);
}

export async function fetchStock(symbol: string) {
  const stock = await api.stock(symbol);
  merge([stock]);
  return stock;
}

export function observe(symbol: string) {
  selected.set(symbol, (selected.get(symbol) ?? 0) + 1);
  subscribe();
  return () => {
    const count = selected.get(symbol) ?? 1;
    if (count > 1) selected.set(symbol, count - 1);
    else selected.delete(symbol);
    subscribe();
  };
}

async function refreshFavourites() {
  const names = get().watchlist.map((w) => w.symbol);
  for (let i = 0; i < names.length; i += 100) {
    try {
      merge((await api.symbols(names.slice(i, i + 100))).items);
    } catch {
      return;
    }
  }
}

function showSavedMatches(existing: string[], offset: number, exclude?: Set<string>) {
  const page = index.page(query, offset, exclude);
  savedPage = page.next === null ? undefined : { offset: page.next, exclude };
  set({
    symbols: existing.concat(page.symbols),
    savedResults: true,
    hasMore: !!savedPage,
    loading: false,
    loadingMore: false,
    error: 'Couldn’t search all stocks.',
  });
}

function cancelPage() {
  clearTimeout(debounce);
  debounce = undefined;
  pending?.abort();
  pending = undefined;
}

async function fetchPage(append: boolean) {
  if (pending || debounce !== undefined || (!searchingAll && query)) return;
  const request = new AbortController();
  pending = request;
  set({
    loadingMore: append,
    loading: !append && !get().symbols.length,
    error: null,
  });
  try {
    const page = await api.stocks(query, append ? (cursor ?? '') : '', request);
    if (request !== pending) return;
    merge(page.items);
    const preserve =
      !append &&
      !query &&
      !get().loading &&
      get().symbols.length > page.items.length &&
      page.items.every((item, i) => item.symbol === get().symbols[i]);
    // The API cursor follows a stable, unique catalog. Live prices stay in quotes.
    const incoming = page.items.map((item) => item.symbol);
    const keys = preserve ? get().symbols : append ? get().symbols.concat(incoming) : incoming;
    if (!preserve) cursor = page.nextCursor;
    if (!query) {
      catalog = keys;
      nextPage = cursor;
      dirty = true;
    }
    savedPage = undefined;
    set({
      symbols: keys,
      savedResults: false,
      loading: false,
      loadingMore: false,
      hasMore: !!cursor,
    });
    subscribe();
    if (!append && !query) flush();
  } catch {
    if (request !== pending) return;
    if (get().savedResults && get().symbols.length) {
      // A failed refresh should not discard previously browsed saved pages.
      set({ loading: false, loadingMore: false, error: 'Couldn’t search all stocks.' });
      return;
    }
    if (query) {
      // Remote cursors are catalog offsets. Never reuse one for saved matches.
      const existing = append ? get().symbols : [];
      showSavedMatches(existing, 0, append ? new Set(existing) : undefined);
      return;
    }
    set({
      loading: false,
      loadingMore: false,
      hasMore: !!cursor,
      error: append ? 'Reconnect to load more stocks.' : 'Unable to refresh stocks.',
    });
  } finally {
    if (request === pending) pending = undefined;
  }
}

interface Snapshot {
  stocks: Stock[];
  next: string | null;
  favourites: Stock[];
}

function flush() {
  if (!dirty) return;
  dirty = false;
  const { quotes, watchlist } = get();
  const snapshot: Snapshot = {
    stocks: catalog.slice(0, 250).map((s) => quotes[s]),
    next: catalog.length > 250 ? '250' : nextPage,
    favourites: watchlist.flatMap((w) => (quotes[w.symbol] ? [quotes[w.symbol]] : [])),
  };
  void storage.write('snapshot', JSON.stringify(snapshot)).catch(() => {
    dirty = true;
  });
}

async function restoreSnapshot() {
  const cached: Snapshot | null = JSON.parse((await storage.read('snapshot')) ?? 'null');
  if (!cached) return;
  merge([...cached.stocks, ...cached.favourites]);
  catalog = cached.stocks.map((s) => s.symbol);
  nextPage = cached.next;
  if (query) return;
  cursor = nextPage;
  set({ symbols: catalog, loading: false, hasMore: !!cursor });
}

let started = false;
export async function start() {
  if (started) return;
  started = true;
  const restoring = ledger
    .restore()
    .catch(() => set({ error: 'Watchlist storage is unavailable.' }));
  try {
    await restoreSnapshot();
  } catch {
    /* Network bootstrap can replace an unreadable quote cache. */
  }
  await restoring;

  const resume = () => {
    subscribe();
    feed.start();
    ledger.resume();
    void fetchPage(false);
  };
  resume();
  setInterval(flush, 30000);
  AppState.addEventListener('change', (state) => {
    if (state === 'active') return resume();

    cancelPage();
    feed.stop();
    ledger.pause();
    flush();
    set({ status: 'connecting' });
  });
}
