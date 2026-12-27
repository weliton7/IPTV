import { useMemo, useState } from 'preact/hooks';
import { navigate } from '../navigation/router';
import { catalog, catalogError, ensureCatalog } from '../store';
import { Focusable } from '../components/Focusable';
import { PosterGrid } from '../components/PosterGrid';
import { SkeletonGrid } from '../components/Skeleton';
import { ErrorState, EmptyState } from '../components/StateView';
import { t } from '../i18n';

export function SeriesScreen() {
  const cat = catalog.value;
  const error = catalogError.value;
  const [group, setGroup] = useState('__all__');

  const items = useMemo(() => {
    if (!cat) return [];
    const list = group === '__all__' ? [...cat.series] : cat.series.filter((serie) => (serie.group ?? 'Séries') === group);
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [cat, group]);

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
        <h2>{t('nav.series')}</h2>
        <span class="section-title__count">
          {items.length} {items.length === 1 ? 'série' : 'séries'}
        </span>
      </div>

      <div class="chips" aria-label="Categorias de séries">
        <Focusable class="chip" aria-pressed={group === '__all__'} onClick={() => setGroup('__all__')} autofocus>
          {t('common.all')}
        </Focusable>
        {cat.groups.series.map((item) => (
          <Focusable key={item} class="chip" aria-pressed={group === item} onClick={() => setGroup(item)}>
            {item}
          </Focusable>
        ))}
      </div>

      {items.length === 0 ? (
        <EmptyState title={t('common.empty')} hint="Sua lista não possui séries." />
      ) : (
        <PosterGrid items={items} onSelect={(item) => navigate({ name: 'detail', kind: 'serie', id: item.id })} />
      )}
    </section>
  );
}
