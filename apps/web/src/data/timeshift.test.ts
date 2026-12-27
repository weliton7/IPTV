import { describe, expect, it } from 'vitest';
import type { Channel, Profile } from '@leveiptv/core';
import { timeshiftUrl } from './repository';

const profile: Profile = {
  id: 'perfil-teste',
  name: 'Teste',
  kind: 'xtream',
  server: 'http://servidor.test:8080/',
  username: 'usuario teste',
  password: 'p@ss&1',
  createdAt: 0
};

const channel: Channel = {
  id: 'channel:123',
  name: 'Canal',
  group: 'Filmes',
  url: 'http://servidor.test:8080/live/u/p/123.m3u8',
  archiveDays: 7
};

describe('timeshiftUrl', () => {
  it('monta a URL de catch-up com credenciais codificadas e horário local', () => {
    const start = new Date(2026, 10, 8, 14, 30).getTime();
    const url = timeshiftUrl(profile, channel, start, 90.4);
    expect(url).not.toBeNull();
    const parsed = new URL(url as string);
    expect(`${parsed.origin}${parsed.pathname}`).toBe('http://servidor.test:8080/streaming/timeshift.php');
    expect(parsed.searchParams.get('username')).toBe('usuario teste');
    expect(parsed.searchParams.get('password')).toBe('p@ss&1');
    expect(parsed.searchParams.get('stream')).toBe('123');
    expect(parsed.searchParams.get('start')).toBe('2026-11-08:14-30');
    expect(parsed.searchParams.get('duration')).toBe('90');
  });

  it('nunca gera duração menor que 1 minuto', () => {
    const url = timeshiftUrl(profile, channel, new Date(2026, 10, 8, 9, 0).getTime(), 0.2);
    expect(new URL(url as string).searchParams.get('duration')).toBe('1');
  });

  it('não gera URL para M3U, canal sem arquivo ou id não numérico', () => {
    expect(timeshiftUrl({ ...profile, kind: 'm3u' }, channel, Date.now(), 30)).toBeNull();
    expect(timeshiftUrl(profile, { ...channel, archiveDays: undefined }, Date.now(), 30)).toBeNull();
    expect(timeshiftUrl(profile, { ...channel, id: 'channel:canal-1' }, Date.now(), 30)).toBeNull();
  });

  it('não gera URL com data inválida ou servidor ausente', () => {
    expect(timeshiftUrl(profile, channel, Number.NaN, 30)).toBeNull();
    expect(timeshiftUrl({ ...profile, server: undefined }, channel, Date.now(), 30)).toBeNull();
  });
});
