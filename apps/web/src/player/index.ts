import { platform } from '../platform';
import type { PlayerAdapter } from './adapter';
import { AvPlayPlayer, getAvPlay } from './avplay';
import { Html5Player } from './html5';
import { getNativeBridge, NativePlayer } from './native';

export type { PlayerAdapter, PlayerCapabilities, PlayerSnapshot, PlayerTrack } from './adapter';
export { Html5Player } from './html5';
export { NativePlayer } from './native';

export function createPlayerAdapter(): PlayerAdapter {
  // Android TV: o casco nativo expõe window.LeveIPTVNative (Media3/ExoPlayer).
  const native = getNativeBridge();
  if (native) return new NativePlayer(native);
  if (platform === 'tizen' || platform === 'webos' || platform === 'android') {
    const api = getAvPlay();
    // AVPlay sempre que existir: é o player da TV real. Não usar
    // webapis.productinfo.getModel() para detectar emulador: na TV real
    // UN50AU7700 (Tizen 6.0) ele também lança NotSupportedError e o app caía no
    // <video>, que não toca os canais ao vivo (HLS).
    if (api) return new AvPlayPlayer(api);
  }
  return new Html5Player();
}
