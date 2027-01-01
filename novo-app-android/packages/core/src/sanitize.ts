/**
 * Remove caracteres de controle, colapsa espaços e limita o tamanho de textos
 * vindos de playlist/EPG. Feito caractere a caractere (sem regex): no WebView
 * 52 de TVBOX antiga o replace com regex custava ~0,5 ms por nome e 86 mil
 * itens travavam a abertura do catálogo por minutos.
 */
export function cleanText(value: unknown, maxLength = 500): string {
  if (typeof value !== 'string' || value.length === 0 || maxLength <= 0) return '';
  let out = '';
  let pendingSpace = false;
  let kept = 0;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code < 32) {
      // \t, \n, \v, \f e \r são espaços; os demais caracteres de controle somem.
      if (code >= 9 && code <= 13 && out.length > 0) pendingSpace = true;
      continue;
    }
    if (code === 127) continue;
    if (code === 32 || code === 160) {
      if (out.length > 0) pendingSpace = true;
      continue;
    }
    if (pendingSpace) {
      if (kept >= maxLength) break;
      out += ' ';
      kept += 1;
      pendingSpace = false;
      if (kept >= maxLength) break;
    }
    out += value[index];
    kept += 1;
    if (kept >= maxLength) break;
  }
  return out;
}

/**
 * Tira marcações de idioma que o provedor coloca no início do nome
 * ("(L) 23.5" → "23.5", "[D] Filme" → "Filme"). Qualidade como "(4K)"
 * fica, porque faz parte do nome original do título.
 */
export function cleanTitle(value: unknown, maxLength = 500): string {
  const text = cleanText(value, maxLength);
  let rest = text;
  for (;;) {
    if (rest.length < 3) break;
    const open = rest.charCodeAt(0);
    if (open !== 40 && open !== 91) break; // ( ou [
    let end = -1;
    let tag = '';
    for (let index = 1; index < rest.length && end < 0; index += 1) {
      const code = rest.charCodeAt(index);
      if (code === 41 || code === 93) {
        end = index;
      } else if (code === 32) {
        continue;
      } else if (code >= 65 && code <= 90) {
        tag += rest[index];
      } else if (code >= 97 && code <= 122) {
        tag += rest[index].toUpperCase();
      } else {
        break;
      }
      if (index > 8) break;
    }
    if (end < 0) break;
    if (tag !== 'L' && tag !== 'D' && tag !== 'LEG' && tag !== 'DUB' && tag !== 'SUB') break;
    let next = end + 1;
    while (next < rest.length && rest.charCodeAt(next) === 32) next += 1;
    rest = rest.slice(next);
  }
  return rest || text;
}

/**
 * Aceita apenas http/https, bloqueando esquemas como javascript: ou data:.
 * Caminho rápido sem `new URL()` para URLs simples: criar o objeto em milhares
 * de logos no Chromium 52 (TVBOX antiga) era muito lento. Entradas fora do
 * padrão simples passam pelo parser padrão, que continua validando.
 */
export function safeHttpUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const raw = value.trim();
  if (!/^https?:\/\//i.test(raw)) return undefined;
  const schemeEnd = raw.indexOf('://') + 3;
  let authorityEnd = raw.length;
  for (let index = schemeEnd; index < raw.length; index += 1) {
    const code = raw.charCodeAt(index);
    if (code === 47 || code === 63 || code === 35) {
      authorityEnd = index;
      break;
    }
    if (code <= 32 || code === 127) return undefined;
  }
  const authority = raw.slice(schemeEnd, authorityEnd);
  let valid = authority.length > 0;
  let hasPort = false;
  let portDigits = 0;
  for (let index = 0; index < authority.length && valid; index += 1) {
    const code = authority.charCodeAt(index);
    if (code === 58) {
      if (hasPort) valid = false;
      hasPort = true;
      continue;
    }
    if (hasPort) {
      if (code < 48 || code > 57) valid = false;
      else portDigits += 1;
      continue;
    }
    const isHostChar =
      (code >= 48 && code <= 57) ||
      (code >= 65 && code <= 90) ||
      (code >= 97 && code <= 122) ||
      code === 45 ||
      code === 46 ||
      code === 95;
    if (!isHostChar) valid = false;
  }
  if (hasPort && portDigits === 0) valid = false;
  if (valid) {
    for (let index = authorityEnd; index < raw.length; index += 1) {
      const code = raw.charCodeAt(index);
      if (code <= 32 || code === 127) return undefined;
    }
    return raw;
  }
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
