import { useEffect, useRef, useState } from 'preact/hooks';
import type { Movie, Serie } from '@leveiptv/core';
import { MediaCard } from './Card';
import { savedLimit, saveLimit } from '../navigation/viewState';

interface PosterGridProps {
  items: Array<Movie | Serie>;
  onSelect: (item: Movie | Serie) => void;
  onToggleFavorite?: (item: Movie | Serie) => void;
  isFavorite?: (item: Movie | Serie) => boolean;
  autofocusFirst?: boolean;
  /** Identifica a lista (tela/categoria/ordem): o lote montado é guardado por chave. */
  stateKey?: string;
}

/** Cards montados por lote. O lote novo é sempre somado ao fim da lista.
 * 15 ≈ 3-4 linhas: montar 24 de uma vez custava ~0,3 s na TV. */
export const GRID_PAGE = 15;

/**
 * A grade cresce só para baixo: os cards já montados nunca são desmontados.
 * Antes a janela "deslizava" e apagava os itens de cima; ao subir com o
 * controle não havia mais card acima e a navegação travava no lugar.
 */
export function PosterGrid(props: PosterGridProps) {
  const total = props.items.length;
  const stateKey = props.stateKey ?? 'grid';
  // Na volta à tela, remonta o mesmo lote para o card focado continuar existindo.
  const [limit, setLimit] = useState(() => Math.min(total, Math.max(GRID_PAGE, savedLimit(stateKey, GRID_PAGE))));
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLimit(Math.min(total, Math.max(GRID_PAGE, savedLimit(stateKey, GRID_PAGE))));
  }, [stateKey, total]);

  const grow = (): void => {
    if (limit >= total) return;
    const next = Math.min(limit + GRID_PAGE, total);
    saveLimit(stateKey, next);
    setLimit(next);
  };

  // Carrega o próximo lote quando o fim da lista se aproxima da tela.
  useEffect(() => {
    const element = sentinel.current;
    if (!element) return;
    if (typeof IntersectionObserver === 'undefined') {
      grow();
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) grow();
      },
      { rootMargin: '500px' }
    );
    observer.observe(element);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total, limit, stateKey]);

  const visible = props.items.slice(0, limit);

  return (
    <>
      <div class="grid">
        {visible.map((item, index) => (
          <MediaCard
            key={item.id}
            title={item.name}
            image={item.logo}
            meta={item.year ? String(item.year) : item.group}
            autofocus={props.autofocusFirst && index === 0}
            focusKey={`card:${item.id}`}
            favorite={props.isFavorite?.(item)}
            onClick={() => props.onSelect(item)}
            onFocus={() => {
              // Perto do fim do lote montado, já soma o próximo para o foco descer sem espera.
              if (index >= limit - 8 && limit < total) grow();
            }}
          />
        ))}
      </div>
      {limit < total && <div ref={sentinel} aria-hidden="true" style={{ height: '1px' }} />}
    </>
  );
}
