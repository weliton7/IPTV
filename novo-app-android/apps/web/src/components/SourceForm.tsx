import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { Profile, SourceKind } from '@leveiptv/core';
import { Focusable } from './Focusable';
import { Button } from './Button';
import { VirtualKeyboard } from './VirtualKeyboard';
import { ServerPicker } from './ServerPicker';
import { focusFirst } from '../navigation/spatial';
import { pushBackHandler } from '../ui/backHandlers';
import { validateProfile } from '../data/repository';
import { PRIMARY_SERVER, providerServers } from '../config/servers';
import { t } from '../i18n';

type FieldKey = 'name' | 'url' | 'epgUrl' | 'server' | 'username' | 'password';
type KindChoice = SourceKind | 'demo';

const EMPTY_FIELDS: Record<FieldKey, string> = {
  name: '',
  url: '',
  epgUrl: '',
  server: '',
  username: '',
  password: ''
};

function demoProfile(): Profile {
  return {
    id: 'demo',
    name: 'Demonstração',
    kind: 'm3u',
    demo: true,
    createdAt: Date.now()
  };
}

interface SourceFormProps {
  onDone: (profile: Profile) => void;
  compact?: boolean;
  /** Abre direto no formulário escolhido (onboarding usa o login do painel). */
  initialKind?: KindChoice;
  /** `login` mostra só usuário e senha; `full` mantém a configuração da fonte. */
  mode?: 'full' | 'login';
  /** Ações extras abaixo do formulário de login (link M3U e demonstração). */
  footerExtra?: ComponentChildren;
  /** Voltar do modo `full`; sem ele, volta à escolha do tipo de fonte. */
  onBack?: () => void;
}

