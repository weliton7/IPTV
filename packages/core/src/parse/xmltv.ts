import { cleanText, decodeEntities } from '../sanitize';

export interface XmltvChannel {
  id: string;
  name: string;
  icon?: string;
}

export interface XmltvProgramme {
  channel: string;
  start: number;
  stop: number;
  title: string;
  description?: string;
}

export interface XmltvData {
  channels: XmltvChannel[];
  programmes: XmltvProgramme[];
}

const BLOCK_XMLTV_DATE = /^\s*(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?\s*([+-]\d{4})?/;

export function parseXmltvDate(value: string): number | null {
  const match = BLOCK_XMLTV_DATE.exec(value ?? '');
  if (!match) return null;
  const [, year, month, day, hour, minute, second, offset] = match;
  const ms = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second ?? '0')
  );
  if (!Number.isFinite(ms)) return null;
  if (offset) {
    const sign = offset.startsWith('-') ? -1 : 1;
    const hours = Number(offset.slice(1, 3));
    const minutes = Number(offset.slice(3, 5));
    return ms - sign * (hours * 60 + minutes) * 60_000;
  }
  return ms;
}

function attributes(source: string): Record<string, string> {
  const result: Record<string, string> = {};
  const re = /([a-zA-Z0-9_:-]+)\s*=\s*"([^"]*)"/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(source)) !== null) result[match[1].toLowerCase()] = match[2];
  return result;
}

function innerTag(body: string, tag: string): string | undefined {
  const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'i');
  const match = re.exec(body);
  if (!match) return undefined;
  const text = cleanText(decodeEntities(match[1].replace(/<[^>]+>/g, '')), 2000);
  return text || undefined;
}

function parseChannelBlock(attrsSource: string, body: string): XmltvChannel | null {
  const attrs = attributes(attrsSource);
  const id = cleanText(attrs.id, 160);
  if (!id) return null;
  const name = innerTag(body, 'display-name') ?? id;
  const iconMatch = /<icon\b([^>]*)\/?>/i.exec(body);
  return {
    id,
    name,
    icon: iconMatch ? safeIcon(attributes(iconMatch[1]).src) : undefined
  };
}

function parseProgrammeBlock(attrsSource: string, body: string): XmltvProgramme | null {
  const attrs = attributes(attrsSource);
  const start = parseXmltvDate(attrs.start ?? '');
  const stop = parseXmltvDate(attrs.stop ?? '');
  const channel = cleanText(attrs.channel, 160);
  if (!start || !stop || stop <= start || !channel) return null;
  const title = innerTag(body, 'title');
  if (!title) return null;
  return {
    channel,
    start,
    stop,
    title,
    description: innerTag(body, 'desc')
  };
}

/** Parser tolerante a arquivos grandes: uma passada por `programme`/`channel`. */
export function parseXmltv(xml: string): XmltvData {
  const channels: XmltvChannel[] = [];
  const programmes: XmltvProgramme[] = [];
  if (!xml) return { channels, programmes };

  const channelRe = /<channel\b([^>]*)>([\s\S]*?)<\/channel>/gi;
  let channelMatch: RegExpExecArray | null;
  while ((channelMatch = channelRe.exec(xml)) !== null) {
    const channel = parseChannelBlock(channelMatch[1], channelMatch[2]);
    if (channel) channels.push(channel);
  }

  const programmeRe = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/gi;
  let programmeMatch: RegExpExecArray | null;
  while ((programmeMatch = programmeRe.exec(xml)) !== null) {
    const programme = parseProgrammeBlock(programmeMatch[1], programmeMatch[2]);
    if (programme) programmes.push(programme);
  }

  programmes.sort((a, b) => a.start - b.start);
  return { channels, programmes };
}

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Mesmo parser, mas devolve o controle à linha de comando a cada `yieldEvery`
 * programas. Um XMLTV de 30 MB não congela a interface da TV durante o parse.
 */
