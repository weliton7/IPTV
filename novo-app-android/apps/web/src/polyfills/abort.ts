/**
 * AbortController/AbortSignal para WebViews antigos (Chromium < 66), como o
 * WebView 52 de algumas TVBOX Android. Sem isto o fetch do provedor lança
 * "AbortController is not defined" e a lista não carrega.
 * O fetch é envolvido para respeitar o signal (a promessa rejeita com AbortError).
 */

interface AbortEvent {
  type: string;
  target: AbortSignalPolyfill;
}

type AbortListener = (event: AbortEvent) => void;

function abortError(): Error {
  try {
    return new DOMException('The operation was aborted.', 'AbortError');
  } catch {
    const error = new Error('The operation was aborted.');
    error.name = 'AbortError';
    return error;
  }
}

class AbortSignalPolyfill {
  aborted = false;
  onabort: AbortListener | null = null;
  private listeners: AbortListener[] = [];

  addEventListener(type: string, listener: AbortListener | null): void {
    if (type !== 'abort' || typeof listener !== 'function') return;
    if (this.listeners.indexOf(listener) === -1) this.listeners.push(listener);
  }

  removeEventListener(type: string, listener: AbortListener | null): void {
    if (type !== 'abort' || typeof listener !== 'function') return;
    const index = this.listeners.indexOf(listener);
    if (index >= 0) this.listeners.splice(index, 1);
  }

  throwIfAborted(): void {
    if (this.aborted) throw abortError();
  }

  /** Dispara o aborto uma única vez para todos os ouvintes. */
  dispatchAbort(): void {
    if (this.aborted) return;
    this.aborted = true;
    const event: AbortEvent = { type: 'abort', target: this };
    const handler = this.onabort;
    if (typeof handler === 'function') {
      try {
        handler.call(this, event);
      } catch {
        /* ouvinte não pode impedir os demais */
      }
    }
    for (const listener of this.listeners.slice()) {
      try {
        listener.call(this, event);
      } catch {
        /* ouvinte não pode impedir os demais */
      }
    }
    this.listeners = [];
  }
}

class AbortControllerPolyfill {
  readonly signal = new AbortSignalPolyfill();

  abort(): void {
    this.signal.dispatchAbort();
  }
}

interface AbortGlobals {
  AbortController?: unknown;
  AbortSignal?: unknown;
  fetch?: (input: unknown, init?: { signal?: AbortSignalPolyfill | null } & Record<string, unknown>) => Promise<unknown>;
}

function installAbortPolyfill(): void {
  if (typeof window === 'undefined') return;
  const globals = window as unknown as AbortGlobals;
  if (typeof globals.AbortController === 'undefined') {
    globals.AbortController = AbortControllerPolyfill;
  }
  if (typeof globals.AbortSignal === 'undefined') {
    globals.AbortSignal = AbortSignalPolyfill;
  }
  const nativeFetch = globals.fetch;
  if (typeof nativeFetch !== 'function') return;
  const wrapped = function (input: unknown, init?: { signal?: AbortSignalPolyfill | null } & Record<string, unknown>) {
    const signal = init?.signal;
    if (!signal || typeof signal.addEventListener !== 'function') {
      return nativeFetch(input, init);
    }
    if (signal.aborted) return Promise.reject(abortError());
    return new Promise((resolve, reject) => {
      let settled = false;
      const onAbort = (): void => {
        if (settled) return;
        settled = true;
        reject(abortError());
      };
      signal.addEventListener('abort', onAbort);
      nativeFetch(input, init).then(
        (response) => {
          if (settled) return;
          settled = true;
          signal.removeEventListener('abort', onAbort);
          resolve(response);
        },
        (error: unknown) => {
          if (settled) return;
          settled = true;
          signal.removeEventListener('abort', onAbort);
          reject(error);
        }
      );
    });
  };
  (wrapped as unknown as { __abortPatched?: boolean }).__abortPatched = true;
  globals.fetch = wrapped;
}

installAbortPolyfill();
