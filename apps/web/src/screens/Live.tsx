import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  formatClock,
  groupProgrammesByChannel,
  nextProgrammeInList,
  programmeAtInList,
  type Channel,
  type EpgData,
  type XmltvProgramme
} from '@leveiptv/core';
import { navigate } from '../navigation/router';
import { liveView, savedLimit, saveLimit, setLiveGroup } from '../navigation/viewState';
import { activeProfile, catalog, catalogError, ensureCatalog, epg, showToast } from '../store';
import { AppImage } from '../components/AppImage';
import { Focusable } from '../components/Focusable';
import { Modal } from '../components/Modal';
import { SkeletonGrid } from '../components/Skeleton';
import { ErrorState, EmptyState } from '../components/StateView';
import { pushBackHandler } from '../ui/backHandlers';
import { requireParental } from '../ui/parental';
import { t } from '../i18n';

/** Canais montados por lote. O lote novo soma ao fim; nada acima do foco é removido.
 * 12 ≈ uma tela cheia de canais: montar 24 de uma vez custava ~0,4 s na TV. */
const CHANNEL_PAGE = 12;

function epgChannelId(channel: Channel, data: EpgData | null): string {
  if (data && channel.tvgId && data.channels[channel.tvgId]) return channel.tvgId;
  return channel.id;
}

