import type { Period, Point, Stock } from './types';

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
  const last = history[history.length - 1];
  const day = time.slice(0, 10);
  if (period === '1D' && !since && last.time.slice(0, 10) !== day) return [];
  const points = history.slice();
  const point = { time, priceMinor: quote.priceMinor };
  const newMinute = last.time.slice(0, 16) < time.slice(0, 16);
  const nextSession = last.time.slice(0, 10) < day;
  if ((period === '1D' && newMinute) || nextSession) points.push(point);
  else {
    points.pop();
    while (points.length && Date.parse(points[points.length - 1].time) >= Date.parse(time))
      points.pop();
    points.push(point);
  }
  return points;
}
