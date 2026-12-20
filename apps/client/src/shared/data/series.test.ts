import { test } from 'node:test';
import assert from 'node:assert/strict';
import { marketDay, withQuote } from './series';

const bar = (time: string, priceMinor = 100) => ({ time, priceMinor });
const live = (quotedAt: string, priceMinor = 102) => ({ quotedAt, priceMinor });
const times = (points: { time: string }[]) => points.map((p) => p.time);

const first = bar('2026-12-18T15:30:00-05:00');
const later = bar('2026-12-18T15:31:10-05:00', 103);
const quote = live('2026-12-18T15:31:04-05:00');

test('a market day starts at 4 PM and takes its closing date', () => {
  assert.equal(marketDay('2026-12-18T15:59:59-05:00'), '2026-12-18');
  assert.equal(marketDay('2026-12-18T16:00:00-05:00'), '2026-12-19');
  assert.equal(marketDay('2026-12-19T00:00:00-05:00'), '2026-12-19');
  assert.equal(marketDay('2026-12-31T16:00:00-05:00'), '2027-01-01');
  assert.equal(marketDay('2026-10-31T23:30:00-04:00'), '2026-11-01');
});

test('the chart follows the displayed quote if HTTP wins the race', () => {
  const points = [first, later];
  const updated = withQuote(points, quote, '1D');
  assert.deepEqual(updated, [first, bar(quote.quotedAt, 102)]);
  assert.equal(points[1].priceMinor, 103);
});

test('five-minute buckets extend the daily chart and other quotes move its live end', () => {
  const points = [first, bar('2026-12-18T15:31:00-05:00')];
  assert.deepEqual(times(withQuote(points, live('2026-12-18T15:34:59-05:00'), '1D')), [
    first.time,
    '2026-12-18T15:34:59-05:00',
  ]);
  assert.equal(withQuote(points, live('2026-12-18T15:35:00-05:00'), '1D').length, 3);
});

test('the daily chart rolls through midnight and 4 PM without resetting', () => {
  for (const [before, after] of [
    ['2026-12-18T23:59:58-05:00', '2026-12-19T00:00:01-05:00'],
    ['2026-12-18T15:59:58-05:00', '2026-12-18T16:00:01-05:00'],
  ]) {
    const points = [first, bar(before)];
    assert.deepEqual(times(withQuote(points, live(after), '1D')), [first.time, before, after]);
  }
});

test('the daily chart keeps only the 24 hours before the quote', () => {
  const points = [
    bar('2026-12-17T15:30:00-05:00'),
    bar('2026-12-17T15:35:00-05:00'),
    bar('2026-12-18T15:30:00-05:00'),
    bar('2026-12-18T15:34:00-05:00'),
  ];
  const now = '2026-12-18T15:35:00-05:00';
  assert.deepEqual(times(withQuote(points, live(now), '1D')), [...times(points.slice(1)), now]);
});

test('an old daily cache is not spliced to a live price', () => {
  const points = [first, later];
  assert.equal(withQuote(points, live('2026-12-18T15:46:10-05:00'), '1D').length, 3);
  const stale = live('2026-12-18T15:46:11-05:00');
  assert.deepEqual(withQuote(points, stale, '1D'), []);
  assert.equal(withQuote(points, stale, '1D', first.time).length, 3);
});

test('longer charts add a point only when the market day changes', () => {
  const close = bar('2026-12-17T16:00:00-05:00');
  const points = [close, later];
  for (const period of ['1W', '1M', 'YTD', '1Y'] as const) {
    assert.equal(withQuote(points, live('2026-12-18T15:59:59-05:00'), period).length, 2);
    assert.equal(withQuote(points, live('2026-12-18T16:00:00-05:00'), period).length, 3);
  }
  const evening = [close, bar('2026-12-18T23:59:00-05:00')];
  assert.equal(withQuote(evening, live('2026-12-19T00:01:00-05:00'), '1Y').length, 2);
});

test('a chart since a saved price keeps that price as its first point', () => {
  assert.deepEqual(withQuote([first], quote, '1D', first.time), [first, bar(quote.quotedAt, 102)]);
});

test('bars dated after the quote never survive', () => {
  const future = [bar('2027-02-01T10:00:00-05:00'), bar('2027-02-01T10:05:00-05:00')];
  assert.deepEqual(withQuote(future, quote, '1D'), []);
  for (const period of ['1D', '1W', '1M', 'YTD', '1Y'] as const) {
    assert.deepEqual(times(withQuote([first, ...future], quote, period)), [
      first.time,
      quote.quotedAt,
    ]);
  }
});
