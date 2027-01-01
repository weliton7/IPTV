import { afterEach, describe, expect, it, vi } from 'vitest';
import { XtreamClient } from '../parse/xtream';

const client = () => new XtreamClient('http://servidor.test', 'usuario', 'senha');

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const htmlResponse = () =>
  new Response('<!doctype html><html><body>Página do provedor</body></html>', {
    status: 200,
    headers: { 'content-type': 'text/html' }
  });

describe('XtreamClient.checkLogin', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('aceita conta ativa e devolve os dados', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          user_info: { auth: 1, status: 'Active', is_trial: '0', exp_date: String(Math.floor(Date.now() / 1000) + 3600) }
        })
      )
    );
    const account = await client().checkLogin();
    expect(account.auth).toBe(1);
    expect(account.status).toBe('Active');
    expect(account.expiresAt).toBeGreaterThan(Date.now());
  });

  it('classifica 404 como erro HTTP com status', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('não encontrado', { status: 404 })));
    await expect(client().checkLogin()).rejects.toMatchObject({ kind: 'http', status: 404 });
  });

  it('classifica 526 como erro HTTP de certificado', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('certificado inválido', { status: 526 })));
    await expect(client().checkLogin()).rejects.toMatchObject({ kind: 'http', status: 526 });
  });

  it('classifica página HTML como resposta inválida', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => htmlResponse()));
    await expect(client().checkLogin()).rejects.toMatchObject({ kind: 'invalid' });
  });

  it('classifica auth 0 como credenciais recusadas', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ user_info: { auth: 0, status: 'Active' } })));
    await expect(client().checkLogin()).rejects.toMatchObject({ kind: 'credentials' });
  });

  it('classifica data de validade passada como conta expirada', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          user_info: { auth: 1, status: 'Active', exp_date: String(Math.floor(Date.now() / 1000) - 60) }
        })
      )
    );
    await expect(client().checkLogin()).rejects.toMatchObject({ kind: 'expired' });
  });

  it('classifica status Expired como conta expirada mesmo com auth 1', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ user_info: { auth: 1, status: 'Expired' } })));
    await expect(client().checkLogin()).rejects.toMatchObject({ kind: 'expired' });
  });

  it('classifica conta desativada como disabled', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ user_info: { auth: 1, status: 'Disabled' } })));
    await expect(client().checkLogin()).rejects.toMatchObject({ kind: 'disabled' });
  });
});
