import type * as api from './api';
import type * as storage from './storage';
import type { Stock, WatchItem } from './types';

type Row = { confirmed?: api.Entry; pending?: api.Entry; stock?: Stock };
type Ledger = Record<string, Row>;

export function members(rows: Ledger): WatchItem[] {
  return Object.values(rows)
    .map((row) => row.pending ?? row.confirmed)
    .filter((item): item is api.Entry => !!item?.active)
    .sort((a, b) => Date.parse(b.addedAt) - Date.parse(a.addedAt));
}

export function nextEntry(row: Row | undefined, stock: Stock): api.Entry {
  const last = row?.pending ?? row?.confirmed;
  return {
    symbol: stock.symbol,
    active: !last?.active,
    revision: (last?.revision ?? 0) + 1,
    referencePriceMinor: last?.active ? last.referencePriceMinor : stock.priceMinor,
    addedAt: last?.active ? last.addedAt : stock.quotedAt,
  };
}

// Keep an unsent change on top of what the server already has.
function rebase(pending: api.Entry | undefined, confirmed: api.Entry) {
  if (!pending || pending.revision > confirmed.revision) return pending;
  if (pending.active === confirmed.active) return undefined;
  return { ...pending, revision: confirmed.revision + 1 };
}

// One durable value contains both the optimistic membership and the pending
// operation. Queue only local commits so a slow server never delays another tap.
export class Watchlist {
  private rows: Ledger = {};
  private commits = Promise.resolve();
  private token?: string;
  private synced = false;
  private expired = false;
  private running = false;
  private retry?: ReturnType<typeof setTimeout>;
  private delay = 1000;
  private active = false;

  constructor(
    private remote: Pick<typeof api, 'register' | 'save' | 'watchlist' | 'HttpError'>,
    private disk: Pick<typeof storage, 'read' | 'write'>,
    private publish: (items: WatchItem[], stocks: Stock[]) => void,
    private warn: (message: string) => void,
  ) {}

  private render() {
    this.publish(
      members(this.rows),
      Object.values(this.rows).flatMap((r) => (r.stock ? [r.stock] : [])),
    );
  }

  restore() {
    const operation = this.commits.then(async () => {
      this.rows = JSON.parse((await this.disk.read('ledger')) ?? '{}');
      this.render();
    });
    this.commits = operation.catch(() => {});
    return operation;
  }

  private commit(change: (draft: Ledger) => void) {
    const operation = this.commits.then(async () => {
      const draft = { ...this.rows };
      change(draft);
      await this.disk.write('ledger', JSON.stringify(draft));
      this.rows = draft;
      this.render();
    });
    this.commits = operation.catch(() => {});
    return operation;
  }

  setSaved(stock: Stock, saved: boolean) {
    return this.commit((rows) => {
      const previous = rows[stock.symbol];
      // A second tap or a late restore must never reverse the requested action.
      const current = previous?.pending ?? previous?.confirmed;
      if (!!current?.active === saved) return;
      rows[stock.symbol] = {
        confirmed: previous?.confirmed,
        pending: nextEntry(previous, stock),
        stock,
      };
    }).then(this.resume, () => this.warn('Could not save this change on your device.'));
  }

  pause() {
    clearTimeout(this.retry);
    this.active = false;
  }

  resume = () => {
    this.active = true;
    clearTimeout(this.retry);
    if (!this.running) void this.drain();
  };

  private async connect() {
    // The in-memory demo server loses its anonymous installations on restart.
    // Persist the replacement outbox before switching to a new credential.
    if (this.expired) {
      await this.commit((rows) => {
        for (const [key, row] of Object.entries(rows)) {
          const intent = row.pending ?? row.confirmed;
          if (intent?.active) rows[key] = { stock: row.stock, pending: intent };
          else delete rows[key];
        }
      });
      this.token = undefined;
    } else {
      this.token ??= (await this.disk.read('token')) ?? undefined;
    }
    if (!this.token) {
      const { token } = await this.remote.register();
      await this.disk.write('token', token);
      this.token = token;
      this.expired = false;
    }
    if (this.synced) return this.token;

    const { items } = await this.remote.watchlist(this.token);
    if (items.length)
      await this.commit((rows) => {
        for (const confirmed of items) {
          const row = rows[confirmed.symbol];
          if ((row?.confirmed?.revision ?? 0) >= confirmed.revision) continue;
          rows[confirmed.symbol] = {
            ...row,
            confirmed,
            pending: rebase(row?.pending, confirmed),
          };
        }
      });
    this.synced = true;
    return this.token;
  }

  private async drain() {
    this.running = true;
    try {
      const token = await this.connect();
      while (this.active) {
        const pending = Object.values(this.rows).find((row) => row.pending)?.pending;
        if (!pending) break;
        await this.upload(token, pending);
      }
      this.delay = 1000;
    } catch (error) {
      if (error instanceof this.remote.HttpError && error.status === 401) {
        this.expired = true;
        this.synced = false;
      }
      if (this.active) {
        this.retry = setTimeout(this.resume, this.delay + Math.random() * 500);
        this.delay = Math.min(30000, this.delay * 2);
      }
    } finally {
      this.running = false;
    }
  }

  private async upload(token: string, sent: api.Entry) {
    let result: api.Entry | undefined;
    try {
      result = await this.remote.save(token, sent);
    } catch (error) {
      if (!(error instanceof this.remote.HttpError && [400, 404, 422].includes(error.status)))
        throw error;
    }
    await this.commit((rows) => {
      const row = rows[sent.symbol];
      if (!row) return;
      const newer = (row.pending?.revision ?? 0) > sent.revision;
      const confirmed = result ?? row.confirmed;
      rows[sent.symbol] = {
        confirmed,
        pending: newer ? row.pending : undefined,
        stock: newer || confirmed?.active ? row.stock : undefined,
      };
      if (!result && !newer) this.warn(`Couldn't update ${sent.symbol} on your watchlist.`);
    });
  }
}
