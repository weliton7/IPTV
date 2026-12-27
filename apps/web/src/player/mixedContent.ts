/**
 * Um app em HTTPS que tenta tocar HTTP é bloqueado pelo WebView/TV e costuma
 * resultar em tela preta. Devolve a mensagem para a UI em vez de falhar em silêncio.
 * No WebView do Android TV o casco serve a página em https://appassets... e habilita
 * conteúdo misto (MIXED_CONTENT_ALWAYS_ALLOW), pois listas IPTV costumam usar HTTP.
 */
function isAndroidWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android.*;\s*wv\)/i.test(navigator.userAgent);
}

export function mixedContentError(url: string, protocol: string): string | null {
  if (protocol !== 'https:') return null;
  if (isAndroidWebView()) return null;
  if (!/^http:\/\//i.test(url)) return null;
  return 'Este canal usa HTTP e o aplicativo está em HTTPS. O aparelho bloqueia esse tipo de conexão. Peça ao provedor uma URL HTTPS ou use a lista em um app instalado (fora do navegador).';
}
