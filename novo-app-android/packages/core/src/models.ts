import type { XmltvProgramme } from './parse/xmltv';

export type SourceKind = 'm3u' | 'xtream';

export interface Profile {
  id: string;
  name: string;
  kind: SourceKind;
  /** URL da lista M3U */
  url?: string;
  /** Servidor Xtream, ex.: http://provedor.tv:8080 */
  server?: string;
  username?: string;
  password?: string;
  /** URL opcional de EPG XMLTV (listas M3U) */
  epgUrl?: string;
  /** Perfil de demonstração com conteúdo público de teste. */
  demo?: boolean;
  createdAt: number;
}

export interface MediaItem {
  id: string;
  name: string;
  logo?: string;
  group?: string;
  plot?: string;
  year?: number;
  rating?: string;
  duration?: number;
}

export interface Channel extends MediaItem {
  number?: number;
  tvgId?: string;
  url: string;
  /** Dias de catch-up oferecidos pelo provedor Xtream; ausente = sem arquivo. */
  archiveDays?: number;
}

export interface Movie extends MediaItem {
  url: string;
  added?: number;
}

export interface Episode {
  id: string;
  title: string;
  season: number;
  episode: number;
  url: string;
  plot?: string;
  duration?: number;
  logo?: string;
}

export interface Season {
  number: number;
  episodes: Episode[];
}

export interface Serie extends MediaItem {
  seasons: Season[];
  added?: number;
}

export interface Catalog {
  channels: Channel[];
  movies: Movie[];
  series: Serie[];
  groups: {
    live: string[];
    movies: string[];
    series: string[];
  };
  loadedAt: number;
  /** Presente quando parte do catálogo depende do provedor (ex.: episódios Xtream). */
  partial?: boolean;
  /** Lista M3U cortada pelo limite de tamanho/entradas (carregada em parte). */
  truncated?: boolean;
  /** Seções que falharam ao carregar (ex.: canais, filmes, séries). */
  warnings?: string[];
}

export type MediaKind = 'channel' | 'movie' | 'episode';

export interface HistoryEntry {
  /** chave única: `${kind}:${refId}` */
  id: string;
  kind: MediaKind;
  refId: string;
  title: string;
  subtitle?: string;
  poster?: string;
  position: number;
  duration: number;
  updatedAt: number;
  /** Perfil dono do registro; ausente em dados antigos (migrado na leitura). */
  profileId?: string;
  seriesId?: string;
  season?: number;
  episode?: number;
}

export interface EpgData {
  channels: Record<string, string>;
  programmes: XmltvProgramme[];
  fetchedAt: number;
  /** Verdadeiro quando o download ou o teto de 30 mil programas cortou o guia. */
  truncated?: boolean;
}

export interface SearchResult {
  id: string;
  kind: 'channel' | 'movie' | 'serie';
  name: string;
  subtitle?: string;
  poster?: string;
  score: number;
}

export interface Preferences {
  locale: 'pt-BR' | 'en' | 'es';
  quality: 'auto' | 'high' | 'medium' | 'low';
  subtitles: boolean;
  autoplayNext: boolean;
  parentalEnabled: boolean;
  /** Classificação máxima liberada sem PIN, ex.: 14 */
  parentalMaxRating: number;
  darkMode: boolean;
  sounds: boolean;
  volume: number;
  blockedGroups: string[];
}

export const DEFAULT_PREFERENCES: Preferences = {
  locale: 'pt-BR',
  quality: 'auto',
  subtitles: true,
  autoplayNext: true,
  parentalEnabled: false,
  parentalMaxRating: 14,
  darkMode: false,
  sounds: false,
  volume: 0.8,
  blockedGroups: []
};
