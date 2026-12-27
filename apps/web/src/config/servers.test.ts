import { beforeEach, describe, expect, it } from 'vitest';
import {
  candidateBases,
  FALLBACK_SERVERS_UPDATED_AT,
  loadProviderServers,
  PROVIDER_SERVERS,
  PRIMARY_SERVER,
  providerServers,
  providerServersUpdatedAt
} from './servers';

describe('lista de servidores atualizável', () => {
  beforeEach(() => {
    providerServers.value = [...PROVIDER_SERVERS];
    providerServersUpdatedAt.value = FALLBACK_SERVERS_UPDATED_AT;
  });

  const fetchJson = (body: unknown) =>
    (async () => new Response(JSON.stringify(body), { status: 200 })) as unknown as typeof fetch;

  it('usa a lista do servers.json e ignora entradas inválidas ou repetidas', async () => {
    await loadProviderServers(
      fetchJson({
        updatedAt: '2026-12-01',
        servers: [
          { id: 'a', label: 'DNS A', url: 'http://novo.test/' },
          { id: 'b', label: 'Repetido', url: 'http://novo.test' },
          { id: 'c', label: 'Ruim', url: 'javascript:alert(1)' },
          { id: '', label: 'Sem id', url: 'http://semid.test' }
        ]
      })
    );
    expect(providerServers.value).toEqual([{ id: 'a', label: 'DNS A', url: 'http://novo.test' }]);
    expect(providerServersUpdatedAt.value).toBe('2026-12-01');
  });

  it('mantém a lista embutida quando a rede falha', async () => {
    await loadProviderServers((async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch);
    expect(providerServers.value).toEqual(PROVIDER_SERVERS);
    expect(providerServersUpdatedAt.value).toBe(FALLBACK_SERVERS_UPDATED_AT);
  });

  it('mantém a lista embutida quando o JSON não tem servidor válido', async () => {
    await loadProviderServers(fetchJson({ updatedAt: '2026-12-01', servers: [{ id: 'x', label: 'X', url: 'ftp://ruim' }] }));
    expect(providerServers.value).toEqual(PROVIDER_SERVERS);
    expect(providerServersUpdatedAt.value).toBe(FALLBACK_SERVERS_UPDATED_AT);
  });
});

describe('servidores padrão', () => {
  it('todos usam http(s) e têm rótulo', () => {
    expect(PROVIDER_SERVERS.length).toBeGreaterThanOrEqual(4);
    for (const server of PROVIDER_SERVERS) {
      expect(server.url).toMatch(/^https?:\/\/[^\s]+$/);
      expect(server.label.length).toBeGreaterThan(0);
    }
    expect(PRIMARY_SERVER).toBe(PROVIDER_SERVERS[0]);
  });
});

describe('candidateBases', () => {
  it('tenta a porta padrão e as portas usuais de Xtream', () => {
    const bases = candidateBases('http://exemplo.tv');
    expect(bases[0]).toBe('http://exemplo.tv');
    expect(bases).toContain('http://exemplo.tv:8080');
    expect(bases).toContain('http://exemplo.tv:25461');
    expect(new Set(bases).size).toBe(bases.length);
  });

  it('respeita porta explícita sem expandir', () => {
    expect(candidateBases('http://exemplo.tv:9999')).toEqual(['http://exemplo.tv:9999']);
  });

  it('remove barra final e preserva caminho', () => {
    expect(candidateBases('http://exemplo.tv/painel/')[0]).toBe('http://exemplo.tv/painel');
  });

  it('adiciona http:// quando o cliente digita só o domínio', () => {
    expect(candidateBases('exemplo.tv')[0]).toBe('http://exemplo.tv');
  });

  it('ignora valores inválidos ou vazios', () => {
    expect(candidateBases('')).toEqual([]);
    expect(candidateBases('   ')).toEqual([]);
  });
});
