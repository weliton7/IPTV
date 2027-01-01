import type { Catalog, SearchResult } from './models';

const normalizeCache = new Map<string, string>();
const NORMALIZE_CACHE_LIMIT = 8000;

/** Memoizado: a busca normaliza os 2.845 canais a cada letra digitada. */
export function normalize(value: string): string {
  const cached = normalizeCache.get(value);
  if (cached !== undefined) return cached;
  const result = value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (normalizeCache.size >= NORMALIZE_CACHE_LIMIT) normalizeCache.clear();
  normalizeCache.set(value, result);
  return result;
}

function score(haystack: string, needle: string): number {
  if (!haystack) return 0;
  if (haystack === needle) return 100;
  if (haystack.startsWith(needle)) return 80;
  if (haystack.indexOf(needle) < 0) return 0;
  // Índice da primeira palavra que começa com a busca, sem split/alocação.
  let words = 0;
  let start = 0;
  const len = haystack.length;
  for (let i = 0; i <= len; i++) {
    if (i === len || haystack.charCodeAt(i) === 32) {
      if (haystack.startsWith(needle, start)) return 65 - Math.min(words, 10);
      start = i + 1;
      words += 1;
    }
  }
  return 45;
}

interface IndexedChannel {
  name: string;
  group: string;
}
interface IndexedTitle {
  name: string;
}

interface SearchIndex {
  channels: IndexedChannel[];
  movies: IndexedTitle[];
  series: IndexedTitle[];
  /** Próximos índices a normalizar em cada lista. */
  ch: number;
  mv: number;
  sr: number;
  scheduled: boolean;
  /** Pontuação (x2, 0..212) de cada item na última busca; reutilizada. */
  scores: Uint8Array | null;
  counts: Uint16Array | null;
}

// Nomes já normalizados uma vez por catálogo. A normalização dos ~55 mil nomes
// leva ~1,2 s na TV; por isso ela roda em segundo plano, em pedaços ociosos
// (warmSearchIndex), e não na primeira letra digitada na Busca.
const indexCache = new WeakMap<Catalog, SearchIndex>();

function indexFor(catalog: Catalog): SearchIndex {
  let index = indexCache.get(catalog);
  if (!index) {
    index = {
      channels: [],
      movies: [],
      series: [],
      ch: 0,
      mv: 0,
      sr: 0,
      scheduled: false,
      scores: null,
      counts: null
    };
    indexCache.set(catalog, index);
  }
  return index;
}

/** Normaliza até `budget` nomes. Devolve true quando o índice está completo. */
function advance(catalog: Catalog, index: SearchIndex, budget: number): boolean {
  let remaining = budget;
  while (remaining > 0 && index.ch < catalog.channels.length) {
    const channel = catalog.channels[index.ch];
    index.ch += 1;
    index.channels.push({ name: normalize(channel.name), group: normalize(channel.group ?? '') });
    remaining -= 1;
  }
  while (remaining > 0 && index.mv < catalog.movies.length) {
    const movie = catalog.movies[index.mv];
    index.mv += 1;
    index.movies.push({ name: normalize(movie.name) });
    remaining -= 1;
  }
  while (remaining > 0 && index.sr < catalog.series.length) {
    const serie = catalog.series[index.sr];
    index.sr += 1;
    index.series.push({ name: normalize(serie.name) });
    remaining -= 1;
  }
  return index.ch >= catalog.channels.length && index.mv >= catalog.movies.length && index.sr >= catalog.series.length;
}

const IDLE_CHUNK = 700;

interface IdleGlobal {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  setTimeout?: (fn: () => void, ms: number) => unknown;
}

/** Prepara o índice de busca aos poucos, enquanto o app está ocioso. */
export function warmSearchIndex(catalog: Catalog | null): void {
  if (!catalog) return;
  const scope = globalThis as unknown as IdleGlobal;
  const index = indexFor(catalog);
  if (index.scheduled) return;
  const schedule = (fn: () => void): void => {
    if (typeof scope.requestIdleCallback === 'function') scope.requestIdleCallback(fn, { timeout: 400 });
    else if (typeof scope.setTimeout === 'function') scope.setTimeout(fn, 16);
  };
  const step = (): void => {
    index.scheduled = false;
    if (advance(catalog, index, IDLE_CHUNK)) return;
    index.scheduled = true;
    schedule(step);
  };
  index.scheduled = true;
  schedule(step);
}

/** Maior bucket possível: canal exato (100) + bônus (6) = 106 → 212. */
const BUCKET_MAX = 212;

interface Pick {
  bucket: number;
  key: string;
  kind: number;
  pos: number;
}

/**
 * Pontuação em "meios pontos" (0..212) para caber num Uint8Array:
 * canal = (nome ou grupo*0,5) + 6; filme = nome; série = nome - 2.
 */
function bucketOf(value: number): number {
  const bucket = Math.round(value * 2);
  return bucket > BUCKET_MAX ? BUCKET_MAX : bucket;
}

