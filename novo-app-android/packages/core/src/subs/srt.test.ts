import { describe, expect, it } from 'vitest';
import { decodeSubtitleBytes, srtToVtt, srtToVttFromBytes } from './srt';

const SRT = [
  '1',
  '00:00:01,000 --> 00:00:04,000',
  '<i>Olá, mundo!</i>',
  '',
  '2',
  '00:00:05,500 --> 00:00:07,250',
  'Segunda linha',
  'com duas linhas',
  ''
].join('\r\n');

describe('srtToVtt', () => {
  it('converte timecodes, remove tags e preserva o texto', () => {
    const vtt = srtToVtt(SRT);
    expect(vtt.startsWith('WEBVTT')).toBe(true);
    expect(vtt).toContain('00:00:01.000 --> 00:00:04.000');
    expect(vtt).toContain('Olá, mundo!');
    expect(vtt).not.toContain('<i>');
    expect(vtt).toContain('Segunda linha\ncom duas linhas');
    expect(vtt).not.toContain('\r');
  });

  it('descarta blocos sem legenda ou sem timecode', () => {
    const vtt = srtToVtt('1\n00:00:02,000 --> 00:00:03,000\n\n2\n00:00:04,000 --> 00:00:05,000\nTexto');
    expect(vtt.match(/-->/g)).toHaveLength(1);
    expect(vtt).toContain('Texto');
  });

  it('retorna cabeçalho vazio para entrada vazia', () => {
    expect(srtToVtt('   ')).toBe('WEBVTT\n');
  });
});

describe('decodeSubtitleBytes', () => {
  it('detecta UTF-8 válido com acentos', () => {
    const bytes = new TextEncoder().encode('Ação, coração e não');
    expect(decodeSubtitleBytes(bytes)).toBe('Ação, coração e não');
  });

  it('detecta BOM UTF-8', () => {
    const body = new TextEncoder().encode('Legenda');
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...body]);
    expect(decodeSubtitleBytes(bytes)).toBe('Legenda');
  });

  it('cai para ISO-8859-1 quando o UTF-8 é inválido', () => {
    // "Ação" em ISO-8859-1: A, 0xE7 (ç), o
    const bytes = new Uint8Array([0x41, 0xe7, 0xe3, 0x6f]);
    expect(decodeSubtitleBytes(bytes)).toBe('Ação');
  });

  it('converte bytes ISO-8859-1 para WebVTT', () => {
    const bytes = new Uint8Array([
      0x31,
      0x0a,
      ...new TextEncoder().encode('00:00:01,000 --> 00:00:02,000'),
      0x0a,
      0x41,
      0xe7,
      0xe3,
      0x6f
    ]);
    const vtt = srtToVttFromBytes(bytes);
    expect(vtt).toContain('Ação');
    expect(vtt).toContain('00:00:01.000 --> 00:00:02.000');
  });

  it('mantém o contrato com ArrayBuffer', () => {
    const buffer = new TextEncoder().encode('Buffer').buffer;
    expect(decodeSubtitleBytes(buffer)).toBe('Buffer');
  });
});
