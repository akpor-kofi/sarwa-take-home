import assert from 'node:assert/strict';
import { test } from 'node:test';
import { watchlistSummary } from './watchlist-summary';

const stocks = [
  { symbol: 'AAPL', priceMinor: 105, previousCloseMinor: 100 },
  { symbol: 'NVDA', priceMinor: 95, previousCloseMinor: 100 },
];
const saved = new Map([
  ['AAPL', { symbol: 'AAPL', referencePriceMinor: 105, addedAt: '2026-12-18T15:00:00Z' }],
  ['NVDA', { symbol: 'NVDA', referencePriceMinor: 90, addedAt: '2026-12-18T15:00:00Z' }],
]);

test('today compares each quote with its previous close', () => {
  assert.deepEqual(watchlistSummary(stocks, saved, 'today', false), {
    up: 1,
    down: 1,
    flat: 0,
    summaryLabel: '1 of 2 stocks is up',
    periodLabel: 'today',
  });
});

test('since added uses each saved price and keeps unchanged quotes neutral', () => {
  assert.deepEqual(watchlistSummary(stocks, saved, 'since', true), {
    up: 1,
    down: 0,
    flat: 1,
    summaryLabel: '1 of 2 up',
    periodLabel: 'since added',
  });
});
