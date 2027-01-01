import {
  cleanText,
  cleanTitle,
  M3uStreamParser,
  parseDurationSeconds,
  parseXmltvAsync,
  parseYear,
  safeHttpUrl,
  XtreamClient,
  XtreamError,
  type AccountInfo,
  type Catalog,
  type Channel,
  type EpgData,
  type M3uEntry,
  type Movie,
  type Profile,
  type Season,
  type Serie
} from '@leveiptv/core';
import { candidateBases, providerServerUrls } from '../config/servers';
import type { AttemptResult, FailureKind } from './connectionError';
import { clearProfileCache, readCached, writeCached } from './catalogStore';
import { demoCatalog, demoEpg } from './demo';
import { fetchTextBounded, MAX_EPG_BYTES } from './http';
import { rememberAccount } from './session';

const CATALOG_TTL = 6 * 60 * 60 * 1000;
const EPG_TTL = 60 * 60 * 1000;
/**
 * Teto de download das listas M3U (12 MB): listas reais de provedores grandes
 * passam de 130 MB; com 40 MB o WebView estourava a memória ao montar o catálogo.
 */
export const MAX_M3U_BYTES = 12 * 1024 * 1024;
/**
 * Teto de entradas M3U. Com 51 mil entradas (o teto antigo de 12 MB) a TV Tizen
 * congelava ao montar e gravar o catálogo; 15 mil mantém canais, filmes e a
 * navegação fluidos (o download para antes, ao atingir o teto).
 */
export const MAX_M3U_ENTRIES = 15_000;
/** Teto de programas do EPG; mesmo número de docs/RISKS.md (R4). */
export const MAX_PROGRAMMES = 30_000;
const EPG_PAST_MS = 24 * 60 * 60 * 1000;
const EPG_FUTURE_MS = 7 * 24 * 60 * 60 * 1000;
/** Tentativas quando o CDN do provedor devolve corpo vazio (200 com 0 bytes em cache). */
export const LIST_ATTEMPTS = 3;

/** Nas novas tentativas acrescenta um parâmetro anti-cache; a 1ª mantém a URL original. */
export function withCacheBuster(url: string, attempt: number): string {
  if (attempt <= 0) return url;
  try {
    const parsed = new URL(url);
    parsed.searchParams.set('_', `r${attempt}${Date.now().toString(36)}`);
    return parsed.toString();
  } catch {
    return url;
  }
}

/**
 * Baixa lista M3U ou EPG e repete quando o provedor responde vazio. Foi observado
 * no provedor real: a mesma URL de get.php/xmltv.php devolve 200 com 0 bytes em
 * cache (Cloudflare) e, com o parâmetro anti-cache, devolve a lista completa.
 */
export async function fetchListText(
  url: string,
  options: { maxBytes: number; timeoutMs: number; xml?: boolean; fetchImpl?: typeof fetch }
): Promise<{ text: string; truncated: boolean; attempts: number }> {
  let result = { text: '', truncated: false };
  for (let attempt = 0; attempt < LIST_ATTEMPTS; attempt += 1) {
    result = await fetchTextBounded(withCacheBuster(url, attempt), {
      maxBytes: options.maxBytes,
      timeoutMs: options.timeoutMs,
      xml: options.xml ?? false,
      fetchImpl: options.fetchImpl
    });
    if (result.text.trim().length > 0) return { ...result, attempts: attempt + 1 };
  }
  return { ...result, attempts: LIST_ATTEMPTS };
}

export interface FetchM3uResult {
  entries: M3uEntry[];
  truncated: boolean;
  /** Caracteres recebidos no último corpo (para diferenciar lista vazia de inválida). */
  received: number;
  attempts: number;
}

function streamError(error: unknown): Error {
  const name = (error as Error)?.name;
  if (name === 'AbortError') return new Error('O servidor demorou para responder. Verifique sua conexão.');
  if (error instanceof TypeError) return new Error('Não foi possível conectar. Verifique a internet e a URL.');
  return error instanceof Error ? error : new Error(String(error));
}

/** Cancela sem esperar: em alguns servidores o cancel trava o download. */
function cancelReader(reader: ReadableStreamDefaultReader<Uint8Array>): void {
  try {
    void reader.cancel().catch(() => undefined);
  } catch {
    /* cancelamento é melhor esforço */
  }
}

/**
 * Baixa e lê a lista M3U ao mesmo tempo, parando no teto de bytes ou de entradas
 * (sem baixar o resto de listas de 100+ MB). Cede o thread durante o download
 * para a interface não congelar e repete a tentativa quando o provedor responde
 * vazio (o mesmo problema de cache da Cloudflare tratado em fetchListText).
 */
