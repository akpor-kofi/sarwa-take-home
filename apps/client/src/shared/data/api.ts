import { apiURL } from './backend';
import type { History, Period, Stock, WatchItem } from './types';

export const streamURL = apiURL.replace(/^http/, 'ws') + '/v1/stream';

export interface Entry extends WatchItem {
  active: boolean;
  revision: number;
}

interface Page {
  items: Stock[];
  nextCursor: string | null;
}

export class HttpError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

async function request<T>(path: string, token?: string, method = 'GET', body?: Entry): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(apiURL + '/v1' + path, {
      signal: controller.signal,
      method,
      headers: {
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body && JSON.stringify(body),
    });
    if (!response.ok && !(body && response.status === 409)) throw new HttpError(response.status);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

export function stocks(query: string, cursor: string) {
  return request<Page>(
    `/stocks?limit=25&cursor=${encodeURIComponent(cursor)}&query=${encodeURIComponent(query)}`,
  );
}
export function symbols(names: string[]) {
  return request<Page>(`/stocks?limit=100&symbols=${encodeURIComponent(names.join(','))}`);
}
export const stock = (name: string) => request<Stock>('/stocks/' + encodeURIComponent(name));
export function history(symbol: string, period: Period, since?: string) {
  const suffix = since ? '&since=' + encodeURIComponent(since) : '';
  return request<History>(
    `/stocks/${encodeURIComponent(symbol)}/history?period=${period}${suffix}`,
  );
}
export const register = () => request<{ token: string }>('/installations', undefined, 'POST');
export const watchlist = (token: string) => request<{ items: Entry[] }>('/watchlist', token);
export const save = (token: string, entry: Entry) =>
  request<Entry>(
    '/watchlist/' + encodeURIComponent(entry.symbol),
    token,
    entry.active ? 'PUT' : 'DELETE',
    entry,
  );
