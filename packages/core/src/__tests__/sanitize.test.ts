import { describe, expect, it } from 'vitest';
import { cleanTitle, normalizeServer } from '../sanitize';

describe('cleanTitle', () => {
  it('remove o ano entre parênteses do fim, sem tocar em ano que faz parte do nome', () => {
    expect(cleanTitle('A Última Fronteira (2023)')).toBe('A Última Fronteira');
    expect(cleanTitle('Curtas: For Bigger (2020)')).toBe('Curtas: For Bigger');
    expect(cleanTitle('(L) Filme [2024]')).toBe('Filme');
    expect(cleanTitle('1984')).toBe('1984');
    expect(cleanTitle('Blade Runner 2049')).toBe('Blade Runner 2049');
    expect(cleanTitle('Duna: Parte Dois (2024)')).toBe('Duna: Parte Dois');
  });

  it('remove marcações de idioma no início e mantém a qualidade', () => {
    expect(cleanTitle('(L) 23.5')).toBe('23.5');
    expect(cleanTitle('(4K) Duna')).toBe('(4K) Duna');
    expect(cleanTitle('')).toBe('');
  });
});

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
