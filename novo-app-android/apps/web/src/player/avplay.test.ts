import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AvPlayPlayer } from './avplay';

/** Simula a API AVPlay das TVs (webOS/Tizen) para validar o ciclo do adaptador. */
function fakeAvPlay() {
  const api = {
    open: vi.fn(),
    close: vi.fn(),
    prepareAsync: vi.fn((success: () => void, _fail: (error: unknown) => void) => {
      success();
    }),
    play: vi.fn(),
    pause: vi.fn(),
    stop: vi.fn(),
    seekTo: vi.fn(),
    getCurrentTime: vi.fn(() => 42_000),
    getDuration: vi.fn(() => 120_000),
    setDisplayRect: vi.fn(),
    setListener: vi.fn(),
    setVolume: vi.fn()
  };
  return api;
}

function fakeContainer() {
  return {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1920, height: 1080 }),
    appendChild: vi.fn()
  } as unknown as HTMLElement;
}

describe('AvPlayPlayer', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      innerWidth: 1920,
      innerHeight: 1080
    });
  });

  it('abre a URL, define a área de vídeo e inicia o player nativo', async () => {
    const api = fakeAvPlay();
    const player = new AvPlayPlayer(api);
    await player.attach(fakeContainer(), 'http://host/live/user/pass/1.m3u8', { live: true });

    expect(api.open).toHaveBeenCalledWith('http://host/live/user/pass/1.m3u8');
    expect(api.setDisplayRect).toHaveBeenCalledWith(0, 0, 1920, 1080);
    expect(api.prepareAsync).toHaveBeenCalledTimes(1);
    expect(api.play).toHaveBeenCalledTimes(1);

    const snapshot = player.getSnapshot();
    expect(snapshot.currentTime).toBe(42);
    expect(snapshot.live).toBe(true);
    expect(snapshot.duration).toBe(0);
    expect(snapshot.paused).toBe(false);
  });

  it('não permite seek em canal ao vivo, mas permite em VOD', async () => {
    const api = fakeAvPlay();
    const live = new AvPlayPlayer(api);
    await live.attach(fakeContainer(), 'http://host/live/1.m3u8', { live: true });
    live.seek(30);
    expect(api.seekTo).not.toHaveBeenCalled();

    const vodApi = fakeAvPlay();
    const vod = new AvPlayPlayer(vodApi);
    await vod.attach(fakeContainer(), 'http://host/movie/1.mp4', { live: false });
    vod.seek(30);
    expect(vodApi.seekTo).toHaveBeenCalledWith(30_000);
  });

  it('retoma de startAt, ajusta volume e fecha o player ao destruir', async () => {
    const api = fakeAvPlay();
    const player = new AvPlayPlayer(api);
    await player.attach(fakeContainer(), 'http://host/movie/1.mp4', { live: false, startAt: 95 });
    expect(api.seekTo).toHaveBeenCalledWith(95_000);

    player.setVolume(0.4);
    expect(api.setVolume).toHaveBeenCalledWith(0.4);

    const snapshot = player.getSnapshot();
    expect(snapshot.duration).toBe(120);

    player.destroy();
    expect(api.stop).toHaveBeenCalledTimes(1);
    expect(api.close).toHaveBeenCalledTimes(1);
  });

  it('repassa erro de preparação e evento de fim de stream', async () => {
    const api = fakeAvPlay();
    const failure = new Error('prepare falhou');
    api.prepareAsync.mockImplementationOnce((_ok: () => void, fail: (error: unknown) => void) => fail(failure));

    const player = new AvPlayPlayer(api);
    await expect(player.attach(fakeContainer(), 'http://host/live/1.m3u8', { live: true })).rejects.toThrow(
      'prepare falhou'
    );

    const listener = api.setListener.mock.calls[0][0] as Record<string, (...args: unknown[]) => void>;
    const onEnded = vi.fn();
    player.onEnded = onEnded;
    listener.onstreamcompleted();
    expect(onEnded).toHaveBeenCalledTimes(1);
  });
});
