import assert from 'node:assert/strict';
import test from 'node:test';
import { resist, settlePage } from './swipe';

test('a short drag returns and a longer one changes page', () => {
  assert.equal(settlePage(0, 0.2, 0), 0);
  assert.equal(settlePage(0, 0.4, 0), 1);
  assert.equal(settlePage(1, 0.8, 0), 1);
  assert.equal(settlePage(1, 0.6, 0), 0);
});

test('a flick wins over distance, including back to the start', () => {
  assert.equal(settlePage(0, 0.05, -900), 1);
  assert.equal(settlePage(1, 0.95, 900), 0);
  assert.equal(settlePage(0, 0.6, 900), 0);
});

test('pages follow the finger and resist past either end', () => {
  assert.equal(resist(0.5), 0.5);
  assert.ok(resist(-0.5) > -0.2);
  assert.ok(resist(1.5) < 1.2);
});
