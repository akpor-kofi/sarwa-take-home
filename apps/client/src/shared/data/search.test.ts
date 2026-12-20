import assert from 'node:assert/strict';
import test from 'node:test';
import { StockIndex } from './search';

test('company and ticker terms match in either order, with literal punctuation', () => {
  const index = new StockIndex();
  index.update({ symbol: 'AAPL', name: 'Apple' });
  for (const query of ['apple AAPL', '  AaPL   APPLE ', 'app', 'apl']) {
    assert.deepEqual(index.page(query).symbols, ['AAPL']);
  }
  for (const query of ['Apple tsla', '%', '_']) assert.deepEqual(index.page(query).symbols, []);
});

test('page size limits matches, not the number of candidates', () => {
  const index = new StockIndex();
  for (let i = 0; i < 10000; i++) {
    index.update({ symbol: 'X' + i, name: i >= 9950 ? 'Bank' : 'Foods' });
  }
  const first = index.page('bank');
  assert.equal(first.symbols.length, 25);
  assert.equal(first.next, 9975);
  const second = index.page('bank', first.next);
  assert.equal(second.next, null);
  assert.deepEqual(
    first.symbols.concat(second.symbols),
    Array.from({ length: 50 }, (_, i) => 'X' + (9950 + i)),
  );
  assert.deepEqual(index.page('bank', 0, new Set(second.symbols)).symbols, first.symbols);
});

test('updates preserve insertion order and never duplicate renamed stocks', () => {
  const index = new StockIndex();
  const old = { symbol: 'AA', name: 'Old' };
  index.update(old);
  index.update({ symbol: 'AB', name: 'New' });
  index.update(old, old);
  index.update({ ...old, name: 'New' }, old);
  assert.deepEqual(index.page('new').symbols, ['AA', 'AB']);
  assert.deepEqual(index.page('old').symbols, []);
});
