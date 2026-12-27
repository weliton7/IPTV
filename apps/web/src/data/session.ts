import type { AccountInfo } from '@leveiptv/core';
import { t } from '../i18n';

/** Último `user_info` desta sessão; memória apenas, nada vai para o armazenamento. */
const accounts = new Map<string, AccountInfo>();

export function rememberAccount(profileId: string, account: AccountInfo): void {
  accounts.set(profileId, account);
}

export function accountFor(profileId?: string | null): AccountInfo | null {
  if (!profileId) return null;
  return accounts.get(profileId) ?? null;
}

export function clearAccount(profileId: string): void {
  accounts.delete(profileId);
}

export function clearAccounts(): void {
  accounts.clear();
}

const THIRTY_MINUTES = 30 * 60 * 1000;

export interface AccountStatus {
  label: string;
  text: string;
  remainingMs: number | null;
  urgent: boolean;
  tone: 'default' | 'live' | 'muted';
}

function formatRemaining(ms: number): string {
  const totalMinutes = Math.max(1, Math.ceil(ms / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours} h ${minutes} min` : `${minutes} min`;
}

/** Texto da linha de conta, sem persistir o payload do provedor. */
export function accountStatus(account: AccountInfo | null, now = Date.now()): AccountStatus {
  if (!account) {
    return { label: '—', text: '—', remainingMs: null, urgent: false, tone: 'muted' };
  }
  const normalized = account.status.toLowerCase();
  const remainingMs = account.expiresAt === null ? null : account.expiresAt - now;
  // A validade vem antes do status: provedores devolvem status "Expired" ou
  // auth 0 quando a data passou, e o usuário precisa ver "Expirada".
  if ((remainingMs !== null && remainingMs <= 0) || normalized.includes('expir')) {
    const label = t('account.expired');
    return { label, text: label, remainingMs, urgent: false, tone: 'default' };
  }

  const blocked = Number(account.auth) !== 1 || normalized !== 'active';
  if (blocked) {
    const label = t('account.blocked');
    return { label, text: label, remainingMs: null, urgent: false, tone: 'default' };
  }

  const label = account.isTrial ? t('account.trial') : t('account.active');
  if (remainingMs === null) {
    return { label, text: label, remainingMs: null, urgent: false, tone: 'default' };
  }
  const urgent = remainingMs < THIRTY_MINUTES;
  return {
    label,
    text: t('account.expires', { label, time: formatRemaining(remainingMs) }),
    remainingMs,
    urgent,
    tone: urgent ? 'live' : 'default'
  };
}