export async function fetchM3uEntries(
  url: string,
  options: { maxBytes?: number; maxEntries?: number; timeoutMs?: number; fetchImpl?: typeof fetch } = {}
): Promise<FetchM3uResult> {
  const maxBytes = options.maxBytes ?? MAX_M3U_BYTES;
  const maxEntries = options.maxEntries ?? MAX_M3U_ENTRIES;
  const timeoutMs = options.timeoutMs ?? 45_000;
  const fetchImpl = options.fetchImpl ?? fetch;
  let last: FetchM3uResult = { entries: [], truncated: false, received: 0, attempts: LIST_ATTEMPTS };

  for (let attempt = 0; attempt < LIST_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const parser = new M3uStreamParser(maxEntries);
    const entries: M3uEntry[] = [];
    let bytes = 0;
    let chars = 0;
    let sawContent = false;
    let truncated = false;
    let lastYield = Date.now();

    const feed = (text: string): void => {
      if (!text) return;
      chars += text.length;
      if (!sawContent && /\S/.test(text)) sawContent = true;
      const parsed = parser.push(text);
      if (parsed.length > 0) entries.push(...parsed);
    };

    try {
      let response: Response;
      try {
        response = await fetchImpl(withCacheBuster(url, attempt), {
          signal: controller.signal,
          headers: { Accept: '*/*' },
          redirect: 'follow'
        });
      } catch (error) {
        throw streamError(error);
      }
      if (!response.ok) {
        throw new Error(`O servidor respondeu ${response.status}. Confira o endereço da lista.`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        feed(await response.text());
      } else {
        const decoder = new TextDecoder('utf-8');
        for (;;) {
          if (parser.full) {
            truncated = true;
            cancelReader(reader);
            break;
          }
          let chunk: ReadableStreamReadResult<Uint8Array>;
          try {
            chunk = await reader.read();
          } catch (error) {
            throw streamError(error);
          }
          if (chunk.done) break;
          const value = chunk.value;
          if (!value) continue;
          bytes += value.byteLength;
          if (bytes > maxBytes) {
            const room = value.byteLength - (bytes - maxBytes);
            feed(decoder.decode(value.subarray(0, Math.max(0, room)), { stream: false }));
            truncated = true;
            cancelReader(reader);
            break;
          }
          feed(decoder.decode(value, { stream: true }));
          if (Date.now() - lastYield >= 40) {
            lastYield = Date.now();
            await yieldToUi();
          }
        }
        feed(decoder.decode());
      }

      const tail = parser.finish();
      if (tail.length > 0) entries.push(...tail);
      last = { entries, truncated: truncated || parser.full, received: chars, attempts: attempt + 1 };
      if (entries.length > 0 || sawContent) return last;
      // Corpo vazio: repete com anti-cache, como em fetchListText.
    } finally {
      clearTimeout(timer);
    }
  }
  return { ...last, entries: [], truncated: false, received: 0 };
}

/** Devolve o controle ao navegador para a interface continuar respondendo. */
function yieldToUi(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** Descarta programas fora de [-1 dia, +7 dias] e respeita o teto de 30 mil. */
export function capProgrammes<T extends { start: number; stop: number }>(programmes: T[], now = Date.now()): T[] {
  const from = now - EPG_PAST_MS;
  const to = now + EPG_FUTURE_MS;
  return programmes.filter((programme) => programme.stop > from && programme.start < to).slice(0, MAX_PROGRAMMES);
}

const SERIES_GROUP = /s[ée]ries?|temporadas?|novela|anime|doramas?/i;
const MOVIE_GROUP = /filmes?|movies?|vod|cinema|lan[cç]amentos?/i;
/**
 * Arquivo de filme (não é transmissão ao vivo, que usa .ts/.m3u8 ou sem extensão).
 * Provedores como o XUI mandam VOD em grupos como "Exclusivo" e "Drama", sem
 * "Filme" no nome: sem esta regra ~49 mil filmes caíam em "TV ao Vivo".
 */
const MOVIE_FILE = /\.(?:mp4|mkv|avi|mov|webm|flv|m4v|wmv|mpg|mpeg|3gp)(?=$|[?#])/i;
const SERIES_NAME = /(?:^|[\s._\-[\]()])S(\d{1,2})[\s._-]?E(\d{1,3})(?=$|[\s._\-[\]()])/i;
const ALT_NAME = /(?:^|\s)(\d{1,2})x(\d{2,3})(?=$|\s)/;
const YEAR_PATTERN = /\(?((?:19|20)\d{2})\)?/;

function slug(value: string): string {
  const normalized = value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70);
  return normalized || 'item';
}

/** O provedor repete o mesmo stream em várias categorias; manter um só evita chaves duplicadas na UI. */
function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

/**
 * Ordena por nome usando chave pré-calculada. `localeCompare` em WebViews
 * antigos (Chromium 52, comum em TVBOX) leva ~1 ms por comparação: com 44 mil
 * filmes a ordenação passava de 10 minutos e o catálogo nunca abria.
 */
/** Minúsculas e sem acentos, sem regex nem normalize (lentos no WebView antigo). */
function sortKey(name: string): string {
  const lower = name.toLowerCase();
  let out = '';
  for (let index = 0; index < lower.length; index += 1) {
    const code = lower.charCodeAt(index);
    if (code < 128) {
      out += lower[index];
      continue;
    }
    let folded = lower[index];
    if (code >= 0x00c0 && code <= 0x00ff) {
      if (code <= 0x00c5) folded = 'a';
      else if (code === 0x00c7) folded = 'c';
      else if (code <= 0x00cb) folded = 'e';
      else if (code <= 0x00cf) folded = 'i';
      else if (code === 0x00d1) folded = 'n';
      else if (code <= 0x00d6) folded = 'o';
      else if (code === 0x00d8) folded = 'o';
      else if (code <= 0x00dc) folded = 'u';
      else if (code === 0x00dd) folded = 'y';
    }
    out += folded;
  }
  return out;
}

function sortByName<T extends { name: string }>(items: T[]): void {
  if (items.length < 2) return;
  const keyed = items.map((item) => ({ item, key: sortKey(item.name) }));
  keyed.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  for (let index = 0; index < keyed.length; index += 1) items[index] = keyed[index].item;
}

/** Mapeia em lotes cedendo o thread, para a interface não congelar na TV lenta. */
async function mapInChunks<T, R>(items: T[], project: (item: T, index: number) => R, chunkSize = 2000): Promise<R[]> {
  const result: R[] = [];
  for (let index = 0; index < items.length; index += 1) {
    result.push(project(items[index], index));
    if ((index + 1) % chunkSize === 0) await yieldToUi();
  }
  return result;
}

function sortCatalog(catalog: Catalog): Catalog {
  catalog.channels = dedupeById(catalog.channels);
  catalog.movies = dedupeById(catalog.movies);
  catalog.series = dedupeById(catalog.series);
  catalog.channels.sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
  sortByName(catalog.movies);
  sortByName(catalog.series);
  catalog.series.forEach((serie) => {
    serie.seasons.sort((a, b) => a.number - b.number);
    serie.seasons.forEach((season) => season.episodes.sort((a, b) => a.episode - b.episode));
  });
  catalog.groups.live = Array.from(new Set(catalog.channels.map((channel) => channel.group ?? 'Geral'))).sort();
  catalog.groups.movies = Array.from(new Set(catalog.movies.map((movie) => movie.group ?? 'Filmes'))).sort();
  catalog.groups.series = Array.from(new Set(catalog.series.map((serie) => serie.group ?? 'Séries'))).sort();
  return catalog;
}

interface EpisodeParts {
  title: string;
  season: number;
  episode: number;
}

function splitEpisodeName(name: string): EpisodeParts | null {
  const match = SERIES_NAME.exec(name) ?? ALT_NAME.exec(name);
  if (!match) return null;
  const base = cleanText(name.slice(0, match.index).replace(/[\s._-]+$/, ''));
  return {
    title: base || cleanText(name),
    season: Number(match[1]),
    episode: Number(match[2])
  };
}

function addEpisode(
  target: Serie,
  parts: EpisodeParts,
  entry: M3uEntry,
  index: number,
  usedBySeason: Map<number, Set<number>>
): void {
  let season: Season | undefined = target.seasons.find((item) => item.number === parts.season);
  if (!season) {
    season = { number: parts.season, episodes: [] };
    target.seasons.push(season);
  }
  // Set por temporada: novelas com milhares de episódios não podem fazer busca linear.
  let used = usedBySeason.get(parts.season);
  if (!used) {
    used = new Set<number>();
    usedBySeason.set(parts.season, used);
  }
  let number = parts.episode;
  while (used.has(number)) number += 1;
  used.add(number);
  season.episodes.push({
    id: `ep:${index}:${slug(entry.name)}`,
    title: cleanText(entry.name),
    season: parts.season,
    episode: number,
    url: entry.url,
    logo: entry.logo,
    duration: entry.duration
  });
}

/** Monta o catálogo em lotes, cedendo o thread para a TV não congelar. */
async function catalogFromM3U(entries: M3uEntry[], truncated = false): Promise<Catalog> {
  const channels: Channel[] = [];
  const movies: Movie[] = [];
  const seriesByKey = new Map<string, Serie>();
  const usedBySerie = new Map<string, Map<number, Set<number>>>();
  let channelNumber = 0;

  for (let index = 0; index < entries.length; index += 1) {
    if (index > 0 && index % 1500 === 0) await yieldToUi();
    const entry = entries[index];
    const group = entry.group || 'Sem categoria';
    const seriesParts =
      SERIES_NAME.test(entry.name) || ALT_NAME.test(entry.name)
        ? splitEpisodeName(entry.name)
        : SERIES_GROUP.test(group)
          ? { title: entry.name, season: 1, episode: 0 }
          : null;

    if (seriesParts) {
      const key = `${slug(seriesParts.title)}|${slug(group)}`;
      let serie = seriesByKey.get(key);
      if (!serie) {
        serie = {
          id: `serie:${slug(seriesParts.title)}:${seriesByKey.size}`,
          name: cleanTitle(seriesParts.title),
          logo: entry.logo,
          group,
          seasons: [],
          year: parseYear(YEAR_PATTERN.exec(entry.name)?.[1])
        };
        seriesByKey.set(key, serie);
      }
      let usedBySeason = usedBySerie.get(key);
      if (!usedBySeason) {
        usedBySeason = new Map<number, Set<number>>();
        usedBySerie.set(key, usedBySeason);
      }
      addEpisode(serie, seriesParts, entry, index, usedBySeason);
      continue;
    }

    if (MOVIE_GROUP.test(group) || MOVIE_FILE.test(entry.url)) {
      movies.push({
        id: `movie:${index}:${slug(entry.name)}`,
        name: cleanTitle(entry.name),
        logo: entry.logo,
        group,
        url: entry.url,
        duration: entry.duration,
        year: parseYear(entry.name)
      });
      continue;
    }

    channelNumber += 1;
    channels.push({
      id: `channel:${slug(entry.tvgId || entry.name)}:${index}`,
      name: cleanText(entry.name),
      logo: entry.logo,
      group,
      url: entry.url,
      tvgId: entry.tvgId,
      number: channelNumber
    });
  }

  return sortCatalog({
    channels,
    movies,
    series: Array.from(seriesByKey.values()),
    groups: { live: [], movies: [], series: [] },
    loadedAt: Date.now(),
    truncated: truncated || undefined
  });
}

/**
 * Uma nova tentativa cobre falhas transitórias do CDN do provedor.
 * `failed` avisa a tela que aquela seção ficou incompleta (sem falhar o catálogo todo).
 */
async function safeList<T>(factory: () => Promise<T>, fallback: T): Promise<{ items: T; failed: boolean }> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return { items: await factory(), failed: false };
    } catch {
      /* tenta de novo */
    }
  }
  return { items: fallback, failed: true };
}

