import { cleanText, decodeEntities, safeHttpUrl } from '../sanitize';

export interface M3uEntry {
  name: string;
  url: string;
  logo?: string;
  group?: string;
  tvgId?: string;
  tvgName?: string;
  duration?: number;
}

const ATTR_RE = /([a-zA-Z0-9_-]+)\s*=\s*"([^"]*)"/g;

function readAttributes(line: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  ATTR_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = ATTR_RE.exec(line)) !== null) {
    attrs[match[1].toLowerCase()] = match[2];
  }
  return attrs;
}

/** Nome do canal vem depois da primeira vírgula fora de aspas. */
function readName(line: string): string {
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) return cleanText(decodeEntities(line.slice(i + 1)));
  }
  return '';
}

/**
 * Lê a lista linha a linha (sem `split`, que criava centenas de milhares de
 * strings extras em listas grandes). `maxEntries` limita o catálogo em lists
 * gigantes: as primeiras entradas (onde ficam os canais ao vivo) são mantidas.
 */
export function parseM3U(input: string, maxEntries = Number.POSITIVE_INFINITY): M3uEntry[] {
  if (typeof input !== 'string' || input.length === 0) return [];
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const entries: M3uEntry[] = [];
  let pending: { name: string; attrs: Record<string, string> } | null = null;
  const total = text.length;
  let start = 0;

  while (start < total && entries.length < maxEntries) {
    let end = text.indexOf('\n', start);
    if (end < 0) end = total;
    let lineEnd = end;
    if (lineEnd > start && text.charCodeAt(lineEnd - 1) === 13) lineEnd -= 1;
    const line = text.slice(start, lineEnd).trim();
    start = end + 1;
    if (!line) continue;

    if (line.charCodeAt(0) === 35) {
      if (line.length > 7 && /^#EXTINF/i.test(line)) {
        pending = { name: readName(line), attrs: readAttributes(line) };
      } else if (line.length > 8 && /^#EXTGRP:/i.test(line)) {
        if (pending) {
          // #EXTGRP é declarado por entrada e tem prioridade sobre group-title.
          pending.attrs['group-title'] = line.slice(line.indexOf(':') + 1);
        }
      }
      continue;
    }

    if (!pending) continue;

    const url = safeHttpUrl(line);
    if (url) {
      const { attrs } = pending;
      const duration = Number.parseInt(attrs['#extinf'] ?? '-1', 10);
      entries.push({
        name: pending.name || cleanText(attrs['tvg-name']) || 'Sem nome',
        url,
        logo: safeHttpUrl(attrs['tvg-logo']),
        group: cleanText(attrs['group-title'], 120) || undefined,
        tvgId: cleanText(attrs['tvg-id'], 120) || undefined,
        tvgName: cleanText(attrs['tvg-name'], 200) || undefined,
        duration: Number.isFinite(duration) && duration > 0 ? duration : undefined
      });
    }
    pending = null;
  }

  return entries;
}
