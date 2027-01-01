import { afterEach, describe, expect, it, vi } from 'vitest';
import { getNativeBridge, NativePlayer, type NativePlayerBridge } from './native';

type Listener = (event: Event) => void;

function fakeWindow() {
  const listeners = new Map<string, Set<Listener>>();
  const win = {
    addEventListener: vi.fn((name: string, fn: Listener) => {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name)!.add(fn);
    }),
    removeEventListener: vi.fn((name: string, fn: Listener) => {
      listeners.get(name)?.delete(fn);
    }),
    emit: (name: string, detail: unknown) => {
      listeners.get(name)?.forEach((fn) => fn({ detail } as unknown as Event));
    }
  };
  return win;
}

function fakeBridge(): NativePlayerBridge & Record<string, ReturnType<typeof vi.fn>> {
  return {
    open: vi.fn(),
    play: vi.fn(),
    pause: vi.fn(),
    seek: vi.fn(),
    setVolume: vi.fn(),
    stop: vi.fn(),
    state: vi.fn(() => JSON.stringify({ currentTime: 42, duration: 120, paused: false, buffering: false, live: true }))
  };
}

const fakeContainer = {} as HTMLElement;

afterEach(() => {
  delete (globalThis as { location?: unknown }).location;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('getNativeBridge', () => {
  it('retorna null sem a ponte e devolve a ponte quando o casco Android expõe', () => {
    vi.stubGlobal('window', {});
    expect(getNativeBridge()).toBeNull();

    const bridge = fakeBridge();
    vi.stubGlobal('window', { LeveIPTVNative: bridge });
    expect(getNativeBridge()).toBe(bridge);
  });
});

describe('NativePlayer', () => {
  it('abre o player nativo com URL, ao vivo e ponto inicial e lê o estado da ponte', async () => {
    const win = fakeWindow();
    const dataset: Record<string, string> = {};
    vi.stubGlobal('window', win);
    vi.stubGlobal('document', { documentElement: { dataset } });
    (globalThis as { location?: unknown }).location = { protocol: 'http:' };

    const bridge = fakeBridge();
    const player = new NativePlayer(bridge);
    await player.attach(fakeContainer, 'http://host/live/user/pass/1.ts', { live: true, startAt: 95 });

    expect(bridge.setVolume).toHaveBeenCalledWith(1);
    expect(bridge.open).toHaveBeenCalledWith('http://host/live/user/pass/1.ts', true, 95);
    expect(dataset.nativeVideo).toBe('true');

    const snapshot = player.getSnapshot();
    expect(snapshot.currentTime).toBe(42);
    expect(snapshot.duration).toBe(0);
    expect(snapshot.paused).toBe(false);
    expect(snapshot.live).toBe(true);
  });

  it('controla play, pause, volume e seek (sem seek em canal ao vivo)', async () => {
    const win = fakeWindow();
    vi.stubGlobal('window', win);
    (globalThis as { location?: unknown }).location = { protocol: 'http:' };
    const bridge = fakeBridge();
    const player = new NativePlayer(bridge);

    await player.attach(fakeContainer, 'http://host/live/1.ts', { live: true });
    player.play();
    player.pause();
    player.setVolume(0.4);
    player.seek(30);

    expect(bridge.play).toHaveBeenCalledTimes(1);
    expect(bridge.pause).toHaveBeenCalledTimes(1);
    expect(bridge.setVolume).toHaveBeenLastCalledWith(0.4);
    expect(bridge.seek).not.toHaveBeenCalled();
  });

  it('repassa eventos de erro e fim de stream e fecha o player ao destruir', async () => {
    const win = fakeWindow();
    const dataset: Record<string, string> = {};
    vi.stubGlobal('window', win);
    vi.stubGlobal('document', { documentElement: { dataset } });
    (globalThis as { location?: unknown }).location = { protocol: 'http:' };
    const bridge = fakeBridge();
    const player = new NativePlayer(bridge);
    const onError = vi.fn();
    const onEnded = vi.fn();
    player.onError = onError;
    player.onEnded = onEnded;

    await player.attach(fakeContainer, 'http://host/movie/1.mp4', { live: false });

    win.emit('leveiptv:native-player', { type: 'error', message: 'O canal não respondeu.' });
    win.emit('leveiptv:native-player', { type: 'ended' });
    expect(onError).toHaveBeenCalledWith('O canal não respondeu.');
    expect(onEnded).toHaveBeenCalledTimes(1);

    player.seek(30);
    expect(bridge.seek).toHaveBeenCalledWith(30);

    player.destroy();
    expect(bridge.stop).toHaveBeenCalledTimes(1);
    expect(dataset.nativeVideo).toBeUndefined();
    expect(win.removeEventListener).toHaveBeenCalledWith('leveiptv:native-player', expect.any(Function));
  });

  it('bloqueia conteúdo misto e não abre o player nativo', async () => {
    const win = fakeWindow();
    vi.stubGlobal('window', win);
    vi.stubGlobal('navigator', { userAgent: 'Desktop Chrome' });
    (globalThis as { location?: unknown }).location = { protocol: 'https:' };
    const bridge = fakeBridge();
    const player = new NativePlayer(bridge);
    const onError = vi.fn();
    player.onError = onError;

    await player.attach(fakeContainer, 'http://host/live/1.ts', { live: true });

    expect(onError).toHaveBeenCalledTimes(1);
    expect(bridge.open).not.toHaveBeenCalled();
  });
});