interface ResolvedXtream {
  base: string;
  account: AccountInfo;
}

const resolvedBases = new Map<string, ResolvedXtream>();

/** A chave inclui servidor, usuário e senha: mudar o DNS nunca reaproveita outra base. */
export function resolutionKey(profile: Profile): string {
  return `${profile.server ?? ''}|${profile.username ?? ''}|${profile.password ?? ''}`;
}

export function clearServerResolutionCache(): void {
  resolvedBases.clear();
}

export class XtreamResolutionError extends Error {
  readonly attempts: unknown[];
  /** Resumo tipado por tentativa (URL sem senha, tipo, status, tempo). */
  readonly results: AttemptResult[];
  /** Causa principal, usada por describeServerFailure. */
  readonly kind: FailureKind;

  constructor(message: string, attempts: unknown[], results: AttemptResult[] = [], kind: FailureKind = 'dns') {
    super(message);
    this.name = 'XtreamResolutionError';
    this.attempts = attempts;
    this.results = results;
    this.kind = kind;
  }
}

/** Falhas que já receberam resposta do endereço: sondar outras portas não resolve. */
function isDefinitiveFailure(error: unknown): boolean {
  return (
    error instanceof XtreamError &&
    (error.kind === 'http' ||
      error.kind === 'invalid' ||
      error.kind === 'credentials' ||
      error.kind === 'expired' ||
      error.kind === 'disabled')
  );
}

