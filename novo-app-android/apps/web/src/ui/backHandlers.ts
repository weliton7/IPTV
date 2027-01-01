const handlers: Array<() => boolean> = [];

/** Telas registram fechamento de modais locais para o botão Voltar do controle. */
export function pushBackHandler(handler: () => boolean): () => void {
  handlers.push(handler);
  return () => {
    const index = handlers.lastIndexOf(handler);
    if (index >= 0) handlers.splice(index, 1);
  };
}

export function runBackHandlers(): boolean {
  for (let index = handlers.length - 1; index >= 0; index -= 1) {
    const handler = handlers[index];
    if (handler()) return true;
  }
  return false;
}
