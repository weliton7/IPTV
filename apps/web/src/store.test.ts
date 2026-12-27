import { beforeEach, describe, expect, it, vi } from 'vitest';

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
    key: (index: number) => Array.from(data.keys())[index] ?? null,
    get length() {
      return data.size;
    },
    clear: () => data.clear()
  };
}

describe('store: perfis, favoritos/histórico e PIN parental', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('localStorage', memoryStorage());
  });

  it('mantém favoritos e histórico separados por perfil', async () => {
    const store = await import('./store');
    store.profiles.value = [
      { id: 'p1', name: 'Perfil A', kind: 'm3u', url: 'http://a.test/lista.m3u', createdAt: 1 },
      { id: 'p2', name: 'Perfil B', kind: 'm3u', url: 'http://b.test/lista.m3u', createdAt: 2 }
    ];
    store.activeProfileId.value = 'p1';
    store.toggleFavorite('movie', 'filme-1');
    store.saveProgress({ kind: 'movie', refId: 'filme-1', title: 'Filme', position: 120, duration: 600 });
    expect(store.isFavorite('movie', 'filme-1')).toBe(true);
    expect(store.continueWatching.value).toHaveLength(1);

    store.activeProfileId.value = 'p2';
    expect(store.isFavorite('movie', 'filme-1')).toBe(false);
    expect(store.continueWatching.value).toHaveLength(0);
    expect(store.historyEntry('movie', 'filme-1')).toBeNull();

    store.activeProfileId.value = 'p1';
    expect(store.historyEntry('movie', 'filme-1')?.position).toBe(120);
  });

  it('remove favoritos e histórico do perfil removido', async () => {
    const store = await import('./store');
    store.profiles.value = [
      { id: 'p1', name: 'Perfil A', kind: 'm3u', url: 'http://a.test/lista.m3u', createdAt: 1 },
      { id: 'p2', name: 'Perfil B', kind: 'm3u', url: 'http://b.test/lista.m3u', createdAt: 2 }
    ];
    store.activeProfileId.value = 'p1';
    store.toggleFavorite('channel', 'canal-1');
    store.saveProgress({ kind: 'channel', refId: 'canal-1', title: 'Canal', position: 0, duration: 0 });
    store.activeProfileId.value = 'p2';
    store.toggleFavorite('channel', 'canal-2');
    store.saveProgress({ kind: 'channel', refId: 'canal-2', title: 'Canal 2', position: 0, duration: 0 });

    await store.removeProfile('p1');
    expect(store.favorites.value.some((key) => key.startsWith('p1|'))).toBe(false);
    expect(store.history.value.some((entry) => entry.profileId === 'p1')).toBe(false);
    expect(store.favorites.value.some((key) => key.startsWith('p2|'))).toBe(true);
    expect(store.history.value.some((entry) => entry.profileId === 'p2')).toBe(true);
  });

  it('bloqueia o conteúdo quando o controle parental está ativo sem hash de PIN', async () => {
    const store = await import('./store');
    store.updatePrefs({ parentalEnabled: true });
    store.pinHash.value = null;
    store.parentalUnlocked.value = false;
    expect(store.requiresPin()).toBe(true);
    expect(await store.checkParentalPin('1234')).toBe(false);
  });

  it('exige PIN correto por classificação depois de definir o PIN', async () => {
    const store = await import('./store');
    store.updatePrefs({ parentalEnabled: true, parentalMaxRating: 14 });
    await store.setParentalPin('1234');
    store.lockParental();
    expect(store.requiresPin('18')).toBe(true);
    expect(store.requiresPin('12')).toBe(false);
    expect(await store.checkParentalPin('0000')).toBe(false);
    expect(store.requiresPin('18')).toBe(true);
    expect(await store.checkParentalPin('1234')).toBe(true);
    expect(store.requiresPin('18')).toBe(false);
  });
});
