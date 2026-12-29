import { signal } from '@preact/signals';
import { captureView } from './viewState';

export type TabName = 'home' | 'movies' | 'series' | 'live' | 'search' | 'settings';

export type Route =
  | { name: TabName }
  | { name: 'detail'; kind: 'movie' | 'serie'; id: string }
  | {
      name: 'player';
      kind: 'channel' | 'movie' | 'episode';
      refId: string;
      seriesId?: string;
      season?: number;
      episode?: number;
      /** Início do programa (epoch ms) quando é catch-up Xtream. */
      catchupStart?: number;
      catchupDuration?: number;
    };

export const route = signal<Route>({ name: 'home' });

const stack: Route[] = [];

export function routeKey(value: Route): string {
  switch (value.name) {
    case 'detail':
      return `detail:${value.kind}:${value.id}`;
    case 'player':
      return `player:${value.kind}:${value.refId}${value.catchupStart !== undefined ? `:${value.catchupStart}` : ''}`;
    default:
      return value.name;
  }
}

export function navigate(next: Route): void {
  if (routeKey(next) === routeKey(route.value)) return;
  captureView(routeKey(route.value));
  stack.push(route.value);
  route.value = next;
  resetScroll();
}

export function replace(next: Route): void {
  captureView(routeKey(route.value));
  route.value = next;
  resetScroll();
}

export function back(): boolean {
  const previous = stack.pop();
  if (!previous) return false;
  captureView(routeKey(route.value));
  route.value = previous;
  resetScroll();
  return true;
}

export function resetTo(next: Route): void {
  captureView(routeKey(route.value));
  stack.length = 0;
  route.value = next;
  resetScroll();
}

export function currentTab(): TabName | 'detail' | 'player' {
  return route.value.name;
}

function resetScroll(): void {
  const screen = document.getElementById('screen');
  if (screen) screen.scrollTop = 0;
}
