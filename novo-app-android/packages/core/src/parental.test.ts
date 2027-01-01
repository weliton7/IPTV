import { describe, expect, it } from 'vitest';
import { isGroupBlocked } from './parental';

describe('isGroupBlocked', () => {
  it('bloqueia a categoria sem diferenciar caixa nem espaços', () => {
    expect(isGroupBlocked('Adultos', [' adultos '])).toBe(true);
    expect(isGroupBlocked('ADULTOS', ['Adultos'])).toBe(true);
  });

  it('libera categorias fora da lista, vazias e conteúdo sem grupo', () => {
    expect(isGroupBlocked('Filmes', ['Adultos'])).toBe(false);
    expect(isGroupBlocked(undefined, ['Adultos'])).toBe(false);
    expect(isGroupBlocked('', ['Adultos'])).toBe(false);
    expect(isGroupBlocked('Adultos', [])).toBe(false);
  });
});
