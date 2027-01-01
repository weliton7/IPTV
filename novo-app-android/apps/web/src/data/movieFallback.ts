import type { Movie } from '@leveiptv/core';

/**
 * Filmes 4K do provedor vêm marcados com "(4K)" no início do nome e usam
 * HEVC 10-bit em 3840x2160. Muitos aparelhos (TVBOX Allwinner, TVs antigas)
 * não decodificam esse perfil — nesses casos o app toca a versão HD do mesmo
 * filme, que quase sempre existe no catálogo (mesmo nome sem "(4K)").
 */
const FOUR_K_PREFIX = /^\s*\(\s*4k\s*\)\s*/i;

export function is4kMovie(movie: { name?: string } | null | undefined): boolean {
  return Boolean(movie?.name && FOUR_K_PREFIX.test(movie.name));
}

/** Minúsculas, sem acentos, só letras/números separados por espaço (rápido no WebView 52). */
function baseTitle(name: string): string {
  const stripped = FOUR_K_PREFIX.test(name) ? name.replace(FOUR_K_PREFIX, '') : name;
  const lower = stripped.toLowerCase();
  let out = '';
  for (let index = 0; index < lower.length; index += 1) {
    const code = lower.charCodeAt(index);
    let folded = ' ';
    if (code < 128) {
      folded = (code >= 97 && code <= 122) || (code >= 48 && code <= 57) ? lower[index] : ' ';
    } else if (code >= 0x00e0 && code <= 0x00ff) {
      if (code <= 0x00e5) folded = 'a';
      else if (code === 0x00e7) folded = 'c';
      else if (code <= 0x00eb) folded = 'e';
      else if (code <= 0x00ef) folded = 'i';
      else if (code === 0x00f1) folded = 'n';
      else if (code <= 0x00f6) folded = 'o';
      else if (code === 0x00f8) folded = 'o';
      else if (code <= 0x00fc) folded = 'u';
      else if (code === 0x00fd) folded = 'y';
    }
    if (folded === ' ') {
      if (out.length > 0 && out[out.length - 1] !== ' ') out += ' ';
    } else {
      out += folded;
    }
  }
  return out.trim();
}

const indexes = new WeakMap<Movie[], Map<string, Movie[]>>();

function getIndex(movies: Movie[]): Map<string, Movie[]> {
  const cached = indexes.get(movies);
  if (cached) return cached;
  const index = new Map<string, Movie[]>();
  for (let i = 0; i < movies.length; i += 1) {
    const movie = movies[i];
    if (!movie.name || FOUR_K_PREFIX.test(movie.name)) continue;
    const key = baseTitle(movie.name);
    if (!key) continue;
    const bucket = index.get(key);
    if (bucket) bucket.push(movie);
    else index.set(key, [movie]);
  }
  indexes.set(movies, index);
  return index;
}

/**
 * Para um filme "(4K)", devolve a melhor versão não-4K do mesmo título
 * (prefere o mesmo ano). Sem versão alternativa, devolve null.
 */
export function findMovieAlternative(movie: Movie, movies: Movie[]): Movie | null {
  if (!is4kMovie(movie)) return null;
  const key = baseTitle(movie.name);
  if (!key) return null;
  const candidates = getIndex(movies).get(key);
  if (!candidates || candidates.length === 0) return null;
  let best: Movie | null = null;
  let bestScore = -Infinity;
  for (let i = 0; i < candidates.length; i += 1) {
    const candidate = candidates[i];
    if (candidate.id === movie.id || candidate.url === movie.url) continue;
    let score = 0;
    if (movie.year && candidate.year) {
      score = candidate.year === movie.year ? 100_000 : -Math.abs(candidate.year - movie.year);
    } else {
      score = candidate.year ? 0 : -1;
    }
    score = score * 1000 + (candidate.year ?? 0);
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return best;
}
