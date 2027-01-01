import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Profile } from '@leveiptv/core';
import { PRIMARY_SERVER, PROVIDER_SERVERS } from '../config/servers';
import {
  catalogFromXtream,
  clearServerResolutionCache,
  fetchListText,
  fetchM3uEntries,
  firstSuccessWithHeadStart,
  loadCatalog,
  MAX_M3U_ENTRIES,
  resolutionKey,
  resolveXtream,
  validateProfile,
  withCacheBuster
} from './repository';
import { accountFor, accountStatus } from './session';

const loginResponse = (expiresAt?: number) =>
  new Response(
    JSON.stringify({
      user_info: {
        auth: 1,
        status: 'Active',
        is_trial: '1',
        exp_date: expiresAt ? String(Math.floor(expiresAt / 1000)) : undefined
      }
    }),
    { status: 200, headers: { 'content-type': 'application/json' } }
  );

describe('firstSuccessWithHeadStart', () => {
  beforeEach(() => clearServerResolutionCache());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    clearServerResolutionCache();
  });

  it('resolveXtream consulta só a porta padrão quando ela responde', async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL) =>
        new Response(JSON.stringify({ user_info: { auth: 1, status: 'Active' } }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await resolveXtream({
      id: 'perfil-teste',
      name: 'Teste',
      kind: 'xtream',
      server: 'http://servidor-unico.test',
      username: 'usuario',
      password: 'senha',
      createdAt: 0
    });

    expect(result.base).toBe('http://servidor-unico.test');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/player_api.php');
    expect(String(fetchMock.mock.calls[0][0])).not.toMatch(/:\d{2,5}\//);
  });

  it('não sonda as portas alternativas quando a padrão já responde', async () => {
    const alternates = vi.fn(() => [Promise.reject(new Error('não deveria sondar'))]);

    await expect(firstSuccessWithHeadStart(() => Promise.resolve('http://host'), alternates, 1500)).resolves.toBe(
      'http://host'
    );
    expect(alternates).not.toHaveBeenCalled();
  });

  it('sonda as alternativas assim que a padrão falha', async () => {
    const alternates = vi.fn(() => [Promise.reject(new Error('8080 fora')), Promise.resolve('http://host:8000')]);

    await expect(
      firstSuccessWithHeadStart(() => Promise.reject(new Error('404 na 80')), alternates, 1500)
    ).resolves.toBe('http://host:8000');
    expect(alternates).toHaveBeenCalledTimes(1);
  });

  it('sonda as alternativas após o tempo de vantagem se a padrão demorar', async () => {
    vi.useFakeTimers();
    const alternates = vi.fn(() => [Promise.resolve('http://host:2095')]);

    const pending = firstSuccessWithHeadStart(() => new Promise<string>(() => undefined), alternates, 1500);
    expect(alternates).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1600);
    await expect(pending).resolves.toBe('http://host:2095');
  });

  it('rejeita com os erros de todas as tentativas', async () => {
    const pending = firstSuccessWithHeadStart(
      () => Promise.reject(new Error('falha principal')),
      () => [Promise.reject(new Error('falha alternativa'))],
      10
    );

    await expect(pending).rejects.toThrow('Nenhuma tentativa funcionou.');
    await pending.catch((error: unknown) => {
      expect((error as { errors?: unknown[] }).errors).toHaveLength(2);
    });
  });
});

