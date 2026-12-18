import assert from 'node:assert/strict';
import test from 'node:test';
import { createHistoryCache } from './historyCache';

const chart = { baselineMinor: 100, points: [] };

function storage() {
  const rows = new Map<string, string>();
  const cache = createHistoryCache({
    read: async (key) => rows.get(key) ?? null,
    write: async (key, value) => {
      rows.set(key, value);
    },
    remove: async (key) => {
      rows.delete(key);
    },
  });
  return { rows, cache };
}

test('a burst retains one active write and the newest page of distinct charts', async () => {
  const { rows, cache } = storage();
  const drain = cache('active', chart);
  for (let i = 0; i < 100; i++) void cache(String(i), chart);
  void cache('75', { ...chart, baselineMinor: 200 });
  await drain;
  assert.equal(rows.size, 27); // active, 25 pending and the index
  assert.ok(rows.has('active'));
  assert.ok(!rows.has('74'));
  assert.equal(JSON.parse(rows.get('75')!).baselineMinor, 200);
  assert.ok(rows.has('99'));
});

test('an oversized chart leaves previously saved ranges intact', async () => {
  const { rows, cache } = storage();
  await cache('small', chart);
  const before = new Map(rows);
  await cache('large', {
    ...chart,
    points: [{ time: '0'.repeat(10 * 1024 * 1024), priceMinor: 1 }],
  });
  assert.deepEqual(rows, before);
});

test('replacing a chart updates the eviction order and uses only its new size', async () => {
  const { rows, cache } = storage();
  rows.set(
    'history-index',
    JSON.stringify([
      { key: 'A', bytes: 10 * 1024 * 1024 - 50 },
      { key: 'B', bytes: 50 },
    ]),
  );
  await cache('A', chart);
  assert.deepEqual(JSON.parse(rows.get('history-index')!), [
    { key: 'B', bytes: 50 },
    { key: 'A', bytes: JSON.stringify(chart).length },
  ]);
});
