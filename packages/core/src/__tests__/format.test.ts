import { describe, expect, it } from 'vitest';
import { initials, seasonLabel } from '../format';

describe('initials', () => {
  it('ignora palavras de ligação e usa as palavras significativas', () => {
    expect(initials('Diário de Viagem')).toBe('DV');
    expect(initials('A Lei da Atração')).toBe('LA');
    expect(initials('Cozinha de Casa')).toBe('CC');
  });

  it('remove prefixos de idioma e pontuação', () => {
    expect(initials('(L) 23.5')).toBe('23');
    expect(initials('[D] Duna')).toBe('DU');
    expect(initials('(LEG) Cinema em Casa')).toBe('CC');
  });

  it('usa as duas primeiras letras quando há uma só palavra', () => {
    expect(initials('Sintel')).toBe('SI');
    expect(initials('Extraterrestre: O Filme')).toBe('EF');
    expect(initials('')).toBe('?');
  });
});

describe('seasonLabel', () => {
  it('usa singular para 1 temporada e plural para o resto', () => {
    expect(seasonLabel(1)).toBe('1 temporada');
    expect(seasonLabel(2)).toBe('2 temporadas');
    expect(seasonLabel(0)).toBe('0 temporadas');
  });
});
