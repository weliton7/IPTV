import { useEffect, useRef, useState } from 'preact/hooks';
import { providerServers } from '../config/servers';
import { describeServerFailure, failureDetails, type AttemptDetail, type ServerFailure } from '../data/connectionError';
import type { ValidateResult } from '../data/repository';
import { showToast } from '../store';
import { t, getLocale } from '../i18n';
import { focusFirst } from '../navigation/spatial';
import { Focusable } from './Focusable';
import { Modal } from './Modal';
import { VirtualKeyboard } from './VirtualKeyboard';

interface ServerPickerProps {
  current: string;
  validate: (url: string, signal: AbortSignal) => Promise<ValidateResult>;
  onConnected: (result: ServerPickResult) => void;
  onClose: () => void;
}

export interface ServerPickResult {
  selectedUrl: string;
  label: string;
  base: string;
  elapsedMs: number;
  account?: ValidateResult['account'];
}

interface Probe {
  ms: number;
  base: string;
}

/** Resultado da sessão; some ao recarregar e nunca vai para o localStorage. */
const probes = new Map<string, Probe>();

function normalize(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function formatSeconds(ms: number): string {
  const value = Math.max(0.1, ms / 1000).toFixed(1);
  return `${getLocale() === 'en' ? value : value.replace('.', ',')} s`;
}

/**
 * Escolha do servidor do provedor. O login resolve o servidor sozinho; este
 * seletor testa a conexão antes de salvar e mostra a causa quando falha.
 */
export function ServerPicker(props: ServerPickerProps) {
  const known = providerServers.value.some((server) => server.url === props.current);
  const [manual, setManual] = useState(false);
  const [draft, setDraft] = useState(known ? '' : props.current);
  const [editing, setEditing] = useState(false);
  const [operation, setOperation] = useState<{ url: string; label: string } | null>(null);
  const [failure, setFailure] = useState<(ServerFailure & { url: string; details: AttemptDetail[] }) | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const optionsRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    []
  );

  const close = () => {
    abortRef.current?.abort();
    props.onClose();
  };

  const connect = async (url: string, label: string) => {
    if (operation) return;
    if (normalize(url) === normalize(props.current)) {
      showToast(t('conn.same'));
      close();
      return;
    }

    setFailure(null);
    setShowDetails(false);
    setEditing(false);
    const controller = new AbortController();
    abortRef.current = controller;
    setOperation({ url, label });
    // Ao sair do teclado manual, o foco não pode cair fora do modal.
    if (manual) {
      requestAnimationFrame(() => {
        fieldRef.current?.querySelector<HTMLElement>('[data-focusable="true"]')?.focus();
      });
    }

    try {
      const result = await props.validate(url, controller.signal);
      if (controller.signal.aborted) return;
      const base = result.server ?? url;
      probes.set(url, { ms: result.elapsedMs, base });
      props.onConnected({
        selectedUrl: url,
        label,
        base,
        elapsedMs: result.elapsedMs,
        account: result.account
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      console.debug('[leveiptv:conn]', url, error);
      setFailure({ ...describeServerFailure(error), url, details: failureDetails(error) });
      setTimeout(() => {
        if (manual) {
          fieldRef.current?.querySelector<HTMLElement>('[data-focusable="true"]')?.focus();
        } else {
          focusFirst(optionsRef.current ?? document);
        }
      }, 0);
    } finally {
      if (!controller.signal.aborted) setOperation(null);
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  const useDraft = () => {
    const url = draft.trim();
    if (url) void connect(url, t('onboarding.otherServer'));
  };

  const probeHint = (url: string): string | undefined => {
    const probe = probes.get(url);
    return probe ? t('conn.response', { time: formatSeconds(probe.ms) }) : undefined;
  };

  return (
    <Modal
      title={t('settings.providerServer')}
      hint={t('settings.providerServerHint')}
      onClose={close}
      footer={
        <>
          {operation && (
            <span class="modal__status" aria-live="polite">
              {t('conn.testing', { label: operation.label })}
            </span>
          )}
          {manual && (
            <Focusable
              class="btn btn--primary"
              onClick={useDraft}
              disabled={Boolean(operation)}
              aria-label={t('settings.useServer')}
            >
              {t('settings.useServer')}
            </Focusable>
          )}
        </>
      }
    >
      {failure && (
        <div class="alert alert--error" role="alert">
          <strong>{failure.title}</strong>
          <div>{failure.detail}</div>
          <div class="setting__hint">{failure.url}</div>
          {failure.details.length > 0 && (
            <Focusable
              class="alert__link"
              aria-label={showDetails ? t('conn.hideDetails') : t('conn.details')}
              onClick={() => setShowDetails((value) => !value)}
            >
              {showDetails ? t('conn.hideDetails') : t('conn.details')}
            </Focusable>
          )}
          {showDetails && (
            <div aria-live="polite">
              {failure.details.map((attempt, index) => (
                <p
                  key={`${attempt.url}-${index}`}
                  class="muted"
                  style={{ fontSize: 'var(--fs-caption)', wordBreak: 'break-all', margin: '0.3rem 0' }}
                >
                  {attempt.label}
                  {attempt.status ? ` · HTTP ${attempt.status}` : ''}
                  {attempt.ms > 0 ? ` · ${attempt.ms} ms` : ''}
                  {attempt.url ? ` · ${attempt.url}` : ''}
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {manual ? (
        <div class="stack" ref={fieldRef}>
          <div class="field">
            <span class="field__label">{t('onboarding.server')}</span>
            <Focusable
              class="field__value"
              autofocus
              disabled={Boolean(operation)}
              onClick={() => {
                if (!operation) setEditing(true);
              }}
              aria-label={t('onboarding.server')}
            >
              {draft || <span class="field__value--empty">—</span>}
            </Focusable>
          </div>
          {editing && !operation && (
            <VirtualKeyboard
              value={draft}
              onInsert={(text) => setDraft((value) => (value.length + text.length > 300 ? value : value + text))}
              onBackspace={() => setDraft((value) => value.slice(0, -1))}
              onClear={() => setDraft('')}
              onSubmit={() => setEditing(false)}
              maxLength={300}
              submitLabel={t('common.confirm')}
            />
          )}
        </div>
      ) : (
        <div class="options" ref={optionsRef}>
          {providerServers.value.map((server, index) => {
            const probe = probeHint(server.url);
            return (
              <Focusable
                key={server.id}
                class="option"
                autofocus={index === 0}
                aria-selected={props.current === server.url}
                aria-busy={operation?.url === server.url ? 'true' : undefined}
                disabled={Boolean(operation)}
                onClick={() => void connect(server.url, server.label)}
              >
                <div>{server.label}</div>
                <div class="setting__hint">
                  {server.url}
                  {probe ? ` · ${probe}` : ''}
                </div>
              </Focusable>
            );
          })}
          <Focusable
            class="option"
            disabled={Boolean(operation)}
            onClick={() => {
              setFailure(null);
              setShowDetails(false);
              setManual(true);
            }}
          >
            <div>{t('onboarding.otherServer')}</div>
            <div class="setting__hint">{t('settings.serverUrlHint')}</div>
          </Focusable>
        </div>
      )}
    </Modal>
  );
}
