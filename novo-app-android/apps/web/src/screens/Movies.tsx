import { useEffect, useMemo, useRef } from 'preact/hooks';
import { navigate } from '../navigation/router';
import { moviesView, setMoviesGroup, setMoviesSort } from '../navigation/viewState';
import { catalog, catalogError, ensureCatalog } from '../store';
import { Focusable } from '../components/Focusable';
import { PosterGrid } from '../components/PosterGrid';
import { SkeletonGrid } from '../components/Skeleton';
import { ErrorState } from '../components/StateView';
import { t } from '../i18n';
import { moviesForGroup, type MovieSort } from '../data/sort';

type SortMode = MovieSort;

export function MoviesScreen() {
  const cat = catalog.value;
  const error = catalogError.value;
  // Categoria e ordenação ficam guardadas fora do componente: voltar do
  // detalhe/player mantém a mesma aba selecionada em vez de recomeçar em "Todos".
  const view = moviesView.value;
  const group = view.group === '__all__' || !(cat?.groups.movies ?? []).includes(view.group) ? '__all__' : view.group;
  const sort = view.sort;
  const setGroup = setMoviesGroup;
  const setSort = (value: SortMode) => setMoviesSort(value);
  const contentRef = useRef<HTMLDivElement>(null);

  const items = useMemo(() => {
    if (!cat) return [];
    return moviesForGroup(cat.movies, group, sort);
  }, [cat, group, sort]);

  const lastGroupRef = useRef(group);
  useEffect(() => {
    // Só zera a rolagem quando a categoria muda de verdade; na volta à tela a
    // rolagem é reposta junto com o foco do item anterior.
    if (lastGroupRef.current === group) return;
    lastGroupRef.current = group;
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [group]);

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
    <div class="browse">
      <div class="browse__groups" aria-label="Categorias de filmes">
        <Focusable
          class="group-item"
          focusKey="group:__all__"
          aria-current={group === '__all__' ? 'true' : 'false'}
          onClick={() => setGroup('__all__')}
          autofocus
        >
          {t('common.all')}
        </Focusable>
        {cat.groups.movies.map((item) => (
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

      <div class="browse__content" ref={contentRef}>
        <div class="section-title" style={{ marginTop: 0 }}>
          <h2>{t('nav.movies')}</h2>
          <span class="section-title__count">
            {items.length} {items.length === 1 ? 'título' : 'títulos'}
          </span>
        </div>

        <div class="chips" aria-label="Ordenação">
          <Focusable class="chip" focusKey="sort:az" aria-pressed={sort === 'az'} onClick={() => setSort('az')}>
            A–Z
          </Focusable>
          <Focusable class="chip" focusKey="sort:year" aria-pressed={sort === 'year'} onClick={() => setSort('year')}>
            Mais recentes
          </Focusable>
          <Focusable
            class="chip"
            focusKey="sort:recent"
            aria-pressed={sort === 'recent'}
            onClick={() => setSort('recent')}
          >
            Adicionados
          </Focusable>
        </div>

        <PosterGrid
          stateKey={`movies:${group}:${sort}`}
          items={items}
          onSelect={(item) => navigate({ name: 'detail', kind: 'movie', id: item.id })}
        />
      </div>
    </div>
  );
}
