import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { navigate } from '../navigation/router';
import { catalog, catalogError, ensureCatalog } from '../store';
import { Focusable } from '../components/Focusable';
import { PosterGrid } from '../components/PosterGrid';
import { SkeletonGrid } from '../components/Skeleton';
import { ErrorState, EmptyState } from '../components/StateView';
import { t } from '../i18n';
import { seriesForGroup } from '../data/sort';

export function SeriesScreen() {
  const cat = catalog.value;
  const error = catalogError.value;
  const [group, setGroup] = useState('__all__');
  const contentRef = useRef<HTMLDivElement>(null);

  const items = useMemo(() => {
    if (!cat) return [];
    return seriesForGroup(cat.series, group);
  }, [cat, group]);

  useEffect(() => {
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
      <div class="browse__groups" aria-label="Categorias de séries">
        <Focusable
          class="group-item"
          aria-current={group === '__all__' ? 'true' : 'false'}
          onClick={() => setGroup('__all__')}
          autofocus
        >
          {t('common.all')}
        </Focusable>
        {cat.groups.series.map((item) => (
          <Focusable
            key={item}
            class="group-item"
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
          <h2>{t('nav.series')}</h2>
          <span class="section-title__count">
            {items.length} {items.length === 1 ? 'série' : 'séries'}
          </span>
        </div>

        {items.length === 0 ? (
          <EmptyState title={t('common.empty')} hint="Sua lista não possui séries." />
        ) : (
          <PosterGrid items={items} onSelect={(item) => navigate({ name: 'detail', kind: 'serie', id: item.id })} />
        )}
      </div>
    </div>
  );
}
