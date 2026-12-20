import type { Period, Point, Stock } from './types';

const minute = 60_000;
const dayLength = 24 * 60 * minute;

// Days run from 4 PM to 4 PM New York time and take their closing date.
// Wire timestamps carry that offset, so their own fields are already local.
export function marketDay(time: string) {
  const date = time.slice(0, 10);
  if (Number(time.slice(11, 13)) < 16) return date;
  return new Date(Date.parse(date) + dayLength).toISOString().slice(0, 10);
}

// The last observation in a response is provisional. A snapshot may arrive
// ahead of the socket, so keep the line and the headline on the same quote.
export function withQuote(
  history: readonly Point[],
  quote: Pick<Stock, 'quotedAt' | 'priceMinor'> | undefined,
  period: Period,
  since?: string,
) {
  if (!quote || !history.length) return history.slice();
  const time = quote.quotedAt;
  const now = Date.parse(time);
  const at = (index: number) => Date.parse(history[index].time);

  let start = 0;
  let end = history.length;
  while (end && at(end - 1) >= now) end--;
  if (period === '1D' && !since) {
    // An old cache would draw one straight line to the live price.
    if (!end || now - at(end - 1) > 15 * minute) return [];
    while (at(start) < now - dayLength) start++;
  }
  // The first point is the reference price, so it is never the live end.
  if (end === history.length && end - start > 1) {
    const last = history[end - 1].time;
    const bucket = (ms: number) => Math.floor(ms / (5 * minute));
    const extend =
      period === '1D' ? bucket(now) > bucket(Date.parse(last)) : marketDay(time) > marketDay(last);
    if (!extend) end--;
  }
  return [...history.slice(start, end), { time, priceMinor: quote.priceMinor }];
}
