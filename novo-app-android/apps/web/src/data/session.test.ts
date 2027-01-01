import { describe, expect, it } from 'vitest';
import type { AccountInfo } from '@leveiptv/core';
import { accountStatus } from './session';

const NOW = Date.UTC(2026, 10, 8, 20, 0, 0);

function account(overrides: Partial<AccountInfo> = {}): AccountInfo {
  return {
    auth: 1,
    status: 'Active',
    isTrial: false,
    expiresAt: NOW + 60 * 60 * 1000,
    ...overrides
  };
}

describe('accountStatus', () => {
  it('mostra ativa com tempo restante', () => {
    expect(accountStatus(account(), NOW).text).toBe('Ativa · expira em 1 h 0 min');
  });

  it('distingue conta de teste', () => {
    const status = accountStatus(account({ isTrial: true, expiresAt: NOW + 42 * 60 * 1000 }), NOW);
    expect(status.text).toBe('Teste · expira em 42 min');
    expect(status.urgent).toBe(false);
  });

  it('usa aviso nos últimos 30 min', () => {
    const status = accountStatus(account({ isTrial: true, expiresAt: NOW + 29 * 60 * 1000 }), NOW);
    expect(status.urgent).toBe(true);
    expect(status.tone).toBe('live');
  });

  it('mostra expirada depois do vencimento', () => {
    expect(accountStatus(account({ expiresAt: NOW - 1 }), NOW).label).toBe('Expirada');
  });

  it('mostra bloqueada quando a conta não está ativa', () => {
    expect(accountStatus(account({ status: 'Disabled' }), NOW).label).toBe('Bloqueada');
  });

  it('mostra expirada mesmo quando o provedor manda auth 0 com status Expired', () => {
    const status = accountStatus(account({ auth: 0, status: 'Expired', expiresAt: NOW - 1 }), NOW);
    expect(status.label).toBe('Expirada');
  });

  it('mostra expirada pelo status mesmo com data futura', () => {
    expect(accountStatus(account({ status: 'Expired' }), NOW).label).toBe('Expirada');
  });

  it('mostra ativa sem validade e travessão sem dados', () => {
    expect(accountStatus(account({ expiresAt: null }), NOW).text).toBe('Ativa');
    expect(accountStatus(null, NOW).text).toBe('—');
  });
});