export function LiveScreen() {
  const cat = catalog.value;
  const error = catalogError.value;
  const data = epg.value;
  // Categoria guardada fora do componente: voltar do player mantém a aba escolhida.
  const view = liveView.value;
  const group = view.group === '__all__' || !(cat?.groups.live ?? []).includes(view.group) ? '__all__' : view.group;
  const setGroup = setLiveGroup;
  const [guide, setGuide] = useState<Channel | null>(null);
  const [guideNow, setGuideNow] = useState(0);
  const [nowAt, setNowAt] = useState(() => Date.now());
  const listRef = useRef<HTMLDivElement>(null);

  const channels = useMemo(() => {
    if (!cat) return [] as Channel[];
    return group === '__all__' ? cat.channels : cat.channels.filter((channel) => (channel.group ?? 'Geral') === group);
  }, [cat, group]);

  // Lote de canais guardado por categoria: na volta, reabre o mesmo tanto para o
  // canal focado continuar montado.
  const limitKey = `live:${group}`;
  const pageStart = (): number => Math.min(channels.length, Math.max(CHANNEL_PAGE, savedLimit(limitKey, CHANNEL_PAGE)));
  const [limit, setLimit] = useState(pageStart);

  // Índice do EPG por canal: antes cada canal varria até 30 mil programas a cada render.
  const epgIndex = useMemo(() => (data ? groupProgrammesByChannel(data.programmes) : null), [data]);

  useEffect(() => {
    setLimit(Math.min(channels.length, Math.max(CHANNEL_PAGE, savedLimit(limitKey, CHANNEL_PAGE))));
  }, [limitKey, channels.length]);

  const lastGroupRef = useRef(group);
  useEffect(() => {
    // Só zera a rolagem quando a categoria muda; na volta à tela, a rolagem e o
    // foco do canal anterior são repostos.
    if (lastGroupRef.current === group) return;
    lastGroupRef.current = group;
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [group]);

  const growChannels = (): void => {
    if (limit >= channels.length) return;
    const next = Math.min(limit + CHANNEL_PAGE, channels.length);
    saveLimit(limitKey, next);
    setLimit(next);
  };

  // Mantém o "agora/próximo" do EPG atualizado sem chamar Date.now() no render.
  useEffect(() => {
    const timer = window.setInterval(() => setNowAt(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const visibleChannels = channels.slice(0, limit);

  const nowNext = (channel: Channel): { now: XmltvProgramme | null; next: XmltvProgramme | null } => {
    if (!data || !epgIndex) return { now: null, next: null };
    const list = epgIndex.get(epgChannelId(channel, data));
    if (!list || list.length === 0) return { now: null, next: null };
    const current = programmeAtInList(list, nowAt);
    return { now: current, next: nextProgrammeInList(list, current ? Math.max(current.stop, nowAt) : nowAt) };
  };

  useEffect(() => {
    if (!guide) return;
    return pushBackHandler(() => {
      setGuide(null);
      return true;
    });
  }, [guide]);

  useEffect(() => {
    let buffer = '';
    let timer: number | undefined;
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (!/^\d$/.test(detail)) return;
      buffer = (buffer + detail).slice(0, 4);
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const number = Number(buffer);
        buffer = '';
        const target = (catalog.value?.channels ?? []).find((channel) => channel.number === number);
        if (target) {
          void requireParental(undefined, target.group).then((allowed) => {
            if (allowed) navigate({ name: 'player', kind: 'channel', refId: target.id });
          });
        } else showToast(`Canal ${number} não encontrado`);
      }, 1400);
    };
    window.addEventListener('leveiptv:channel', handler);
    return () => {
      window.removeEventListener('leveiptv:channel', handler);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  if (error) {
    return (
      <section class="page">
        <ErrorState title={t('error.catalog')} message={error} onRetry={() => void ensureCatalog(true)} />
      </section>
    );
  }

  if (!cat) {
    return (
      <section class="page">
        <SkeletonGrid />
      </section>
    );
  }

  const programmesForGuide = guide
    ? (data?.programmes ?? []).filter((programme) => programme.channel === epgChannelId(guide, data)).slice(0, 40)
    : [];
  const now = guideNow;
  const archiveDays = guide?.archiveDays ?? 0;
  const canReplay = Boolean(guide) && activeProfile.value?.kind === 'xtream' && archiveDays > 0;

  return (
    <div class="live">
      <div class="live__groups" aria-label="Categorias de canais">
        <Focusable
          class="group-item"
          focusKey="group:__all__"
          aria-current={group === '__all__' ? 'true' : 'false'}
          onClick={() => setGroup('__all__')}
          autofocus
        >
          Todos os canais
        </Focusable>
        {cat.groups.live.map((item) => (
          <Focusable
            key={item}
            class="group-item"
            focusKey={`group:${item}`}
            title={item}
            aria-current={group === item ? 'true' : 'false'}
            onClick={() => setGroup(item)}
          >
            {item}
          </Focusable>
        ))}
      </div>

      <div class="live__channels" ref={listRef}>
        <div class="section-title" style={{ marginTop: 0 }}>
          <h2>{t('nav.live')}</h2>
          <span class="section-title__count">
            {channels.length} {t('live.channels')}
          </span>
        </div>
        <p class="muted" style={{ margin: '0 0 0.6rem', fontSize: 'var(--fs-caption)' }}>
          {t('live.zapHint')}
        </p>
        {data?.truncated && (
          <p class="muted" style={{ margin: '0 0 0.6rem', fontSize: 'var(--fs-caption)' }}>
            Guia parcial: o EPG passou do limite de 30 MB / 30 mil programas.
          </p>
        )}

        {channels.length > limit && (
          <p class="muted" style={{ margin: '0 0 0.6rem', fontSize: 'var(--fs-caption)' }}>
            {t('live.showing', { shown: visibleChannels.length, total: channels.length })}
          </p>
        )}

        {channels.length === 0 ? (
          <EmptyState title={t('common.empty')} hint="Nenhum canal nesta categoria." />
        ) : (
          visibleChannels.map((channel, index) => {
            const info = nowNext(channel);
            return (
              <div class="channel-row" key={channel.id}>
                <Focusable
                  class="channel"
                  data-channel-id={channel.id}
                  focusKey={`channel:${channel.id}`}
                  aria-label={channel.name}
                  onFocus={() => {
                    if (index >= limit - 8) growChannels();
                  }}
                  onClick={() => {
                    void requireParental(undefined, channel.group).then((allowed) => {
                      if (allowed) navigate({ name: 'player', kind: 'channel', refId: channel.id });
                    });
                  }}
                >
                  <span class="channel__num">{channel.number ?? '—'}</span>
                  {channel.logo ? (
                    <AppImage class="channel__logo" src={channel.logo} />
                  ) : (
                    <span class="channel__logo" aria-hidden="true" />
                  )}
                  <div class="channel__info">
                    <div class="channel__name">{channel.name}</div>
                    <div class="channel__now">
                      {info.now ? (
                        <>
                          <span class="channel__live">● {t('live.now')}</span> {formatClock(info.now.start)} ·{' '}
                          {info.now.title}
                        </>
                      ) : (
                        channel.group
                      )}
                    </div>
                    {info.next && (
                      <div class="channel__next">
                        {t('live.next')}: {formatClock(info.next.start)} · {info.next.title}
                      </div>
                    )}
                    {activeProfile.value?.kind === 'xtream' && (channel.archiveDays ?? 0) > 0 && (
                      <div class="channel__next">
                        {t('live.catchup')} · {t('live.catchupDays', { days: channel.archiveDays ?? 1 })}
                      </div>
                    )}
                  </div>
                </Focusable>
                <Focusable
                  class="chip channel__guide"
                  focusKey={`guide:${channel.id}`}
                  aria-label={`${t('live.guide')}: ${channel.name}`}
                  onClick={() => {
                    setGuideNow(Date.now());
                    setGuide(channel);
                  }}
                >
                  {t('live.guide')}
                </Focusable>
              </div>
            );
          })
        )}

        {channels.length > limit && (
          <Focusable class="btn btn--ghost" focusKey="live:more" onClick={growChannels}>
            {t('live.loadMore')}
          </Focusable>
        )}
      </div>

      {guide && (
        <Modal
          wide
          title={`${t('live.guide')} · ${guide.name}`}
          hint={canReplay ? t('live.archiveHint') : t('live.guideHint')}
          onClose={() => setGuide(null)}
        >
          {programmesForGuide.length === 0 ? (
            <p class="muted">{t('live.noEpg')}</p>
          ) : (
            <div class="options">
              {programmesForGuide.map((programme) => {
                const past = programme.stop <= now;
                const onAir = programme.start <= now && !past;
                const replay = past && canReplay && programme.start >= now - archiveDays * 24 * 60 * 60 * 1000;
                return (
                  <Focusable
                    key={`${programme.start}-${programme.title}`}
                    class="option"
                    onClick={() => {
                      if (!replay) return;
                      void requireParental(undefined, guide.group).then((allowed) => {
                        if (!allowed) return;
                        navigate({
                          name: 'player',
                          kind: 'channel',
                          refId: guide.id,
                          catchupStart: programme.start,
                          catchupDuration: Math.max(1, Math.ceil((programme.stop - programme.start) / 60_000))
                        });
                      });
                    }}
                    aria-label={`${programme.title}${replay ? ` — ${t('live.replay')}` : ''}`}
                  >
                    <div>
                      {formatClock(programme.start)} – {formatClock(programme.stop)}
                    </div>
                    <div class="setting__hint">{programme.title}</div>
                    <div class="setting__hint">
                      {replay ? t('live.replay') : past ? t('live.aired') : onAir ? t('live.now') : t('live.upcoming')}
                    </div>
                  </Focusable>
                );
              })}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
