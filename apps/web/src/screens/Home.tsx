import { useEffect, useMemo, useState } from 'preact/hooks';
import {
  formatDuration,
  seasonLabel,
  type Channel,
  type EpgData,
  type HistoryEntry,
  type Movie,
  type Serie
} from '@leveiptv/core';
import { navigate } from '../navigation/router';
import {
  catalog,
  catalogError,
  catalogLoading,
  continueWatching,
  ensureCatalog,
  favoriteChannels,
  favoriteMovies,
  favoriteSeries,
  findMovie,
  findSerie,
  historyProgress,
  isFavorite,
  recentChannels,
  showToast,
  toggleFavorite
} from '../store';
import { AppImage } from '../components/AppImage';
import { SectionRow } from '../components/Row';
import { ChannelCard, MediaCard } from '../components/Card';
import { SkeletonRow } from '../components/Skeleton';
import { ErrorState, EmptyState } from '../components/StateView';
import { Button } from '../components/Button';
import { requireParental } from '../ui/parental';
import { t } from '../i18n';

function openEntry(entry: HistoryEntry): void {
  const movie = entry.kind === 'movie' ? findMovie(entry.refId) : null;
  const serie = entry.seriesId ? findSerie(entry.seriesId) : null;
  const group = entry.kind === 'movie' ? movie?.group : serie?.group;
  // A classificação também vale aqui: antes "Continuar assistindo" só olhava a categoria.
  const rating = entry.kind === 'movie' ? movie?.rating : serie?.rating;
  void requireParental(rating, group).then((allowed) => {
    if (!allowed) return;
    if (entry.kind === 'movie') {
      navigate({ name: 'player', kind: 'movie', refId: entry.refId });
      return;
    }
    if (entry.kind === 'episode' && entry.seriesId) {
      navigate({
        name: 'player',
        kind: 'episode',
        refId: entry.refId,
        seriesId: entry.seriesId,
        season: entry.season,
        episode: entry.episode
      });
    }
  });
}

function openChannel(channel: Channel): void {
  void requireParental(undefined, channel.group).then((allowed) => {
    if (allowed) navigate({ name: 'player', kind: 'channel', refId: channel.id });
  });
}

function openItem(item: Movie | Serie): void {
  navigate({ name: 'detail', kind: item.id.startsWith('movie:') ? 'movie' : 'serie', id: item.id });
}

