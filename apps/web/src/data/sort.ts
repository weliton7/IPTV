import type { Movie, Serie } from '@leveiptv/core';

export type MovieSort = 'az' | 'year' | 'recent';

interface MovieCache {
  sorted?: Partial<Record<MovieSort, Movie[]>>;
  groups?: Map<string, Movie[]>;
}

interface SerieCache {
  groups?: Map<string, Serie[]>;
}

// Catálogo tem dezenas de milhares de filmes. Ordenar 44 mil filmes com
// Intl.Collator levava ~2 s na TV a cada primeira abertura de Filmes. O
// catálogo já chega em ordem A–Z (sortCatalog em data/repository.ts), então
// "az" usa a ordem original; só "year"/"recent" ordenam (comparação numérica).
const movieCaches = new WeakMap<Movie[], MovieCache>();
const serieCaches = new WeakMap<Serie[], SerieCache>();

function sortMovies(source: Movie[], mode: MovieSort): Movie[] {
  if (mode === 'az') return source;
  let cache = movieCaches.get(source);
  if (!cache) {
    cache = {};
    movieCaches.set(source, cache);
  }
  let list = cache.sorted?.[mode];
  if (!list) {
    list = source.slice();
    if (mode === 'year') list.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
    else list.sort((a, b) => (b.added ?? 0) - (a.added ?? 0));
    cache.sorted = { ...(cache.sorted ?? {}), [mode]: list };
  }
  return list;
}

export function moviesForGroup(source: Movie[], group: string, mode: MovieSort): Movie[] {
  const sorted = sortMovies(source, mode);
  if (group === '__all__') return sorted;
  let cache = movieCaches.get(source);
  if (!cache) {
    cache = {};
    movieCaches.set(source, cache);
  }
  if (!cache.groups) cache.groups = new Map();
  const key = `${mode}|${group}`;
  let list = cache.groups.get(key);
  if (!list) {
    list = sorted.filter((movie) => (movie.group ?? 'Filmes') === group);
    cache.groups.set(key, list);
  }
  return list;
}

export function seriesForGroup(source: Serie[], group: string): Serie[] {
  if (group === '__all__') return source;
  let cache = serieCaches.get(source);
  if (!cache) {
    cache = {};
    serieCaches.set(source, cache);
  }
  if (!cache.groups) cache.groups = new Map();
  let list = cache.groups.get(group);
  if (!list) {
    list = source.filter((serie) => (serie.group ?? 'Séries') === group);
    cache.groups.set(group, list);
  }
  return list;
}