describe('lista M3U/EPG vazia devolvida pelo provedor', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('repete com anti-cache quando o provedor responde 200 com 0 bytes', async () => {
    const urls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      return new URL(url).searchParams.has('_')
        ? new Response('#EXTM3U\n#EXTINF:-1,Canal\nhttp://stream/1.m3u8\n', { status: 200 })
        : new Response('', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchListText('http://provedor.test/get.php?username=u&password=p&type=m3u_plus', {
      maxBytes: 4096,
      timeoutMs: 1000,
      xml: false
    });

    expect(result.text).toContain('#EXTM3U');
    expect(result.attempts).toBe(2);
    expect(urls).toHaveLength(2);
    expect(urls[0]).not.toContain('_=');
    expect(urls[1]).toContain('_=');
  });

  it('desiste depois de 3 respostas vazias e devolve texto vazio', async () => {
    const fetchMock = vi.fn(async () => new Response('', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchListText('http://provedor.test/lista.m3u', {
      maxBytes: 4096,
      timeoutMs: 1000,
      xml: false
    });

    expect(result.text).toBe('');
    expect(result.attempts).toBe(3);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('fetchM3uEntries repete com anti-cache quando o provedor responde vazio', async () => {
    const urls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      return new URL(url).searchParams.has('_')
        ? new Response('#EXTM3U\n#EXTINF:-1,Canal\nhttp://stream/1.m3u8\n', { status: 200 })
        : new Response('', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchM3uEntries('http://provedor.test/lista.m3u', { maxBytes: 4096, maxEntries: 100, timeoutMs: 1000 });

    expect(result.entries).toHaveLength(1);
    expect(result.attempts).toBe(2);
    expect(urls[0]).not.toContain('_=');
    expect(urls[1]).toContain('_=');
  });

  it('withCacheBuster preserva a URL na 1ª tentativa e mantém os parâmetros', () => {
    expect(withCacheBuster('http://host/get.php?username=u', 0)).toBe('http://host/get.php?username=u');
    const second = withCacheBuster('http://host/get.php?username=u', 1);
    expect(second).toContain('username=u');
    expect(second).toContain('_=');
  });
});

describe('validação e troca de servidor', () => {
  const profile = (server: string): Profile => ({
    id: 'perfil-servidor',
    name: 'Teste',
    kind: 'xtream',
    server,
    username: 'usuario',
    password: 'senha',
    createdAt: 0
  });

  beforeEach(() => clearServerResolutionCache());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    clearServerResolutionCache();
  });

  it('grava a base que respondeu, não a URL digitada', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => loginResponse())
    );

    const result = await validateProfile(profile('http://servidor.test'), {
      budgetMs: 1000,
      candidateTimeoutMs: 1000
    });

    expect(result.server).toBe('http://servidor.test');
    expect(result.account?.isTrial).toBe(true);
    expect(result.elapsedMs).toBeGreaterThanOrEqual(0);
  });

  it('não sonda as portas alternativas quando a porta padrão responde 404', async () => {
    const fetchMock = vi.fn(async () => new Response('não encontrado', { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);

    const pending = resolveXtream(profile('http://servidor-unico.test'), { timeoutMs: 1000 });
    await expect(pending).rejects.toMatchObject({ kind: 'http' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await pending.catch((error: unknown) => {
      const results = (error as { results?: Array<{ status?: number; kind: string; url: string }> }).results ?? [];
      expect(results).toHaveLength(1);
      expect(results[0].kind).toBe('http');
      expect(results[0].status).toBe(404);
      expect(results[0].url).not.toContain('senha');
    });
  });

  it('não sonda as portas alternativas quando a porta padrão devolve HTML', async () => {
    const fetchMock = vi.fn(
      async () => new Response('<!doctype html><html><body>Página</body></html>', { status: 200 })
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(resolveXtream(profile('http://servidor-unico.test'), { timeoutMs: 1000 })).rejects.toMatchObject({
      kind: 'not-json'
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('mudar o servidor não reaproveita a base memorizada', async () => {
    const fetchMock = vi.fn(async () => loginResponse());
    vi.stubGlobal('fetch', fetchMock);

    const first = profile('http://servidor-a.test');
    const second = profile('http://servidor-b.test');
    await resolveXtream(first);
    await resolveXtream(second);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(resolutionKey(first)).not.toBe(resolutionKey(second));
  });

  it('não salva conta expirada e mantém o estado para a linha de Conta', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => loginResponse(Date.now() - 60_000))
    );

    await expect(
      validateProfile(profile('http://servidor.test'), { budgetMs: 1000, candidateTimeoutMs: 1000 })
    ).rejects.toMatchObject({ kind: 'expired' });
    expect(accountStatus(accountFor('perfil-servidor')).label).toBe('Expirada');
  });

  it('encerra no orçamento total de 6 s', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => undefined))
    );

    const assertion = expect(
      validateProfile(profile('http://servidor.test'), { budgetMs: 6000, candidateTimeoutMs: 4000 })
    ).rejects.toMatchObject({ kind: 'timeout' });
    await vi.advanceTimersByTimeAsync(6000);
    await assertion;
  });
});

describe('catálogo Xtream', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearServerResolutionCache();
  });

  it('descarta canais, filmes e séries sem nome devolvidos pelo provedor', async () => {
    const payload: Record<string, unknown> = {
      get_live_categories: [{ category_id: '1', category_name: 'Canais' }],
      get_live_streams: [
        { stream_id: 1, name: 'Canal A', category_id: '1', num: 1 },
        { stream_id: 2, name: null, category_id: '1', num: 2 }
      ],
      get_vod_categories: [{ category_id: '5', category_name: 'Filmes' }],
      get_vod_streams: [
        { stream_id: 10, name: '(4K) Duna', category_id: '5', container_extension: 'mp4', year: '2021' },
        { stream_id: 11, name: null, title: null, category_id: '5', container_extension: 'mp4' },
        { stream_id: 12, name: '   ', category_id: '5', container_extension: 'mp4' }
      ],
      get_series_categories: [{ category_id: '7', category_name: 'Séries' }],
      get_series: [
        { series_id: 20, name: 'Série X', category_id: '7' },
        { series_id: 21, name: null, category_id: '7' }
      ]
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        const action = /[?&]action=([a-z_]+)/.exec(url)?.[1];
        const body = action
          ? (payload[action] ?? [])
          : { user_info: { auth: 1, status: 'Active', exp_date: String(Math.floor(Date.now() / 1000) + 86400) } };
        return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
      })
    );

    const catalog = await catalogFromXtream({
      id: 'perfil-catalogo',
      name: 'Catálogo',
      kind: 'xtream',
      server: 'http://catalogo.test',
      username: 'usuario',
      password: 'senha',
      createdAt: 0
    });

    expect(catalog.channels.map((item) => item.name)).toEqual(['Canal A']);
    expect(catalog.movies.map((item) => item.name)).toEqual(['(4K) Duna']);
    expect(catalog.series.map((item) => item.name)).toEqual(['Série X']);
  });
});

