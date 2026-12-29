import { channelAction, mediaAction } from '../platform';
import { playUiSound } from '../ui/sounds';

export type Direction = 'left' | 'right' | 'up' | 'down';

const SELECTOR = '[data-focusable="true"]:not([data-disabled="true"])';

let initialized = false;
let keyboardOpen = false;
let backHandler: (() => boolean) | null = null;

export function setKeyboardOpen(open: boolean): void {
  keyboardOpen = open;
}

export function setBackHandler(handler: (() => boolean) | null): void {
  backHandler = handler;
}

function isVisible(element: HTMLElement): boolean {
  // getComputedStyle por candidato force recalculo de estilo e travava a
  // navegação em listas grandes. Containers ocultos do app são conhecidos.
  if (element.closest('.topbar--hidden, .player__overlay--hidden')) return false;
  const rect = element.getBoundingClientRect();
  return rect.width >= 2 && rect.height >= 2;
}

/** Com um modal aberto, a navegação fica restrita a ele. */
function activeScope(): ParentNode {
  return document.querySelector('.modal-backdrop') ?? document;
}

export function focusables(scope: ParentNode = activeScope()): HTMLElement[] {
  return Array.from(scope.querySelectorAll<HTMLElement>(SELECTOR)).filter(isVisible);
}

function inViewportRect(rect: DOMRect): boolean {
  return rect.bottom > 0 && rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth;
}

function inViewport(element: HTMLElement): boolean {
  return inViewportRect(element.getBoundingClientRect());
}

export function focusFirst(scope: ParentNode = activeScope()): boolean {
  const preferred = scope.querySelector<HTMLElement>('[data-autofocus="true"]');
  if (preferred && isVisible(preferred)) {
    focusElement(preferred);
    return true;
  }
  const all = focusables(scope);
  // Se nada está na dobra (ex.: teclado abaixo do viewport), ainda assim foca:
  // focusElement rola o ancestral rolável até o elemento.
  const target = all.find(inViewport) ?? all[0];
  if (!target) return false;
  focusElement(target);
  return true;
}

