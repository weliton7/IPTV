import { useEffect, useState } from 'preact/hooks';
import {
  formatDuration,
  formatPlaybackTime,
  initials,
  isFinished,
  nextEpisodeToWatch,
  progressRatio,
  resumePosition,
  seasonLabel
} from '@leveiptv/core';
import { useMemo } from 'preact/hooks';
import { back, navigate, route } from '../navigation/router';
import {
  ensureSerieEpisodes,
  findMovie,
  findSerie,
  history,
  historyEntry,
  isFavorite,
  showToast,
  toggleFavorite
} from '../store';
import { AppImage } from '../components/AppImage';
import { Button } from '../components/Button';
import { Focusable } from '../components/Focusable';
import { EmptyState, ErrorState } from '../components/StateView';
import { requireParental } from '../ui/parental';
import { t } from '../i18n';

export function DetailScreen() {
  const current = route.value;
  const movie = current.name === 'detail' && current.kind === 'movie' ? findMovie(current.id) : null;
  const serie = current.name === 'detail' && current.kind === 'serie' ? findSerie(current.id) : null;
  const [seasonNumber, setSeasonNumber] = useState<number | null>(null);
  const [pending, setPending] = useState(false);

  const serieId = serie?.id;
  const seasonCount = serie?.seasons.length ?? 0;

  useEffect(() => {
    if (!serieId) return;
    const found = findSerie(serieId);
    if (!found) return;
    if (found.seasons.length > 0) {
      setSeasonNumber((value) => value ?? found.seasons[0].number);
      return;
    }
    let cancelled = false;
    setPending(true);
    void ensureSerieEpisodes(found.id).then((updated) => {
      if (cancelled) return;
      setPending(false);
      if (updated && updated.seasons.length > 0) setSeasonNumber(updated.seasons[0].number);
    });
    return () => {
      cancelled = true;
    };
  }, [serieId, seasonCount]);

  const nextUp = useMemo(() => {
    if (!serie) return null;
    return nextEpisodeToWatch(serie, history.value);
  }, [serie, history.value]);

  if (current.name !== 'detail') return null;

  const playMovie = async () => {
    if (!movie) return;
    const allowed = await requireParental(movie.rating, movie.group);
    if (allowed) navigate({ name: 'player', kind: 'movie', refId: movie.id });
  };

  const playEpisode = async (episodeId: string, season: number, episode: number) => {
    if (!serie) return;
    const allowed = await requireParental(serie.rating, serie.group);
    if (!allowed) return;
    navigate({ name: 'player', kind: 'episode', refId: episodeId, seriesId: serie.id, season, episode });
  };

  if (movie) {
    const entry = historyEntry('movie', movie.id);
    // Título já concluído (>= 95%) começa do início: não pode continuar
    // dizendo "Continuar" / "Você parou em 1:00 de 1:00".
    const resumeAt = resumePosition(entry);
    const unfinished = Boolean(entry) && !isFinished(entry?.position, entry?.duration);
    const favorite = isFavorite('movie', movie.id);
    return (
      <section class="detail">
        <div>
          {movie.logo ? (
            <AppImage
              class="detail__poster"
              src={movie.logo}
              fallback={initials(movie.name)}
              fallbackClass="detail__poster detail__poster--fallback"
            />
          ) : (
            <div class="detail__poster detail__poster--fallback" aria-hidden="true">
              {initials(movie.name)}
            </div>
          )}
        </div>
        <div>
          <h1>{movie.name}</h1>
          <div class="detail__meta">
            {movie.year && <span>{movie.year}</span>}
            {movie.duration ? <span>{formatDuration(movie.duration)}</span> : null}
            {movie.rating && <span>{movie.rating} anos</span>}
            {movie.group && <span>{movie.group}</span>}
          </div>
          {unfinished && entry && entry.position > 0 && (
            <p class="muted" style={{ marginTop: '-0.4rem' }}>
              Você parou em {formatPlaybackTime(entry.position)}
              {entry.duration ? ` de ${formatPlaybackTime(entry.duration)}` : ''}.
            </p>
          )}
          <p class="detail__plot">{movie.plot || t('detail.plotEmpty')}</p>
          <div class="detail__actions">
            <Button variant="primary" autofocus onClick={() => void playMovie()}>
              ▶ {resumeAt > 0 ? t('common.continue') : t('common.watch')}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                const added = toggleFavorite('movie', movie.id);
                showToast(added ? 'Adicionado à minha lista' : 'Removido da minha lista');
              }}
            >
              {favorite ? '★ ' + t('common.favorited') : '☆ ' + t('common.favorite')}
            </Button>
            <Button variant="ghost" onClick={() => back()}>
              ← {t('common.back')}
            </Button>
          </div>
          <h2 style={{ fontSize: 'var(--fs-card)', marginTop: '1.6rem' }}>{t('detail.more')}</h2>
          <div class="detail__meta" style={{ flexDirection: 'column' }}>
            <span>Categoria: {movie.group ?? '—'}</span>
            <span>Classificação: {movie.rating ?? 'Não informada'}</span>
            <span>Duração: {movie.duration ? formatDuration(movie.duration) : 'Não informada'}</span>
          </div>
        </div>
      </section>
    );
  }

  if (!serie) {
    return (
      <section class="page">
        <ErrorState
          title="Conteúdo indisponível"
          message="Este título não está mais na sua lista."
          onRetry={() => back()}
        />
      </section>
    );
  }

  const seasons = serie.seasons;
  const activeSeason = seasons.find((season) => season.number === seasonNumber) ?? seasons[0];
  const favorite = isFavorite('serie', serie.id);
  const continueEntry = nextUp ? historyEntry('episode', nextUp.id) : null;

  return (
    <section class="detail">
      <div>
        {serie.logo ? (
          <AppImage
            class="detail__poster"
            src={serie.logo}
            fallback={initials(serie.name)}
            fallbackClass="detail__poster detail__poster--fallback"
          />
        ) : (
          <div class="detail__poster detail__poster--fallback" aria-hidden="true">
            {initials(serie.name)}
          </div>
        )}
      </div>
      <div>
        <h1>{serie.name}</h1>
        <div class="detail__meta">
          {serie.year && <span>{serie.year}</span>}
          {serie.rating && <span>{serie.rating} anos</span>}
          {serie.group && <span>{serie.group}</span>}
          {seasons.length > 0 && <span>{seasonLabel(seasons.length)}</span>}
        </div>
        <p class="detail__plot">{serie.plot || t('detail.plotEmpty')}</p>

        <div class="detail__actions">
          {nextUp ? (
            <Button
              variant="primary"
              autofocus
              onClick={() => void playEpisode(nextUp.id, nextUp.season, nextUp.episode)}
            >
              ▶ {continueEntry ? t('common.continue') : t('common.watch')}
            </Button>
          ) : pending ? (
            <Button variant="primary" onClick={() => undefined}>
              {t('common.loading')}
            </Button>
          ) : null}
          <Button
            variant="ghost"
            onClick={() => {
              const added = toggleFavorite('serie', serie.id);
              showToast(added ? 'Adicionado à minha lista' : 'Removido da minha lista');
            }}
          >
            {favorite ? '★ ' + t('common.favorited') : '☆ ' + t('common.favorite')}
          </Button>
          <Button variant="ghost" onClick={() => back()}>
            ← {t('common.back')}
          </Button>
        </div>

        {seasons.length > 1 && (
          <div class="chips" aria-label="Temporadas">
            {seasons.map((season) => (
              <Focusable
                key={season.number}
                class="chip"
                aria-pressed={season.number === activeSeason?.number}
                onClick={() => setSeasonNumber(season.number)}
              >
                {t('common.season')} {season.number}
              </Focusable>
            ))}
          </div>
        )}

        {pending && <p class="muted">{t('common.loading')}</p>}

        {!pending && seasons.length === 0 && (
          <EmptyState title={t('common.empty')} hint="Não foi possível carregar os episódios desta série." />
        )}

        {activeSeason && (
          <div class="episodes">
            {activeSeason.episodes.map((episode) => {
              const entry = historyEntry('episode', episode.id);
              return (
                <Focusable
                  key={episode.id}
                  class="episode"
                  onClick={() => void playEpisode(episode.id, episode.season, episode.episode)}
                  aria-label={episode.title}
                >
                  <span class="episode__num">
                    T{episode.season} E{String(episode.episode).padStart(2, '0')}
                  </span>
                  <span class="episode__info">
                    <span class="episode__title">{episode.title}</span>
                    {episode.plot && <span class="episode__plot">{episode.plot}</span>}
                  </span>
                  {episode.duration ? <span class="muted">{formatDuration(episode.duration)}</span> : null}
                  {entry && entry.position > 0 && (
                    <span class="episode__progress" aria-label="Progresso">
                      <span style={{ width: `${progressRatio(entry.position, entry.duration) * 100}%` }} />
                    </span>
                  )}
                </Focusable>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
