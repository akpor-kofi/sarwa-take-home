import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withQuote } from './series';

const first = { time: '2026-12-18T15:30:00-05:00', priceMinor: 100 };
const later = { time: '2026-12-18T15:31:10-05:00', priceMinor: 103 };
const quote = { quotedAt: '2026-12-18T15:31:04-05:00', priceMinor: 102 };

test('the chart follows the displayed quote if HTTP wins the race', () => {
  const points = [first, later];
  const updated = withQuote(points, quote, '1D');
  assert.deepEqual(updated, [first, { priceMinor: 102, time: quote.quotedAt }]);
  assert.equal(points[1].priceMinor, 103);
});
test('minute changes extend intraday charts while daily charts update the live end', () => {
  assert.equal(withQuote([first], quote, '1D').length, 2);
  assert.equal(withQuote([first], quote, '1Y').length, 1);
});
test('old daily cache cannot be spliced into the next session', () => {
  const monday = { ...quote, quotedAt: '2026-12-21T09:30:00-05:00' };
  assert.deepEqual(withQuote([first], monday, '1D'), []);
  assert.equal(withQuote([first], monday, '1D', first.time).length, 2);
});
