import { safeHttpUrl } from '@leveiptv/core';
import { activationConfig, type ActivationConfig } from '../config/activation';

/** Conexão Xtream: usuário, senha e URL base do provedor. */
export interface ActivationXtreamCredentials {
  usuario: string;
  senha: string;
  servidor: string;
}

/** Conexão por lista M3U: link completo da lista e EPG opcional. */
export interface ActivationM3uCredentials {
  listaM3u: string;
  epgUrl?: string;
}

export type ActivationCredentials = ActivationXtreamCredentials | ActivationM3uCredentials;

export type ActivationOutcome =
  | { status: 'active'; credentials: ActivationCredentials }
  | { status: 'not-activated' }
  | { status: 'error'; message: string };

interface RpcRow {
  tipo?: unknown;
  usuario_iptv?: unknown;
  senha_iptv?: unknown;
  servidor_url?: unknown;
  lista_m3u?: unknown;
  epg_url?: unknown;
}

export interface ActivationOptions {
  config?: ActivationConfig | null;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

const TIMEOUT_MS = 12_000;

function fail(message: string): ActivationOutcome {
  return { status: 'error', message };
}

function xtreamCredentialsFromRow(row: RpcRow): ActivationXtreamCredentials | null {
  const usuario = typeof row.usuario_iptv === 'string' ? row.usuario_iptv.trim() : '';
  const senha = typeof row.senha_iptv === 'string' ? row.senha_iptv : '';
  const rawServer = typeof row.servidor_url === 'string' ? row.servidor_url.trim().replace(/\/+$/, '') : '';
  const servidor = safeHttpUrl(rawServer)?.replace(/\/+$/, '');
  if (!usuario || !senha || !servidor) return null;
  return { usuario, senha, servidor };
}

function m3uCredentialsFromRow(row: RpcRow): ActivationM3uCredentials | null {
  const listaM3u = safeHttpUrl(row.lista_m3u);
  if (!listaM3u) return null;
  const epgUrl = safeHttpUrl(row.epg_url);
  return epgUrl ? { listaM3u, epgUrl } : { listaM3u };
}

/**
 * Chama a RPC `ativar_dispositivo` no Supabase com o MAC/código do aparelho.
 * Separa "aparelho não cadastrado" de falha de rede/servidor: só a lista vazia
 * (HTTP 200) significa que a TV precisa ser liberada pelo suporte.
 * O cadastro pode ser Xtream (usuário/senha/servidor) ou lista M3U (link).
 */
export async function checkActivation(deviceId: string, options: ActivationOptions = {}): Promise<ActivationOutcome> {
  const config = options.config === undefined ? activationConfig() : options.config;
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
  if (!config) return fail('Ativação não configurada neste app (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).');
  const id = deviceId.trim();
  if (!id) return fail('Não foi possível ler o código deste aparelho.');

  const run = async (): Promise<ActivationOutcome> => {
    try {
      const response = await fetchImpl(`${config.url}/rest/v1/rpc/ativar_dispositivo`, {
        method: 'POST',
        headers: {
          apikey: config.anonKey,
          Authorization: `Bearer ${config.anonKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({ p_mac: id })
      });
      if (!response.ok) {
        if (response.status === 404) {
          return fail('A função de ativação não existe no Supabase. Rode o arquivo supabase/schema.sql.');
        }
        if (response.status === 401 || response.status === 403) {
          return fail('O servidor de ativação recusou a chave do app. Confira VITE_SUPABASE_ANON_KEY.');
        }
        return fail(`O servidor de ativação respondeu ${response.status}. Tente novamente.`);
      }
      let data: unknown;
      try {
        data = await response.json();
      } catch {
        return fail('O servidor de ativação respondeu com dados inválidos.');
      }
      const rows = Array.isArray(data) ? data : data && typeof data === 'object' ? [data as RpcRow] : [];
      const row = rows.find((item): item is RpcRow => Boolean(item) && typeof item === 'object');
      if (!row) return { status: 'not-activated' };
      if (row.tipo === 'm3u') {
        const m3u = m3uCredentialsFromRow(row);
        if (!m3u) return fail('O cadastro desta TV está incompleto (link da lista M3U). Avise o suporte.');
        return { status: 'active', credentials: m3u };
      }
      const credentials = xtreamCredentialsFromRow(row);
      if (!credentials) {
        return fail('O cadastro desta TV está incompleto (usuário, senha ou servidor). Avise o suporte.');
      }
      return { status: 'active', credentials };
    } catch {
      return fail('Não foi possível conectar ao servidor de ativação. Verifique a internet da TV.');
    }
  };

  // Promise.race em vez de AbortController: o build também roda em Chromium 53 (webOS 4.0).
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      run(),
      new Promise<ActivationOutcome>((resolve) => {
        timer = setTimeout(
          () => resolve(fail('O servidor de ativação demorou para responder. Tente novamente.')),
          timeoutMs
        );
      })
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
