import type { PlayerAdapter, PlayerAttachOptions, PlayerCapabilities, PlayerSnapshot } from './adapter';
import { mixedContentError } from './mixedContent';

/** Ponte exposta pelo casco Android TV (MainActivity.NativeBridge). */
export interface NativePlayerBridge {
  open(url: string, live: boolean, startAtSeconds: number): void;
  play(): void;
  pause(): void;
  seek(seconds: number): void;
  setVolume(value: number): void;
  stop(): void;
  state(): string;
  /** Faixas embutidas (áudio, legendas, qualidades) em JSON; opcional em cascos antigos. */
  capabilities?(): string;
  selectAudio?(id: number): void;
  /** id < 0 desliga as legendas. */
  selectSubtitle?(id: number): void;
  /** id < 0 volta à qualidade automática. */
  selectQuality?(id: number): void;
  /** Se o aparelho decodifica HEVC Main10 4K (filmes 4K do provedor). */
  supportsHevc4k?(): boolean;
}

interface NativeState {
  currentTime?: number;
  duration?: number;
  paused?: boolean;
  buffering?: boolean;
  live?: boolean;
}

export function getNativeBridge(): NativePlayerBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { LeveIPTVNative?: Partial<NativePlayerBridge> }).LeveIPTVNative;
  if (!bridge || typeof bridge.open !== 'function' || typeof bridge.state !== 'function') return null;
  return bridge as NativePlayerBridge;
}

/**
 * Player nativo da Android TV: Media3/ExoPlayer desenha o vídeo atrás da
 * WebView. Reproduz MPEG-TS, HLS e MP4 sem o hls.js, com menos CPU e memória.
 * A ponte é assíncrona; o estado é lido por polling via state().
 */
export class NativePlayer implements PlayerAdapter {
  onError?: (message: string, code?: number) => void;
  onEnded?: () => void;

  private bridge: NativePlayerBridge;
  private live = false;
  private volume = 1;
  private active = false;

  constructor(bridge: NativePlayerBridge) {
    this.bridge = bridge;
  }

  private onNativeEvent = (event: Event): void => {
    const detail = (event as CustomEvent<{ type?: string; message?: string; code?: number }>).detail;
    if (!detail) return;
    if (detail.type === 'ended') {
      this.onEnded?.();
    } else if (detail.type === 'error') {
      const message = detail.message || 'Falha na reprodução. O canal pode estar fora do ar.';
      if (typeof detail.code === 'number') this.onError?.(message, detail.code);
      else this.onError?.(message);
    }
  };

  async attach(_container: HTMLElement, url: string, options: PlayerAttachOptions): Promise<void> {
    const blocked = mixedContentError(url, typeof location === 'undefined' ? '' : location.protocol);
    if (blocked) {
      this.onError?.(blocked);
      return;
    }
    this.live = options.live;
    this.active = true;
    if (typeof window !== 'undefined') {
      window.addEventListener('leveiptv:native-player', this.onNativeEvent);
    }
    // Deixa a área do player transparente para o vídeo nativo aparecer atrás da WebView.
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.dataset.nativeVideo = 'true';
    }
    try {
      this.bridge.setVolume(this.volume);
      this.bridge.open(url, options.live, options.startAt ?? 0);
    } catch {
      this.active = false;
      this.onError?.('Não foi possível abrir o player nativo.');
    }
  }

  play(): void {
    try {
      this.bridge.play();
    } catch {
      /* ignore */
    }
  }

  pause(): void {
    try {
      this.bridge.pause();
    } catch {
      /* ignore */
    }
  }

  seek(seconds: number): void {
    if (this.live) return;
    try {
      this.bridge.seek(Math.max(0, seconds));
    } catch {
      /* ignore */
    }
  }

  setVolume(value: number): void {
    this.volume = Math.max(0, Math.min(1, value));
    try {
      this.bridge.setVolume(this.volume);
    } catch {
      /* ignore */
    }
  }

  getSnapshot(): PlayerSnapshot {
    try {
      const state = JSON.parse(this.bridge.state()) as NativeState;
      return {
        currentTime: Number(state.currentTime) || 0,
        duration: this.live ? 0 : Number(state.duration) || 0,
        paused: Boolean(state.paused),
        buffering: Boolean(state.buffering),
        live: this.live
      };
    } catch {
      return { currentTime: 0, duration: 0, paused: true, buffering: false, live: this.live };
    }
  }

  getCapabilities(): PlayerCapabilities {
    try {
      const raw = this.bridge.capabilities?.();
      if (!raw) return { audio: [], subtitles: [], qualities: [] };
      const parsed = JSON.parse(raw) as Partial<PlayerCapabilities>;
      return {
        audio: Array.isArray(parsed.audio) ? parsed.audio : [],
        subtitles: Array.isArray(parsed.subtitles) ? parsed.subtitles : [],
        qualities: Array.isArray(parsed.qualities) ? parsed.qualities : []
      };
    } catch {
      return { audio: [], subtitles: [], qualities: [] };
    }
  }

  selectAudioTrack(id: number): void {
    try {
      this.bridge.selectAudio?.(id);
    } catch {
      /* ignore */
    }
  }

  selectSubtitleTrack(id: number | null): void {
    try {
      this.bridge.selectSubtitle?.(id ?? -1);
    } catch {
      /* ignore */
    }
  }

  selectQuality(id: number): void {
    try {
      this.bridge.selectQuality?.(id);
    } catch {
      /* ignore */
    }
  }

  destroy(): void {
    this.active = false;
    if (typeof window !== 'undefined') {
      window.removeEventListener('leveiptv:native-player', this.onNativeEvent);
    }
    if (typeof document !== 'undefined' && document.documentElement) {
      delete document.documentElement.dataset.nativeVideo;
    }
    try {
      this.bridge.stop();
    } catch {
      /* ignore */
    }
  }
}
