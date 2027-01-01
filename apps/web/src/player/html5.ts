import type HlsJs from 'hls.js';
import type { PlayerAdapter, PlayerAttachOptions, PlayerCapabilities, PlayerSnapshot } from './adapter';
import { mixedContentError } from './mixedContent';
import { t } from '../i18n';

export type QualityPreference = 'auto' | 'high' | 'medium' | 'low';

/**
 * Player HTML5 para navegador, Android TV (WebView) e como fallback nas TVs.
 * hls.js é carregado sob demanda para manter o bundle inicial pequeno.
 */
export class Html5Player implements PlayerAdapter {
  onError?: (message: string) => void;
  onEnded?: () => void;

  private video: HTMLVideoElement | null = null;
  private hls: HlsJs | null = null;
  private live = false;
  private subtitleUrl: string | null = null;
  private subtitleTrack: HTMLTrackElement | null = null;
  private qualityPreference: QualityPreference = 'auto';
  private volume = 1;
  private loadTimer: number | undefined;
  /** Legenda escolhida (id hls.js ou null = desligada); undefined = ainda não escolhida. */
  private subtitleId: number | null | undefined;

  /** Preferência global de qualidade (Configurações); vale no HLS com múltiplos níveis. */
  setQualityPreference(value: QualityPreference): void {
    this.qualityPreference = value;
    if (this.hls) this.applyQualityPreference(this.hls);
  }

  private applyQualityPreference(hls: HlsJs): void {
    const preference = this.qualityPreference;
    if (preference === 'auto') {
      hls.autoLevelCapping = -1;
      return;
    }
    const maxHeight = preference === 'high' ? 1080 : preference === 'medium' ? 720 : 480;
    const levels = hls.levels ?? [];
    let cap = -1;
    for (let index = 0; index < levels.length; index += 1) {
      const height = levels[index]?.height ?? 0;
      if (height > 0 && height <= maxHeight) cap = Math.max(cap, index);
    }
    hls.autoLevelCapping = cap;
  }

  async attach(container: HTMLElement, url: string, options: PlayerAttachOptions): Promise<void> {
    const blocked = mixedContentError(url, typeof location === 'undefined' ? '' : location.protocol);
    if (blocked) {
      this.onError?.(blocked);
      return;
    }
    // MPEG-TS progressivo (URL .ts) não é suportado pelo elemento <video>.
    // Avisa em vez de falhar com a mensagem genérica; AVPlay/Media3 cuidam da TV.
    if (/\.ts(\?|$)/i.test(url) && !/\.m3u8(\?|$)/i.test(url)) {
      this.onError?.(t('player.tsUnsupported'));
      return;
    }
    this.live = options.live;
    const video = document.createElement('video');
    video.playsInline = true;
    video.setAttribute('playsinline', 'true');
    video.preload = 'auto';
    video.autoplay = true;
    // O Player chama setVolume(prefs.volume) antes do attach (quando o <video>
    // ainda não existe); o volume guardado precisa valer desde o primeiro som.
    video.volume = this.volume;
    container.appendChild(video);
    this.video = video;

    video.addEventListener('ended', () => this.onEnded?.());
    video.addEventListener('error', () => {
      this.onError?.('Não foi possível carregar o vídeo. Verifique a conexão ou tente outro canal.');
    });
    // Sem isto, um stream que nunca carrega (MSE/WebView que não abre o
    // MediaSource) deixa o player no indicador de carregamento para sempre.
    const loaded = () => window.clearTimeout(this.loadTimer);
    video.addEventListener('loadeddata', loaded, { once: true });
    video.addEventListener('playing', loaded, { once: true });
    this.loadTimer = window.setTimeout(() => {
      if (!this.video || this.video.readyState >= 2) return;
      this.onError?.('O canal não respondeu. Ele pode estar fora do ar.');
    }, 10000);

    const isHls = /\.m3u8(\?|$)/i.test(url);
    // HLS pelo hls.js (MSE) sempre que o WebView suportar: alguns Chromium
    // (ex.: WebView do emulador Tizen) anunciam HLS nativo em canPlayType(),
    // mas falham ao carregar com MEDIA_ERR_SRC_NOT_SUPPORTED. O HLS nativo
    // fica só para aparelhos sem MSE (Safari/iOS antigos).
    let usedHlsJs = false;
    if (isHls) {
      try {
        const module = await import('hls.js');
        const Hls = module.default;
        if (Hls.isSupported()) {
          const hls = new Hls({
            maxBufferLength: 24,
            maxMaxBufferLength: 40,
            backBufferLength: 30,
            capLevelToPlayerSize: true
          });
          hls.on(Hls.Events.ERROR, (_event, data) => {
            if (!data.fatal) return;
            this.onError?.(
              data.details === 'manifestLoadError'
                ? 'O canal não respondeu. Ele pode estar fora do ar.'
                : 'Falha na reprodução do stream. Tentando reconectar…'
            );
          });
          hls.on(Hls.Events.MANIFEST_PARSED, () => this.applyQualityPreference(hls));
          // O hls.js monta e remonta a lista de legendas depois do manifesto
          // (e ao trocar de nível); reaplica a legenda escolhida para a
          // preferência automática não se perder no primeiro carregamento.
          hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, () => this.syncSubtitle(hls));
          hls.on(Hls.Events.LEVEL_SWITCHED, () => this.syncSubtitle(hls));
          hls.loadSource(url);
          hls.attachMedia(video);
          this.hls = hls;
          this.applyQualityPreference(hls);
          usedHlsJs = true;
        }
      } catch {
        /* falha ao carregar o hls.js: tenta o HLS nativo */
      }
    }
    if (!usedHlsJs) {
      video.src = url;
    }

