import { XtreamError } from '@leveiptv/core';
import { t } from '../i18n';

export type ServerFailureKind = 'credentials' | 'disabled' | 'blocked' | 'unreachable' | 'timeout' | 'expired';

export interface ServerFailure {
  kind: ServerFailureKind;
  title: string;
  detail: string;
}

/** Resultado de uma tentativa de conexão a um dos endereços candidatos. */
export type FailureKind = 'dns' | 'tls' | 'timeout' | 'http' | 'not-json' | 'auth' | 'expired' | 'disabled';

export interface AttemptResult {
  /** URL sem senha. */
  url: string;
  kind: FailureKind;
  status?: number;
  ms: number;
}

export interface AttemptDetail extends AttemptResult {
  label: string;
}

interface ErrorLike {
  name?: string;
  message?: string;
  kind?: string;
  status?: number;
  cause?: unknown;
  account?: { expiresAt?: number | null; auth?: number; status?: string };
  attempts?: unknown[];
  errors?: unknown[];
  results?: AttemptResult[];
}

function flatten(value: unknown, output: ErrorLike[], seen: Set<unknown>): void {
  if (!value || seen.has(value)) return;
  seen.add(value);
  if (Array.isArray(value)) {
    value.forEach((item) => flatten(item, output, seen));
    return;
  }
  if (typeof value !== 'object') return;

  const error = value as ErrorLike;
  const nested = error.attempts ?? error.errors;
  if (Array.isArray(nested) && nested.length > 0) {
    nested.forEach((item) => flatten(item, output, seen));
  } else {
    output.push(error);
  }
  if (error.cause) flatten(error.cause, output, seen);
}

function kindOf(error: ErrorLike): ServerFailureKind {
  const name = error.name ?? '';
  const message = error.message ?? '';
  const status = error.status;

  if (name === 'AbortError' || error.kind === 'timeout') return 'timeout';
  if (error.kind === 'expired' || /exp_date|expir|vencid/i.test(message)) return 'expired';
  if (error.kind === 'disabled') return 'disabled';
  if (error.kind === 'credentials' || error.kind === 'auth') return 'credentials';
  if (error.kind === 'blocked') return 'blocked';
  if (error.kind === 'network') {
    if (/ENOTFOUND|ECONNREFUSED|EAI_AGAIN|getaddrinfo|DNS|TLS|SSL|certific/i.test(message)) return 'unreachable';
    return 'blocked';
  }
  if (error instanceof TypeError || /Failed to fetch|NetworkError|Load failed|CORS/i.test(message)) {
    return 'blocked';
  }
  if (status === 401 || status === 403 || /auth|senha|credencia/i.test(message)) return 'credentials';
  if (
    /ENOTFOUND|ECONNREFUSED|EAI_AGAIN|getaddrinfo|CONNECTION_REFUSED|ERR_CONNECTION|DNS|TLS|SSL|certific|recusou a conex/i.test(
      message
    )
  ) {
    return 'unreachable';
  }
  if (/abort|tempo|demorou|timeout/i.test(message)) return 'timeout';
  if (/conectar|conex[aã]o|alcan[cç]ar|servidor respondeu|HTTP|rede/i.test(message)) return 'unreachable';
  return 'unreachable';
}

const PRIORITY: ServerFailureKind[] = ['expired', 'disabled', 'credentials', 'blocked', 'timeout', 'unreachable'];

/** Classifica sem expor stack, CORS ou nome de erro técnico na interface. */
export function describeServerFailure(error: unknown, now = Date.now()): ServerFailure {
  const collected: ErrorLike[] = [];
  flatten(error, collected, new Set());
  const kinds = new Set(collected.map(kindOf));
  for (const item of collected) {
    const expiresAt = item.account?.expiresAt;
    if (typeof expiresAt === 'number' && expiresAt <= now) kinds.add('expired');
  }
  // Sem internet não existe "bloqueio do servidor": a mensagem correta é a de
  // servidor inacessível, sem mandar o usuário trocar de DNS.
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (offline && kinds.has('blocked')) {
    kinds.delete('blocked');
    kinds.add('unreachable');
  }
  const kind = PRIORITY.find((candidate) => kinds.has(candidate)) ?? 'unreachable';
  return {
    kind,
    title: t(`conn.${kind}.title`),
    detail: t(`conn.${kind}.detail`)
  };
}

/** Remove a senha (e o parâmetro anti-cache) da URL antes de mostrar ao usuário. */
export function maskUrl(value: string): string {
  try {
    const url = new URL(value);
    if (url.searchParams.has('password')) url.searchParams.set('password', '***');
    url.searchParams.delete('_');
    return url.toString();
  } catch {
    return value.replace(/password=[^&]*/gi, 'password=***');
  }
}

const ATTEMPT_LABELS: Record<FailureKind, string> = {
  dns: 'sem resposta de rede',
  tls: 'falha de TLS/certificado',
  timeout: 'tempo esgotado',
  http: 'resposta HTTP',
  'not-json': 'resposta não é JSON',
  auth: 'credenciais recusadas',
  expired: 'conta expirada',
  disabled: 'conta bloqueada'
};

/** Lista as tentativas (URL sem senha, tipo de falha, status, tempo) para o botão "Detalhes". */
export function failureDetails(error: unknown): AttemptDetail[] {
  const results = (error as ErrorLike | null)?.results;
  if (Array.isArray(results) && results.length > 0) {
    return results.map((attempt) => ({
      url: maskUrl(attempt.url),
      kind: attempt.kind,
      status: attempt.status,
      ms: Math.max(0, Math.round(attempt.ms)),
      label: ATTEMPT_LABELS[attempt.kind] ?? attempt.kind
    }));
  }
  const collected: ErrorLike[] = [];
  flatten(error, collected, new Set());
  return collected.map((item) => {
    const kind = kindOf(item);
    const mapped: FailureKind =
      kind === 'expired'
        ? 'expired'
        : kind === 'disabled'
          ? 'disabled'
          : kind === 'credentials'
            ? 'auth'
            : kind === 'timeout'
              ? 'timeout'
              : kind === 'blocked'
                ? 'dns'
                : 'dns';
    return {
      url: '',
      kind: mapped,
      status: item.status,
      ms: 0,
      label: ATTEMPT_LABELS[mapped]
    };
  });
}

export function isXtreamError(error: unknown): error is XtreamError {
  return error instanceof XtreamError;
}
