import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  formatClock,
  formatPlaybackTime,
  nextEpisode,
  programmeAt,
  progressRatio,
  resumePosition,
  type Episode,
  type Serie
} from '@leveiptv/core';
import { back, replace, route, type Route } from '../navigation/router';
import {
  activeProfile,
  catalog,
  epg,
  findChannel,
  findEpisode,
  findMovie,
  historyEntry,
  prefs,
  saveProgress,
  updatePrefs
} from '../store';
import { AvPlayPlayer } from '../player/avplay';
import {
  createPlayerAdapter,
  Html5Player,
  type PlayerAdapter,
  type PlayerCapabilities,
  type PlayerSnapshot
} from '../player';
import { Focusable } from '../components/Focusable';
import { Modal } from '../components/Modal';
import { timeshiftUrl } from '../data/repository';
import { requireParental } from '../ui/parental';
import { t } from '../i18n';
import { playerDiagnostics } from '../platform';

type PlayerRoute = Extract<Route, { name: 'player' }>;

interface MediaInfo {
  url: string;
  title: string;
  subtitle: string;
  poster?: string;
  live: boolean;
  duration: number;
  serie?: Serie;
  episode?: Episode;
  catchup?: boolean;
}

function sameSnapshot(a: PlayerSnapshot, b: PlayerSnapshot): boolean {
  return (
    a.currentTime === b.currentTime &&
    a.duration === b.duration &&
    a.paused === b.paused &&
    a.buffering === b.buffering &&
    a.live === b.live
  );
}

function sameCapabilities(a: PlayerCapabilities, b: PlayerCapabilities): boolean {
  if (
    a.audio.length !== b.audio.length ||
    a.subtitles.length !== b.subtitles.length ||
    a.qualities.length !== b.qualities.length
  ) {
    return false;
  }
  for (let index = 0; index < a.audio.length; index += 1) {
    if (a.audio[index].id !== b.audio[index].id || a.audio[index].label !== b.audio[index].label) return false;
  }
  for (let index = 0; index < a.subtitles.length; index += 1) {
    if (a.subtitles[index].id !== b.subtitles[index].id || a.subtitles[index].label !== b.subtitles[index].label)
      return false;
  }
  for (let index = 0; index < a.qualities.length; index += 1) {
    if (a.qualities[index].id !== b.qualities[index].id || a.qualities[index].label !== b.qualities[index].label)
      return false;
  }
  return true;
}

export function PlayerScreen() {
  const current = route.value;
  if (current.name !== 'player') return null;
  return <PlayerView current={current} />;
}

