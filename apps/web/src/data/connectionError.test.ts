import { afterEach, describe, expect, it, vi } from 'vitest';
import { XtreamError } from '@leveiptv/core';
import { describeServerFailure, failureDetails, maskUrl } from './connectionError';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('describeServerFailure', () => {
  it('trata Failed to fetch como acesso bloqueado, nunca inacessível', () => {
    const result = describeServerFailure(new TypeError('Failed to fetch'));
    expect(result.kind).toBe('blocked');
    expect(result.detail).toContain('bloqueia o acesso do app');
  });

  it('trata AbortError como timeout', () => {
    const error = new Error('aborted');
    error.name = 'AbortError';
    expect(describeServerFailure(error).kind).toBe('timeout');
  });

  it('trata auth recusado como credenciais', () => {
    expect(describeServerFailure(new XtreamError('Usuário ou senha recusados.', 'credentials')).kind).toBe(
      'credentials'
    );
  });

  it('trata conta vencida como expirada', () => {
    expect(describeServerFailure(new XtreamError('A conta expirou.', 'expired')).kind).toBe('expired');
  });

  it('trata falha de DNS como inacessível', () => {
    expect(describeServerFailure(new Error('getaddrinfo ENOTFOUND servidor.test')).kind).toBe('unreachable');
  });

  it('bloqueado tem prioridade sobre timeout quando há tentativas mistas', () => {
    const timeout = new Error('aborted');
    timeout.name = 'AbortError';
    const result = describeServerFailure({ attempts: [new TypeError('Failed to fetch'), timeout] });
    expect(result.kind).toBe('blocked');
  });

  it('sem internet não acusa bloqueio do servidor', () => {
    vi.stubGlobal('navigator', { onLine: false });
    expect(describeServerFailure(new TypeError('Failed to fetch')).kind).toBe('unreachable');
  });

  it('trata conta desativada como disabled', () => {
    expect(describeServerFailure(new XtreamError('Conta bloqueada.', 'disabled')).kind).toBe('disabled');
  });

  it('usa o relógio informado para detectar expiração pela data da conta', () => {
    const error = Object.assign(new Error('sem texto conhecido'), { account: { expiresAt: 1_000 } });
    expect(describeServerFailure(error, 2_000).kind).toBe('expired');
    expect(describeServerFailure(error, 500).kind).toBe('unreachable');
  });

  it('mascara a senha e remove o parâmetro anti-cache na URL', () => {
    const masked = maskUrl('http://servidor.test/player_api.php?username=u&password=segredo&_=abc');
    expect(masked).not.toContain('segredo');
    expect(masked).toContain('password=***');
    expect(masked).not.toContain('_=abc');
  });

  it('lista os detalhes das tentativas sem senha', () => {
    const details = failureDetails({
      results: [
        { url: 'http://servidor.test/player_api.php?username=u&password=segredo', kind: 'http', status: 404, ms: 120 }
      ]
    });
    expect(details).toHaveLength(1);
    expect(details[0].label).toBe('resposta HTTP');
    expect(details[0].status).toBe(404);
    expect(details[0].url).not.toContain('segredo');
  });

  it('dá um rótulo legível para erros sem lista de tentativas', () => {
    const details = failureDetails(new XtreamError('Usuário ou senha recusados.', 'credentials'));
    expect(details[0].kind).toBe('auth');
    expect(details[0].label).toBe('credenciais recusadas');
  });
});
