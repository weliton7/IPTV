import { safeHttpUrl } from '@leveiptv/core';
import { activationConfig, type ActivationConfig } from '../config/activation';

export interface ActivationCredentials {
  usuario: string;
  senha: string;
  servidor: string;
}

export type ActivationOutcome =
  | { status: 'active'; credentials: ActivationCredentials }
  | { status: 'not-activated' }
  | { status: 'error'; message: string };

interface RpcRow {
  usuario_iptv?: unknown;
  senha_iptv?: unknown;
  servidor_url?: unknown;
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

function credentialsFromRow(row: RpcRow): ActivationCredentials | null {
  const usuario = typeof row.usuario_iptv === 'string' ? row.usuario_iptv.trim() : '';
  const senha = typeof row.senha_iptv === 'string' ? row.senha_iptv : '';
  const rawServer = typeof row.servidor_url === 'string' ? row.servidor_url.trim().replace(/\/+$/, '') : '';
  const servidor = safeHttpUrl(rawServer)?.replace(/\/+$/, '');
  if (!usuario || !senha || !servidor) return null;
  return { usuario, senha, servidor };
}

/**
 * Chama a RPC `ativar_dispositivo` no Supabase com o MAC/código do aparelho.
 * Separa "aparelho não cadastrado" de falha de rede/servidor: só a lista vazia
 * (HTTP 200) significa que a TV precisa ser liberada pelo suporte.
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
      const credentials = credentialsFromRow(row);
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
