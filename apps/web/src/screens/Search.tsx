import { useEffect, useMemo } from 'preact/hooks';
import { searchCatalog, type SearchResult } from '@leveiptv/core';
import { navigate } from '../navigation/router';
import { searchView, setSearchTerm } from '../navigation/viewState';
import { addSearch, catalog, findChannel, findMovie, findSerie, searches, showToast } from '../store';
import { Focusable } from '../components/Focusable';
import { MediaCard } from '../components/Card';
import { VirtualKeyboard } from '../components/VirtualKeyboard';
import { requireParental } from '../ui/parental';
import { t } from '../i18n';

const KIND_LABEL: Record<SearchResult['kind'], string> = {
  channel: 'AO VIVO',
  movie: 'FILME',
  serie: 'SÉRIE'
};

async function open(result: SearchResult): Promise<void> {
  const group =
    result.kind === 'channel'
      ? findChannel(result.id)?.group
      : result.kind === 'movie'
        ? findMovie(result.id)?.group
        : findSerie(result.id)?.group;
  const allowed = await requireParental(undefined, group);
  if (!allowed) return;
  if (result.kind === 'channel') {
    navigate({ name: 'player', kind: 'channel', refId: result.id });
    return;
  }
  navigate({ name: 'detail', kind: result.kind === 'movie' ? 'movie' : 'serie', id: result.id });
}

export function SearchScreen() {
  // Termo guardado fora do componente: voltar do detalhe/player mantém a busca
  // e os resultados na tela.
  const term = searchView.value.term;
  const setTerm = setSearchTerm;
  const cat = catalog.value;
  // 15 resultados (3 linhas): montar/atualizar 30 cards a cada letra custava
  // ~250 ms na TV; 15 cobre a área visível e mantém a digitação leve.
  const results = useMemo(() => searchCatalog(cat, term, 15), [cat, term]);

  const submit = () => {
    if (term.trim().length < 2) {
      showToast('Digite ao menos 2 letras.');
      return;
    }
    addSearch(term);
  };

  useEffect(() => {
    const handler = (event: Event) => {
      if ((event as CustomEvent<string>).detail === 'Enter') submit();
    };
    window.addEventListener('leveiptv:submit', handler);
    return () => window.removeEventListener('leveiptv:submit', handler);
  }, [term]);

  return (
    <section class="search">
      <div>
        <div class="search-bar">
          <span aria-hidden="true">🔍</span>
          <span class={`search-bar__value ${term ? '' : 'search-bar__placeholder'}`}>
            {term || t('search.placeholder')}
          </span>
          <span class="caret" aria-hidden="true" />
        </div>

        <VirtualKeyboard
          value={term}
          onInsert={(text) => setTerm((current) => `${current}${text}`.slice(0, 40))}
          onBackspace={() => setTerm((current) => current.slice(0, -1))}
          onClear={() => setTerm('')}
          onSubmit={submit}
          maxLength={40}
          submitLabel="Buscar"
        />

        <p class="muted" style={{ fontSize: 'var(--fs-caption)', marginTop: '0.8rem' }}>
          {t('search.hint')}
        </p>

        {searches.value.length > 0 && (
          <div style={{ marginTop: '1rem' }}>
            <h3 style={{ fontSize: 'var(--fs-body)', color: 'var(--text-secondary)' }}>{t('search.recent')}</h3>
            <div class="history-chips">
              {searches.value.map((item) => (
                <Focusable key={item} class="chip" onClick={() => setTerm(item)}>
                  {item}
                </Focusable>
              ))}
            </div>
          </div>
        )}
      </div>

      <div>
        {term.trim().length < 2 ? (
          <p class="search-empty">Digite ao menos 2 letras para buscar canais, filmes e séries.</p>
        ) : results.length === 0 ? (
          <p class="search-empty">{t('search.empty')}</p>
        ) : (
          <div class="results" aria-live="polite">
            {results.map((result) => (
              <MediaCard
                key={`${result.kind}:${result.id}`}
                title={result.name}
                image={result.poster}
                meta={result.subtitle}
                badge={KIND_LABEL[result.kind]}
                badgeTone={result.kind === 'channel' ? 'live' : undefined}
                focusKey={`card:search:${result.kind}:${result.id}`}
                onClick={() => {
                  addSearch(term);
                  void open(result);
                }}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
