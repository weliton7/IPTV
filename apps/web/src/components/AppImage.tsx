import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { platform } from '../platform';
import { loadCatalogImage } from './imageLoader';

interface AppImageProps {
  src?: string;
  alt?: string;
  class?: string;
  fallback?: ComponentChildren;
  fallbackClass?: string;
}

type ImageState = { status: 'loading' } | { status: 'ready'; src: string } | { status: 'error' };

// Um único IntersectionObserver para todas as capas. Antes cada card criava o
// seu (69 na Home, 100+ na grade), e cada um custava trabalho por quadro.
const nearCallbacks = new Map<Element, () => void>();
let sharedObserver: IntersectionObserver | null = null;

function observeNear(element: Element, onNear: () => void): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    onNear();
    return () => undefined;
  }
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const callback = nearCallbacks.get(entry.target);
          if (!callback) continue;
          nearCallbacks.delete(entry.target);
          sharedObserver?.unobserve(entry.target);
          callback();
        }
      },
      { rootMargin: '900px 0px' }
    );
  }
  nearCallbacks.set(element, onNear);
  sharedObserver.observe(element);
  return () => {
    nearCallbacks.delete(element);
    sharedObserver?.unobserve(element);
  };
}

export function AppImage(props: AppImageProps) {
  const src = props.src;
  const [state, setState] = useState<ImageState>({ status: 'loading' });
  const [near, setNear] = useState(false);
  const holder = useRef<HTMLSpanElement>(null);
  const direct = Boolean(src) && (!/^https?:/i.test(src!) || platform === 'tizen');

  // No Tizen (Chromium 76) o atributo loading="lazy" não existe: sem isto todas
  // as capas da grade baixariam de uma vez. O <img> só é criado perto da tela.
  useEffect(() => {
    if (!direct) return;
    if (typeof src !== 'string') {
      setNear(true);
      return;
    }
    const element = holder.current;
    if (!element) return;
    return observeNear(element, () => setNear(true));
  }, [direct, src]);

  useEffect(() => {
    if (!src) {
      setState({ status: 'error' });
      return;
    }
    // URL direta (Tizen/arquivo local): usa a URL original, sem blob.
    // No Tizen o <img> não carrega blob: (testado na TV).
    if (direct) {
      setState(near ? { status: 'ready', src } : { status: 'loading' });
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;
    setState({ status: 'loading' });
    loadCatalogImage(src).then(
      (url) => {
        if (cancelled) {
          if (url.startsWith('blob:')) URL.revokeObjectURL(url);
          return;
        }
        objectUrl = url;
        setState({ status: 'ready', src: url });
      },
      () => {
        // CDN sem CORS: usa a URL original e deixa o navegador carregar/cachear.
        if (!cancelled) setState({ status: 'ready', src });
      }
    );

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src, direct, near]);

  if (state.status === 'error') {
    return (
      <div class={props.fallbackClass ?? props.class} aria-hidden="true">
        {props.fallback ?? null}
      </div>
    );
  }

  if (state.status === 'loading') {
    return <span ref={holder} class={`${props.class ?? ''} app-image--loading`} aria-hidden="true" />;
  }

  return (
    <img
      class={props.class}
      src={state.src}
      alt={props.alt ?? ''}
      loading="lazy"
      decoding="async"
      onError={() => {
        // Se o blob falhar, tenta a URL original antes de desistir.
        if (state.status === 'ready' && state.src !== src && src && /^https?:/i.test(src)) {
          setState({ status: 'ready', src });
        } else {
          setState({ status: 'error' });
        }
      }}
    />
  );
}
