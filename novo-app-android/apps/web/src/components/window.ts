/**
 * Itens montados por lote nas listas. O valor é o tamanho máximo de uma janela
 * virtual; as telas de grid usam lotes que só crescem (nunca desmontam o que
 * está acima do foco).
 */
export const WINDOW_SIZE = 60;

export interface WindowState {
  start: number;
  end: number;
}

export function initialWindow(total: number, size = WINDOW_SIZE): WindowState {
  return { start: 0, end: Math.min(size, total) };
}

/**
 * Mantém o item focado montado e evita desmontar a janela inteira: a nova janela
 * sempre contém o índice focado.
 */
export function windowForFocus(state: WindowState, index: number, total: number, size = WINDOW_SIZE): WindowState {
  if (total <= size) return { start: 0, end: total };
  if (index >= state.start && index < state.end) return state;

  const half = Math.floor(size / 2);
  const start = Math.max(0, Math.min(index - half, total - size));
  return { start, end: Math.min(start + size, total) };
}

/** Próximo lote: soma itens ao fim sem remover os anteriores (o foco sempre pode voltar). */
export function appendWindow(state: WindowState, total: number, size = WINDOW_SIZE): WindowState | null {
  if (state.end >= total) return null;
  const end = Math.min(state.end + size, total);
  if (end <= state.end) return null;
  return { start: state.start, end };
}

/** Avança a janela após o sentinela entrar na tela, mantendo sobreposição de 12 itens. */
export function advanceWindow(state: WindowState, total: number, size = WINDOW_SIZE): WindowState | null {
  if (state.end >= total) return null;
  const nextStart = Math.min(state.start + size - 12, total - 1);
  const nextEnd = Math.min(nextStart + size, total);
  if (nextStart <= state.start) return null;
  return { start: nextStart, end: nextEnd };
}
