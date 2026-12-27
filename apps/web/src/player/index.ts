import { isTizenEmulator, platform } from '../platform';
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
    // No emulador Tizen TV o AVPlay toca o stream mas não renderiza o plano de
    // vídeo (tela preta); o <video> do WebView toca o HLS nativo com imagem.
    if (api && !isTizenEmulator()) return new AvPlayPlayer(api);
  }
  return new Html5Player();
}
