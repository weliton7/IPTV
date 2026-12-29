import { useEffect, useRef, useState } from 'preact/hooks';
import type { Movie, Serie } from '@leveiptv/core';
import { MediaCard } from './Card';

interface PosterGridProps {
  items: Array<Movie | Serie>;
  onSelect: (item: Movie | Serie) => void;
  onToggleFavorite?: (item: Movie | Serie) => void;
  isFavorite?: (item: Movie | Serie) => boolean;
  autofocusFirst?: boolean;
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
  const [limit, setLimit] = useState(() => Math.min(total, GRID_PAGE));
  const focusedIndexRef = useRef(-1);
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    focusedIndexRef.current = -1;
    setLimit(Math.min(total, GRID_PAGE));
  }, [props.items, total]);

  const grow = (): void => {
    setLimit((current) => Math.min(current + GRID_PAGE, total));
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
  }, [total, limit]);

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
            favorite={props.isFavorite?.(item)}
            onClick={() => props.onSelect(item)}
            onFocus={() => {
              focusedIndexRef.current = index;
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
