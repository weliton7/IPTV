import { idbClearByAge, idbDelete, idbGet, idbPut, hasIndexedDb, type CacheStore } from './idb';

const LEGACY_PREFIX = 'leveiptv.cache:';
const MIGRATION_FLAG = 'leveiptv.idb-migrated';
// v3: lista M3U com teto de 15 mil entradas e .mp4/.mkv como filmes; descarta o
// catálogo gigante que a v1.0.2 gravava (51 mil itens, 13,5 MB) e trava a TV.
const KEY_VERSION = 'v3:';
const memory = new Map<string, { value: unknown; expires: number }>();
let quotaWarned = false;

function cacheKey(profileId: string): string {
  return `${KEY_VERSION}${profileId}`;
}

function memoryKey(store: CacheStore, profileId: string): string {
  return `${store}:${profileId}`;
}

function warnQuota(): void {
  if (quotaWarned) return;
  quotaWarned = true;
  console.warn('[LeveIPTV] Armazenamento cheio: catálogo/EPG seguem apenas em memória nesta sessão.');
}

export async function readCached<T>(store: CacheStore, profileId: string): Promise<T | null> {
  const cached = memory.get(memoryKey(store, profileId));
  if (cached && cached.expires > Date.now()) return cached.value as T;

  const entry = await idbGet<T>(store, cacheKey(profileId));
  if (!entry) return null;
  if (entry.expires <= Date.now()) {
    await idbDelete(store, cacheKey(profileId));
    return null;
  }
  memory.set(memoryKey(store, profileId), { value: entry.value, expires: entry.expires });
  return entry.value;
}

async function evictOldest(store: CacheStore): Promise<void> {
  // Descarta primeiro o EPG (mais barato de refazer) e só depois o catálogo.
  if (store !== 'epg') await idbClearByAge('epg', 0);
  if (store !== 'catalog') await idbClearByAge('catalog', 0);
}

export async function writeCached<T>(store: CacheStore, profileId: string, value: T, ttlMs: number): Promise<void> {
  const expires = Date.now() + ttlMs;
  memory.set(memoryKey(store, profileId), { value, expires });
  if (!hasIndexedDb()) return;

  const entry = { value, expires, updatedAt: Date.now() };
  let stored = await idbPut(store, cacheKey(profileId), entry);
  if (!stored) {
    await evictOldest(store);
    stored = await idbPut(store, cacheKey(profileId), entry);
  }
  if (!stored) {
    // Nunca engolir: avisa uma vez e mantém o valor em memória.
    warnQuota();
  }
}

export async function clearProfileCache(profileId: string): Promise<void> {
  memory.delete(memoryKey('catalog', profileId));
  memory.delete(memoryKey('epg', profileId));
  await idbDelete('catalog', cacheKey(profileId));
  await idbDelete('epg', cacheKey(profileId));
}

/**
 * Move o cache antigo de localStorage (TtlCache) para IndexedDB uma única vez e
 * apaga as chaves grandes, que estouravam a cota de 5 MB.
 */
export async function migrateLegacyCache(): Promise<void> {
  if (typeof localStorage === 'undefined') return;
  if (localStorage.getItem(MIGRATION_FLAG) === '1') return;

  const legacyKeys: string[] = [];
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (key && key.startsWith(LEGACY_PREFIX)) legacyKeys.push(key);
  }

  for (const key of legacyKeys) {
    const raw = localStorage.getItem(key);
    localStorage.removeItem(key);
    if (!raw) continue;
    const name = key.slice(LEGACY_PREFIX.length);
    const separator = name.indexOf(':');
    if (separator < 0) continue;
    const store = name.slice(0, separator);
    const profileId = name.slice(separator + 1);
    if (store !== 'catalog' && store !== 'epg') continue;
    try {
      const parsed = JSON.parse(raw) as { value: unknown; expires: number };
      if (typeof parsed?.expires !== 'number') continue;
      await idbPut(store, cacheKey(profileId), { value: parsed.value, expires: parsed.expires, updatedAt: Date.now() });
    } catch {
      /* entrada corrompida: já foi removida */
    }
  }

  localStorage.setItem(MIGRATION_FLAG, '1');
}