describe('escolha do DNS mais rápido do provedor', () => {
  const providerProfile = (): Profile => ({
    id: 'perfil-dns',
    name: 'DNS',
    kind: 'xtream',
    server: PRIMARY_SERVER.url,
    username: 'usuario',
    password: 'senha',
    createdAt: 0
  });
  const hostOf = (input: RequestInfo | URL): string => new URL(String(input)).hostname;
  const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

  beforeEach(() => clearServerResolutionCache());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    clearServerResolutionCache();
  });

  it('login: testa todos os DNS do provedor em paralelo e fica com o mais rápido', async () => {
    const fastest = PROVIDER_SERVERS[1].url;
    const contacted: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const host = hostOf(input);
      contacted.push(host);
      if (String(input).startsWith(fastest)) return loginResponse();
      await delay(60);
      throw new TypeError('Failed to fetch');
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await resolveXtream(providerProfile());

    expect(result.base).toBe(fastest);
    // Todos os DNS do provedor foram chamados, sem esperar o DNS lento.
    expect(new Set(contacted)).toEqual(new Set(PROVIDER_SERVERS.map((server) => new URL(server.url).hostname)));
    await delay(90);
  });

  it('carregamento: catálogo usa o DNS mais rápido do provedor', async () => {
    const fastest = PROVIDER_SERVERS[2].url;
    const actionHosts: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (!url.startsWith(fastest)) {
        await delay(60);
        throw new TypeError('Failed to fetch');
      }
      const action = /[?&]action=([a-z_]+)/.exec(url)?.[1];
      if (action) actionHosts.push(hostOf(input));
      const body = action
        ? action === 'get_live_streams'
          ? [{ stream_id: 1, name: 'Canal A', category_id: '1', num: 1 }]
          : []
        : { user_info: { auth: 1, status: 'Active' } };
      return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    vi.stubGlobal('fetch', fetchMock);

    const catalog = await catalogFromXtream(providerProfile());

    expect(catalog.channels.map((item) => item.name)).toEqual(['Canal A']);
    expect(catalog.channels[0].url.startsWith(fastest)).toBe(true);
    expect(actionHosts.length).toBeGreaterThan(0);
    expect(actionHosts.every((host) => host === new URL(fastest).hostname)).toBe(true);
    await delay(90);
  });

  it('todos os DNS com senha errada: falha como auth e não sonda portas', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ user_info: { auth: 0, status: 'Active' } }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const pending = resolveXtream(providerProfile());
    await expect(pending).rejects.toMatchObject({
      kind: 'auth',
      message: 'Usuário ou senha recusados pelo servidor.'
    });
    const error = (await pending.catch((reason: unknown) => reason)) as {
      results: Array<{ kind: string; url: string }>;
    };
    expect(fetchMock).toHaveBeenCalledTimes(PROVIDER_SERVERS.length);
    expect(error.results).toHaveLength(PROVIDER_SERVERS.length);
    expect(error.results.every((item) => item.kind === 'auth')).toBe(true);
  });

  it('todos os DNS com senha errada: login (validateProfile) falha como auth', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ user_info: { auth: 0, status: 'Active' } }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      validateProfile(providerProfile(), { budgetMs: 1000, candidateTimeoutMs: 1000 })
    ).rejects.toMatchObject({ kind: 'auth' });
    expect(fetchMock).toHaveBeenCalledTimes(PROVIDER_SERVERS.length);
  });
});

