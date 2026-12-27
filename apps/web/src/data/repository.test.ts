import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Profile } from '@leveiptv/core';
import {
  catalogFromXtream,
  clearServerResolutionCache,
  fetchListText,
  firstSuccessWithHeadStart,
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
