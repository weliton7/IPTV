import { useMemo, useState } from 'preact/hooks';
import { navigate } from '../navigation/router';
import { catalog, catalogError, ensureCatalog } from '../store';
import { Focusable } from '../components/Focusable';
import { PosterGrid } from '../components/PosterGrid';
import { SkeletonGrid } from '../components/Skeleton';
import { ErrorState } from '../components/StateView';
import { t } from '../i18n';

type SortMode = 'az' | 'year' | 'recent';

export function MoviesScreen() {
  const cat = catalog.value;
  const error = catalogError.value;
  const [group, setGroup] = useState('__all__');
  const [sort, setSort] = useState<SortMode>('az');

  const items = useMemo(() => {
    if (!cat) return [];
    const list = group === '__all__' ? [...cat.movies] : cat.movies.filter((movie) => (movie.group ?? 'Filmes') === group);
    if (sort === 'az') list.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === 'year') list.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
    else list.sort((a, b) => (b.added ?? 0) - (a.added ?? 0));
    return list;
  }, [cat, group, sort]);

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

  return (
    <section class="page">
      <div class="section-title" style={{ marginTop: 0 }}>
        <h2>{t('nav.movies')}</h2>
        <span class="section-title__count">
          {items.length} {items.length === 1 ? 'título' : 'títulos'}
        </span>
      </div>

      <div class="chips" aria-label="Categorias de filmes">
        <Focusable
          class="chip"
          aria-pressed={group === '__all__'}
          onClick={() => setGroup('__all__')}
          autofocus
        >
          {t('common.all')}
        </Focusable>
        {cat.groups.movies.map((item) => (
          <Focusable key={item} class="chip" aria-pressed={group === item} onClick={() => setGroup(item)}>
            {item}
          </Focusable>
        ))}
      </div>

      <div class="chips" aria-label="Ordenação">
        <Focusable class="chip" aria-pressed={sort === 'az'} onClick={() => setSort('az')}>
          A–Z
        </Focusable>
        <Focusable class="chip" aria-pressed={sort === 'year'} onClick={() => setSort('year')}>
          Mais recentes
        </Focusable>
        <Focusable class="chip" aria-pressed={sort === 'recent'} onClick={() => setSort('recent')}>
          Adicionados
        </Focusable>
      </div>

      <PosterGrid
        items={items}
        onSelect={(item) => navigate({ name: 'detail', kind: 'movie', id: item.id })}
      />
    </section>
  );
}
