import { signal } from '@preact/signals';
import { safeHttpUrl } from '@leveiptv/core';

export interface ProviderServer {
  id: string;
  label: string;
  url: string;
}

/**
 * Lista embutida (fallback offline). A lista efetiva pode ser atualizada pelo
 * arquivo público `servers.json`, sem gerar nova versão do app.
 */
export const PROVIDER_SERVERS: ProviderServer[] = [
  { id: 'dns1', label: 'DNS 1', url: 'http://whdhehshe.top' },
  { id: 'dns2', label: 'DNS 2', url: 'http://qualquerdnsok.shop' },
  { id: 'dns3', label: 'DNS 3', url: 'http://28xbwo37x.top' },
  { id: 'alt', label: 'Alternativo', url: 'http://37274eyrw.shop' }
];

export const PRIMARY_SERVER = PROVIDER_SERVERS[0];
export const FALLBACK_SERVERS_UPDATED_AT = '2026-11-08';

/** Lista reativa usada pela interface; começa com o fallback embutido. */
export const providerServers = signal<ProviderServer[]>([...PROVIDER_SERVERS]);
export const providerServersUpdatedAt = signal<string>(FALLBACK_SERVERS_UPDATED_AT);

function cleanServerUrl(value: unknown): string | null {
  const safe = safeHttpUrl(value);
  if (!safe) return null;
  const trimmed = safe.replace(/\/+$/, '');
  return /^https?:\/\/[^/\s]+/i.test(trimmed) ? trimmed : null;
}

/**
 * Carrega `servers.json` (mesma origem do app). Falha de leitura, JSON inválido
 * ou lista vazia mantêm a lista embutida; o login nunca depende deste arquivo.
 */
export async function loadProviderServers(fetchImpl: typeof fetch = fetch): Promise<void> {
  // Em file:// (pacotes webOS/Tizen) o fetch local é bloqueado; vale a lista embutida.
  if (typeof location !== 'undefined' && location.protocol === 'file:') return;
  try {
    const response = await fetchImpl('./servers.json', {
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    if (!response.ok) return;
    const data = (await response.json()) as {
      updatedAt?: unknown;
      servers?: Array<{ id?: unknown; label?: unknown; url?: unknown }>;
    };
    const parsed: ProviderServer[] = [];
    for (const item of Array.isArray(data?.servers) ? data.servers : []) {
      const id = typeof item?.id === 'string' ? item.id.trim().slice(0, 40) : '';
      const label = typeof item?.label === 'string' ? item.label.trim().slice(0, 40) : '';
      const url = cleanServerUrl(item?.url);
      if (!id || !label || !url) continue;
      if (parsed.some((server) => server.id === id || server.url === url)) continue;
      parsed.push({ id, label, url });
    }
    if (parsed.length === 0) return;
    providerServers.value = parsed;
    if (typeof data.updatedAt === 'string' && data.updatedAt.trim()) {
      providerServersUpdatedAt.value = data.updatedAt.trim().slice(0, 20);
    }
  } catch {
    /* mantém a lista embutida */
  }
}

/**
 * DNS do provedor usados no login e no carregamento do conteúdo.
 * Devolve a lista quando o servidor atual é um desses DNS (ou está vazio);
 * devolve [] quando o cliente usa um servidor próprio.
 */
export function providerServerUrls(currentUrl?: string): string[] {
  const urls = providerServers.value.map((server) => server.url.trim().replace(/\/+$/, ''));
  const hostOf = (value: string): string => {
    try {
      return new URL(/^https?:\/\//i.test(value) ? value : `http://${value}`).hostname.toLowerCase();
    } catch {
      return '';
    }
  };
  const current = (currentUrl ?? '').trim();
  if (!current) return urls;
  const host = hostOf(current);
  if (!host) return [];
  return urls.some((url) => hostOf(url) === host) ? urls : [];
}

/** Portas comuns de painéis Xtream Codes/XUI. */
export const DEFAULT_PORTS = [80, 8080, 25461, 2095, 2082, 2086, 8000, 8880];

/**
 * Gera os endereços-base a tentar no login. Se o cliente informou porta,
 * apenas ela é usada; caso contrário, tenta a porta padrão e as portas usuais.
 */
export function candidateBases(serverUrl: string, ports: number[] = DEFAULT_PORTS): string[] {
  const raw = (serverUrl || '').trim().replace(/\/+$/, '');
  if (!raw) return [];

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `http://${raw}`);
  } catch {
    return [];
  }

  const path = url.pathname.replace(/\/+$/, '');
  const exact = `${url.protocol}//${url.host}${path}`;
  if (url.port) return [exact];

  const bases = [exact];
  for (const port of ports) {
    if (port === 80 || port === 443) continue;
    bases.push(`${url.protocol}//${url.hostname}:${port}${path}`);
  }
  return Array.from(new Set(bases));
}
