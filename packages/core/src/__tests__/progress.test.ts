import { describe, expect, it } from 'vitest';
import { nextEpisode, nextEpisodeToWatch, resumePosition } from '../progress';
import type { HistoryEntry, Serie } from '../models';

const serie: Serie = {
  id: 's1',
  name: 'Série Teste',
  seasons: [
    {
      number: 1,
      episodes: [
        { id: 'e1', title: 'Piloto', season: 1, episode: 1, url: 'https://a/1.mp4' },
        { id: 'e2', title: 'Parte 2', season: 1, episode: 2, url: 'https://a/2.mp4' }
      ]
    },
    {
      number: 2,
      episodes: [{ id: 'e3', title: 'Temporada nova', season: 2, episode: 1, url: 'https://a/3.mp4' }]
    }
  ]
};

function entry(partial: Partial<HistoryEntry>): HistoryEntry {
  return {
    id: 'episode:x',
    kind: 'episode',
    refId: 'e1',
    title: 'Piloto',
    position: 0,
    duration: 100,
    updatedAt: 0,
    seriesId: 's1',
    ...partial
  };
}

describe('retomada de reprodução', () => {
  it('volta 2 segundos ao retomar', () => {
    expect(resumePosition({ position: 30, duration: 100 })).toBe(28);
  });

  it('não retoma conteúdo concluído', () => {
    expect(resumePosition({ position: 99, duration: 100 })).toBe(0);
    expect(resumePosition(null)).toBe(0);
  });

  it('avança para o próximo episódio entre temporadas', () => {
    expect(nextEpisode(serie, 1, 2)?.id).toBe('e3');
    expect(nextEpisode(serie, 2, 1)).toBeNull();
  });

  it('escolhe o primeiro episódio não concluído', () => {
    const watched = [entry({ refId: 'e1', position: 100, duration: 100 })];
    expect(nextEpisodeToWatch(serie, watched)?.id).toBe('e2');
    expect(nextEpisodeToWatch(serie, [])?.id).toBe('e1');
  });
});
