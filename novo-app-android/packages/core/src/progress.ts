import type { Episode, HistoryEntry, Season, Serie } from './models';

export const FINISHED_RATIO = 0.95;

export function isFinished(position?: number, duration?: number): boolean {
  if (!position || !duration || duration <= 0) return false;
  return position / duration >= FINISHED_RATIO;
}

/** Posição de retomada: 0 quando o conteúdo já foi concluído. */
export function resumePosition(entry?: Pick<HistoryEntry, 'position' | 'duration'> | null): number {
  if (!entry) return 0;
  if (isFinished(entry.position, entry.duration)) return 0;
  return Math.max(0, entry.position - 2);
}

export function nextEpisode(serie: Pick<Serie, 'seasons'>, season: number, episode: number): Episode | null {
  const ordered = orderedEpisodes(serie.seasons);
  const index = ordered.findIndex((item) => item.season === season && item.episode === episode);
  if (index < 0) return null;
  return ordered[index + 1] ?? null;
}

export function orderedEpisodes(seasons: Season[]): Episode[] {
  return [...seasons]
    .sort((a, b) => a.number - b.number)
    .flatMap((season) => [...season.episodes].sort((a, b) => a.episode - b.episode));
}

export function nextEpisodeToWatch(serie: Pick<Serie, 'id' | 'seasons'>, history: HistoryEntry[]): Episode | null {
  const ordered = orderedEpisodes(serie.seasons);
  if (ordered.length === 0) return null;
  const watched = new Set(
    history
      .filter((entry) => entry.kind === 'episode' && entry.seriesId === serie.id)
      .filter((entry) => isFinished(entry.position, entry.duration))
      .map((entry) => entry.refId)
  );
  return ordered.find((episode) => !watched.has(episode.id)) ?? null;
}
