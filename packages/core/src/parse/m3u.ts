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
 * Parser M3U incremental: recebe pedaços do download e devolve as entradas
 * completas, sem `split` e sem esperar a lista inteira. `maxEntries` limita o
 * catálogo em listas gigantes: as primeiras entradas (onde ficam os canais ao
 * vivo) são mantidas.
 */
export class M3uStreamParser {
  private pending: { name: string; attrs: Record<string, string> } | null = null;
  private rest = '';
  private started = false;
  private count = 0;
  private readonly maxEntries: number;

  constructor(maxEntries = Number.POSITIVE_INFINITY) {
    this.maxEntries = maxEntries;
  }

  /** Já atingiu o teto de entradas. */
  get full(): boolean {
    return this.count >= this.maxEntries;
  }

  push(chunk: string): M3uEntry[] {
    if (this.full || !chunk) return [];
    const out: M3uEntry[] = [];
    let text = chunk;
    if (!this.started) {
      this.started = true;
      if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    }
    if (this.rest) {
      text = this.rest + text;
      this.rest = '';
    }
    let start = 0;
    while (!this.full) {
      const end = text.indexOf('\n', start);
      if (end < 0) break;
      this.line(text.slice(start, end), out);
      start = end + 1;
    }
    this.rest = this.full ? '' : text.slice(start);
    return out;
  }

  finish(): M3uEntry[] {
    const out: M3uEntry[] = [];
    if (this.rest && !this.full) {
      const line = this.rest;
      this.rest = '';
      this.line(line, out);
    }
    return out;
  }

  private line(raw: string, out: M3uEntry[]): void {
    const line = raw.trim();
    if (!line) return;

    if (line.charCodeAt(0) === 35) {
      if (line.length > 7 && /^#EXTINF/i.test(line)) {
        this.pending = { name: readName(line), attrs: readAttributes(line) };
      } else if (line.length > 8 && /^#EXTGRP:/i.test(line)) {
        if (this.pending) {
          // #EXTGRP é declarado por entrada e tem prioridade sobre group-title.
          this.pending.attrs['group-title'] = line.slice(line.indexOf(':') + 1);
        }
      }
      return;
    }

    const pending = this.pending;
    if (!pending) return;
    this.pending = null;

    const url = safeHttpUrl(line);
    if (!url) return;
    const { attrs } = pending;
    const duration = Number.parseInt(attrs['#extinf'] ?? '-1', 10);
    out.push({
      name: pending.name || cleanText(attrs['tvg-name']) || 'Sem nome',
      url,
      logo: safeHttpUrl(attrs['tvg-logo']),
      group: cleanText(attrs['group-title'], 120) || undefined,
      tvgId: cleanText(attrs['tvg-id'], 120) || undefined,
      tvgName: cleanText(attrs['tvg-name'], 200) || undefined,
      duration: Number.isFinite(duration) && duration > 0 ? duration : undefined
    });
    this.count += 1;
  }
}

/**
 * Lê a lista linha a linha (sem `split`, que criava centenas de milhares de
 * strings extras em listas grandes). `maxEntries` limita o catálogo em listas
 * gigantes: as primeiras entradas (onde ficam os canais ao vivo) são mantidas.
 */
export function parseM3U(input: string, maxEntries = Number.POSITIVE_INFINITY): M3uEntry[] {
  if (typeof input !== 'string' || input.length === 0) return [];
  const parser = new M3uStreamParser(maxEntries);
  const entries = parser.push(input);
  const tail = parser.finish();
  if (tail.length > 0) entries.push(...tail);
  return entries;
}