export function searchCatalog(catalog: Catalog | null, query: string, limit = 60): SearchResult[] {
  const needle = normalize(query);
  if (!catalog || needle.length < 2 || limit <= 0) return [];
  const index = indexFor(catalog);
  // Completa o que o aquecimento em segundo plano ainda não normalizou.
  advance(catalog, index, Number.POSITIVE_INFINITY);

  const chN = index.channels.length;
  const mvN = index.movies.length;
  const total = chN + mvN + index.series.length;
  if (!index.scores || index.scores.length !== total || !index.counts) {
    index.scores = new Uint8Array(total);
    index.counts = new Uint16Array(BUCKET_MAX + 1);
  }
  const scores = index.scores;
  const counts = index.counts;
  counts.fill(0);

  // 1ª passada: só pontuação numérica (sem alocar objeto por resultado).
  let pos = 0;
  for (let i = 0; i < chN; i += 1, pos += 1) {
    const entry = index.channels[i];
    const value = score(entry.name, needle) || score(entry.group, needle) * 0.5;
    const bucket = value > 0 ? bucketOf(value + 6) : 0;
    scores[pos] = bucket;
    if (bucket) counts[bucket] += 1;
  }
  for (let i = 0; i < mvN; i += 1, pos += 1) {
    const value = score(index.movies[i].name, needle);
    const bucket = value > 0 ? bucketOf(value) : 0;
    scores[pos] = bucket;
    if (bucket) counts[bucket] += 1;
  }
  const srN = index.series.length;
  for (let i = 0; i < srN; i += 1, pos += 1) {
    const value = score(index.series[i].name, needle);
    const bucket = value > 0 ? bucketOf(value - 2) : 0;
    scores[pos] = bucket;
    if (bucket) counts[bucket] += 1;
  }

  // Acha o bucket de corte: os melhores ficam acima dele; o empate é ordenado
  // pelo nome. Antes, milhares de resultados eram ordenados com localeCompare
  // a cada letra (~300 ms na TV).
  let cutoff = -1;
  let acc = 0;
  for (let bucket = BUCKET_MAX; bucket >= 1; bucket -= 1) {
    const count = counts[bucket];
    if (!count) continue;
    acc += count;
    if (acc >= limit) {
      cutoff = bucket;
      break;
    }
  }
  // Menos resultados que o limite (ex.: 1 filme para "rio"): não há bucket de
  // corte; entram todos os que pontuaram. Antes devolvia lista vazia.
  if (acc === 0) return [];
  if (cutoff < 0) cutoff = 1;

  const higher: Pick[] = [];
  // Empates no corte: guarda só os `limit` menores nomes, em ordem. Antes,
  // buscas largas ("av") juntavam e ordenavam milhares de itens (~250 ms por
  // letra na TV).
  const tieBest: Pick[] = [];
  pos = 0;
  const consider = (bucket: number, kind: number, localPos: number): void => {
    if (bucket < cutoff) return;
    const key =
      kind === 0
        ? index.channels[localPos].name
        : kind === 1
          ? index.movies[localPos].name
          : index.series[localPos].name;
    if (bucket > cutoff) {
      higher.push({ bucket, key, kind, pos: localPos });
      return;
    }
    if (tieBest.length >= limit && !(key < tieBest[tieBest.length - 1].key)) return;
    let lo = 0;
    let hi = tieBest.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tieBest[mid].key < key) lo = mid + 1;
      else hi = mid;
    }
    tieBest.splice(lo, 0, { bucket, key, kind, pos: localPos });
    if (tieBest.length > limit) tieBest.pop();
  };
  for (let i = 0; i < chN; i += 1, pos += 1) consider(scores[pos], 0, i);
  for (let i = 0; i < mvN; i += 1, pos += 1) consider(scores[pos], 1, i);
  for (let i = 0; i < srN; i += 1, pos += 1) consider(scores[pos], 2, i);

  const byName = (a: Pick, b: Pick): number => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
  higher.sort((a, b) => b.bucket - a.bucket || byName(a, b));

  const chosen: Pick[] = higher.length > limit ? higher.slice(0, limit) : higher;
  for (let i = 0; i < tieBest.length && chosen.length < limit; i += 1) chosen.push(tieBest[i]);

  const results: SearchResult[] = [];
  for (const pick of chosen) {
    if (pick.kind === 0) {
      const channel = catalog.channels[pick.pos];
      if (!channel) continue;
      results.push({
        id: channel.id,
        kind: 'channel',
        name: channel.name,
        subtitle: channel.group,
        poster: channel.logo,
        score: pick.bucket / 2
      });
    } else if (pick.kind === 1) {
      const movie = catalog.movies[pick.pos];
      if (!movie) continue;
      results.push({
        id: movie.id,
        kind: 'movie',
        name: movie.name,
        subtitle: movie.year ? String(movie.year) : movie.group,
        poster: movie.logo,
        score: pick.bucket / 2
      });
    } else {
      const serie = catalog.series[pick.pos];
      if (!serie) continue;
      results.push({
        id: serie.id,
        kind: 'serie',
        name: serie.name,
        subtitle: serie.year ? String(serie.year) : serie.group,
        poster: serie.logo,
        score: pick.bucket / 2
      });
    }
  }
  return results;
}
