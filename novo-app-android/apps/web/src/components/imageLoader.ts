const CACHE_NAME = 'leveiptv-images-v1';
const MAX_CACHED = 120;

export interface ImageScheduler {
  schedule<T>(task: () => Promise<T>): Promise<T>;
}

/** Limita downloads simultâneos sem depender de bibliotecas externas. */
export function createImageScheduler(max: number): ImageScheduler {
  let active = 0;
  const waiting: Array<() => void> = [];

  const runNext = (): void => {
    while (active < max && waiting.length > 0) {
      const start = waiting.shift();
      if (!start) return;
      active += 1;
      start();
    }
  };

  return {
    schedule<T>(task: () => Promise<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        waiting.push(() => {
          const done = (): void => {
            active -= 1;
            runNext();
          };
          task().then(
            (value) => {
              done();
              resolve(value);
            },
            (error) => {
              done();
              reject(error);
            }
          );
        });
        runNext();
      });
    }
  };
}

// 4 downloads por vez: na TV os logos chegam sem competir com o vídeo e a interface.
export const imageScheduler = createImageScheduler(4);

async function openCache(): Promise<Cache | null> {
  try {
    if (typeof caches === 'undefined') return null;
    return await caches.open(CACHE_NAME);
  } catch {
    return null;
  }
}

async function trimCache(cache: Cache): Promise<void> {
  const keys = await cache.keys();
  if (keys.length <= MAX_CACHED) return;
  await Promise.all(keys.slice(0, keys.length - MAX_CACHED).map((key) => cache.delete(key)));
}

/**
 * Busca a imagem uma vez, guarda no CacheStorage e devolve um blob local.
 * CDNs sem CORS caem no fallback direto do <img>, sem quebrar a tela.
 */
export async function loadImage(url: string): Promise<string> {
  const cache = await openCache();
  if (cache) {
    const hit = await cache.match(url);
    if (hit) {
      const cached = await hit.blob();
      if (cached.size > 0) return URL.createObjectURL(cached);
    }
  }

  const response = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (!response.ok) throw new Error(`Imagem respondeu ${response.status}.`);
  const blob = await response.blob();
  if (blob.size === 0) throw new Error('Imagem vazia.');

  if (cache) {
    try {
      await cache.put(url, new Response(blob, { headers: { 'Content-Type': blob.type || 'image/png' } }));
      await trimCache(cache);
    } catch {
      /* cache indisponível (file:// ou cota): a imagem ainda é exibida */
    }
  }
  return URL.createObjectURL(blob);
}

export function loadCatalogImage(url: string): Promise<string> {
  return imageScheduler.schedule(() => loadImage(url));
}
