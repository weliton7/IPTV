import { describe, expect, it } from 'vitest';
import { M3uStreamParser, parseM3U } from '../parse/m3u';

const SAMPLE = `\uFEFF#EXTM3U
#EXTINF:-1 tvg-id="globo.sp" tvg-name="Globo SP" tvg-logo="https://cdn.example/globo.png" group-title="Filmes, Ação",Globo SP HD
#EXTVLCOPT:http-user-agent=LeveIPTV
https://example.com/live/globo.m3u8
#EXTINF:-1 group-title="Notícias",CNN Brasil
#EXTGRP:Jornalismo
http://example.com/live/cnn.ts
#EXTINF:-1,Incompleto sem URL
#EXTINF:-1 group-title="Filmes",Filme Ruim
javascript:alert(1)
`;

describe('parseM3U', () => {
  it('lê atributos e URL mesmo com vírgula dentro de group-title', () => {
    const entries = parseM3U(SAMPLE);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      name: 'Globo SP HD',
      url: 'https://example.com/live/globo.m3u8',
      group: 'Filmes, Ação',
      tvgId: 'globo.sp',
      logo: 'https://cdn.example/globo.png'
    });
  });

  it('aplica #EXTGRP como grupo e mantém nome sem atributos', () => {
    const entries = parseM3U(SAMPLE);
    expect(entries[1].name).toBe('CNN Brasil');
    expect(entries[1].group).toBe('Jornalismo');
    expect(entries[1].url).toBe('http://example.com/live/cnn.ts');
  });

  it('descarta entradas sem URL ou com esquema inseguro', () => {
    const entries = parseM3U(SAMPLE);
    expect(entries.map((entry) => entry.name)).not.toContain('Incompleto sem URL');
    expect(entries.map((entry) => entry.name)).not.toContain('Filme Ruim');
  });

  it('lida com entrada vazia', () => {
    expect(parseM3U('')).toEqual([]);
    expect(parseM3U('#EXTM3U')).toEqual([]);
  });

  it('remove caracteres de controle do nome', () => {
    const [entry] = parseM3U('#EXTINF:-1,Nome\u0000 Com controle\nhttp://a.b/c.m3u8');
    expect(entry.name).toBe('Nome Com controle');
  });

  it('respeita o limite de entradas e aceita linhas com CRLF', () => {
    const list = Array.from({ length: 5 }, (_, i) => `#EXTINF:-1,Canal ${i}\r\nhttp://a.b/${i}.m3u8`).join('\r\n');
    expect(parseM3U(list)).toHaveLength(5);
    expect(parseM3U(list, 2).map((entry) => entry.name)).toEqual(['Canal 0', 'Canal 1']);
  });

  it('M3uStreamParser devolve as mesmas entradas com pedaços quebrados no meio da linha', () => {
    const parser = new M3uStreamParser();
    const entries = [];
    for (let i = 0; i < SAMPLE.length; i += 7) entries.push(...parser.push(SAMPLE.slice(i, i + 7)));
    entries.push(...parser.finish());
    expect(entries).toEqual(parseM3U(SAMPLE));
  });

  it('M3uStreamParser para no teto de entradas', () => {
    const list = Array.from({ length: 10 }, (_, i) => `#EXTINF:-1,Canal ${i}\nhttp://a.b/${i}.m3u8\n`).join('');
    const parser = new M3uStreamParser(3);
    const entries = [...parser.push(list), ...parser.finish()];
    expect(entries).toHaveLength(3);
    expect(parser.full).toBe(true);
  });
});