export function focusElement(element: HTMLElement): void {
  try {
    element.focus({ preventScroll: true });
  } catch {
    element.focus();
  }
  element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function axisGap(startA: number, endA: number, startB: number, endB: number): number {
  if (endA < startB) return startB - endA;
  if (endB < startA) return startA - endB;
  return 0;
}

export function moveFocus(direction: Direction): boolean {
  const active = document.activeElement as HTMLElement | null;
  if (!active || !active.matches(SELECTOR) || !isVisible(active)) {
    return focusFirst();
  }

  const base = active.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  // Lê cada retângulo uma vez e separa o que está perto da tela (até uma tela
  // de distância). Em grades longas, os cards já montados fora dessa faixa não
  // entram no cálculo, então cada tecla custa o mesmo mesmo com centenas de itens.
  const nearCandidates: Array<{ element: HTMLElement; rect: DOMRect }> = [];
  const farCandidates: Array<{ element: HTMLElement; rect: DOMRect }> = [];
  for (const candidate of focusables()) {
    if (candidate === active || candidate.contains(active) || active.contains(candidate)) continue;
    const rect = candidate.getBoundingClientRect();
    const close = rect.bottom > -vh && rect.top < vh * 2 && rect.right > -vw && rect.left < vw * 2;
    (close ? nearCandidates : farCandidates).push({ element: candidate, rect });
  }

  const pick = (list: Array<{ element: HTMLElement; rect: DOMRect }>, allowOffscreen: boolean): HTMLElement | null => {
    let best: HTMLElement | null = null;
    let bestScore = Number.POSITIVE_INFINITY;

    for (const { element: candidate, rect } of list) {
      if (!allowOffscreen && !inViewportRect(rect)) continue;

      let primary = 0;
      let secondary = 0;
      let centerPenalty = 0;

      if (direction === 'right') {
        if (rect.left < base.right - 6) continue;
        primary = Math.max(0, rect.left - base.right);
        secondary = axisGap(base.top, base.bottom, rect.top, rect.bottom);
        centerPenalty = Math.abs((rect.top + rect.bottom) / 2 - (base.top + base.bottom) / 2) * 0.08;
      } else if (direction === 'left') {
        if (rect.right > base.left + 6) continue;
        primary = Math.max(0, base.left - rect.right);
        secondary = axisGap(base.top, base.bottom, rect.top, rect.bottom);
        centerPenalty = Math.abs((rect.top + rect.bottom) / 2 - (base.top + base.bottom) / 2) * 0.08;
      } else if (direction === 'down') {
        if (rect.top < base.bottom - 6) continue;
        primary = Math.max(0, rect.top - base.bottom);
        secondary = axisGap(base.left, base.right, rect.left, rect.right);
        centerPenalty = Math.abs((rect.left + rect.right) / 2 - (base.left + base.right) / 2) * 0.05;
      } else {
        if (rect.bottom > base.top + 6) continue;
        primary = Math.max(0, base.top - rect.bottom);
        secondary = axisGap(base.left, base.right, rect.left, rect.right);
        centerPenalty = Math.abs((rect.left + rect.right) / 2 - (base.left + base.right) / 2) * 0.05;
      }

      // Evita saltos para elementos muito distantes fora do eixo esperado.
      const score = primary + secondary * 2.4 + centerPenalty;
      if (score < bestScore) {
        bestScore = score;
        best = candidate;
      }
    }

    return best;
  };

  // Prefere o que já está na dobra; se nada existir naquela direção, aceita um
  // candidato fora dela e rola até ele. Descartar em silêncio transformava
  // conteúdo fora do viewport em conteúdo inacessível ao controle remoto.
  const best =
    pick(nearCandidates, false) ??
    pick(nearCandidates, true) ??
    pick(farCandidates, false) ??
    pick(farCandidates, true);
  if (!best) return false;
  focusElement(best);
  playUiSound('move');
  return true;
}

function isTextEntryKey(event: KeyboardEvent): boolean {
  return event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
}

function handleKeyDown(event: KeyboardEvent): void {
  const target = event.target as HTMLElement | null;
  const tag = target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;

  const direction = readDirection(event);
  if (direction) {
    if (event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    moveFocus(direction);
    return;
  }

  if (event.key === 'Enter' || event.keyCode === 13) {
    // OK segurado gera keydown repetido: sem esta guarda o campo abre e fecha
    // o teclado no mesmo pressionamento.
    if (event.repeat) return;
    const active = document.activeElement as HTMLElement | null;
    if (active && active.matches(SELECTOR)) {
      event.preventDefault();
      event.stopPropagation();
      playUiSound('ok');
      active.click();
    }
    return;
  }

  if (event.key === 'Escape' || event.key === 'GoBack' || event.key === 'BrowserBack' || event.keyCode === 461 || event.keyCode === 10009 || event.keyCode === 8) {
    if (event.keyCode === 8 && keyboardOpen) return; // Backspace pertence ao teclado virtual
    event.preventDefault();
    event.stopPropagation();
    if (backHandler) backHandler();
    return;
  }

  if (keyboardOpen) {
    // Teclado virtual aberto: texto vai para o campo; números não fazem zapping.
    if (isTextEntryKey(event)) {
      window.dispatchEvent(new CustomEvent('leveiptv:type', { detail: event.key }));
    }
    return;
  }

  const media = mediaAction(event);
  if (media) {
    if (activeMediaTarget()) {
      event.preventDefault();
      window.dispatchEvent(new CustomEvent('leveiptv:media', { detail: media }));
    }
    return;
  }

  const channel = channelAction(event);
  if (channel) {
    event.preventDefault();
    window.dispatchEvent(new CustomEvent('leveiptv:channel', { detail: channel }));
    return;
  }

  if (/^[0-9]$/.test(event.key)) {
    window.dispatchEvent(new CustomEvent('leveiptv:channel', { detail: event.key }));
    return;
  }

  if (isTextEntryKey(event)) {
    window.dispatchEvent(new CustomEvent('leveiptv:type', { detail: event.key }));
  }
}

function activeMediaTarget(): boolean {
  return document.body.dataset.playerActive === 'true' || Boolean(document.querySelector('.player'));
}

function readDirection(event: KeyboardEvent): Direction | null {
  switch (event.key) {
    case 'ArrowLeft':
      return 'left';
    case 'ArrowRight':
      return 'right';
    case 'ArrowUp':
      return 'up';
    case 'ArrowDown':
      return 'down';
    default:
      break;
  }
  switch (event.keyCode) {
    case 37:
      return 'left';
    case 38:
      return 'up';
    case 39:
      return 'right';
    case 40:
      return 'down';
    default:
      return null;
  }
}

export function initSpatialNavigation(): void {
  if (initialized) return;
  initialized = true;
  window.addEventListener('keydown', handleKeyDown, true);
}

export function resetFocus(): void {
  const active = document.activeElement as HTMLElement | null;
  if (active && active.blur) active.blur();
}
