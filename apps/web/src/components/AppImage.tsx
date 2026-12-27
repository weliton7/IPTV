import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { loadCatalogImage } from './imageLoader';

interface AppImageProps {
  src?: string;
  alt?: string;
  class?: string;
  fallback?: ComponentChildren;
  fallbackClass?: string;
}

type ImageState = { status: 'loading' } | { status: 'ready'; src: string } | { status: 'error' };

export function AppImage(props: AppImageProps) {
  const [state, setState] = useState<ImageState>({ status: 'loading' });
  const src = props.src;

  useEffect(() => {
    if (!src) {
      setState({ status: 'error' });
      return;
    }
    if (!/^https?:/i.test(src)) {
      setState({ status: 'ready', src });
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
  }, [src]);

  if (state.status === 'error') {
    return (
      <div class={props.fallbackClass ?? props.class} aria-hidden="true">
        {props.fallback ?? null}
      </div>
    );
  }

  if (state.status === 'loading') {
    return <span class={`${props.class ?? ''} app-image--loading`} aria-hidden="true" />;
  }

  return (
    <img
      class={props.class}
      src={state.src}
      alt={props.alt ?? ''}
      loading="lazy"
      decoding="async"
      onError={() => setState({ status: 'error' })}
    />
  );
}
