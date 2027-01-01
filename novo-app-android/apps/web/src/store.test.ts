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

  it('descarta o catálogo em cache quando o painel troca o servidor da TV ativada', async () => {
    vi.doMock('./config/activation', () => ({
      activationConfig: () => ({ url: 'https://projeto.supabase.co', anonKey: 'chave-anon' }),
      activationConfigured: () => true
    }));
    const clearCatalogCache = vi.fn();
    const loadCatalog = vi.fn(async (_profile: unknown, _options?: { force?: boolean }) => ({
      channels: [],
      movies: [],
      series: [],
      groups: { live: [], movies: [], series: [] },
      loadedAt: 1
    }));
    vi.doMock('./data/repository', async (importOriginal) => {
      const actual = await importOriginal<typeof import('./data/repository')>();
      return { ...actual, clearCatalogCache, loadCatalog, loadEpgData: vi.fn(async () => null) };
    });
    const rpc = (servidor: string) => ({
      ok: true,
      status: 200,
      json: async () => [{ usuario_iptv: 'u1', senha_iptv: 's1', servidor_url: servidor }]
    });
    const fetchMock = vi.fn(async () => rpc('http://dns1.top'));
    vi.stubGlobal('fetch', fetchMock);

    const store = await import('./store');
    await store.ensureActivation();
    expect(store.activeProfile.value?.server).toBe('http://dns1.top');
    expect(clearCatalogCache).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(rpc('http://dns2.top'));
    await store.ensureActivation(true);
    expect(store.activeProfile.value?.server).toBe('http://dns2.top');
    expect(clearCatalogCache).toHaveBeenCalledWith('ativado');
    // A segunda chamada é a recarga forçada (force) logo depois da troca.
    expect(loadCatalog.mock.calls.at(-1)?.[1]).toEqual({ force: true });

    fetchMock.mockResolvedValueOnce(rpc('http://dns2.top'));
    await store.ensureActivation(true);
    expect(loadCatalog.mock.calls.at(-1)?.[1]).toEqual({ force: false });

    vi.doUnmock('./data/repository');
    vi.doUnmock('./config/activation');
    vi.unstubAllGlobals();
  });

  it('cria o perfil M3U quando o painel liga a TV a uma lista e troca quando a lista muda', async () => {
    vi.doMock('./config/activation', () => ({
      activationConfig: () => ({ url: 'https://projeto.supabase.co', anonKey: 'chave-anon' }),
      activationConfigured: () => true
    }));
    const clearCatalogCache = vi.fn();
    const loadCatalog = vi.fn(async (_profile: unknown, _options?: { force?: boolean }) => ({
      channels: [],
      movies: [],
      series: [],
      groups: { live: [], movies: [], series: [] },
      loadedAt: 1
    }));
    vi.doMock('./data/repository', async (importOriginal) => {
      const actual = await importOriginal<typeof import('./data/repository')>();
      return { ...actual, clearCatalogCache, loadCatalog, loadEpgData: vi.fn(async () => null) };
    });
    type RpcMock = { ok: boolean; status: number; json: () => Promise<unknown[]> };
    const rpcM3u = (url: string, epg?: string): RpcMock => ({
      ok: true,
      status: 200,
      json: async () => [
        { tipo: 'm3u', usuario_iptv: null, senha_iptv: null, servidor_url: null, lista_m3u: url, epg_url: epg ?? null }
      ]
    });
    const rpcXtream: RpcMock = {
      ok: true,
      status: 200,
      json: async () => [
        { tipo: 'xtream', usuario_iptv: 'u1', senha_iptv: 's1', servidor_url: 'http://dns1.top', lista_m3u: null, epg_url: null }
      ]
    };
    const fetchMock = vi.fn(async () => rpcM3u('http://lista1.test/get.php?username=u&password=s&type=m3u_plus'));
    vi.stubGlobal('fetch', fetchMock);

    const store = await import('./store');
    await store.ensureActivation();
    expect(store.activeProfile.value?.kind).toBe('m3u');
    expect(store.activeProfile.value?.url).toBe('http://lista1.test/get.php?username=u&password=s&type=m3u_plus');
    expect(store.activeProfile.value?.server).toBeUndefined();
    expect(clearCatalogCache).not.toHaveBeenCalled();

    // Painel troca a TV para outra lista: descarta o catálogo e busca de novo.
    fetchMock.mockResolvedValueOnce(rpcM3u('http://lista2.test/lista.m3u', 'http://lista2.test/epg.xml'));
    await store.ensureActivation(true);
    expect(store.activeProfile.value?.url).toBe('http://lista2.test/lista.m3u');
    expect(store.activeProfile.value?.epgUrl).toBe('http://lista2.test/epg.xml');
    expect(clearCatalogCache).toHaveBeenCalledWith('ativado');
    expect(loadCatalog.mock.calls.at(-1)?.[1]).toEqual({ force: true });

    // Painel troca a TV de lista M3U para conta Xtream: o perfil muda de tipo.
    fetchMock.mockResolvedValueOnce(rpcXtream);
    await store.ensureActivation(true);
    expect(store.activeProfile.value?.kind).toBe('xtream');
    expect(store.activeProfile.value?.server).toBe('http://dns1.top');
    expect(store.activeProfile.value?.url).toBeUndefined();
    expect(clearCatalogCache).toHaveBeenCalledTimes(2);

    vi.doUnmock('./data/repository');
    vi.doUnmock('./config/activation');
    vi.unstubAllGlobals();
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
