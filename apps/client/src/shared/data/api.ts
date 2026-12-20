import { pageSize } from './search';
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

interface RequestOptions {
  token?: string;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: Entry;
  controller?: AbortController;
}

async function request<T>(
  path: string,
  { token, method = 'GET', body, controller = new AbortController() }: RequestOptions = {},
): Promise<T> {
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

export function stocks(query: string, cursor: string, controller: AbortController) {
  return request<Page>(
    `/stocks?limit=${pageSize}&cursor=${encodeURIComponent(cursor)}&query=${encodeURIComponent(query)}`,
    { controller },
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
export const register = () => request<{ token: string }>('/installations', { method: 'POST' });
export const watchlist = (token: string) => request<{ items: Entry[] }>('/watchlist', { token });
export const save = (token: string, entry: Entry) =>
  request<Entry>('/watchlist/' + encodeURIComponent(entry.symbol), {
    token,
    method: entry.active ? 'PUT' : 'DELETE',
    body: entry,
  });
