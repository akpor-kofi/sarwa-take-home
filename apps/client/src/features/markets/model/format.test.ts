import { test } from 'node:test';
import assert from 'node:assert/strict';
import { money } from '@/shared/format/money';
import { percent } from './format';

test('money keeps the last cent and percent suppresses negative zero', () => {
  assert.equal(money(100001), '$1,000.01');
  assert.equal(percent(12216, 12343), '−1.03%');
  assert.equal(percent(299999, 300000), '0.00%');
  assert.equal(percent(500, 0), '—');
});
