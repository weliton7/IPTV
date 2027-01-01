import { describe, expect, it } from 'vitest';
import type { Movie } from '@leveiptv/core';
import { findMovieAlternative, is4kMovie } from './movieFallback';

function movie(id: number, name: string, year?: number): Movie {
  return { id: `movie:${id}`, name, url: `http://host/movie/1/2/${id}.mp4`, year, group: 'Filmes' };
}

describe('movieFallback', () => {
  it('identifica títulos 4K marcados com "(4K)" no início', () => {
    expect(is4kMovie(movie(1, '(4K) Duna'))).toBe(true);
    expect(is4kMovie(movie(2, 'Duna'))).toBe(false);
    expect(is4kMovie(null)).toBe(false);
  });

  it('troca um filme 4K pela versão HD do mesmo ano', () => {
    const movies = [
      movie(54536, '(4K) Duna', 2021),
      movie(329247, 'Duna', 2021),
      movie(303018, 'Duna', 1984),
      movie(54537, 'Duna', 2018),
      movie(999, 'Outro filme', 2021)
    ];
    expect(findMovieAlternative(movies[0], movies)?.id).toBe('movie:329247');
  });

  it('ignora acentos e maiúsculas ao comparar títulos', () => {
    const movies = [movie(1, '(4K) Ação Total', 2024), movie(2, 'Acao total', 2024)];
    expect(findMovieAlternative(movies[0], movies)?.id).toBe('movie:2');
  });

  it('devolve null quando não há versão HD ou o filme não é 4K', () => {
    const movies = [movie(1, '(4K) Exclusivo 4K', 2026), movie(3, 'Outro', 2020)];
    expect(findMovieAlternative(movies[0], movies)).toBeNull();
    expect(findMovieAlternative(movies[1], movies)).toBeNull();
  });
});
