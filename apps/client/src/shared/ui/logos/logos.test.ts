import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import marks from '../marks.json';
import { logoSource } from './index';

test('each catalog symbol has exactly one bundled logo', () => {
  const catalog = readFileSync(
    new URL('../../../../../api/internal/market/catalog.csv', import.meta.url),
    'utf8',
  );
  for (const row of catalog.trim().split('\n')) {
    const [symbol] = row.split(',');
    const png = logoSource(symbol);
    assert.notEqual(Object.hasOwn(marks, symbol), Boolean(png), symbol);
    if (png) {
      const file = readFileSync(new URL(`./${symbol}.png`, import.meta.url));
      assert.equal(file.readUInt32BE(0), 0x89504e47, symbol);
    }
  }
});

test('generated symbols and object keys use the initials fallback', () => {
  assert.equal(logoSource('SIM9999'), undefined);
  assert.equal(logoSource('constructor'), undefined);
});
