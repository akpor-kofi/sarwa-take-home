/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { money } from '@/shared/format/money';
import { changeLabel, chartLayout, dateLabel, position, tickLabels } from './measurements';

test('headline, historical change, and zero baseline use minor units', () => {
  assert.equal(money(123456), '$1,234.56');
  assert.equal(changeLabel(22462, 22056), '+$4.06  (+1.84%)');
  assert.equal(changeLabel(9999, 10000), '−$0.01  (−0.01%)');
  assert.equal(changeLabel(10000, 10000), '$0.00  (0.00%)');
  assert.equal(changeLabel(10000, 0), '—');
});

test('flat sessions stay in the center with one or many observations', () => {
  assert.equal(position(100, 100, 100), 0.5);
  for (const values of [[100], [100, 100, 100]]) {
    const { coords, last, referenceY, prefix } = chartLayout(values, 100, 390);
    assert.deepEqual(last, { x: 376, y: 105 });
    assert.ok(coords.every((c) => c.y === referenceY));
    assert.doesNotMatch(prefix, /NaN|Infinity/);
  }
});

test('out-of-range references stay on the plot, and markers stay on the rail', () => {
  const { coords, referenceY } = chartLayout([100, 125, 110], 90, 390);
  assert.ok(coords.every((c) => c.y < referenceY));
  assert.equal(coords[1].x, 188);
  assert.equal(position(110, 90, 100), 1);
  assert.equal(position(85, 90, 100), 0);
});

test('intraday clock follows Eastern daylight and standard time', () => {
  assert.equal(dateLabel('2026-07-01T13:30:00Z', '1D', true), 'Jul 1 · 9:30 AM ET');
  assert.equal(dateLabel('2026-12-18T14:30:00Z', '1D', true), 'Dec 18 · 9:30 AM ET');
  assert.equal(dateLabel('2026-12-18T14:30:00Z', '1Y', true), 'Dec 18, 2026');
});

test('the 24-hour axis is unambiguous and drops a label on narrow screens', () => {
  const end = Date.parse('2026-12-18T20:55:00Z');
  const points = Array.from({ length: 289 }, (_, i) => ({
    time: new Date(end - (288 - i) * 300_000).toISOString(),
    priceMinor: i,
  }));
  const labels = (width: number) => tickLabels(points, '1D', width).map((label) => label.text);
  assert.deepEqual(labels(320), ['3:55 PM', '3:55 AM', '3:55 PM ET']);
  assert.deepEqual(labels(390), ['3:55 PM', '11:55 PM', '7:55 AM', '3:55 PM ET']);
  assert.deepEqual(tickLabels([], '1D', 320), []);
});
