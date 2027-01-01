import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { idbClearAll, idbClearByAge, idbDelete, idbGet, idbPut } from './idb';
import { clearProfileCache, migrateLegacyCache, readCached, writeCached } from './catalogStore';

describe('cache IndexedDB', () => {
  beforeEach(async () => {
    await idbClearAll();
  });

  afterEach(() => {
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });

  it('grava e lê o catálogo por perfil', async () => {
    await writeCached('catalog', 'perfil-1', { channels: 2966 }, 60_000);
    await expect(readCached<{ channels: number }>('catalog', 'perfil-1')).resolves.toEqual({ channels: 2966 });
    await expect(readCached('catalog', 'perfil-2')).resolves.toBeNull();
  });

  it('descarta entradas expiradas', async () => {
    await writeCached('epg', 'perfil-1', { programmes: [] }, -1000);
    await expect(readCached('epg', 'perfil-1')).resolves.toBeNull();
    await expect(idbGet('epg', 'v3:perfil-1')).resolves.toBeNull();
  });

  it('limpa por idade', async () => {
    await idbPut('epg', 'velho', { value: 1, expires: Date.now() + 1000, updatedAt: Date.now() - 86_400_000 });
    await idbPut('epg', 'novo', { value: 2, expires: Date.now() + 1000, updatedAt: Date.now() });
    await expect(idbClearByAge('epg', 3_600_000)).resolves.toBe(1);
    await expect(idbGet('epg', 'novo')).resolves.not.toBeNull();
  });

  it('apaga o cache do perfil', async () => {
    await writeCached('catalog', 'perfil-1', { ok: true }, 60_000);
    await clearProfileCache('perfil-1');
    await expect(idbGet('catalog', 'perfil-1')).resolves.toBeNull();
  });

  it('migra e remove as chaves grandes do localStorage', async () => {
    const store = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = {
      get length() {
        return store.size;
      },
      key: (index: number) => Array.from(store.keys())[index] ?? null,
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear()
    };
    const legacyKey = 'leveiptv.cache:catalog:perfil-antigo';
    store.set(legacyKey, JSON.stringify({ value: { channels: 3 }, expires: Date.now() + 60_000 }));

    await migrateLegacyCache();

    expect(store.has(legacyKey)).toBe(false);
    await expect(readCached<{ channels: number }>('catalog', 'perfil-antigo')).resolves.toEqual({ channels: 3 });
  });

  it('remove chave individual', async () => {
    await idbPut('catalog', 'x', { value: 1, expires: Date.now() + 1000, updatedAt: Date.now() });
    await idbDelete('catalog', 'x');
    await expect(idbGet('catalog', 'x')).resolves.toBeNull();
  });
});