    if (options.startAt && options.startAt > 1) {
      const startAt = options.startAt;
      video.addEventListener(
        'loadedmetadata',
        () => {
          if (Number.isFinite(video.duration) && video.duration > startAt) video.currentTime = startAt;
        },
        { once: true }
      );
    }

    try {
      await video.play();
    } catch {
      /* autoplay bloqueado pelo navegador: o usuário aperta OK para iniciar */
    }
  }

  play(): void {
    void this.video?.play().catch(() => undefined);
  }

  pause(): void {
    this.video?.pause();
  }

  seek(seconds: number): void {
    const video = this.video;
    if (!video || this.live) return;
    const max = Number.isFinite(video.duration) ? video.duration - 0.5 : seconds;
    video.currentTime = Math.max(0, Math.min(seconds, max));
  }

  setVolume(value: number): void {
    this.volume = Math.max(0, Math.min(1, value));
    if (this.video) this.video.volume = this.volume;
  }

  getSnapshot(): PlayerSnapshot {
    const video = this.video;
    if (!video) return { currentTime: 0, duration: 0, paused: true, buffering: true, live: this.live };
    return {
      currentTime: video.currentTime || 0,
      duration: this.live ? 0 : Number.isFinite(video.duration) ? video.duration : 0,
      paused: video.paused,
      buffering: !video.paused && video.readyState < 3 && !video.ended,
      live: this.live
    };
  }

  getCapabilities(): PlayerCapabilities {
    const hls = this.hls;
    if (!hls) {
      return {
        audio: [],
        subtitles: Array.from(this.video?.textTracks ?? []).map((track, index) => ({
          id: index,
          label: track.label || track.language || `Legenda ${index + 1}`
        })),
        qualities: []
      };
    }
    return {
      audio: (hls.audioTracks ?? []).map((track, index) => ({
        id: index,
        label: track.name || track.lang || `Faixa ${index + 1}`
      })),
      subtitles: (hls.subtitleTracks ?? []).map((track, index) => ({
        id: index,
        label: track.name || track.lang || `Legenda ${index + 1}`
      })),
      qualities: (hls.levels ?? []).map((level, index) => ({
        id: index,
        label: level.height ? `${level.height}p` : `${Math.round((level.bitrate || 0) / 1000)} kbps`
      }))
    };
  }

  selectAudioTrack(id: number): void {
    if (this.hls) this.hls.audioTrack = id;
  }

  selectSubtitleTrack(id: number | null): void {
    this.subtitleId = id;
    if (this.hls) {
      this.applySubtitle(this.hls);
      return;
    }
    const tracks = this.video?.textTracks;
    if (!tracks) return;
    for (let index = 0; index < tracks.length; index += 1) {
      tracks[index].mode = index === id ? 'showing' : 'disabled';
    }
  }

  private applySubtitle(hls: HlsJs): void {
    const id = this.subtitleId;
    if (id === undefined) return;
    if (id !== null && (hls.subtitleTracks?.length ?? 0) === 0) return;
    hls.subtitleTrack = id ?? -1;
    hls.subtitleDisplay = id !== null;
  }

  /** Reaplica a legenda escolhida quando o hls.js reconstrói as faixas. */
  private syncSubtitle(hls: HlsJs): void {
    const id = this.subtitleId;
    if (id === undefined) return;
    if (id !== null && (hls.subtitleTracks?.length ?? 0) === 0) return;
    if (hls.subtitleTrack === (id ?? -1) && hls.subtitleDisplay === (id !== null)) return;
    this.applySubtitle(hls);
  }

  selectQuality(id: number): void {
    if (this.hls) this.hls.currentLevel = id;
  }

  /** Adiciona uma legenda externa já convertida para WebVTT (ver packages/core/subs/srt.ts). */
  addSubtitle(vtt: string, label = 'Legenda'): boolean {
    const video = this.video;
    if (!video || typeof URL === 'undefined' || typeof Blob === 'undefined') return false;
    this.removeSubtitle();
    const url = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
    const track = document.createElement('track');
    track.kind = 'subtitles';
    track.label = label;
    track.srclang = 'pt';
    track.src = url;
    track.default = true;
    video.appendChild(track);
    this.subtitleUrl = url;
    this.subtitleTrack = track;
    try {
      if (track.track) track.track.mode = 'showing';
    } catch {
      /* alguns WebViews só ativam após loadedmetadata */
    }
    return true;
  }

  private removeSubtitle(): void {
    this.subtitleTrack?.remove();
    this.subtitleTrack = null;
    if (this.subtitleUrl) {
      try {
        URL.revokeObjectURL(this.subtitleUrl);
      } catch {
        /* ignore */
      }
      this.subtitleUrl = null;
    }
  }

  destroy(): void {
    window.clearTimeout(this.loadTimer);
    this.removeSubtitle();
    const video = this.video;
    this.qualityPreference = 'auto';
    try {
      this.hls?.destroy();
    } catch {
      /* ignore */
    }
    this.hls = null;
    if (video) {
      try {
        video.pause();
        video.removeAttribute('src');
        video.load();
        video.remove();
      } catch {
        /* ignore */
      }
    }
    this.video = null;
  }
}
