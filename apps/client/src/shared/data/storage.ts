import { storageSuffix } from './backend';
// Web storage. Metro selects storage.native.ts on iOS and Android.
let database: Promise<IDBDatabase> | undefined;

function open() {
  return (database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('markets' + storageSuffix, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('cache');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }));
}

async function transaction<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction('cache', mode);
    const request = run(tx.objectStore('cache'));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}

export async function read(key: string): Promise<string | null> {
  const result: unknown = await transaction('readonly', (store) => store.get(key));
  return typeof result === 'string' ? result : null;
}

export async function write(key: string, value: string) {
  await transaction('readwrite', (store) => store.put(value, key));
}

export async function remove(key: string) {
  await transaction('readwrite', (store) => store.delete(key));
}
