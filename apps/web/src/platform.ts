export type Platform = 'webos' | 'tizen' | 'android' | 'vidaa' | 'firetv' | 'roku' | 'web';

interface PlatformWindow extends Window {
  webOS?: { platform?: unknown };
  tizen?: {
    tvinputdevice?: { registerKey?: (key: string) => void };
  };
  avplay?: unknown;
  webapis?: { avplay?: unknown; productinfo?: { getModel?: () => string } };
  /** Hisense VIDAA expõe a ponte Hisense_* quando o app é hospedado na TV. */
  Hisense_installApp?: unknown;
  Hisense_registerKey?: unknown;
  /** Amazon Fire TV (Fire OS) usa o mesmo WebView do casco Android. */
  amazon?: unknown;
}

function ua(): string {
  return typeof navigator === 'undefined' ? '' : navigator.userAgent;
}

export function detectPlatform(): Platform {
  const agent = ua();
  const win = (typeof window !== 'undefined' ? window : {}) as PlatformWindow;
  if (/Web0S|webOS/i.test(agent) || Boolean(win.webOS)) return 'webos';
  if (/Tizen/i.test(agent) || Boolean(win.tizen)) return 'tizen';
  if (/VIDAA|Hisense/i.test(agent) || Boolean(win.Hisense_installApp)) return 'vidaa';
  if (/AFT[A-Z]|Fire ?TV|AFTS|AFTMM/i.test(agent) || (Boolean(win.amazon) && /Android/i.test(agent))) return 'firetv';
  if (/Android TV|GoogleTV|Google TV|BRAVIA|Philco|AOC|Multilaser|TCL/i.test(agent)) return 'android';
  if (/Roku/i.test(agent)) return 'roku';
  return 'web';
}

export const platform: Platform = detectPlatform();

export function isTV(): boolean {
  return platform !== 'web';
}

export function isDesktopBrowser(): boolean {
  return platform === 'web';
}

/**
 * Emulador Tizen TV (Extension 7.0): o pepper plugin do productinfo não tem a
 * biblioteca nativa no emulador e getModel() lança NotSupportedError ("Please
 * check dynamic library of this pepper plugin"); na TV real o método responde.
 * O AVPlay do emulador não renderiza o plano de vídeo, então o app usa o
 * player HTML5 nesse ambiente. Erros de outro tipo (p.ex. SecurityError) não
 * contam como emulador.
 */
export function isTizenEmulator(): boolean {
  if (typeof window === 'undefined') return false;
  const info = (window as unknown as PlatformWindow).webapis?.productinfo;
  if (!info || typeof info.getModel !== 'function') return false;
  try {
    info.getModel();
    return false;
  } catch (error) {
    return (error as { name?: string } | null)?.name === 'NotSupportedError';
  }
}

/** Diagnóstico curto do ambiente de player, exibido na tela de erro. */
export function playerDiagnostics(): string {
  const win = (typeof window !== 'undefined' ? window : {}) as PlatformWindow & {
    avplay?: unknown;
    MediaSource?: unknown;
  };
  const info = win.webapis?.productinfo;
  let model = 'none';
  if (info && typeof info.getModel === 'function') {
    try {
      model = String(info.getModel() ?? '').slice(0, 16) || 'empty';
    } catch (error) {
      model = (error as { name?: string } | null)?.name || 'error';
    }
  }
  const avplay = win.webapis?.avplay || win.avplay ? 1 : 0;
  const webapis = win.webapis ? 1 : 0;
  return `plat=${platform} webapis=${webapis} avplay=${avplay} model=${model} emu=${isTizenEmulator() ? 1 : 0} mse=${
    typeof win.MediaSource === 'function' ? 1 : 0
  }`;
}

/**
 * No Tizen, teclas de mídia do controle só chegam ao app depois de registradas.
 * Falha em um nome não impede o registro dos demais nem o resto do app.
 */
export function registerTizenKeys(): void {
  if (typeof window === 'undefined') return;
  const win = window as unknown as PlatformWindow;
  const device = win.tizen?.tvinputdevice;
  if (!device || typeof device.registerKey !== 'function') return;
  const keys = ['MediaPlay', 'MediaPause', 'MediaPlayPause', 'MediaFastForward', 'MediaRewind', 'MediaStop'];
  for (const key of keys) {
    try {
      device.registerKey(key);
    } catch {
      /* tecla não suportada nesta TV */
    }
  }
}

/** Teclas de mídia e números variam por fabricante; normalizamos por key e keyCode legado. */
export function mediaAction(
  event: KeyboardEvent
): 'play-pause' | 'play' | 'pause' | 'forward' | 'rewind' | 'stop' | null {
  switch (event.key) {
    case 'MediaPlayPause':
      return 'play-pause';
    case 'MediaPlay':
      return 'play';
    case 'MediaPause':
      return 'pause';
    case 'MediaFastForward':
      return 'forward';
    case 'MediaRewind':
      return 'rewind';
    case 'MediaStop':
      return 'stop';
    default:
      break;
  }
  const code = event.keyCode;
  if (code === 179 || code === 415) return 'play-pause';
  if (code === 19 || event.key === 'MediaPause') return 'pause';
  if (code === 417) return 'forward';
  if (code === 412) return 'rewind';
  if (code === 413) return 'stop';
  if (code === 10252) return 'play-pause';
  return null;
}

export function channelAction(event: KeyboardEvent): 'up' | 'down' | null {
  if (event.key === 'ChannelUp') return 'up';
  if (event.key === 'ChannelDown') return 'down';
  const code = event.keyCode;
  // 427/428 e 33/34: Tizen e webOS; 166/167: códigos nativos do Android TV.
  if (code === 427 || code === 33 || code === 166) return 'up';
  if (code === 428 || code === 34 || code === 167) return 'down';
  return null;
}

const TELEMETRY = false;

/** Logs discretos: nunca incluem credenciais ou URLs completas de playlist. */
export function debug(...args: unknown[]): void {
  if (!TELEMETRY) return;
  console.log('[LeveIPTV]', ...args);
}
