export interface PlayerTrack {
  id: number;
  label: string;
}

export interface PlayerCapabilities {
  audio: PlayerTrack[];
  subtitles: PlayerTrack[];
  qualities: PlayerTrack[];
}

export interface PlayerSnapshot {
  currentTime: number;
  duration: number;
  paused: boolean;
  buffering: boolean;
  live: boolean;
}

export interface PlayerAttachOptions {
  startAt?: number;
  live: boolean;
}

export interface PlayerAdapter {
  /** code: código do erro no player nativo (Media3), quando disponível. */
  onError?: (message: string, code?: number) => void;
  onEnded?: () => void;
  attach(container: HTMLElement, url: string, options: PlayerAttachOptions): Promise<void>;
  play(): void;
  pause(): void;
  seek(seconds: number): void;
  setVolume(value: number): void;
  getSnapshot(): PlayerSnapshot;
  getCapabilities(): PlayerCapabilities;
  selectAudioTrack(id: number): void;
  selectSubtitleTrack(id: number | null): void;
  selectQuality(id: number): void;
  destroy(): void;
}
