import { Alert, AppState, Platform } from 'react-native';
import { create } from 'zustand';
import * as api from './api';
import * as storage from './storage';
import { Feed } from './stream';
import { Watchlist } from './watchlist';
import type { Market, Stock } from './types';

interface State extends Market {
  quotes: Record<string, Stock>;
}
let query = '';
let cursor: string | null = '';
let requestID = 0;
let debounce: ReturnType<typeof setTimeout>;
let visible: string[] = [];
let catalog: string[] = [];
let nextPage: string | null = '';
let dirty = false;
const selected = new Map<string, number>();

export const useStore = create<State>((set, get) => ({
  stocks: [],
  quotes: {},
  watchlist: [],

  loading: true,
  loadingMore: false,
  hasMore: false,
  status: 'connecting',
  error: null,
  toggle: (stock) => void ledger.toggle(stock),
  refresh: () => {
    if (get().status === 'offline') feed.start();
    for (const symbol of selected.keys()) if (!get().quotes[symbol]) requestStock(symbol);
    void fetchPage(false);
    ledger.resume();
  },
  loadMore: () => {
    if (!get().loadingMore && !get().loading && cursor) void fetchPage(true);
  },
  setVisible: (names) => {
    visible = names;
    subscribe();
  },
  setSearch: (term) => {
    const next = term.trim();
    if (query === next) return;
    query = next;
    requestID++;
    clearTimeout(debounce);
    cursor = next ? '' : nextPage;
    const names = next ? Object.keys(get().quotes) : catalog;
    const stocks = names
      .map((n) => get().quotes[n])
      .filter(
        (s) => s && (!next || (s.name + ' ' + s.symbol).toLowerCase().includes(next.toLowerCase())),
      );
    set({
      stocks,
      loading: true,
      loadingMore: false,
      hasMore: false,
      error: null,
    });
    debounce = setTimeout(() => void fetchPage(false), next ? 180 : 0);
  },
}));
const { getState: get, setState: set } = useStore;

function merge(items: Stock[]) {
  const quotes = { ...get().quotes };
  let changed = false;
  for (const item of items) {
    const existing = quotes[item.symbol];
    if (existing && existing.sequence >= item.sequence) continue;
    changed = true;
    quotes[item.symbol] = item;
  }
  if (changed) {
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
  if (status === 'online') {
    for (const symbol of selected.keys()) if (!get().quotes[symbol]) requestStock(symbol);
    ledger.resume();
    if (last === 'offline' || (!get().stocks.length && !get().loading)) void fetchPage(false);
    void refreshFavourites();
  } else flush();
});

function subscribe() {
  const names = visible.length
    ? visible
    : get()
        .stocks.slice(0, 15)
        .map((s) => s.symbol);
  feed.subscribe([...selected.keys(), ...names, ...get().watchlist.map((w) => w.symbol)]);
}

function requestStock(symbol: string) {
  void api
    .stock(symbol)
    .then((item) => merge([item]))
    .catch(() => {
      // A connection error is also reported by the feed. Unknown symbols stay unavailable.
    });
}

export function observe(symbol: string) {
  selected.set(symbol, (selected.get(symbol) ?? 0) + 1);
  subscribe();
  if (!get().quotes[symbol]) requestStock(symbol);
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

async function fetchPage(append: boolean) {
  const id = ++requestID;
  set({
    loadingMore: append,
    loading: !append && !get().stocks.length,
    error: null,
  });
  try {
    const page = await api.stocks(query, append ? (cursor ?? '') : '');
    if (id !== requestID) return;
    merge(page.items);
    const preserve =
      !append &&
      !query &&
      !get().loading &&
      get().stocks.length > page.items.length &&
      page.items.every((item, i) => item.symbol === get().stocks[i]?.symbol);
    const keys = [
      ...new Set([
        ...(append || preserve ? get().stocks.map((s) => s.symbol) : []),
        ...page.items.map((s) => s.symbol),
      ]),
    ];
    if (!preserve) cursor = page.nextCursor;
    if (!query) {
      catalog = keys.slice(0, 250);
      nextPage = keys.length > 250 ? '250' : cursor;
      dirty = true;
    }
    set({
      stocks: keys.map((key) => get().quotes[key]),
      loading: false,
      loadingMore: false,
      hasMore: !!cursor,
    });
    subscribe();
    if (!append && !query) flush();
  } catch {
    if (id !== requestID) return;
    set({
      loading: false,
      loadingMore: false,
      error: append ? 'Reconnect to load more stocks.' : 'Unable to refresh stocks.',
    });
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
    stocks: catalog.map((s) => quotes[s]),
    next: nextPage,
    favourites: watchlist.flatMap((w) => (quotes[w.symbol] ? [quotes[w.symbol]] : [])),
  };
  void storage.write('snapshot', JSON.stringify(snapshot)).catch(() => {
    dirty = true;
  });
}

let started = false;
export async function start() {
  if (started) return;
  started = true;
  const restoring = ledger
    .restore()
    .catch(() => set({ error: 'Watchlist storage is unavailable.' }));
  try {
    const cached: Snapshot | null = JSON.parse((await storage.read('snapshot')) ?? 'null');
    if (cached) {
      merge([...cached.stocks, ...cached.favourites]);
      catalog = cached.stocks.map((s) => s.symbol);
      cursor = nextPage = cached.next;
      if (!query) set({ stocks: cached.stocks, loading: false, hasMore: !!cursor });
    }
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
    if (state === 'active') resume();
    else {
      feed.stop();
      ledger.pause();
      flush();
      set({ status: 'connecting' });
    }
  });
}
