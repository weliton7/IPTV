import { describe, expect, it } from 'vitest';
import { normalizeServer } from '../sanitize';

describe('normalizeServer', () => {
  it('remove a barra final para não gerar //player_api.php', () => {
    expect(normalizeServer('http://whdhehshe.top/')).toBe('http://whdhehshe.top');
    expect(normalizeServer('http://whdhehshe.top')).toBe('http://whdhehshe.top');
    expect(normalizeServer(' whdhehshe.top ')).toBe('http://whdhehshe.top');
  });

  it('preserva porta e caminho, sem a barra final', () => {
    expect(normalizeServer('http://host:8080/painel/')).toBe('http://host:8080/painel');
  });

  it('rejeita esquemas não HTTP', () => {
    expect(normalizeServer('javascript:alert(1)')).toBeNull();
    expect(normalizeServer('')).toBeNull();
  });
});