function attemptKind(error: unknown): FailureKind {
  if (error instanceof XtreamError) {
    if (error.kind === 'timeout') return 'timeout';
    if (error.kind === 'http') return 'http';
    if (error.kind === 'invalid') return 'not-json';
    if (error.kind === 'expired') return 'expired';
    if (error.kind === 'disabled') return 'disabled';
    if (error.kind === 'credentials') return 'auth';
  }
  return 'dns';
}

/** Tempo de vantagem da porta padrão antes de sondar as portas alternativas. */
export const PORT_PROBE_DELAY_MS = 1500;

/**
 * Tenta o endereço principal e só então as alternativas (que são criadas na hora,
 * para não abrir conexões desnecessárias quando a porta padrão já responde).
 */
export function firstSuccessWithHeadStart<T>(
  primary: () => Promise<T>,
  alternates: () => Array<Promise<T>>,
  delayMs = PORT_PROBE_DELAY_MS,
  shouldProbe = (_error: unknown): boolean => true
): Promise<T> {
  return new Promise((resolve, reject) => {
    const errors: unknown[] = [];
    let pending = 1;
    let launched = false;
    let settled = false;

    const finish = (value: T): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };

    const fail = (error: unknown): void => {
      errors.push(error);
      pending -= 1;
      if (!settled && launched && pending === 0) {
        settled = true;
        clearTimeout(timer);
        reject(Object.assign(new Error('Nenhuma tentativa funcionou.'), { errors }));
      }
    };

    const launch = (): void => {
      if (launched || settled) return;
      launched = true;
      clearTimeout(timer);
      const attempts = alternates();
      pending += attempts.length;
      attempts.forEach((attempt) => attempt.then(finish, fail));
      if (pending === 0) fail(new Error('Nenhum endereço para tentar.'));
    };

    const timer = setTimeout(launch, delayMs);
    primary().then(finish, (error) => {
      if (!shouldProbe(error)) {
        // O endereço já respondeu (HTTP/credenciais): não gasta tempo nas outras portas.
        launched = true;
        fail(error);
        return;
      }
      fail(error);
      launch();
    });
  });
}

