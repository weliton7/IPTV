import { describe, expect, it } from 'vitest';
import { nextProgramme, parseXmltv, parseXmltvDate, programmeAt } from '../parse/xmltv';

const SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<tv generator-info-name="LeveIPTV">
  <channel id="globo.sp">
    <display-name>Globo SP</display-name>
    <icon src="https://cdn.example/globo.png" />
  </channel>
  <programme start="20240101180000 -0300" stop="20240101190000 -0300" channel="globo.sp">
    <title lang="pt">Jornal Nacional</title>
    <desc lang="pt">Notícias &amp; entrevistas</desc>
  </programme>
  <programme start="20240101190000 -0300" stop="20240101200000 -0300" channel="globo.sp">
    <title>Novela &lt;Especial&gt;</title>
  </programme>
</tv>`;

describe('parseXmltvDate', () => {
  it('converte data com offset', () => {
    expect(parseXmltvDate('20240101180000 -0300')).toBe(Date.UTC(2024, 0, 1, 21, 0, 0));
  });

  it('converte data sem offset como UTC', () => {
    expect(parseXmltvDate('20240101180000')).toBe(Date.UTC(2024, 0, 1, 18, 0, 0));
  });

  it('rejeita valores inválidos', () => {
    expect(parseXmltvDate('')).toBeNull();
    expect(parseXmltvDate('ontem')).toBeNull();
  });
});

describe('parseXmltv', () => {
  it('lê canais e programas com entidades decodificadas', () => {
    const data = parseXmltv(SAMPLE);
    expect(data.channels).toEqual([{ id: 'globo.sp', name: 'Globo SP', icon: 'https://cdn.example/globo.png' }]);
    expect(data.programmes).toHaveLength(2);
    expect(data.programmes[0]).toMatchObject({
      channel: 'globo.sp',
      title: 'Jornal Nacional',
      description: 'Notícias & entrevistas'
    });
    expect(data.programmes[1].title).toBe('Novela <Especial>');
  });

  it('encontra programa atual e o próximo', () => {
    const data = parseXmltv(SAMPLE);
    const at = Date.UTC(2024, 0, 1, 21, 30);
    expect(programmeAt(data.programmes, 'globo.sp', at)?.title).toBe('Jornal Nacional');
    expect(nextProgramme(data.programmes, 'globo.sp', at)?.title).toBe('Novela <Especial>');
  });

  it('retorna vazio para entrada inválida', () => {
    expect(parseXmltv('')).toEqual({ channels: [], programmes: [] });
  });
});
