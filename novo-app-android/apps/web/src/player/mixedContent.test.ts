import { describe, expect, it, vi, afterEach } from 'vitest';
import { mixedContentError } from './mixedContent';
import { Html5Player } from './html5';
import { AvPlayPlayer } from './avplay';

afterEach(() => {
  delete (globalThis as { location?: unknown }).location;
  vi.restoreAllMocks();
});

describe('mixedContentError', () => {
  it('bloqueia HTTP quando o app está em HTTPS', () => {
    const message = mixedContentError('http://provedor/canal.m3u8', 'https:');
    expect(message).toMatch(/HTTP/);
    expect(message).toMatch(/HTTPS/);
  });

  it('permite HTTPS em app HTTPS', () => {
    expect(mixedContentError('https://provedor/canal.m3u8', 'https:')).toBeNull();
  });

  it('permite HTTP em app HTTP (navegador local)', () => {
    expect(mixedContentError('http://provedor/canal.m3u8', 'http:')).toBeNull();
  });
});

describe('adaptadores avisam conteúdo misto', () => {
  it('Html5Player chama onError e não cria <video>', async () => {
    (globalThis as { location?: unknown }).location = { protocol: 'https:' };
    const player = new Html5Player();
    const onError = vi.fn();
    player.onError = onError;
    const container = { appendChild: vi.fn() } as unknown as HTMLElement;

    await player.attach(container, 'http://provedor/canal.m3u8', { live: true });

    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0][0]).toMatch(/HTTP e o aplicativo está em HTTPS/);
    expect(container.appendChild).not.toHaveBeenCalled();
  });

  it('AvPlayPlayer chama onError e não abre o stream', async () => {
    (globalThis as { location?: unknown }).location = { protocol: 'https:' };
    const api = {
      open: vi.fn(),
      close: vi.fn(),
      prepareAsync: vi.fn(),
      play: vi.fn(),
      pause: vi.fn(),
      stop: vi.fn(),
      seekTo: vi.fn(),
      getCurrentTime: () => 0,
      getDuration: () => 0,
      setDisplayRect: vi.fn(),
      setListener: vi.fn()
    };
    const player = new AvPlayPlayer(api);
    const onError = vi.fn();
    player.onError = onError;

    await player.attach({} as HTMLElement, 'http://provedor/canal.m3u8', { live: true });

    expect(onError).toHaveBeenCalledTimes(1);
    expect(api.open).not.toHaveBeenCalled();
  });
});
