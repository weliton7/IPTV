/**
 * Converte SRT para WebVTT e resolve charset (UTF-8 com BOM, UTF-8 sem BOM e
 * ISO-8859-1), comum nas legendas dos provedores.
 */
const TAG = /<[^>]*>/g;
const ASS_POSITION = /\{\\[^}]*\}/g;
const TIMECODE = /(\d{1,2}:\d{2}:\d{2})[,.](\d{3})\s*-->\s*(\d{1,2}:\d{2}:\d{2})[,.](\d{3})/;

export function decodeSubtitleBytes(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);

  if (view.length >= 3 && view[0] === 0xef && view[1] === 0xbb && view[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(view.subarray(3));
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(view);
  } catch {
    return new TextDecoder('iso-8859-1').decode(view);
  }
}

function cleanLine(line: string): string {
  return line.replace(TAG, '').replace(ASS_POSITION, '').trim();
}

export function srtToVtt(source: string): string {
  const normalized = source.replace(/\r\n?/g, '\n').trim();
  if (!normalized) return 'WEBVTT\n';

  const blocks: string[] = [];
  for (const block of normalized.split(/\n{2,}/)) {
    const lines = block.split('\n').map((line) => line.trim());
    const timeIndex = lines.findIndex((line) => TIMECODE.test(line));
    if (timeIndex < 0) continue;

    const match = TIMECODE.exec(lines[timeIndex]);
    if (!match) continue;
    const [, start, startMs, stop, stopMs] = match;

    const text = lines
      .slice(timeIndex + 1)
      .map(cleanLine)
      .filter(Boolean)
      .join('\n');
    if (!text) continue;

    blocks.push(`${start}.${startMs} --> ${stop}.${stopMs}\n${text}`);
  }

  return `WEBVTT\n\n${blocks.join('\n\n')}${blocks.length > 0 ? '\n' : ''}`;
}

export function srtToVttFromBytes(bytes: ArrayBuffer | Uint8Array): string {
  return srtToVtt(decodeSubtitleBytes(bytes));
}