export function HomeScreen() {
  const cat = catalog.value;
  const loading = catalogLoading.value;
  const error = catalogError.value;

  const hero = useMemo<Movie | Serie | null>(() => {
    if (!cat) return null;
    return cat.movies.find((movie) => movie.plot) ?? cat.movies[0] ?? cat.series[0] ?? null;
  }, [cat]);

  // O herói prefere imagem larga; quando só há pôster em pé, o fundo fica
  // desfocado em vez de esticado (o texto da capa aparecia cortado atrás).
  const heroLogo = hero?.logo;
  const [heroPoster, setHeroPoster] = useState(false);
  useEffect(() => {
    setHeroPoster(false);
    if (!heroLogo) return;
    let alive = true;
    const probe = new Image();
    probe.onload = () => {
      if (alive && probe.naturalWidth > 0 && probe.naturalHeight > probe.naturalWidth * 1.15) setHeroPoster(true);
    };
    probe.src = heroLogo;
    return () => {
      alive = false;
    };
  }, [heroLogo]);

  const liveNow = useMemo(() => {
    if (!cat) return [] as Channel[];
    const seen = new Set<string>();
    return [...recentChannels.value, ...favoriteChannels.value, ...cat.channels.slice(0, 5)]
      .filter((channel) => {
        if (seen.has(channel.id)) return false;
        seen.add(channel.id);
        return true;
      })
      .slice(0, 5);
  }, [cat, recentChannels.value, favoriteChannels.value]);

  const favorites = useMemo(
    () => [...favoriteMovies.value, ...favoriteSeries.value].slice(0, 6),
    [favoriteMovies.value, favoriteSeries.value]
  );

  const recent = useMemo(() => {
    if (!cat) return [] as Array<Movie | Serie>;
    const combined: Array<Movie | Serie> = [...cat.movies.slice(-8), ...cat.series.slice(-4)];
    return combined.sort((a, b) => (b.year ?? 0) - (a.year ?? 0)).slice(0, 6);
  }, [cat]);

  const playHero = () => {
    if (!hero) return;
    if (hero.id.startsWith('movie:')) {
      void requireParental(hero.rating, hero.group).then((allowed) => {
        if (allowed) navigate({ name: 'player', kind: 'movie', refId: hero.id });
      });
      return;
    }
    navigate({ name: 'detail', kind: 'serie', id: hero.id });
  };

  const toggleHeroFavorite = () => {
    if (!hero) return;
    const kind = hero.id.startsWith('movie:') ? 'movie' : 'serie';
    const added = toggleFavorite(kind, hero.id);
    showToast(added ? 'Adicionado à minha lista' : 'Removido da minha lista');
  };

  if (error) {
    return (
      <div class="page">
        <ErrorState title={t('error.catalog')} message={error} onRetry={() => void ensureCatalog(true)} />
      </div>
    );
  }

  if (!cat) {
    return (
      <div class="page">
        <SkeletonRow />
        <SkeletonRow />
        <SkeletonRow />
      </div>
    );
  }

  if (cat.channels.length === 0 && cat.movies.length === 0 && cat.series.length === 0) {
    return (
      <div class="page">
        <EmptyState
          title={t('common.empty')}
          hint={t('home.emptyChannels')}
          action={
            <Button variant="primary" onClick={() => navigate({ name: 'settings' })} autofocus>
              {t('settings.addPlaylist')}
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <>
      {cat.truncated && (
        <div class="alert alert--info" role="status" style={{ margin: '1rem 5vw 0' }}>
          <div>{t('home.m3uTruncated')}</div>
        </div>
      )}
      {cat.warnings && cat.warnings.length > 0 && (
        <div class="alert alert--info" role="status" style={{ margin: '1rem 5vw 0' }}>
          <div>{t('home.partialWarnings', { sections: cat.warnings.join(', ') })}</div>
          <Button variant="ghost" onClick={() => void ensureCatalog(true)}>
            {t('common.retry')}
          </Button>
        </div>
      )}
      {hero && (
        <section class="hero">
          {hero.logo && <AppImage class={heroPoster ? 'hero__art hero__art--poster' : 'hero__art'} src={hero.logo} />}
          <div class="hero__shade" aria-hidden="true" />
          <div class="hero__content">
            <span class="hero__eyebrow">● Destaque LeveIPTV</span>
            <h1>{hero.name}</h1>
            <div class="hero__meta">
              {hero.year && <span>{hero.year}</span>}
              {hero.duration ? <span>{formatDuration(hero.duration)}</span> : null}
              {hero.rating && <span>{hero.rating} anos</span>}
              {hero.group && <span>{hero.group}</span>}
            </div>
            {hero.plot && <p class="hero__plot">{hero.plot}</p>}
            <div class="hero__actions">
              <Button variant="primary" autofocus focusKey="hero:watch" onClick={playHero}>
                ▶ {hero.id.startsWith('movie:') ? t('common.watch') : 'Ver episódios'}
              </Button>
              <Button variant="ghost" focusKey="hero:fav" onClick={toggleHeroFavorite}>
                {isFavorite(hero.id.startsWith('movie:') ? 'movie' : 'serie', hero.id)
                  ? '★ ' + t('common.favorited')
                  : '☆ ' + t('common.favorite')}
              </Button>
            </div>
          </div>
        </section>
      )}

      {continueWatching.value.length > 0 && (
        <SectionRow title={t('home.continue')}>
          {continueWatching.value.map((entry) => (
            <MediaCard
              key={entry.id}
              wide
              title={entry.title}
              image={entry.poster}
              meta={entry.subtitle}
              progress={historyProgress(entry)}
              focusKey={`card:continue:${entry.id}`}
              onClick={() => openEntry(entry)}
            />
          ))}
        </SectionRow>
      )}

      {liveNow.length > 0 && (
        <SectionRow title={t('home.liveNow')} more={{ onClick: () => navigate({ name: 'live' }) }}>
          {liveNow.map((channel) => (
            <ChannelCard
              key={channel.id}
              channel={channel}
              now={channel.group}
              focusKey={`card:live:${channel.id}`}
              onClick={() => openChannel(channel)}
            />
          ))}
        </SectionRow>
      )}

      {cat.movies.length > 0 && (
        <SectionRow title={t('home.movies')} more={{ onClick: () => navigate({ name: 'movies' }) }}>
          {cat.movies.slice(0, 6).map((movie) => (
            <MediaCard
              key={movie.id}
              title={movie.name}
              image={movie.logo}
              meta={movie.year ? String(movie.year) : movie.group}
              favorite={isFavorite('movie', movie.id)}
              focusKey={`card:movies:${movie.id}`}
              onClick={() => openItem(movie)}
            />
          ))}
        </SectionRow>
      )}

      {cat.series.length > 0 && (
        <SectionRow title={t('home.series')} more={{ onClick: () => navigate({ name: 'series' }) }}>
          {cat.series.slice(0, 6).map((serie) => (
            <MediaCard
              key={serie.id}
              title={serie.name}
              image={serie.logo}
              meta={serie.seasons.length > 0 ? seasonLabel(serie.seasons.length) : serie.group}
              favorite={isFavorite('serie', serie.id)}
              focusKey={`card:series:${serie.id}`}
              onClick={() => openItem(serie)}
            />
          ))}
        </SectionRow>
      )}

      {favorites.length > 0 && (
        <SectionRow title={t('home.favorites')}>
          {favorites.map((item) => (
            <MediaCard
              key={item.id}
              title={item.name}
              image={item.logo}
              meta={item.year ? String(item.year) : item.group}
              favorite
              focusKey={`card:fav:${item.id}`}
              onClick={() => openItem(item)}
            />
          ))}
        </SectionRow>
      )}

      {recent.length > 0 && (
        <SectionRow title={t('home.recent')}>
          {recent.map((item) => (
            <MediaCard
              key={item.id}
              title={item.name}
              image={item.logo}
              meta={item.year ? String(item.year) : item.group}
              focusKey={`card:recent:${item.id}`}
              onClick={() => openItem(item)}
            />
          ))}
        </SectionRow>
      )}

      {loading && <SkeletonRow />}
    </>
  );
}

export type { EpgData, HistoryEntry };