/**
 * Dispara todas as tentativas ao mesmo tempo e resolve com a primeira que
 * conectar (o DNS mais rápido). Se todas falharem, reúne os erros.
 */
export function firstSuccess<T>(tasks: Array<() => Promise<T>>): Promise<T> {
  return new Promise((resolve, reject) => {
    const errors: unknown[] = [];
    let pending = tasks.length;
    let settled = false;
    if (pending === 0) {
      reject(Object.assign(new Error('Nenhuma tentativa funcionou.'), { errors }));
      return;
    }
    const fail = (error: unknown): void => {
      errors.push(error);
      pending -= 1;
      if (!settled && pending === 0) {
        settled = true;
        reject(Object.assign(new Error('Nenhuma tentativa funcionou.'), { errors }));
      }
    };
    for (const task of tasks) {
      task().then((value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      }, fail);
    }
  });
}

export interface ResolveXtreamOptions {
  /** Tempo por candidato; o padrão do login continua 6 s. */
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Ignora a base memorizada e faz uma resposta real (usado ao trocar de servidor). */
  force?: boolean;
}

/**
 * Descobre a URL-base que responde a API Xtream. Como os DNS do provedor podem
 * expor a API em outra porta, tenta em paralelo o endereço informado e as portas usuais.
 * O endereço que responder fica salvo no perfil, evitando nova descoberta.
 */
export async function resolveXtream(
  profile: Profile,
  options: ResolveXtreamOptions = {}
): Promise<{ client: XtreamClient; base: string; account: AccountInfo }> {
  if (!profile.server || !profile.username || !profile.password) {
    throw new Error('Informe o servidor, o usuário e a senha criados no painel.');
  }

  const key = resolutionKey(profile);
  const cached = options.force ? undefined : resolvedBases.get(key);
  if (cached) {
    return {
      client: new XtreamClient(cached.base, profile.username, profile.password),
      base: cached.base,
      account: cached.account
    };
  }

  const bases = candidateBases(profile.server);
  if (bases.length === 0) throw new Error('Endereço do servidor inválido.');

  const results: AttemptResult[] = [];
  const tryCandidate = (candidate: string): Promise<ResolvedXtream> => {
    const client = new XtreamClient(candidate, profile.username as string, profile.password as string, {
      timeoutMs: options.timeoutMs ?? 6000,
      signal: options.signal
    });
    const started = Date.now();
    return client.checkLogin().then(
      (account) => ({ base: candidate, account }),
      (error: unknown) => {
        results.push({
          url: candidate,
          kind: attemptKind(error),
          status: error instanceof XtreamError ? error.status : undefined,
          ms: Date.now() - started
        });
        throw error;
      }
    );
  };
  // Login e carregamento usam os DNS do provedor: todos são testados em
  // paralelo e o que responder primeiro (o mais rápido) atende a conta.
  const providerBases = providerServerUrls(profile.server);
  const [primary, ...alternates] = bases;

  try {
    const resolved =
      providerBases.length > 0
        ? await firstSuccessWithHeadStart(
            () => firstSuccess(providerBases.map((base) => () => tryCandidate(base))),
            () => alternates.filter((base) => !providerBases.includes(base)).map(tryCandidate),
            PORT_PROBE_DELAY_MS,
            (error) => {
              const attempts = (error as { errors?: unknown[] }).errors ?? [error];
              return attempts.some((item) => !isDefinitiveFailure(item));
            }
          )
        : await firstSuccessWithHeadStart(
            () => tryCandidate(primary),
            () => alternates.map(tryCandidate),
            PORT_PROBE_DELAY_MS,
            (error) => !isDefinitiveFailure(error)
          );
    resolvedBases.set(key, resolved);
    return {
      client: new XtreamClient(resolved.base, profile.username, profile.password),
      base: resolved.base,
      account: resolved.account
    };
  } catch (aggregate) {
    const flatten = (list: unknown[]): unknown[] =>
      list.flatMap((item) => {
        const nested = (item as { errors?: unknown[] } | null)?.errors;
        return Array.isArray(nested) && nested.length > 0 ? flatten(nested) : [item];
      });
    const attempts = flatten((aggregate as { errors?: unknown[] }).errors ?? [aggregate]);
    const xtreamErrors = attempts.filter((error): error is XtreamError => error instanceof XtreamError);
    const fail = (kind: FailureKind, message: string): never => {
      throw new XtreamResolutionError(message, attempts, results, kind);
    };
    const statuses = xtreamErrors
      .map((error) => error.status)
      .filter((status): status is number => typeof status === 'number');
    if (statuses.includes(525) || statuses.includes(526)) {
      return fail(
        'http',
        'O certificado de segurança do servidor do provedor está inválido. Só o provedor pode corrigir.'
      );
    }
    if (xtreamErrors.some((error) => error.kind === 'expired')) {
      return fail('expired', 'A conta expirou. Renove com o provedor.');
    }
    if (xtreamErrors.some((error) => error.kind === 'disabled')) {
      return fail('disabled', 'Conta bloqueada ou desativada pelo provedor.');
    }
    if (xtreamErrors.some((error) => error.kind === 'credentials')) {
      return fail('auth', 'Usuário ou senha recusados pelo servidor.');
    }
    if (statuses.includes(404) || xtreamErrors.some((error) => error.kind === 'http')) {
      return fail(
        'http',
        'O endereço respondeu, mas não encontrou a API Xtream. Confirme com o provedor a porta ou o endereço correto (ex.: http://servidor:8080).'
      );
    }
    if (xtreamErrors.some((error) => error.kind === 'invalid')) {
      return fail(
        'not-json',
        'O endereço respondeu, mas não é uma API Xtream (retornou uma página, não dados). Confirme com o provedor o endereço correto.'
      );
    }
    if (xtreamErrors.some((error) => error.kind === 'timeout')) {
      return fail('timeout', 'O servidor demorou para responder. Verifique sua conexão e tente novamente.');
    }
    return fail(
      'dns',
      'Não foi possível falar com os servidores do provedor. Eles podem estar fora do ar ou com o endereço desatualizado — confirme o endereço atual com o provedor.'
    );
  }
}

