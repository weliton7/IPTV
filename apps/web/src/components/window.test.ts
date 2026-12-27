import { describe, expect, it } from 'vitest';
import { advanceWindow, initialWindow, WINDOW_SIZE, windowForFocus } from './window';

describe('janela de renderização', () => {
  it('monta no máximo 60 cards no início', () => {
    const state = initialWindow(48_000);
    expect(state).toEqual({ start: 0, end: WINDOW_SIZE });
    expect(state.end - state.start).toBeLessThanOrEqual(60);
  });

  it('tudo cabe quando a lista é menor que a janela', () => {
    expect(initialWindow(12)).toEqual({ start: 0, end: 12 });
  });

  it('mantém o item focado montado em uma lista de 48 mil itens', () => {
    const total = 48_000;
    let state = initialWindow(total);
    state = windowForFocus(state, 30_000, total);
    expect(30_000).toBeGreaterThanOrEqual(state.start);
    expect(30_000).toBeLessThan(state.end);
    expect(state.end - state.start).toBeLessThanOrEqual(WINDOW_SIZE);
  });

  it('volta a janela quando o foco sobe', () => {
    const total = 48_000;
    let state = initialWindow(total);
    state = windowForFocus(state, 600, total);
    state = windowForFocus(state, 5, total);
    expect(5).toBeGreaterThanOrEqual(state.start);
    expect(5).toBeLessThan(state.end);
  });

  it('avança com sobreposição e para no fim', () => {
    const total = 200;
    const first = initialWindow(total);
    const next = advanceWindow(first, total);
    expect(next?.start).toBe(48);
    expect(next?.end).toBe(108);

    const last = { start: 140, end: 200 };
    expect(advanceWindow(last, total)).toBeNull();
  });
});
