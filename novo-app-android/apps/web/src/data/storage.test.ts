import { afterEach, describe, expect, it, vi } from 'vitest';
import { hashPin, readJSON, sha256Hex, verifyPin, writeJSON } from './storage';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('storage', () => {
  it('calcula SHA-256 em JavaScript puro igual ao vetor conhecido', () => {
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('hashPin produz o mesmo hash com ou sem WebCrypto', async () => {
    const viaWebCrypto = await hashPin('1234');
    expect(viaWebCrypto).toBe(sha256Hex('leveiptv:1234'));
  });

  it('PIN sem hash guardado nunca libera', async () => {
    expect(await verifyPin('1234', null)).toBe(false);
  });

  it('verifica PIN correto e recusa PIN errado', async () => {
    const hash = await hashPin('1234');
    expect(await verifyPin('1234', hash)).toBe(true);
    expect(await verifyPin('4321', hash)).toBe(false);
  });

  it('writeJSON informa falha quando o armazenamento está cheio', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => undefined
    });
    expect(writeJSON('state', { a: 1 })).toBe(false);
    expect(readJSON('state', { fallback: true })).toEqual({ fallback: true });
  });

  it('writeJSON devolve true ao salvar', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
      removeItem: (key: string) => data.delete(key)
    });
    expect(writeJSON('state', { ok: true })).toBe(true);
    expect(readJSON('state', { ok: false })).toEqual({ ok: true });
  });
});
