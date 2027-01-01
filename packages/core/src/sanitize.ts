// Remove caracteres de controle vindos de listas/EPG; a faixa é intencional.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Remove caracteres de controle e limita o tamanho de textos vindos de playlist/EPG. */
export function cleanText(value: unknown, maxLength = 500): string {
  if (typeof value !== 'string') return '';
  return value.replace(CONTROL_CHARS, '').replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

/**
 * Tira marcações de idioma que o provedor coloca no início do nome
 * ("(L) 23.5" → "23.5", "[D] Filme" → "Filme"). Qualidade como "(4K)"
 * fica, porque faz parte do nome original do título.
 */
const TITLE_TAG = /^\s*(?:[([]\s*(?:L|D|LEG|DUB|SUB)\s*[)\]]\s*)+/i;
/** Ano entre parênteses no fim do nome; o ano já aparece separado na ficha. */
const TITLE_YEAR = /\s*[([]\s*(?:19|20)\d{2}\s*[)\]]\s*$/;

export function cleanTitle(value: unknown, maxLength = 500): string {
  const text = cleanText(value, maxLength);
  const cleaned = text.replace(TITLE_TAG, '').replace(TITLE_YEAR, '').trim();
  return cleaned || text;
}

/** Aceita apenas http/https, bloqueando esquemas como javascript: ou data:. */
export function safeHttpUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const raw = value.trim();
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

export function normalizeServer(value: string): string | null {
  const raw = value.trim().replace(/\/+$/, '');
  if (!raw) return null;
  const withProtocol = /^https?:\/\//i.test(raw) ? raw : `http://${raw}`;
  const normalized = safeHttpUrl(withProtocol);
  // new URL('http://host') acrescenta '/', o que geraria '//player_api.php'.
  return normalized ? normalized.replace(/\/+$/, '') : null;
}

export function decodeEntities(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&amp;/g, '&');
}
