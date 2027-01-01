/**
 * Wrapper mínimo de IndexedDB (sem dependência externa) para catálogo e EPG.
 * Preferências pequenas continuam em localStorage (ver storage.ts).
 */
export type CacheStore = 'catalog' | 'epg';

export interface CacheEntry<T> {
  value: T;
  expires: number;
  updatedAt: number;
}

const DB_NAME = 'leveiptv-cache';
const DB_VERSION = 1;
const STORES: CacheStore[] = ['catalog', 'epg'];

let dbPromise: Promise<IDBDatabase | null> | null = null;

export function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

export function openCacheDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const store of STORES) {
        if (!db.objectStoreNames.contains(store)) db.createObjectStore(store);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });

  return dbPromise;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Falha no IndexedDB'));
  });
}

export async function idbGet<T>(store: CacheStore, key: string): Promise<CacheEntry<T> | null> {
  const db = await openCacheDb();
  if (!db) return null;
  try {
    const tx = db.transaction(store, 'readonly');
    const value = await requestToPromise<CacheEntry<T> | undefined>(tx.objectStore(store).get(key));
    return value ?? null;
  } catch {
    return null;
  }
}

/** Retorna false quando a cota estourou (o chamador decide o que descartar). */
export async function idbPut<T>(store: CacheStore, key: string, entry: CacheEntry<T>): Promise<boolean> {
  const db = await openCacheDb();
  if (!db) return false;
  try {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(entry, key);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Falha ao gravar'));
      tx.onabort = () => reject(tx.error ?? new Error('Gravação abortada'));
    });
    return true;
  } catch {
    return false;
  }
}

export async function idbDelete(store: CacheStore, key: string): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  try {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
  } catch {
    /* ignore */
  }
}

export async function idbClearByAge(store: CacheStore, maxAgeMs: number): Promise<number> {
  const db = await openCacheDb();
  if (!db) return 0;
  const cutoff = Date.now() - maxAgeMs;
  let removed = 0;

  try {
    // Lê tudo na mesma transação (sem await entre requisições, senão ela fecha).
    const readTx = db.transaction(store, 'readonly');
    const readStore = readTx.objectStore(store);
    const [keys, entries] = await Promise.all([
      requestToPromise<IDBValidKey[]>(readStore.getAllKeys()),
      requestToPromise<Array<CacheEntry<unknown> | undefined>>(readStore.getAll())
    ]);

    const expired: IDBValidKey[] = [];
    keys.forEach((key, index) => {
      const entry = entries[index];
      if (!entry || entry.updatedAt < cutoff) expired.push(key);
    });
    if (expired.length === 0) return 0;

    const writeTx = db.transaction(store, 'readwrite');
    const writeStore = writeTx.objectStore(store);
    for (const key of expired) writeStore.delete(key);
    await new Promise<void>((resolve) => {
      writeTx.oncomplete = () => resolve();
      writeTx.onerror = () => resolve();
      writeTx.onabort = () => resolve();
    });
    removed = expired.length;
  } catch {
    /* cota/instabilidade: ignora */
  }
  return removed;
}

export async function idbClearAll(): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  for (const store of STORES) {
    try {
      db.transaction(store, 'readwrite').objectStore(store).clear();
    } catch {
      /* ignore */
    }
  }
}
