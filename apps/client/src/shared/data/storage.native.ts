import { storageSuffix } from './backend';
import * as SecureStore from 'expo-secure-store';
import { openDatabaseAsync } from 'expo-sqlite';

let database: ReturnType<typeof openDatabaseAsync> | undefined;
function open() {
  return (database ??= openDatabaseAsync('markets' + storageSuffix + '.db').then(async (db) => {
    await db.execAsync(
      'PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, value TEXT NOT NULL);',
    );
    return db;
  }));
}

export async function read(key: string) {
  if (key === 'token') return SecureStore.getItemAsync('installation' + storageSuffix);
  const row = await (
    await open()
  ).getFirstAsync<{ value: string }>('SELECT value FROM cache WHERE key = ?', key);
  return row?.value ?? null;
}

export async function write(key: string, value: string) {
  if (key === 'token') return SecureStore.setItemAsync('installation' + storageSuffix, value);
  await (
    await open()
  ).runAsync('INSERT OR REPLACE INTO cache(key, value) VALUES (?, ?)', key, value);
}

export async function remove(key: string) {
  await (await open()).runAsync('DELETE FROM cache WHERE key = ?', key);
}
