import type { PlayerAdapter, PlayerAttachOptions, PlayerCapabilities, PlayerSnapshot } from './adapter';
import { platform } from '../platform';
import { mixedContentError } from './mixedContent';

interface AvPlayApi {
  open(url: string): void;
  close(): void;
  prepareAsync(success: () => void, error: (error: unknown) => void): void;
  play(): void;
  pause(): void;
  stop(): void;
  seekTo(milliseconds: number): void;
  getCurrentTime(): number;
  getDuration(): number;
  setDisplayRect(x: number, y: number, width: number, height: number): void;
  setListener(listener: Record<string, (...args: unknown[]) => void>): void;
  setVolume?(value: number): void;
}

export function getAvPlay(): AvPlayApi | null {
  if (typeof window === 'undefined') return null;
  const scope = window as unknown as {
    avplay?: AvPlayApi;
    webapis?: { avplay?: AvPlayApi };
    webOS?: { avplay?: AvPlayApi };
  };
  const candidates = [scope.webapis?.avplay, scope.avplay, scope.webOS?.avplay];
  for (const candidate of candidates) {
    if (candidate && typeof candidate.open === 'function') return candidate;
  }
  return null;
}

/**
 * Player nativo das TVs (AVPlay). Usa a pipeline de mídia da plataforma, que é
 * mais leve e necessária para DRM. Requer validação em TV real (ver docs/RISKS.md).
 */
export class AvPlayPlayer implements PlayerAdapter {
  onError?: (message: string) => void;
  onEnded?: () => void;

  private api: AvPlayApi;
  private paused = true;
  private buffering = true;
  private currentTime = 0;
  private duration = 0;
  private volume = 1;
  private live = false;
  private container: HTMLElement | null = null;
  private objectEl: HTMLObjectElement | null = null;

  constructor(api: AvPlayApi) {
    this.api = api;
  }

  private resize = (): void => {
    try {
      const box = this.container?.getBoundingClientRect();
      if (box && box.width > 0 && box.height > 0) {
        this.api.setDisplayRect(box.left, box.top, box.width, box.height);
        return;
      }
      this.api.setDisplayRect(0, 0, window.innerWidth, window.innerHeight);
    } catch {
      /* ignore */
    }
  };

  async attach(container: HTMLElement, url: string, options: PlayerAttachOptions): Promise<void> {
    const blocked = mixedContentError(url, typeof location === 'undefined' ? '' : location.protocol);
    if (blocked) {
      this.onError?.(blocked);
      return;
    }
    this.live = options.live;
    this.container = container;

    // O AVPlay desenha o vídeo em uma camada nativa ATRÁS da página web (Tizen).
    // Sem deixar html/body/.player transparentes (CSS data-native-video), o vídeo
    // fica escondido: toca o áudio e a tela permanece preta.
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.dataset.nativeVideo = 'true';
    }

    // Tizen exige um elemento <object type="application/avplayer"> como plano de vídeo.
    if (platform === 'tizen' && !this.objectEl) {
      const object = document.createElement('object');
      object.setAttribute('type', 'application/avplayer');
      object.setAttribute('aria-hidden', 'true');
      object.style.cssText =
        'position:absolute;top:0;right:0;bottom:0;left:0;width:100%;height:100%;background:transparent';
      container.appendChild(object);
      this.objectEl = object as HTMLObjectElement;
    }

    this.resize();
    window.addEventListener('resize', this.resize);

    this.api.open(url);
    this.api.setListener({
      onbufferingstart: () => {
        this.buffering = true;
      },
      onbufferingprogress: () => {
        this.buffering = true;
      },
      onbufferingcomplete: () => {
        this.buffering = false;
      },
      oncurrentplaytime: (time: unknown) => {
        this.currentTime = Number(time) / 1000;
      },
      onstreamcompleted: () => {
        this.onEnded?.();
      },
      onerror: () => {
        this.onError?.('Falha na reprodução. O canal pode estar fora do ar.');
      },
      onevent: () => undefined
    });

    await new Promise<void>((resolve, reject) => {
      this.api.prepareAsync(() => {
        try {
          if (options.startAt && options.startAt > 1) this.api.seekTo(options.startAt * 1000);
          this.api.setVolume?.(this.volume);
          this.api.play();
          this.paused = false;
          resolve();
        } catch (error) {
          reject(error);
        }
      }, reject);
    });
  }

  play(): void {
    try {
      this.api.play();
      this.paused = false;
    } catch {
      /* ignore */
    }
  }

  pause(): void {
    try {
      this.api.pause();
      this.paused = true;
    } catch {
      /* ignore */
    }
  }

  seek(seconds: number): void {
    if (this.live) return;
    try {
      this.api.seekTo(Math.max(0, seconds) * 1000);
    } catch {
      /* ignore */
    }
  }

  setVolume(value: number): void {
    this.volume = Math.max(0, Math.min(1, value));
    try {
      this.api.setVolume?.(this.volume);
    } catch {
      /* ignore */
    }
  }

  getSnapshot(): PlayerSnapshot {
    let duration = this.duration;
    try {
      const reported = this.api.getDuration() / 1000;
      if (Number.isFinite(reported) && reported > 0) duration = reported;
    } catch {
      /* ignore */
    }
    let current = this.currentTime;
    try {
      const reported = this.api.getCurrentTime() / 1000;
      if (Number.isFinite(reported) && reported >= 0) current = reported;
    } catch {
      /* ignore */
    }
    return {
      currentTime: current,
      duration: this.live ? 0 : duration,
      paused: this.paused,
      buffering: this.buffering,
      live: this.live
    };
  }

  getCapabilities(): PlayerCapabilities {
    return { audio: [], subtitles: [], qualities: [] };
  }

  selectAudioTrack(): void {
    /* AVPlay não expõe troca de faixas de forma padronizada entre fabricantes */
  }

  selectSubtitleTrack(): void {
    /* legendas do AVPlay exigem conteúdo embutido; ver docs/RISKS.md */
  }

  selectQuality(): void {
    /* adaptação automática pela própria TV */
  }

  destroy(): void {
    window.removeEventListener('resize', this.resize);
    try {
      this.api.stop();
      this.api.close();
    } catch {
      /* ignore */
    }
    if (typeof document !== 'undefined' && document.documentElement) {
      delete document.documentElement.dataset.nativeVideo;
    }
    this.objectEl?.remove();
    this.objectEl = null;
    this.container = null;
  }
}