/**
 * URL de catch-up do Xtream Codes para um programa já exibido.
 * Retorna null quando a fonte não é Xtream, o canal não tem arquivo ou o id não é numérico.
 */
export function timeshiftUrl(
  profile: Profile,
  channel: Channel,
  startMs: number,
  durationMinutes: number
): string | null {
  if (profile.kind !== 'xtream' || !profile.server || !profile.username || !profile.password) return null;
  if (!channel.archiveDays || channel.archiveDays <= 0) return null;
  const streamId = channel.id.startsWith('channel:') ? channel.id.slice('channel:'.length) : '';
  if (!/^\d+$/.test(streamId)) return null;
  const start = new Date(startMs);
  if (!Number.isFinite(start.getTime())) return null;
  const pad = (value: number): string => String(value).padStart(2, '0');
  const stamp = `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}:${pad(start.getHours())}-${pad(start.getMinutes())}`;
  const query = new URLSearchParams({
    username: profile.username,
    password: profile.password,
    stream: streamId,
    start: stamp,
    duration: String(Math.max(1, Math.round(durationMinutes)))
  });
  return `${profile.server.replace(/\/+$/, '')}/streaming/timeshift.php?${query.toString()}`;
}

export async function catalogFromXtream(profile: Profile): Promise<Catalog> {
  const { client } = await resolveXtream(profile);

  const [liveCat, liveList, vodCat, vodList, seriesCat, seriesData] = await Promise.all([
    safeList(() => client.getLiveCategories(), []),
    safeList(() => client.getLiveStreams(), []),
    safeList(() => client.getVodCategories(), []),
    safeList(() => client.getVodStreams(), []),
    safeList(() => client.getSeriesCategories(), []),
    safeList(() => client.getSeries(), [])
  ]);
  const warnings: string[] = [];
  if (liveList.failed) warnings.push('canais');
  if (vodList.failed) warnings.push('filmes');
  if (seriesData.failed) warnings.push('séries');
  const liveCategories = liveCat.items;
  const liveStreams = liveList.items;
  const vodCategories = vodCat.items;
  const vodStreams = vodList.items;
  const seriesCategories = seriesCat.items;
  const seriesList = seriesData.items;

  const liveNames = new Map(liveCategories.map((item) => [String(item.category_id), item.category_name]));
  const vodNames = new Map(vodCategories.map((item) => [String(item.category_id), item.category_name]));
  const seriesNames = new Map(seriesCategories.map((item) => [String(item.category_id), item.category_name]));

  const channels: Channel[] = (
    await mapInChunks(liveStreams, (stream, index) => ({
      id: `channel:${stream.stream_id}`,
      name: cleanText(stream.name),
      logo: safeHttpUrl(stream.stream_icon),
      group: liveNames.get(String(stream.category_id)) ?? 'Canais',
      url: client.liveUrl(stream.stream_id),
      tvgId: stream.epg_channel_id ?? undefined,
      number: stream.num ?? index + 1,
      archiveDays: Number(stream.tv_archive) === 1 ? Math.max(1, Number(stream.tv_archive_duration) || 1) : undefined
    }))
  ).filter((channel) => channel.name.length > 0);

  // O provedor devolve alguns títulos com name/title nulos; sem filtro eles ficam no topo do A–Z como "?".
  const movies: Movie[] = (
    await mapInChunks(vodStreams, (stream) => ({
      id: `movie:${stream.stream_id}`,
      name: cleanTitle(stream.name),
      logo: safeHttpUrl(stream.stream_icon),
      group: vodNames.get(String(stream.category_id)) ?? 'Filmes',
      url: client.vodUrl(stream.stream_id, stream.container_extension ?? 'mp4'),
      year: parseYear(stream.year),
      rating: cleanText(stream.rating, 20) || undefined
    }))
  ).filter((movie) => movie.name.length > 0);

  const series: Serie[] = (
    await mapInChunks(seriesList, (item) => ({
      id: `serie:${item.series_id}`,
      name: cleanTitle(item.name),
      logo: safeHttpUrl(item.cover),
      group: seriesNames.get(String(item.category_id)) ?? 'Séries',
      plot: cleanText(item.plot, 1200) || undefined,
      year: parseYear(item.year),
      rating: cleanText(item.rating, 20) || undefined,
      seasons: []
    }))
  ).filter((serie) => serie.name.length > 0);

  if (channels.length === 0 && movies.length === 0 && series.length === 0) {
    throw new Error('A conta conectou, mas não retornou canais ou catálogo. Confira se a assinatura está ativa.');
  }
  return sortCatalog({
    channels,
    movies,
    series,
    groups: { live: [], movies: [], series: [] },
    loadedAt: Date.now(),
    partial: series.length > 0,
    warnings: warnings.length > 0 ? warnings : undefined
  });
}

