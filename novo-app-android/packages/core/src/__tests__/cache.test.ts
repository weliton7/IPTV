import { describe, expect, it } from 'vitest';
import { TtlCache, type StorageLike } from '../cache/ttlCache';

function memoryStorage(): StorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key)
  };
}

describe('TtlCache', () => {
  it('guarda e recupera valores', () => {
    const time = 1000;
    const cache = new TtlCache({ namespace: 'test', storage: memoryStorage(), now: () => time });
    cache.set('lista', { itens: [1, 2, 3] });
    expect(cache.get<{ itens: number[] }>('lista')?.itens).toEqual([1, 2, 3]);
  });

  it('expira pelo TTL e persiste entre instâncias', () => {
    let time = 0;
    const storage = memoryStorage();
    const first = new TtlCache({ namespace: 'tv', ttlMs: 1000, storage, now: () => time });
    first.set('catalogo', ['a']);
    expect(first.get<string[]>('catalogo')).toEqual(['a']);

    const second = new TtlCache({ namespace: 'tv', ttlMs: 1000, storage, now: () => time });
    expect(second.get<string[]>('catalogo')).toEqual(['a']);

    time = 1500;
    expect(second.get<string[]>('catalogo')).toBeNull();
  });

  it('não grava entradas acima do limite em disco, mas mantém em memória', () => {
    const storage = memoryStorage();
    const cache = new TtlCache({ namespace: 'big', storage, maxBytes: 50 });
    cache.set('grande', 'x'.repeat(200));
    expect(storage.map.size).toBe(0);
    expect(cache.get<string>('grande')).toHaveLength(200);
  });

  it('descarta entradas corrompidas', () => {
    const storage = memoryStorage();
    storage.setItem('bad:key', '{oops');
    const cache = new TtlCache({ namespace: 'bad', storage });
    expect(cache.get('key')).toBeNull();
    expect(storage.map.has('bad:key')).toBe(false);
  });

  it('remove valores ao chamar clear', () => {
    const storage = memoryStorage();
    const cache = new TtlCache({ namespace: 'c', storage });
    cache.set('x', 1);
    cache.clear();
    expect(cache.get('x')).toBeNull();
    expect(storage.map.size).toBe(0);
  });
});
