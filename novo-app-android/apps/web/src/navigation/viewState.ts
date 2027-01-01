import { signal } from '@preact/signals';
import type { MovieSort } from '../data/sort';
import { scrollIntoViewNearest } from './spatial';

/**
 * Memória das telas: a categoria/aba escolhida, o item focado, a rolagem e o
 * lote montado continuam valendo quando a tela é desmontada (ao abrir um
 * detalhe ou assistir algo) e remontada na volta.
 *
 * Antes, ao voltar do detalhe/player, Filmes/Séries/TV ao Vivo recomeçavam em
 * "Todos" e o foco ia para o primeiro item da lateral em vez de ficar na aba e
 * no conteúdo que estavam selecionados.
 */

export const moviesView = signal<{ group: string; sort: MovieSort }>({ group: '__all__', sort: 'az' });
export const seriesView = signal<{ group: string }>({ group: '__all__' });
export const liveView = signal<{ group: string }>({ group: '__all__' });
export const searchView = signal<{ term: string }>({ term: '' });

export function setMoviesGroup(group: string): void {
  moviesView.value = { ...moviesView.value, group };
}

export function setMoviesSort(sort: MovieSort): void {
  moviesView.value = { ...moviesView.value, sort };
}

export function setSeriesGroup(group: string): void {
  seriesView.value = { group };
}

export function setLiveGroup(group: string): void {
  liveView.value = { group };
}

export function setSearchTerm(update: string | ((current: string) => string)): void {
  const current = searchView.value.term;
  searchView.value = { term: typeof update === 'function' ? update(current) : update };
}

const SELECTOR = '[data-focusable="true"]:not([data-disabled="true"])';
const SCROLLERS = '.browse__content, .browse__groups, .live__channels, .live__groups';

const focusKeys = new Map<string, string>();
const focusIndexes = new Map<string, number>();
const scrollTops = new Map<string, Record<string, number>>();
const limits = new Map<string, number>();

function containerKey(element: Element): string {
  if (element.id) return `#${element.id}`;
  return `.${element.classList[0] ?? ''}`;
}

/** O mesmo critério de visibilidade de `spatial.ts` (sem getComputedStyle). */
function visibleFocusables(scope: HTMLElement): HTMLElement[] {
  const nodes = scope.querySelectorAll<HTMLElement>(SELECTOR);
  const result: HTMLElement[] = [];
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index];
    if (node.closest('.topbar--hidden, .player__overlay--hidden')) continue;
    const rect = node.getBoundingClientRect();
    if (rect.width >= 2 && rect.height >= 2) result.push(node);
  }
  return result;
}

/** Lote montado (grade/canais): a volta reabre a mesma quantidade de itens. */
export function savedLimit(key: string, fallback: number): number {
  return limits.get(key) ?? fallback;
}

export function saveLimit(key: string, value: number): void {
  limits.set(key, value);
}

/**
 * Chamado pelo roteador antes de trocar de tela: guarda o item focado (chave
 * estável `data-focus-key` ou, sem ela, a posição entre os focáveis) e a
 * rolagem das listas da tela que vai sair.
 */
export function captureView(view: string): void {
  if (typeof document === 'undefined') return;
  const screen = document.getElementById('screen');
  if (!screen) return;

  const active = document.activeElement as HTMLElement | null;
  if (active && screen.contains(active) && active.matches(SELECTOR)) {
    const key = active.dataset.focusKey;
    if (key) {
      focusKeys.set(view, key);
      focusIndexes.delete(view);
    } else {
      const index = visibleFocusables(screen).indexOf(active);
      if (index >= 0) {
        focusIndexes.set(view, index);
        focusKeys.delete(view);
      }
    }
  }

  const positions: Record<string, number> = { '#screen': screen.scrollTop };
  const nodes = screen.querySelectorAll<HTMLElement>(SCROLLERS);
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index];
    positions[containerKey(node)] = node.scrollTop;
  }
  scrollTops.set(view, positions);
}

/**
 * Repõe rolagem e foco da tela que está voltando. Retorna false quando não há
 * memória (primeira visita): aí o chamador usa o foco padrão (`focusFirst`).
 */
export function restoreView(view: string): boolean {
  if (typeof document === 'undefined') return false;
  const screen = document.getElementById('screen');
  if (!screen) return false;

  const positions = scrollTops.get(view);
  if (positions) {
    for (const key of Object.keys(positions)) {
      const node = key === '#screen' ? screen : screen.querySelector<HTMLElement>(key);
      if (node) node.scrollTop = positions[key];
    }
  }

  let target: HTMLElement | null = null;
  const key = focusKeys.get(view);
  if (key) {
    const nodes = screen.querySelectorAll<HTMLElement>('[data-focus-key]');
    for (let index = 0; index < nodes.length; index += 1) {
      const node = nodes[index];
      if (node.dataset.focusKey !== key) continue;
      const rect = node.getBoundingClientRect();
      if (rect.width >= 2 && rect.height >= 2) {
        target = node;
        break;
      }
    }
  }
  if (!target) {
    const index = focusIndexes.get(view);
    if (index !== undefined) target = visibleFocusables(screen)[index] ?? null;
  }
  if (!target) return false;

  try {
    target.focus({ preventScroll: true });
  } catch {
    target.focus();
  }
  scrollIntoViewNearest(target);
  return true;
}

/** Troca de perfil/lista: categorias, rolagem e foco guardados não valem mais. */
export function resetViews(): void {
  moviesView.value = { group: '__all__', sort: 'az' };
  seriesView.value = { group: '__all__' };
  liveView.value = { group: '__all__' };
  searchView.value = { term: '' };
  focusKeys.clear();
  focusIndexes.clear();
  scrollTops.clear();
  limits.clear();
}