export interface LoadOptions {
  force?: boolean;
}

export async function loadCatalog(profile: Profile, options: LoadOptions = {}): Promise<Catalog> {
  if (profile.demo) return demoCatalog();
  if (!options.force) {
    const cached = await readCached<Catalog>('catalog', profile.id);
    if (cached) return cached;
  }
  if (profile.kind === 'xtream') {
    const catalog = await catalogFromXtream(profile);
    // A Home recebe o catálogo antes da gravação no IndexedDB (como no M3U):
    // gravar ~20 MB no WebView antigo leva segundos e não pode atrasar a tela.
    void writeCached('catalog', profile.id, catalog, CATALOG_TTL);
    return catalog;
  }
  const url = safeHttpUrl(profile.url);
  if (!url) throw new Error('Informe uma URL M3U válida, começando com http:// ou https://.');
  const { entries, truncated, received } = await fetchM3uEntries(url, {
    maxBytes: MAX_M3U_BYTES,
    maxEntries: MAX_M3U_ENTRIES,
    timeoutMs: 45_000
  });
  if (entries.length === 0) {
    throw new Error(
      received === 0
        ? 'O provedor respondeu com uma lista vazia. Pode ser uma falha momentânea; tente novamente em alguns segundos.'
        : 'Nenhum canal encontrado na lista. Confira se o link é uma lista M3U válida.'
    );
  }
  const catalog = await catalogFromM3U(entries, truncated || entries.length >= MAX_M3U_ENTRIES);
  // A Home recebe o catálogo antes da gravação no IndexedDB: em listas grandes a
  // gravação (clonar vários MB) levava segundos e deixava a TV sem resposta.
  void writeCached('catalog', profile.id, catalog, CATALOG_TTL);
  return catalog;
}

export async function loadSeriesEpisodes(profile: Profile, serie: Serie): Promise<Serie> {
  if (profile.demo || serie.seasons.length > 0 || profile.kind !== 'xtream') return serie;
  const { client } = await resolveXtream(profile);
  const info = await client.getSeriesInfo(serie.id.replace('serie:', ''));
  const seasons: Season[] = Object.entries(info.episodes ?? {}).map(([seasonKey, episodes]) => ({
    number: Number(seasonKey),
    episodes: episodes.map((episode) => ({
      id: `ep:${episode.id}`,
      title: cleanText(episode.title || `Episódio ${episode.episode_num}`),
      season: Number(seasonKey),
      episode: Number(episode.episode_num),
      url: client.episodeUrl(episode.id, episode.container_extension ?? 'mp4'),
      plot: cleanText(episode.info?.plot, 1200) || undefined,
      duration: parseDurationSeconds(episode.info?.duration),
      logo: safeHttpUrl(episode.info?.movie_image)
    }))
  }));

  return {
    ...serie,
    plot: serie.plot || cleanText(info.info?.plot, 1200) || undefined,
    seasons: seasons.sort((a, b) => a.number - b.number)
  };
}

