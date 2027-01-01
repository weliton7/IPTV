import { cleanTitle } from './sanitize';

export function formatDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.round((total % 3600) / 60);
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}min` : `${hours}h`;
  return `${minutes}min`;
}

export function formatPlaybackTime(seconds?: number): string {
  const total = Math.max(0, Math.floor(seconds ?? 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return h > 0 ? `${h}:${mm}:${String(s).padStart(2, '0')}` : `${mm}:${String(s).padStart(2, '0')}`;
}

export function formatClock(timestamp: number, locale = 'pt-BR'): string {
  try {
    return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(timestamp);
  } catch {
    const date = new Date(timestamp);
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }
}

export function formatDay(timestamp: number, locale = 'pt-BR'): string {
  try {
    return new Intl.DateTimeFormat(locale, { weekday: 'short', day: '2-digit', month: 'short' }).format(timestamp);
  } catch {
    return new Date(timestamp).toLocaleDateString();
  }
}

export function progressRatio(position?: number, duration?: number): number {
  if (!position || !duration || duration <= 0) return 0;
  return Math.min(1, Math.max(0, position / duration));
}

export function parseYear(value?: string | number): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return undefined;
  const match = /(19|20)\d{2}/.exec(value);
  return match ? Number(match[0]) : undefined;
}

export function parseDurationSeconds(value?: string | number): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  if (typeof value !== 'string') return undefined;
  const clock = /^(\d{1,2}):(\d{2}):(\d{2})$/.exec(value.trim());
  if (clock) return Number(clock[1]) * 3600 + Number(clock[2]) * 60 + Number(clock[3]);
  const minutes = /^(\d{1,3})\s*min/i.exec(value.trim());
  if (minutes) return Number(minutes[1]) * 60;
  return undefined;
}

// Os intervalos incluem marcas combinantes de propósito: o teste é feito
// caractere a caractere (for...of) e só quer saber se há letra ou número.
/* eslint-disable no-misleading-character-class */
// RegExp por string: o regex literal era quebrado pelo Prettier e a diretiva
// de linha do ESLint deixava de valer.
const FIRST_LETTER = new RegExp(
  '[A-Za-zÀ-ÖØ-öø-ÿ0-9\\u0100-\\u02AF\\u0370-\\u03FF\\u0400-\\u04FF\\u0600-\\u06FF\\u0900-\\u097F\\u3040-\\u30FF\\u3400-\\u9FFF\\uAC00-\\uD7AF]'
);
/* eslint-enable no-misleading-character-class */

/**
 * Sigla para a capa de reserva. Ignora parênteses, traços e pontuação:
 * "(L) 23.5" virava "(2" e aparecia como um nome estranho no card.
 */
function firstLetter(word: string): string {
  for (const character of word) {
    if (FIRST_LETTER.test(character)) return character.toUpperCase();
  }
  return '';
}

function letterCount(word: string): number {
  let count = 0;
  for (const character of word) if (FIRST_LETTER.test(character)) count += 1;
  return count;
}

export function seasonLabel(count: number): string {
  return `${count} ${count === 1 ? 'temporada' : 'temporadas'}`;
}

export function initials(name: string): string {
  const cleaned = cleanTitle(name);
  const parts = cleaned.split(/\s+/).filter(Boolean);
  // Palavras de ligação ("de", "da", "e") não geram sigla: "Diário de Viagem"
  // ficava "DD" (Diário + de) em vez de "DV".
  const significant = parts.filter((word) => letterCount(word) >= 3);
  const pool = significant.length >= 2 ? significant : parts;
  const letters = pool.map(firstLetter).filter(Boolean);
  if (letters.length >= 2) return `${letters[0]}${letters[1]}`;
  const only = cleaned.replace(/[^\w\u00C0-\uFFFF]/g, '');
  if (only.length >= 2) return only.slice(0, 2).toUpperCase();
  return (letters[0] ?? only).toUpperCase() || '?';
}