function PlayerView({ current }: { current: PlayerRoute }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const adapterRef = useRef<PlayerAdapter | null>(null);
  const activityRef = useRef(0);
  const visibleRef = useRef(true);
  const retriesRef = useRef(0);
  const loadedUrlRef = useRef<string | null>(null);
  const subtitleAppliedRef = useRef(false);
  const digitsRef = useRef('');
  const digitTimer = useRef<number | undefined>(undefined);

  const [snapshot, setSnapshot] = useState<PlayerSnapshot>({
    currentTime: 0,
    duration: 0,
    paused: false,
    buffering: true,
    live: current.kind === 'channel'
  });
  const [overlayVisible, setOverlayVisible] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [capabilities, setCapabilities] = useState<PlayerCapabilities>({ audio: [], subtitles: [], qualities: [] });
  const [menu, setMenu] = useState<'audio' | 'subtitle' | 'quality' | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [volume, setVolume] = useState(prefs.value.volume);

  const media = useMemo<MediaInfo | null>(() => {
    const cat = catalog.value;
    if (!cat) return null;

    if (current.kind === 'channel') {
      const channel = findChannel(current.refId);
      if (!channel) return null;
      const data = epg.value;
      const key = channel.tvgId && data?.channels[channel.tvgId] ? channel.tvgId : channel.id;
      if (current.catchupStart !== undefined) {
        const profile = activeProfile.value;
        const url = profile
          ? timeshiftUrl(profile, channel, current.catchupStart, current.catchupDuration ?? 60)
          : null;
        if (url) {
          const past = data ? programmeAt(data.programmes, key, current.catchupStart) : null;
          return {
            url,
            title: channel.name,
            subtitle: past
              ? `${t('player.replay')} · ${past.title} · ${formatClock(past.start)}–${formatClock(past.stop)}`
              : t('player.replay'),
            poster: channel.logo,
            live: false,
            duration: (current.catchupDuration ?? 60) * 60,
            catchup: true
          };
        }
      }
      const now = data ? programmeAt(data.programmes, key, Date.now()) : null;
      return {
        url: channel.url,
        title: channel.name,
        subtitle: now ? `${now.title} · ${formatClock(now.start)}–${formatClock(now.stop)}` : (channel.group ?? ''),
        poster: channel.logo,
        live: true,
        duration: 0
      };
    }

    if (current.kind === 'movie') {
      const movie = findMovie(current.refId);
      if (!movie) return null;
      return {
        url: movie.url,
        title: movie.name,
        subtitle: movie.year ? String(movie.year) : (movie.group ?? ''),
        poster: movie.logo,
        live: false,
        duration: movie.duration ?? 0
      };
    }

    const found = current.seriesId ? findEpisode(current.seriesId, current.refId) : null;
    if (!found) return null;
    return {
      url: found.episode.url,
      title: found.episode.title,
      subtitle: `${found.serie.name} · T${found.episode.season} E${found.episode.episode}`,
      poster: found.episode.logo ?? found.serie.logo,
      live: false,
      duration: found.episode.duration ?? 0,
      serie: found.serie,
      episode: found.episode
    };
  }, [current, catalog.value, epg.value, activeProfile.value]);

  const upcoming = useMemo<Episode | null>(() => {
    if (!media?.serie || !media.episode) return null;
    return nextEpisode(media.serie, media.episode.season, media.episode.episode);
  }, [media]);

  // Refs mantêm os manipuladores de teclado estáveis: o efeito de listeners
  // não é recriado a cada atualização do estado (antes, a cada 600 ms).
  const snapshotRef = useRef(snapshot);
  const stateRef = useRef({ current, media, upcoming });
  useEffect(() => {
    snapshotRef.current = snapshot;
    stateRef.current = { current, media, upcoming };
  });

  const togglePlay = () => {
    const adapter = adapterRef.current;
    if (!adapter) return;
    if (snapshotRef.current.paused) adapter.play();
    else adapter.pause();
  };

  const seekBy = (delta: number) => {
    const mediaNow = stateRef.current.media;
    if (!mediaNow || mediaNow.live) return;
    const adapter = adapterRef.current;
    if (!adapter) return;
    const current = snapshotRef.current;
    const limit = current.duration > 0 ? Math.max(0, current.duration - 0.5) : Number.POSITIVE_INFINITY;
    const target = Math.min(limit, Math.max(0, current.currentTime + delta));
    adapter.seek(target);
    // Atualiza a posição na hora: apertos seguidos antes do próximo poll de
    // 600 ms precisam acumular o salto, e não mirar todos no mesmo ponto antigo.
    snapshotRef.current = { ...current, currentTime: target };
    setSnapshot(snapshotRef.current);
    setOverlayVisible(true);
    activityRef.current = Date.now();
  };

  const changeVolume = (delta: number) => {
    const next = Math.max(0, Math.min(1, Number((volume + delta).toFixed(2))));
    setVolume(next);
    updatePrefs({ volume: next });
    adapterRef.current?.setVolume(next);
  };

  const playNext = () => {
    const mediaNow = stateRef.current.media;
    const next = stateRef.current.upcoming;
    if (!mediaNow?.serie || !next) return;
    setCountdown(null);
    replace({
      name: 'player',
      kind: 'episode',
      refId: next.id,
      seriesId: mediaNow.serie.id,
      season: next.season,
      episode: next.episode
    });
  };

  const zapBy = (direction: 1 | -1) => {
    const currentNow = stateRef.current.current;
    if (currentNow.kind !== 'channel') return;
    const channels = catalog.value?.channels ?? [];
    if (channels.length === 0) return;
    const index = channels.findIndex((channel) => channel.id === currentNow.refId);
    const target = channels[(index + direction + channels.length) % channels.length];
    if (!target) return;
    void requireParental(undefined, target.group).then((allowed) => {
      if (allowed) replace({ name: 'player', kind: 'channel', refId: target.id });
    });
  };

  const applySubtitlePreference = (adapter: PlayerAdapter, caps: PlayerCapabilities): void => {
    subtitleAppliedRef.current = true;
    if (!prefs.value.subtitles) {
      adapter.selectSubtitleTrack(null);
      return;
    }
    const preferred = caps.subtitles.find((track) => /^pt/i.test(track.label)) ?? caps.subtitles[0];
    if (preferred) adapter.selectSubtitleTrack(preferred.id);
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !media) return;
    let disposed = false;
    let adapter: PlayerAdapter | null = null;

    // Reinicia o contador só ao trocar de mídia. Antes, cada nova tentativa
    // zerava o contador e o player reconectava para sempre sem mostrar erro.
    if (loadedUrlRef.current !== media.url) {
      loadedUrlRef.current = media.url;
      retriesRef.current = 0;
    }
    subtitleAppliedRef.current = false;

    const handleEnded = () => {
      if (current.kind === 'episode' && upcoming && prefs.value.autoplayNext) {
        setOverlayVisible(true);
        setCountdown(10);
        return;
      }
      back();
    };

    // Conta falhas reportadas neste efeito: um erro síncrono do attach (ex.: URL
    // .ts no player web ou conteúdo misto) não pode ser apagado pelo sucesso do boot.
    let errorEpoch = 0;

    const reportError = (message: string) => {
      if (disposed) return;
      errorEpoch += 1;
      if (retriesRef.current < 3) {
        retriesRef.current += 1;
        setNotice(t('player.reconnecting'));
        window.setTimeout(() => {
          if (!disposed) setReloadToken((token) => token + 1);
        }, 1200 * retriesRef.current);
        return;
      }
      setNotice(null);
      setError(message);
    };

    const startAt = media.catchup ? 0 : resumePosition(historyEntry(current.kind, current.refId));

    const attach = async (instance: PlayerAdapter): Promise<void> => {
      instance.onError = reportError;
      instance.onEnded = handleEnded;
      instance.setVolume(prefs.value.volume);
      await instance.attach(container, media.url, { startAt, live: media.live });
    };

    const boot = async () => {
      adapter = createPlayerAdapter();
      // Preferência de qualidade antes do loadSource: sem isto o primeiro
      // fragmento ainda usa o ABR automático e pode vir em resolução maior.
      if (adapter instanceof Html5Player) adapter.setQualityPreference(prefs.value.quality);
      const epoch = errorEpoch;
      try {
        await attach(adapter);
      } catch (firstError) {
        const firstMessage = firstError instanceof Error ? firstError.message : '';
        // O AVPlay é o caminho da TV real: se ele recusar o stream, o <video> do
        // WebView não toca MPEG-TS (.ts). Mostra o erro do AVPlay direto.
        if (adapter instanceof AvPlayPlayer) {
          try {
            adapter.destroy();
          } catch {
            /* ignore */
          }
          if (!disposed) setError(firstMessage || t('player.errorTitle'));
          return;
        }
        try {
          adapter.destroy();
        } catch {
          /* ignore */
        }
        const fallback = new Html5Player();
        fallback.setQualityPreference(prefs.value.quality);
        adapter = fallback;
        try {
          await attach(fallback);
        } catch {
          if (!disposed) setError(firstMessage || t('player.errorTitle'));
          return;
        }
      }
      if (disposed) {
        adapter.destroy();
        return;
      }
      adapterRef.current = adapter;
      if (adapter instanceof Html5Player) adapter.setQualityPreference(prefs.value.quality);
      const caps = adapter.getCapabilities();
      setCapabilities((previous) => (sameCapabilities(previous, caps) ? previous : caps));
      if (!subtitleAppliedRef.current && caps.subtitles.length > 0) applySubtitlePreference(adapter, caps);
      if (errorEpoch === epoch) {
        setError(null);
        setNotice(null);
      }
    };

    void boot();

    const poll = window.setInterval(() => {
      const active = adapterRef.current;
      if (!active) return;
      const next = active.getSnapshot();
      // Reprodução estável zera as tentativas de reconexão.
      if (next.currentTime > 1 && !next.buffering) retriesRef.current = 0;
      setSnapshot((previous) => (sameSnapshot(previous, next) ? previous : next));
      const caps = active.getCapabilities();
      setCapabilities((previous) => (sameCapabilities(previous, caps) ? previous : caps));
      if (!subtitleAppliedRef.current && caps.subtitles.length > 0) applySubtitlePreference(active, caps);
    }, 600);

    const save = window.setInterval(() => {
      const active = adapterRef.current;
      if (!active || media.catchup) return;
      const state = active.getSnapshot();
      if (state.currentTime < 1) return;
      saveProgress({
        kind: current.kind,
        refId: current.refId,
        title: media.title,
        subtitle: media.subtitle,
        poster: media.poster,
        position: state.currentTime,
        duration: state.duration || media.duration,
        seriesId: current.kind === 'episode' ? current.seriesId : undefined,
        season: current.season,
        episode: current.episode
      });
    }, 5000);

    return () => {
      disposed = true;
      window.clearInterval(poll);
      window.clearInterval(save);
      const active = adapterRef.current;
      if (active) {
        const state = active.getSnapshot();
        if (!media.catchup && state.currentTime > 1) {
          saveProgress({
            kind: current.kind,
            refId: current.refId,
            title: media.title,
            subtitle: media.subtitle,
            poster: media.poster,
            position: state.currentTime,
            duration: state.duration || media.duration,
            seriesId: current.kind === 'episode' ? current.seriesId : undefined,
            season: current.season,
            episode: current.episode
          });
        }
        active.destroy();
      }
      adapterRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [media?.url, reloadToken]);

  useEffect(() => {
    visibleRef.current = overlayVisible;
  }, [overlayVisible]);

  useEffect(() => {
    activityRef.current = Date.now();
  }, []);

  useEffect(() => {
    document.body.dataset.playerActive = 'true';
    return () => {
      delete document.body.dataset.playerActive;
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (menu) return;
      if (Date.now() - activityRef.current > 4000) setOverlayVisible(false);
    }, 500);
    return () => window.clearInterval(timer);
  }, [menu]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      overlayRef.current?.querySelector<HTMLElement>('[data-autofocus="true"]')?.focus();
    }, 120);
    return () => window.clearTimeout(timer);
  }, []);

  // Com os controles ocultos, os botões continuam no DOM: sem tirar o foco, o OK
  // do controle acionava o botão invisível ("Voltar") e fechava o canal.
  useEffect(() => {
    if (overlayVisible) return;
    const active = document.activeElement as HTMLElement | null;
    if (active && overlayRef.current?.contains(active)) active.blur();
  }, [overlayVisible]);

  // Com o erro na tela, o foco vai para "Tentar novamente" (antes ficava no body
  // e o OK reabria os controles escondidos atrás do erro).
  useEffect(() => {
    if (!error) return;
    setOverlayVisible(false);
    window.setTimeout(() => {
      document.querySelector<HTMLElement>('.player__error [data-autofocus="true"]')?.focus();
    }, 60);
  }, [error]);

  // Ao fechar um menu (áudio, legendas, qualidade) o foco ficava no body e o
  // OK do controle não fazia nada até mover uma seta: devolve o foco ao botão
  // principal do overlay.
  useEffect(() => {
    if (menu || !visibleRef.current) return;
    window.setTimeout(() => {
      overlayRef.current?.querySelector<HTMLElement>('[data-autofocus="true"]')?.focus();
    }, 40);
  }, [menu]);

  // O aviso "A seguir" nasce com o overlay escondido e o foco no body: o OK do
  // controle não o alcançava. Foca "Assistir agora" assim que o aviso aparece;
  // ao cancelar, devolve o foco ao botão principal do overlay.
  useEffect(() => {
    if (error) return;
    if (countdown !== null) {
      if (!upcoming) return;
      const timer = window.setTimeout(() => {
        document.querySelector<HTMLElement>('.player__next [data-autofocus="true"]')?.focus();
      }, 60);
      return () => window.clearTimeout(timer);
    }
    if (!visibleRef.current) return;
    const active = document.activeElement as HTMLElement | null;
    if (active && active !== document.body) return;
    const timer = window.setTimeout(() => {
      overlayRef.current?.querySelector<HTMLElement>('[data-autofocus="true"]')?.focus();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [countdown, error]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      playNext();
      return;
    }
    const timer = window.setTimeout(() => setCountdown((value) => (value === null ? null : value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [countdown, upcoming]);

  useEffect(() => {
    const showControls = () => {
      // O erro cobre os controles: não reabre o overlay por trás dele.
      if (document.querySelector('.player__error')) return;
      activityRef.current = Date.now();
      setOverlayVisible(true);
      window.setTimeout(() => {
        overlayRef.current?.querySelector<HTMLElement>('[data-autofocus="true"]')?.focus();
      }, 40);
    };

    const bump = () => {
      activityRef.current = Date.now();
      if (!visibleRef.current) showControls();
    };

    const onMedia = (event: Event) => {
      const action = (event as CustomEvent<string>).detail;
      if (action === 'play-pause') togglePlay();
      else if (action === 'play') adapterRef.current?.play();
      else if (action === 'pause') adapterRef.current?.pause();
      else if (action === 'forward') seekBy(10);
      else if (action === 'rewind') seekBy(-10);
      else if (action === 'stop') back();
    };

    const onChannel = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail === 'up' || detail === 'down') {
        if (stateRef.current.current.kind === 'channel') zapBy(detail === 'up' ? 1 : -1);
        return;
      }
      if (!/^\d$/.test(detail) || stateRef.current.current.kind !== 'channel') return;
      digitsRef.current = (digitsRef.current + detail).slice(0, 4);
      if (digitTimer.current) window.clearTimeout(digitTimer.current);
      digitTimer.current = window.setTimeout(() => {
        const number = Number(digitsRef.current);
        digitsRef.current = '';
        const target = (catalog.value?.channels ?? []).find((channel) => channel.number === number);
        if (target) {
          void requireParental(undefined, target.group).then((allowed) => {
            if (allowed) replace({ name: 'player', kind: 'channel', refId: target.id });
          });
        }
      }, 1400);
    };

    // O casco Android TV dispara este evento ao ir para segundo plano.
    // Cancela a contagem de "A seguir": sem isto, ao voltar para o app o
    // episódio seguinte começava sozinho em vez de mostrar os controles.
    const onBackground = () => {
      setCountdown(null);
      adapterRef.current?.pause();
    };
    // Ao voltar para o app, o player nativo fica pausado: mostra os controles
    // para o usuário ver o botão "Assistir" em vez de uma tela preta.
    const onForeground = () => showControls();
    const onVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) showControls();
    };

    window.addEventListener('leveiptv:background', onBackground);
    window.addEventListener('leveiptv:foreground', onForeground);
    window.addEventListener('keydown', bump, true);
    window.addEventListener('pointermove', bump);
    window.addEventListener('leveiptv:media', onMedia);
    window.addEventListener('leveiptv:channel', onChannel);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('leveiptv:background', onBackground);
      window.removeEventListener('leveiptv:foreground', onForeground);
      window.removeEventListener('keydown', bump, true);
      window.removeEventListener('pointermove', bump);
      window.removeEventListener('leveiptv:media', onMedia);
      window.removeEventListener('leveiptv:channel', onChannel);
      document.removeEventListener('visibilitychange', onVisibility);
      if (digitTimer.current) window.clearTimeout(digitTimer.current);
    };
  }, []);

  const progress = progressRatio(snapshot.currentTime, snapshot.duration || media?.duration || 0);

  return (
    <div class="player">
      <div class="player__surface" ref={containerRef} />

      {snapshot.buffering && !error && <div class="player__spinner" aria-label={t('player.loading')} />}
      {notice && <div class="player__notice">{notice}</div>}

      <div class={`player__overlay ${overlayVisible ? '' : 'player__overlay--hidden'}`} ref={overlayRef}>
        <div class="player__top">
          <div>
            <h1 class="player__title">{media?.title ?? 'LeveIPTV'}</h1>
            <p class="player__subtitle">{media?.subtitle}</p>
          </div>
          {media?.live && <span class="player__live-badge">● {t('player.live')}</span>}
        </div>

        <div class="player__controls">
          {!media?.live && (
            <div class="player__timeline">
              <span class="player__time">{formatPlaybackTime(snapshot.currentTime)}</span>
              <div class="progress-track">
                <span style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
              <span class="player__time">{formatPlaybackTime(snapshot.duration || media?.duration || 0)}</span>
            </div>
          )}

          <div class="player__buttons">
            <Focusable class="player__btn" onClick={() => back()}>
              ← {t('common.back')}
            </Focusable>
            <Focusable class="player__btn player__btn--accent" onClick={togglePlay} autofocus>
              {snapshot.paused ? `▶ ${t('player.play')}` : `⏸ ${t('player.pause')}`}
            </Focusable>
            {!media?.live && (
              <>
                <Focusable class="player__btn" onClick={() => seekBy(-10)}>
                  ⏪ 10s
                </Focusable>
                <Focusable class="player__btn" onClick={() => seekBy(10)}>
                  ⏩ 10s
                </Focusable>
              </>
            )}
            <Focusable class="player__btn" onClick={() => setMenu('audio')}>
              🔊 {t('player.audio')}
            </Focusable>
            <Focusable class="player__btn" onClick={() => setMenu('subtitle')}>
              💬 {t('player.subtitles')}
            </Focusable>
            {!media?.live && (
              <Focusable class="player__btn" onClick={() => setMenu('quality')}>
                ⚙ {t('player.quality')}
              </Focusable>
            )}
            <Focusable class="player__btn" onClick={() => changeVolume(-0.1)} aria-label={t('player.volumeDown')}>
              Vol −
            </Focusable>
            <Focusable class="player__btn" onClick={() => changeVolume(0.1)} aria-label={t('player.volumeUp')}>
              Vol +
            </Focusable>
          </div>
        </div>
      </div>

      {countdown !== null && upcoming && (
        <div class="player__next">
          <h3>
            {t('player.next')}: {upcoming.title}
          </h3>
          <p>
            T{upcoming.season} E{upcoming.episode} · {t('player.nextIn')} {countdown}s
          </p>
          <div class="player__buttons">
            <Focusable class="player__btn player__btn--accent" onClick={playNext} autofocus>
              {t('player.watchNow')}
            </Focusable>
            <Focusable class="player__btn" onClick={() => setCountdown(null)}>
              {t('player.cancel')}
            </Focusable>
          </div>
        </div>
      )}

      {error && (
        <div class="player__error">
          <div>
            <h2>{t('player.errorTitle')}</h2>
            <p>{error}</p>
            <p class="muted">{playerDiagnostics()}</p>
            <div class="player__buttons" style={{ justifyContent: 'center' }}>
              <Focusable
                class="player__btn player__btn--accent"
                onClick={() => {
                  setError(null);
                  retriesRef.current = 0;
                  setReloadToken((token) => token + 1);
                }}
                autofocus
              >
                {t('common.retry')}
              </Focusable>
              <Focusable class="player__btn" onClick={() => back()}>
                {t('common.back')}
              </Focusable>
            </div>
          </div>
        </div>
      )}

      {menu === 'audio' && (
        <Modal title={t('player.audio')} hint={t('player.audioHint')} onClose={() => setMenu(null)}>
          <div class="options">
            {capabilities.audio.length === 0 ? (
              <p class="muted">{t('player.singleAudio')}</p>
            ) : (
              capabilities.audio.map((track) => (
                <Focusable
                  key={track.id}
                  class="option"
                  onClick={() => {
                    adapterRef.current?.selectAudioTrack(track.id);
                    setMenu(null);
                  }}
                >
                  {track.label}
                </Focusable>
              ))
            )}
          </div>
        </Modal>
      )}

      {menu === 'subtitle' && (
        <Modal title={t('player.subtitles')} onClose={() => setMenu(null)}>
          <div class="options">
            <Focusable
              class="option"
              onClick={() => {
                subtitleAppliedRef.current = true;
                adapterRef.current?.selectSubtitleTrack(null);
                updatePrefs({ subtitles: false });
                setMenu(null);
              }}
            >
              {t('player.off')}
            </Focusable>
            {capabilities.subtitles.map((track) => (
              <Focusable
                key={track.id}
                class="option"
                onClick={() => {
                  subtitleAppliedRef.current = true;
                  adapterRef.current?.selectSubtitleTrack(track.id);
                  updatePrefs({ subtitles: true });
                  setMenu(null);
                }}
              >
                {track.label}
              </Focusable>
            ))}
            {capabilities.subtitles.length === 0 && <p class="muted">{t('player.noSubs')}</p>}
          </div>
        </Modal>
      )}

      {menu === 'quality' && (
        <Modal title={t('player.quality')} onClose={() => setMenu(null)}>
          <div class="options">
            <Focusable
              class="option"
              onClick={() => {
                adapterRef.current?.selectQuality(-1);
                setMenu(null);
              }}
            >
              {t('player.auto')}
            </Focusable>
            {capabilities.qualities.map((track) => (
              <Focusable
                key={track.id}
                class="option"
                onClick={() => {
                  adapterRef.current?.selectQuality(track.id);
                  setMenu(null);
                }}
              >
                {track.label}
              </Focusable>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
