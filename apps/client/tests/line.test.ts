import test from 'node:test';
import assert from 'node:assert/strict';
import { linePath } from '../src/ui/line';

test('missing and flat sparklines have no artificial movement', () => {
  assert.equal(linePath([], 73, 36), '');
  for (const prices of [[150], [150, 150]]) assert.equal(linePath(prices, 73, 36), 'M0 18H73');
});
test('sparkline preserves the order of extrema and keeps the stroke in bounds', () => {
  assert.equal(linePath([150, 151, 149], 73, 36), 'M1.0 18.0L36.5 1.0L72.0 35.0');
});
