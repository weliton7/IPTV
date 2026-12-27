/** Compara o grupo do conteúdo com a lista de categorias bloqueadas (sem diferenciar caixa). */
export function isGroupBlocked(group: string | undefined, blockedGroups: readonly string[]): boolean {
  if (!group) return false;
  const target = group.trim().toLowerCase();
  if (!target) return false;
  return blockedGroups.some((item) => item.trim().toLowerCase() === target);
}