export async function parseXmltvAsync(xml: string, yieldEvery = 1500): Promise<XmltvData> {
  const channels: XmltvChannel[] = [];
  const programmes: XmltvProgramme[] = [];
  if (!xml) return { channels, programmes };

  const channelRe = /<channel\b([^>]*)>([\s\S]*?)<\/channel>/gi;
  let channelMatch: RegExpExecArray | null;
  let sinceYield = 0;
  while ((channelMatch = channelRe.exec(xml)) !== null) {
    const channel = parseChannelBlock(channelMatch[1], channelMatch[2]);
    if (channel) channels.push(channel);
    sinceYield += 1;
    if (sinceYield >= yieldEvery) {
      sinceYield = 0;
      await yieldToMain();
    }
  }

  const programmeRe = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/gi;
  let programmeMatch: RegExpExecArray | null;
  sinceYield = 0;
  while ((programmeMatch = programmeRe.exec(xml)) !== null) {
    const programme = parseProgrammeBlock(programmeMatch[1], programmeMatch[2]);
    if (programme) programmes.push(programme);
    sinceYield += 1;
    if (sinceYield >= yieldEvery) {
      sinceYield = 0;
      await yieldToMain();
    }
  }

  programmes.sort((a, b) => a.start - b.start);
  return { channels, programmes };
}

function safeIcon(value: string | undefined): string | undefined {
  if (!value) return undefined;
  return /^https?:\/\//i.test(value) ? value : undefined;
}

/**
 * Agrupa os programas por canal uma única vez. A lista de entrada já vem
 * ordenada por início, então cada canal herda a ordem e a busca vira binária.
 */
// Agrupar até 30 mil programas custa ~0,3 s na TV; o resultado fica guardado
// por lista de programas (a mesma lista do EPG em cache).
const programmeIndexCache = new WeakMap<XmltvProgramme[], Map<string, XmltvProgramme[]>>();

export function groupProgrammesByChannel(programmes: XmltvProgramme[]): Map<string, XmltvProgramme[]> {
  const cached = programmeIndexCache.get(programmes);
  if (cached) return cached;
  const index = new Map<string, XmltvProgramme[]>();
  for (const programme of programmes) {
    const list = index.get(programme.channel);
    if (list) list.push(programme);
    else index.set(programme.channel, [programme]);
  }
  programmeIndexCache.set(programmes, index);
  return index;
}

/** Programa em exibição no instante `at` (busca binária na lista do canal). */
export function programmeAtInList(list: XmltvProgramme[], at: number): XmltvProgramme | null {
  let low = 0;
  let high = list.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (list[mid].start <= at) {
      found = mid;
      low = mid + 1;
    } else high = mid - 1;
  }
  if (found < 0) return null;
  // Programas podem se sobrepor; volta algumas posições para achar o que está no ar.
  for (let index = found; index >= 0 && index > found - 32; index -= 1) {
    if (list[index].stop > at) return list[index];
  }
  return null;
}

/** Próximo programa que começa depois de `at`. */
export function nextProgrammeInList(list: XmltvProgramme[], at: number): XmltvProgramme | null {
  let low = 0;
  let high = list.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (list[mid].start > at) {
      found = mid;
      high = mid - 1;
    } else low = mid + 1;
  }
  return found >= 0 ? list[found] : null;
}

export function programmeAt(programmes: XmltvProgramme[], channel: string, at: number): XmltvProgramme | null {
  const current: XmltvProgramme | null = null;
  for (const programme of programmes) {
    if (programme.channel !== channel) continue;
    if (programme.start <= at && programme.stop > at) return programme;
    if (programme.start > at) break;
  }
  return current;
}

export function nextProgramme(programmes: XmltvProgramme[], channel: string, at: number): XmltvProgramme | null {
  for (const programme of programmes) {
    if (programme.channel !== channel) continue;
    if (programme.start > at) return programme;
  }
  return null;
}
