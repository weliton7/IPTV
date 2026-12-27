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
  const wordIndex = haystack.split(' ').findIndex((word) => word.startsWith(needle));
  if (wordIndex >= 0) return 65 - Math.min(wordIndex, 10);
  if (haystack.includes(needle)) return 45;
  return 0;
}

export function searchCatalog(catalog: Catalog | null, query: string, limit = 60): SearchResult[] {
  const needle = normalize(query);
  if (!catalog || needle.length < 2) return [];
  const results: SearchResult[] = [];

  for (const channel of catalog.channels) {
    const value = score(normalize(channel.name), needle) || score(normalize(channel.group ?? ''), needle) * 0.5;
    if (value > 0) {
      results.push({
        id: channel.id,
        kind: 'channel',
        name: channel.name,
        subtitle: channel.group,
        poster: channel.logo,
        score: value + 6
      });
    }
  }
  for (const movie of catalog.movies) {
    const value = score(normalize(movie.name), needle);
    if (value > 0) {
      results.push({
        id: movie.id,
        kind: 'movie',
        name: movie.name,
        subtitle: movie.year ? String(movie.year) : movie.group,
        poster: movie.logo,
        score: value
      });
    }
  }
  for (const serie of catalog.series) {
    const value = score(normalize(serie.name), needle);
    if (value > 0) {
      results.push({
        id: serie.id,
        kind: 'serie',
        name: serie.name,
        subtitle: serie.year ? String(serie.year) : serie.group,
        poster: serie.logo,
        score: value - 2
      });
    }
  }

  return results.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, limit);
}