export function SourceForm(props: SourceFormProps) {
  const loginMode = props.mode === 'login';
  const [kind, setKind] = useState<KindChoice | null>(props.initialKind ?? null);
  const [fields, setFields] = useState<Record<FieldKey, string>>({
    ...EMPTY_FIELDS,
    server: props.initialKind === 'xtream' ? PRIMARY_SERVER.url : ''
  });
  const [active, setActive] = useState<FieldKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [picker, setPicker] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const keyboardRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<FieldKey | null>(null);
  const suppressOpenRef = useRef(false);
  const suppressTimerRef = useRef(0);

  const openField = (key: FieldKey) => {
    // Ref atualizada na hora: a primeira tecla após trocar de campo não pode
    // cair no campo do render anterior.
    activeRef.current = key;
    setActive(key);
  };

  const limitFor = (field: FieldKey): number =>
    field === 'url' || field === 'epgUrl' || field === 'server' ? 300 : 60;

  // Atualizações funcionais: duas teclas antes do próximo render não se perdem.
  const insertIntoActive = (text: string) => {
    setError(null);
    const field = activeRef.current;
    if (!field) return;
    setFields((current) => {
      const next = `${current[field]}${text}`;
      return next.length > limitFor(field) ? current : { ...current, [field]: next };
    });
  };

  const backspaceActive = () => {
    setError(null);
    const field = activeRef.current;
    if (!field) return;
    setFields((current) => ({ ...current, [field]: current[field].slice(0, -1) }));
  };

  const clearActive = () => {
    setError(null);
    const field = activeRef.current;
    if (!field) return;
    setFields((current) => ({ ...current, [field]: '' }));
  };

  const closeKeyboard = (field: FieldKey | null) => {
    activeRef.current = null;
    suppressOpenRef.current = true;
    window.clearTimeout(suppressTimerRef.current);
    suppressTimerRef.current = window.setTimeout(() => {
      suppressOpenRef.current = false;
    }, 500);
    setActive(null);
    if (!field) return;
    requestAnimationFrame(() => {
      formRef.current?.querySelector<HTMLElement>(`[data-field="${field}"]`)?.focus({ preventScroll: true });
    });
  };

  const handleFieldFocus = (key: FieldKey) => {
    // O foco automático inicial (e o retorno após Pronto/Escape) não abre o teclado.
    if (suppressOpenRef.current) return;
    // Abrir no foco: o controle manda dígitos antes de qualquer OK.
    openField(key);
  };

  const visibleFields: FieldKey[] = loginMode
    ? ['username', 'password']
    : kind === 'm3u'
      ? ['name', 'url', 'epgUrl']
      : kind === 'xtream'
        ? ['name', 'server', 'username', 'password']
        : [];

  useEffect(() => {
    if (!kind) return;
    const timer = setTimeout(() => {
      // Não roubar o foco de quem já navegou até um campo/tecla antes dos 70 ms.
      if (formRef.current?.contains(document.activeElement)) return;
      // Só este foco automático é silencioso: a próxima intenção abre o teclado.
      // A liberação é síncrona porque o evento de foco também é síncrono; um
      // timer de 0 ms engolia o primeiro foco real em TVs mais lentas.
      suppressOpenRef.current = true;
      focusFirst(formRef.current ?? document);
      suppressOpenRef.current = false;
    }, 70);
    return () => clearTimeout(timer);
  }, [kind]);

  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => {
      focusFirst(keyboardRef.current ?? document);
      // O layout do teclado precisa existir antes de medir. Rola para o campo
      // ativo no topo (com o teclado logo abaixo) para o valor digitado continuar
      // visível enquanto o teclado está aberto.
      requestAnimationFrame(() => {
        const field = formRef.current
          ?.querySelector<HTMLElement>(`[data-field="${active}"]`)
          ?.closest<HTMLElement>('.field');
        if (field) field.scrollIntoView({ block: 'start', inline: 'nearest' });
        else keyboardRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      });
    }, 70);
    return () => clearTimeout(timer);
  }, [active]);

  // Voltar/Escape com o teclado aberto fecha o teclado, sem sair da tela.
  useEffect(() => {
    if (!active) return;
    return pushBackHandler(() => {
      closeKeyboard(active);
      return true;
    });
  }, [active]);

  const choose = (choice: KindChoice) => {
    if (choice === 'demo') {
      props.onDone(demoProfile());
      return;
    }
    if (choice === 'xtream') {
      setFields((current) => ({ ...current, server: current.server || PRIMARY_SERVER.url }));
    }
    setKind(choice);
    setError(null);
  };

  const label = (key: FieldKey): string => {
    switch (key) {
      case 'name':
        return t('onboarding.name');
      case 'url':
        return t('onboarding.url');
      case 'epgUrl':
        return t('onboarding.epg');
      case 'server':
        return t('onboarding.server');
      case 'username':
        return t('onboarding.user');
      case 'password':
        return t('onboarding.password');
      default:
        return key;
    }
  };

  const submit = async () => {
    if (!kind || kind === 'demo') return;
    setError(null);
    if (kind === 'm3u' && !fields.url.trim()) {
      setError('Informe a URL da lista M3U fornecida pelo seu provedor.');
      return;
    }
    if (kind === 'xtream' && (!fields.server.trim() || !fields.username.trim() || !fields.password)) {
      setError('Informe o servidor, o usuário e a senha criados no painel.');
      return;
    }

    const profile: Profile = {
      id: `src-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: fields.name.trim() || (kind === 'm3u' ? 'Minha lista' : 'Minha conta'),
      kind,
      url: kind === 'm3u' ? fields.url.trim() : undefined,
      epgUrl: kind === 'm3u' && fields.epgUrl.trim() ? fields.epgUrl.trim() : undefined,
      server: kind === 'xtream' ? fields.server.trim() : undefined,
      username: kind === 'xtream' ? fields.username.trim() : undefined,
      password: kind === 'xtream' ? fields.password : undefined,
      createdAt: Date.now()
    };

    setBusy(true);
    try {
      const result = await validateProfile(profile);
      props.onDone(result.server ? { ...profile, server: result.server } : profile);
    } catch (validationError) {
      setError((validationError as Error).message || t('onboarding.failed'));
    } finally {
      setBusy(false);
    }
  };

  if (!kind) {
    return (
      <div class="stack" ref={formRef}>
        <h2 style={{ margin: '0 0 1rem', fontSize: 'var(--fs-subtitle)' }}>{t('onboarding.choose')}</h2>
        <div class="options">
          <Focusable class="option" autofocus onClick={() => choose('xtream')}>
            <div>{t('onboarding.login')}</div>
            <div class="setting__hint">{t('onboarding.loginHint')}</div>
          </Focusable>
          <Focusable class="option" onClick={() => choose('m3u')}>
            <div>{t('onboarding.m3u')}</div>
            <div class="setting__hint">{t('onboarding.m3uHint')}</div>
          </Focusable>
          <Focusable class="option" onClick={() => choose('demo')}>
            <div>{t('onboarding.demo')}</div>
            <div class="setting__hint">{t('onboarding.demoHint')}</div>
          </Focusable>
        </div>
        <p class="muted" style={{ fontSize: 'var(--fs-caption)', marginTop: '1rem' }}>
          {t('onboarding.demoNotice')}
        </p>
      </div>
    );
  }

  return (
    <div class="stack" ref={formRef}>
      {!loginMode && (
        <h2 style={{ margin: '0 0 1rem', fontSize: 'var(--fs-subtitle)' }}>
          {kind === 'm3u' ? t('onboarding.m3u') : t('onboarding.login')}
        </h2>
      )}

      {error && (
        <div class="alert alert--error" role="alert">
          <div>{error}</div>
          {loginMode && (
            <Focusable
              class="alert__link"
              onClick={() => {
                if (active) closeKeyboard(active);
                setPicker(true);
              }}
              aria-label="Ajustar servidor"
            >
              Ajustar servidor
            </Focusable>
          )}
        </div>
      )}

      {!loginMode && kind === 'xtream' && (
        <div class="field">
          <span class="field__label">{t('onboarding.serverPick')}</span>
          <div class="chips">
            {providerServers.value.map((server) => (
              <Focusable
                key={server.id}
                class="chip"
                aria-pressed={fields.server === server.url}
                onClick={() => setFields((current) => ({ ...current, server: server.url }))}
                aria-label={`${server.label}: ${server.url}`}
              >
                {server.label}
              </Focusable>
            ))}
            <Focusable
              class="chip"
              aria-pressed={!providerServers.value.some((server) => server.url === fields.server)}
              onClick={() => {
                setFields((current) => ({ ...current, server: '' }));
                openField('server');
              }}
            >
              {t('onboarding.otherServer')}
            </Focusable>
          </div>
          <span class="muted" style={{ fontSize: 'var(--fs-caption)' }}>
            {t('onboarding.credentialsHint')}
          </span>
        </div>
      )}

      {visibleFields.map((key) => (
        <div class="field" key={key}>
          <span class="field__label">{label(key)}</span>
          <Focusable
            class="field__value"
            autofocus={key === visibleFields[0]}
            data-field={key}
            onFocus={() => handleFieldFocus(key)}
            onClick={() => (active === key ? closeKeyboard(key) : openField(key))}
            aria-label={label(key)}
          >
            {fields[key] ? (
              key === 'password' ? (
                '●'.repeat(Math.min(fields[key].length, 16))
              ) : (
                fields[key]
              )
            ) : (
              <span class="field__value--empty">—</span>
            )}
          </Focusable>
        </div>
      ))}

      {active && (
        <div class="stack keyboard-group" ref={keyboardRef}>
          <span class="field__label" style={{ marginTop: '0.4rem' }}>
            {label(active)} · use as setas e OK
          </span>
          <VirtualKeyboard
            value={fields[active]}
            onInsert={insertIntoActive}
            onBackspace={backspaceActive}
            onClear={clearActive}
            onSubmit={() => closeKeyboard(activeRef.current)}
            maxLength={limitFor(active)}
            submitLabel="Pronto"
          />
        </div>
      )}

      {busy && (
        <div class="alert alert--info" aria-live="polite">
          {t('onboarding.testing')}
        </div>
      )}

      <div class="detail__actions" style={{ marginTop: '1rem' }}>
        <Button variant="primary" onClick={() => void submit()}>
          {loginMode
            ? busy
              ? t('onboarding.entering')
              : t('onboarding.entrar')
            : busy
              ? t('onboarding.testing')
              : kind === 'xtream'
                ? t('onboarding.connect')
                : t('onboarding.finish')}
        </Button>
        {!loginMode && (
          <Button variant="ghost" onClick={() => (props.onBack ? props.onBack() : setKind(null))}>
            {t('common.back')}
          </Button>
        )}
      </div>

      {!loginMode && (
        <p class="muted" style={{ fontSize: 'var(--fs-caption)' }}>
          Suas credenciais ficam apenas neste aparelho e são usadas só para acessar o seu provedor.
        </p>
      )}

      {loginMode && props.footerExtra}

      {picker && (
        <ServerPicker
          current={fields.server}
          validate={async (url, signal) => {
            if (!fields.username.trim() || !fields.password) {
              throw new Error('Informe o usuário e a senha antes de testar o servidor.');
            }
            return validateProfile(
              {
                id: `pick-${Date.now().toString(36)}`,
                name: fields.name.trim() || 'Minha conta',
                kind: 'xtream',
                server: url,
                username: fields.username.trim(),
                password: fields.password,
                createdAt: Date.now()
              },
              { budgetMs: 6000, candidateTimeoutMs: 4000, signal }
            );
          }}
          onConnected={(result) => {
            setPicker(false);
            setFields((current) => ({ ...current, server: result.base }));
            setError(null);
          }}
          onClose={() => setPicker(false)}
        />
      )}
    </div>
  );
}
