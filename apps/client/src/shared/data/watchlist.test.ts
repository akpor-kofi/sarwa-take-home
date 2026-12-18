/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import type { Entry } from './api';
import type { Stock, WatchItem } from './types';
import { Watchlist } from './watchlist';

const apple: Stock = {
  symbol: 'AAPL',
  name: 'Apple',
  priceMinor: 22000,
  previousCloseMinor: 22001,
  openMinor: 21980,
  lowMinor: 21800,
  highMinor: 22010,
  sparkline: [21980, 22000],
  quotedAt: '2026-12-18T14:00:00Z',
  sequence: 1,
};
class HttpError extends Error {
  constructor(readonly status: number) {
    super();
  }
}
function fixture(save: (token: string, item: Entry) => Promise<Entry>) {
  let items: WatchItem[] = [];
  const errors: string[] = [];
  const values = new Map<string, string>();
  const disk = {
    async read(key: string) {
      return values.get(key) ?? null;
    },
    async write(key: string, value: string) {
      values.set(key, value);
    },
  };
  const remote = {
    HttpError,
    save,
    async register() {
      return { token: 'id' };
    },
    async watchlist(): Promise<{ items: Entry[] }> {
      return { items: [] };
    },
  };
  return {
    disk,
    remote,
    errors,
    members: () => items,
    create: () =>
      new Watchlist(
        remote,
        disk,
        (list) => {
          items = list;
        },
        (msg) => errors.push(msg),
      ),
  };
}

test('an offline save survives restart with the observed price and time', async () => {
  let offline = true;
  const sent: Entry[] = [];
  const f = fixture(async (_, entry) => {
    if (offline) throw new Error('offline');
    sent.push(entry);
    return entry;
  });
  const a = f.create();
  await a.toggle(apple);
  await setImmediate();
  a.pause();
  const b = f.create();
  await b.restore();
  assert.equal(f.members()[0].symbol, 'AAPL');
  offline = false;
  b.resume();
  await setImmediate();
  assert.equal(sent[0].referencePriceMinor, 22000);
  assert.equal(sent[0].addedAt, apple.quotedAt);
  assert.equal(sent.length, 1);
  b.pause();
});

test('an offline save reversed after restart uploads only the removal', async () => {
  let offline = true;
  const sent: Entry[] = [];
  const f = fixture(async (_, entry) => {
    if (offline) throw new Error('offline');
    sent.push(entry);
    return entry;
  });
  const first = f.create();
  await first.toggle(apple);
  await setImmediate();
  first.pause();

  const restored = f.create();
  await restored.restore();
  assert.equal(f.members()[0].symbol, apple.symbol);
  await restored.toggle(apple);
  await setImmediate();
  assert.deepEqual(f.members(), []);

  offline = false;
  restored.resume();
  await setImmediate();
  restored.pause();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].active, false);
  assert.equal(sent[0].revision, 2);
  assert.deepEqual(f.members(), []);
});

test('delayed acknowledgement keeps newer intent and compacts unsent changes', async () => {
  let finish!: () => void;
  const gate = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const sent: number[] = [];
  const f = fixture(async (_, item) => {
    sent.push(item.revision);
    await gate;
    return item;
  });
  const a = f.create();
  await a.toggle(apple);
  await setImmediate();
  await a.toggle(apple);
  await a.toggle({ ...apple, priceMinor: 22100 });
  finish();
  await setImmediate();
  assert.deepEqual(sent, [1, 3]);
  assert.equal(f.members()[0].referencePriceMinor, 22100);
  a.pause();
});

test('permanent rejection rolls back only its own symbol', async () => {
  const f = fixture(async (_, item) => {
    if (item.symbol === 'AAPL') throw new HttpError(422);
    return item;
  });
  const a = f.create();
  await a.toggle(apple);
  await a.toggle({ ...apple, symbol: 'TSLA' });
  await setImmediate();
  assert.deepEqual(
    f.members().map((item) => item.symbol),
    ['TSLA'],
  );
  assert.equal(f.errors.length, 1);
  a.pause();
});

test('storage failure publishes no unsaved favourite', async () => {
  const f = fixture(async (_, item) => item);
  f.disk.write = async () => {
    throw Error('disk full');
  };
  await f.create().toggle(apple);
  assert.deepEqual(f.members(), []);
  assert.equal(f.errors.length, 1);
});

test('a reset demo server receives existing favourites with a fresh installation', async () => {
  const sent: string[] = [];
  const f = fixture(async (token, item) => {
    sent.push(token);
    return item;
  });
  const first = f.create();
  await first.toggle(apple);
  await setImmediate();
  first.pause();
  const next = f.create();
  await next.restore();
  f.remote.watchlist = async () => {
    throw new HttpError(401);
  };
  next.resume();
  await setImmediate();
  f.remote.register = async () => ({ token: 'replacement' });
  f.remote.watchlist = async () => ({ items: [] });
  next.resume();
  await setImmediate();
  next.pause();
  assert.deepEqual(sent, ['id', 'replacement']);
  assert.equal(f.members()[0].symbol, apple.symbol);
});

test('a tap during restore follows the saved membership', async () => {
  const f = fixture(async (_, entry) => entry);
  const first = f.create();
  await first.toggle(apple);
  await setImmediate();
  first.pause();
  const second = f.create();
  await Promise.all([second.restore(), second.toggle(apple)]);
  await setImmediate();
  assert.equal(f.members().length, 0);
  second.pause();
});
test('a restored credential rebases a pending save above an older server removal', async () => {
  const sent: Entry[] = [];
  const f = fixture(async (_, entry) => {
    sent.push(entry);
    return entry;
  });
  f.remote.watchlist = async () => ({
    items: [
      {
        symbol: 'AAPL',
        revision: 9,
        active: false,
        addedAt: apple.quotedAt,
        referencePriceMinor: 0,
      },
    ],
  });
  const ledger = f.create();
  await ledger.toggle(apple);
  await setImmediate();
  assert.equal(sent[0].revision, 10);
  assert.equal(f.members()[0].symbol, 'AAPL');
  ledger.pause();
});