export async function loadEpgData(profile: Profile, options: LoadOptions = {}): Promise<EpgData | null> {
  if (profile.demo) return demoEpg();
  if (!options.force) {
    const cached = await readCached<EpgData>('epg', profile.id);
    if (cached) return cached;
  }
  let url: string | null = null;
  if (profile.kind === 'xtream') {
    try {
      const { client } = await resolveXtream(profile);
      url = client.epgUrl();
    } catch {
      url = null;
    }
  } else if (profile.epgUrl) {
    url = safeHttpUrl(profile.epgUrl) ?? null;
  }
  if (!url) return null;

  try {
    const { text, truncated } = await fetchListText(url, {
      maxBytes: MAX_EPG_BYTES,
      timeoutMs: 60_000,
      xml: true
    });
    if (text.trim().length === 0) return null;
    const parsed = await parseXmltvAsync(text);
    const programmes = capProgrammes(parsed.programmes);
    const data: EpgData = {
      channels: Object.fromEntries(parsed.channels.map((channel) => [channel.id, channel.name])),
      programmes,
      fetchedAt: Date.now(),
      truncated: truncated || programmes.length >= MAX_PROGRAMMES
    };
    await writeCached('epg', profile.id, data, EPG_TTL);
    return data;
  } catch {
    return null;
  }
}

export interface ValidateOptions {
  /** Orçamento total da operação; a troca de servidor usa 6000 ms. */
  budgetMs?: number;
  /** Tempo por candidato; a troca de servidor usa 4000 ms. */
  candidateTimeoutMs?: number;
  signal?: AbortSignal;
}

export interface ValidateResult {
  items: number;
  /** URL-base que respondeu a API; deve ser salva no perfil. */
  server?: string;
  account?: AccountInfo;
  elapsedMs: number;
}

export async function validateProfile(profile: Profile, options: ValidateOptions = {}): Promise<ValidateResult> {
  const started = Date.now();
  if (profile.demo) return { items: demoCatalog().channels.length, elapsedMs: 0 };
  if (profile.kind === 'xtream') {
    const budgetMs = options.budgetMs ?? 30_000;
    const controller = new AbortController();
    const abort = (): void => controller.abort();
    options.signal?.addEventListener('abort', abort);
    let timedOut = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const budget = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
        reject(new XtreamError(`O servidor não respondeu em ${Math.round(budgetMs / 1000)} segundos.`, 'timeout'));
      }, budgetMs);
    });

    try {
      const resolved = await Promise.race([
        resolveXtream(profile, {
          force: true,
          timeoutMs: options.candidateTimeoutMs ?? 6000,
          signal: controller.signal
        }),
        budget
      ]);
      rememberAccount(profile.id, resolved.account);
      if (resolved.account.expiresAt !== null && resolved.account.expiresAt <= Date.now()) {
        throw Object.assign(new XtreamError('A conta expirou. Renove com o provedor.', 'expired'), {
          account: resolved.account
        });
      }
      return {
        items: 0,
        server: resolved.base,
        account: resolved.account,
        elapsedMs: Date.now() - started
      };
    } catch (error) {
      if (options.signal?.aborted) {
        const cancelled = new Error('Validação cancelada.');
        cancelled.name = 'AbortError';
        throw cancelled;
      }
      if (timedOut) {
        throw new XtreamError(`O servidor não respondeu em ${Math.round(budgetMs / 1000)} segundos.`, 'timeout', {
          cause: error
        });
      }
      // Conta bloqueada não é salva, mas o payload serve para a linha de Conta.
      const attempts = (error as { attempts?: unknown[] }).attempts ?? [error];
      for (const attempt of attempts) {
        const account = (attempt as { account?: AccountInfo }).account;
        if (account) rememberAccount(profile.id, account);
      }
      throw error;
    } finally {
      if (timer) clearTimeout(timer);
      options.signal?.removeEventListener('abort', abort);
    }
  }
  const url = safeHttpUrl(profile.url);
  if (!url) throw new Error('Informe uma URL M3U válida.');
  const { entries, received } = await fetchM3uEntries(url, {
    maxBytes: MAX_M3U_BYTES,
    maxEntries: MAX_M3U_ENTRIES,
    timeoutMs: options.budgetMs ?? 30_000
  });
  if (received === 0) {
    throw new Error('O provedor respondeu com uma lista vazia. Tente novamente em alguns segundos.');
  }
  if (entries.length === 0) throw new Error('A lista respondeu, mas não tem canais M3U.');
  return { items: entries.length, elapsedMs: Date.now() - started };
}

export function clearCatalogCache(profileId: string): void {
  void clearProfileCache(profileId);
}
