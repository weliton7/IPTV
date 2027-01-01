import { describe, expect, it } from 'vitest';
import { searchCatalog } from '../search';
import type { Catalog } from '../models';

function catalog(overrides: Partial<Catalog> = {}): Catalog {
  return {
    channels: [{ id: 'channel:1', number: 1, name: 'Leve Hits', group: 'Música', url: 'http://a/1.m3u8' }],
    movies: [
      { id: 'movie:1', name: 'Rio Selvagem', year: 2022, group: 'Filmes', url: 'http://a/1.mp4' },
      { id: 'movie:2', name: 'Horizonte Perdido', year: 2024, group: 'Filmes', url: 'http://a/2.mp4' }
    ],
    series: [{ id: 'serie:1', name: 'Delegacia Central', group: 'Séries', seasons: [] }],
    groups: { live: ['Música'], movies: ['Filmes'], series: ['Séries'] },
    loadedAt: 0,
    ...overrides
  };
}

describe('searchCatalog', () => {
  it('devolve os resultados quando há menos itens que o limite', () => {
    // Regressão: com 1 resultado e limite 15 a busca devolvia [] (não havia bucket de corte).
    const results = searchCatalog(catalog(), 'rio', 15);
    expect(results.map((item) => item.name)).toEqual(['Rio Selvagem']);
    expect(results[0].kind).toBe('movie');
  });

  it('acha por nome do canal, do filme e por grupo', () => {
    const cat = catalog();
    expect(searchCatalog(cat, 'leve', 15)[0]).toMatchObject({ kind: 'channel', name: 'Leve Hits' });
    expect(searchCatalog(cat, 'música', 15)[0]).toMatchObject({ kind: 'channel', name: 'Leve Hits' });
    expect(searchCatalog(cat, 'duna', 15)).toEqual([]);
  });

  it('limita a quantidade de resultados e prioriza o melhor nome', () => {
    const movies = Array.from({ length: 20 }, (_, index) => ({
      id: `movie:${index}`,
      name: `Filme ${index}`,
      group: 'Filmes',
      url: 'http://a/x.mp4'
    }));
    const results = searchCatalog(catalog({ movies }), 'filme', 15);
    expect(results).toHaveLength(15);
    expect(results[0].name).toBe('Filme 0');
  });

  it('exige ao menos 2 letras', () => {
    expect(searchCatalog(catalog(), 'r', 15)).toEqual([]);
  });
});
