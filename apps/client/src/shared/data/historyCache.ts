import type { History } from './types';

type Disk = {
  read(key: string): Promise<string | null>;
  write(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
};
type Entry = { key: string; bytes: number };

const budget = 10 * 1024 * 1024;
// Keep at most one page of pending charts if storage falls behind.
const pendingLimit = 25;

export function createHistoryCache(disk: Disk) {
  const pending = new Map<string, History>();
  let writing = false;

  async function save(key: string, history: History) {
    // Chart JSON contains only ASCII timestamps, symbols, field names and numbers.
    const value = JSON.stringify(history);
    if (value.length > budget) return;
    const entries: Entry[] = JSON.parse((await disk.read('history-index')) ?? '[]');
    const next = entries.filter((entry) => entry.key !== key);
    let total = next.reduce((size, entry) => size + entry.bytes, value.length);
    while (total > budget) {
      const oldest = next.shift();
      if (!oldest) break;
      await disk.remove(oldest.key);
      total -= oldest.bytes;
    }
    next.push({ key, bytes: value.length });
    await disk.write('history-index', JSON.stringify(next));
    await disk.write(key, value);
  }

  return async function cache(key: string, history: History) {
    pending.delete(key);
    if (pending.size >= pendingLimit) pending.delete(pending.keys().next().value!);
    pending.set(key, history);
    if (writing) return;
    writing = true;
    for (const [name, data] of pending) {
      pending.delete(name);
      try {
        await save(name, data);
      } catch {
        // A failed cache write should not block later charts.
      }
    }
    writing = false;
  };
}