describe('lista M3U grande (TV Tizen)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('classifica .mp4/.mkv como filme e .ts como canal ao vivo', async () => {
    const list = [
      '#EXTM3U',
      '#EXTINF:-1 group-title="Área do Cliente",DICAS DA SEMANA',
      'http://provedor.test/u/p/1.ts',
      '#EXTINF:-1 group-title="Exclusivo",Filme Exclusivo (2026)',
      'http://provedor.test/u/p/2.mp4',
      '#EXTINF:-1 group-title="Exclusivo",Outro Filme (2025)',
      'http://provedor.test/u/p/3.mkv'
    ].join('\n');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(list, { status: 200 })));

    const catalog = await loadCatalog(
      { id: 'm3u-class', name: 'Lista', kind: 'm3u', url: 'http://provedor.test/lista.m3u', createdAt: 0 },
      { force: true }
    );

    expect(catalog.channels.map((item) => item.name)).toEqual(['DICAS DA SEMANA']);
    expect(catalog.movies.map((item) => item.name)).toEqual(['Filme Exclusivo (2026)', 'Outro Filme (2025)']);
    expect(catalog.truncated).toBeUndefined();
  });

  it('para no teto de entradas e marca o catálogo como parcial', async () => {
    const lines = ['#EXTM3U'];
    for (let i = 0; i < MAX_M3U_ENTRIES + 50; i += 1) {
      lines.push(`#EXTINF:-1 group-title="Canais",Canal ${i}`, `http://provedor.test/u/p/${i}.ts`);
    }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(lines.join('\n'), { status: 200 })));

    const catalog = await loadCatalog(
      { id: 'm3u-limite', name: 'Lista', kind: 'm3u', url: 'http://provedor.test/lista.m3u', createdAt: 0 },
      { force: true }
    );

    expect(catalog.truncated).toBe(true);
    expect(catalog.channels.length).toBe(MAX_M3U_ENTRIES);
  });
});
