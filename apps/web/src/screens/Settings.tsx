import { useEffect, useRef, useState } from 'preact/hooks';
import type { Preferences } from '@leveiptv/core';
import {
  activeProfile,
  addProfile,
  catalog,
  checkParentalPin,
  ensureCatalog,
  lockParental,
  pinHash,
  prefs,
  profiles,
  removeProfile,
  setActiveProfile,
  setParentalPin,
  showToast,
  updatePrefs,
  updateProfile
} from '../store';
import { Focusable } from '../components/Focusable';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { PinPad } from '../components/PinPad';
import { SourceForm } from '../components/SourceForm';
import { ServerPicker } from '../components/ServerPicker';
import { VirtualKeyboard } from '../components/VirtualKeyboard';
import { providerServers, providerServersUpdatedAt } from '../config/servers';
import { clearCatalogCache, validateProfile } from '../data/repository';
import { describeServerFailure } from '../data/connectionError';
import { accountFor, accountStatus } from '../data/session';
import { pushBackHandler } from '../ui/backHandlers';
import { t, localeLabels, type Locale } from '../i18n';

const APP_VERSION = '1.0.2';
const RATINGS = [10, 12, 14, 16, 18];

type Dialog =
  | 'playlists'
  | 'add'
  | 'server'
  | 'rename'
  | 'language'
  | 'quality'
  | 'pin'
  | 'pinConfirm'
  | 'groups'
  | 'remove'
  | 'privacy'
  | 'terms'
  | 'support'
  | null;

const serverLabel = (url?: string): string => {
  if (!url) return t('settings.autoServer');
  return providerServers.value.find((server) => server.url === url)?.label ?? t('settings.otherServer');
};

function SettingRow(props: {
  label: string;
  hint?: string;
  value?: string;
  onClick: () => void;
  autofocus?: boolean;
  valueTone?: 'live';
}) {
  return (
    <Focusable class="setting" onClick={props.onClick} autofocus={props.autofocus} aria-label={props.label}>
      <span>
        <span class="setting__label">{props.label}</span>
        {props.hint && (
          <span class="setting__hint" style={{ display: 'block' }}>
            {props.hint}
          </span>
        )}
      </span>
      {props.value && (
        <span class={`setting__value${props.valueTone === 'live' ? ' setting__value--warning' : ''}`}>
          {props.value}
        </span>
      )}
    </Focusable>
  );
}

const QUALITY_LABELS: Record<Preferences['quality'], string> = {
  auto: 'Automática',
  high: 'Alta (1080p+)',
  medium: 'Média (720p)',
  low: 'Baixa (economia de dados)'
};

export function SettingsScreen() {
  const current = prefs.value;
  const active = activeProfile.value;
  const [dialog, setDialog] = useState<Dialog>(null);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinNext, setPinNext] = useState<'toggle' | 'set' | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [accountBusy, setAccountBusy] = useState(false);
  const [, setAccountTick] = useState(0);
  const serverRowRef = useRef<HTMLDivElement>(null);

  const accountLine = accountStatus(accountFor(active?.id));

  const cat = catalog.value;
  const groups = Array.from(new Set(cat ? [...cat.groups.live, ...cat.groups.movies, ...cat.groups.series] : [])).sort(
    (a, b) => a.localeCompare(b)
  );

  useEffect(() => {
    if (!dialog) return;
    return pushBackHandler(() => {
      setDialog(null);
      return true;
    });
  }, [dialog]);

  useEffect(() => {
    setPin('');
    setPinError(null);
    setEditingName(false);
  }, [dialog]);

  const toggleParental = () => {
    if (!current.parentalEnabled) {
      if (!pinHash.value) {
        setPinNext('toggle');
        setDialog('pin');
        return;
      }
      updatePrefs({ parentalEnabled: true });
      showToast('Controle parental ligado');
      return;
    }
    // Desligar exige o PIN atual: sem isso qualquer pessoa desativava o bloqueio.
    if (pinHash.value) {
      setPinNext('toggle');
      setDialog('pinConfirm');
      return;
    }
    updatePrefs({ parentalEnabled: false });
    lockParental();
    showToast('Controle parental desligado');
  };

  const savePin = async () => {
    if (pin.length !== 4) {
      setPinError(t('settings.pin4'));
      return;
    }
    await setParentalPin(pin);
    updatePrefs({ parentalEnabled: true });
    setDialog(null);
    setPinNext(null);
    showToast(t('parental.saved'));
  };

  const confirmPin = async () => {
    if (pin.length !== 4) {
      setPinError(t('settings.pin4'));
      return;
    }
    const valid = await checkParentalPin(pin);
    if (!valid) {
      setPinError(t('settings.pinWrong'));
      setPin('');
      return;
    }
    lockParental();
    if (pinNext === 'toggle') {
      updatePrefs({ parentalEnabled: false });
      setDialog(null);
      setPinNext(null);
      showToast('Controle parental desligado');
      return;
    }
    setPin('');
    setPinError(null);
    setDialog('pin');
  };

  const cycleRating = () => {
    const index = RATINGS.indexOf(current.parentalMaxRating);
    const next = RATINGS[(index + 1) % RATINGS.length];
    updatePrefs({ parentalMaxRating: next });
  };

  const refreshAccount = async () => {
    if (!active || active.kind !== 'xtream' || accountBusy) return;
    setAccountBusy(true);
    try {
      await validateProfile(active, { budgetMs: 6000, candidateTimeoutMs: 4000 });
    } catch (error) {
      showToast(describeServerFailure(error).detail);
    } finally {
      setAccountBusy(false);
      setAccountTick((value) => value + 1);
    }
  };

  return (
    <section class="settings">
      <div class="section-title" style={{ marginTop: 0 }}>
        <h2>{t('settings.title')}</h2>
      </div>

      <div class="settings__group">
        <h2>{t('settings.playlists')}</h2>
        <SettingRow
          label={active ? active.name : t('settings.noList')}
          hint={
            active
              ? active.kind === 'xtream'
                ? t('settings.playlistXtream')
                : active.demo
                  ? t('settings.playlistDemo')
                  : t('settings.playlistM3u')
              : undefined
          }
          value={t('settings.manage')}
          onClick={() => setDialog('playlists')}
          autofocus
        />
        <SettingRow
          label={t('settings.addPlaylist')}
          hint="Link M3U ou conta Xtream Codes"
          onClick={() => setDialog('add')}
        />
      </div>

      <div class="settings__group">
        <h2>{t('settings.account')}</h2>
        <div ref={serverRowRef}>
          <SettingRow
            label={t('settings.providerServer')}
            hint={
              active?.kind === 'xtream'
                ? (active.server ?? t('settings.providerServerHint'))
                : t('settings.providerServerHint')
            }
            value={active?.kind === 'xtream' ? serverLabel(active.server) : t('settings.none')}
            onClick={() => {
              if (active) setDialog('server');
            }}
          />
        </div>
        <SettingRow
          label={t('settings.accountStatus')}
          hint={accountBusy ? t('account.checking') : undefined}
          value={accountBusy ? t('common.loading') : accountLine.text}
          valueTone={accountLine.urgent ? 'live' : undefined}
          onClick={() => void refreshAccount()}
        />
        <SettingRow
          label={t('settings.listName')}
          hint={t('settings.listNameHint')}
          value={active ? active.name : '—'}
          onClick={() => {
            if (!active) return;
            setRenameDraft(active.name);
            setDialog('rename');
          }}
        />
      </div>

      <div class="settings__group">
        <h2>{t('settings.preferences')}</h2>
        <SettingRow
          label={t('settings.language')}
          value={localeLabels[current.locale]}
          onClick={() => setDialog('language')}
        />
        <SettingRow
          label={t('settings.subtitles')}
          value={current.subtitles ? t('settings.on') : t('settings.off')}
          onClick={() => updatePrefs({ subtitles: !current.subtitles })}
        />
        <SettingRow
          label={t('settings.autoplay')}
          value={current.autoplayNext ? t('settings.on') : t('settings.off')}
          onClick={() => updatePrefs({ autoplayNext: !current.autoplayNext })}
        />
        <SettingRow
          label={t('settings.quality')}
          value={QUALITY_LABELS[current.quality]}
          onClick={() => setDialog('quality')}
        />
        <SettingRow
          label={t('settings.theme')}
          value={current.darkMode ? t('settings.on') : t('settings.off')}
          onClick={() => updatePrefs({ darkMode: !current.darkMode })}
        />
        <SettingRow
          label={t('settings.sounds')}
          value={current.sounds ? t('settings.on') : t('settings.off')}
          onClick={() => updatePrefs({ sounds: !current.sounds })}
        />
      </div>

      <div class="settings__group">
        <h2>{t('settings.parental')}</h2>
        <SettingRow
          label={t('settings.parentalOn')}
          value={current.parentalEnabled ? t('settings.on') : t('settings.off')}
          onClick={toggleParental}
        />
        <SettingRow
          label={t('settings.parentalMax')}
          value={`${current.parentalMaxRating} anos`}
          onClick={cycleRating}
        />
        <SettingRow
          label={t('settings.blockedGroups')}
          hint={t('settings.blockedGroupsHint')}
          value={current.blockedGroups.length === 0 ? t('settings.none') : String(current.blockedGroups.length)}
          onClick={() => setDialog('groups')}
        />
        <SettingRow
          label={pinHash.value ? t('settings.pinChange') : t('settings.pinSet')}
          hint={t('settings.pinHint')}
          onClick={() => {
            if (pinHash.value) {
              setPinNext('set');
              setDialog('pinConfirm');
            } else {
              setPinNext('set');
              setDialog('pin');
            }
          }}
        />
      </div>

      <div class="settings__group">
        <h2>{t('settings.about')}</h2>
        <SettingRow label={t('settings.version')} value={APP_VERSION} onClick={() => setDialog('support')} />
        <SettingRow label={t('settings.privacy')} onClick={() => setDialog('privacy')} />
        <SettingRow label={t('settings.terms')} onClick={() => setDialog('terms')} />
        <SettingRow
          label={t('settings.update')}
          hint="Atualizações são entregues pela loja da TV"
          onClick={() => showToast('Seu app é atualizado pela loja da TV.')}
        />
      </div>

      {dialog === 'playlists' && (
        <Modal title={t('settings.playlists')} hint={t('settings.playlistsHint')} onClose={() => setDialog(null)}>
          <div class="options">
            {profiles.value.map((profile) => (
              <Focusable
                key={profile.id}
                class="option"
                aria-selected={profile.id === active?.id}
                onClick={() => {
                  setActiveProfile(profile.id);
                  void ensureCatalog(true);
                  setDialog(null);
                  showToast(`Lista ativa: ${profile.name}`);
                }}
              >
                <div>{profile.name}</div>
                <div class="setting__hint">
                  {profile.demo
                    ? t('settings.playlistDemo')
                    : profile.kind === 'xtream'
                      ? t('settings.playlistXtream')
                      : t('settings.playlistM3u')}
                  {profile.id === active?.id ? ' · ativa' : ''}
                </div>
              </Focusable>
            ))}
            <Focusable class="option" onClick={() => setDialog('add')}>
              <div>{t('settings.addPlaylist')}</div>
              <div class="setting__hint">Link M3U ou conta Xtream</div>
            </Focusable>
            {active && (
              <Focusable class="option" onClick={() => setDialog('remove')}>
                <div style={{ color: 'var(--state-live)' }}>{t('settings.remove')}</div>
                <div class="setting__hint">Remove a lista ativa deste aparelho</div>
              </Focusable>
            )}
          </div>
        </Modal>
      )}

      {dialog === 'server' && active && (
        <ServerPicker
          current={active.server ?? ''}
          validate={(url, signal) =>
            validateProfile({ ...active, server: url }, { budgetMs: 6000, candidateTimeoutMs: 4000, signal })
          }
          onConnected={(result) => {
            updateProfile({ ...active, server: result.base });
            clearCatalogCache(active.id);
            void ensureCatalog(true);
            setDialog(null);
            showToast(t('conn.connected', { label: result.label }));
            window.setTimeout(() => {
              serverRowRef.current?.querySelector<HTMLElement>('[data-focusable="true"]')?.focus();
            }, 80);
          }}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog === 'rename' && active && (
        <Modal
          title={t('settings.listName')}
          hint={t('settings.listNameHint')}
          onClose={() => setDialog(null)}
          footer={
            <Button
              variant="primary"
              onClick={() => {
                updateProfile({ ...active, name: renameDraft.trim() || 'Minha conta' });
                setDialog(null);
                showToast('Nome atualizado');
              }}
            >
              Salvar
            </Button>
          }
        >
          <div class="field">
            <span class="field__label">{t('settings.listName')}</span>
            <Focusable
              class="field__value"
              autofocus
              data-field="listName"
              aria-label={t('settings.listName')}
              onClick={() => setEditingName(true)}
            >
              {renameDraft || <span class="field__value--empty">—</span>}
            </Focusable>
          </div>
          {editingName && (
            <div class="stack keyboard-group">
              <VirtualKeyboard
                value={renameDraft}
                onInsert={(text) => setRenameDraft((value) => (value.length + text.length > 60 ? value : value + text))}
                onBackspace={() => setRenameDraft((value) => value.slice(0, -1))}
                onClear={() => setRenameDraft('')}
                onSubmit={() => setEditingName(false)}
                maxLength={60}
                submitLabel="Pronto"
              />
            </div>
          )}
        </Modal>
      )}

      {dialog === 'add' && (
        <Modal title={t('settings.addPlaylist')} onClose={() => setDialog(null)} wide>
          <SourceForm
            compact
            onDone={(profile) => {
              addProfile(profile);
              void ensureCatalog(true);
              setDialog(null);
              showToast('Lista adicionada');
            }}
          />
        </Modal>
      )}

      {dialog === 'remove' && active && (
        <Modal
          title="Remover lista"
          hint={`Remover "${active.name}" deste aparelho? Favoritos e histórico continuam salvos.`}
          onClose={() => setDialog(null)}
          footer={
            <Button
              variant="danger"
              autofocus
              onClick={() => {
                removeProfile(active.id);
                setDialog(null);
                showToast('Lista removida');
              }}
            >
              {t('settings.remove')}
            </Button>
          }
        >
          <p class="muted">Você poderá adicionar a lista novamente quando quiser.</p>
        </Modal>
      )}

      {dialog === 'language' && (
        <Modal title={t('settings.language')} onClose={() => setDialog(null)}>
          <div class="options">
            {(Object.keys(localeLabels) as Locale[]).map((locale) => (
              <Focusable
                key={locale}
                class="option"
                aria-selected={current.locale === locale}
                autofocus={current.locale === locale}
                onClick={() => {
                  updatePrefs({ locale });
                  setDialog(null);
                }}
              >
                {localeLabels[locale]}
              </Focusable>
            ))}
          </div>
        </Modal>
      )}

      {dialog === 'quality' && (
        <Modal
          title={t('settings.quality')}
          hint="A qualidade se adapta à sua conexão quando disponível."
          onClose={() => setDialog(null)}
        >
          <div class="options">
            {(Object.keys(QUALITY_LABELS) as Array<Preferences['quality']>).map((quality) => (
              <Focusable
                key={quality}
                class="option"
                aria-selected={current.quality === quality}
                autofocus={current.quality === quality}
                onClick={() => {
                  updatePrefs({ quality });
                  setDialog(null);
                }}
              >
                {QUALITY_LABELS[quality]}
              </Focusable>
            ))}
          </div>
        </Modal>
      )}

      {dialog === 'pin' && (
        <Modal
          title={pinHash.value ? t('settings.pinChange') : t('settings.pinSet')}
          hint={t('parental.setHint')}
          onClose={() => {
            setDialog(null);
            setPinNext(null);
          }}
          footer={
            <Button variant="primary" onClick={() => void savePin()}>
              {t('settings.savePin')}
            </Button>
          }
        >
          {pinError && <div class="alert alert--error">{pinError}</div>}
          <PinPad value={pin} onChange={setPin} onSubmit={() => void savePin()} />
        </Modal>
      )}

      {dialog === 'pinConfirm' && (
        <Modal
          title={t('settings.pinConfirmTitle')}
          hint={t('settings.pinConfirmHint')}
          onClose={() => {
            setDialog(null);
            setPinNext(null);
          }}
          footer={
            <Button variant="primary" onClick={() => void confirmPin()}>
              {t('common.confirm')}
            </Button>
          }
        >
          {pinError && <div class="alert alert--error">{pinError}</div>}
          <PinPad value={pin} onChange={setPin} onSubmit={() => void confirmPin()} />
        </Modal>
      )}

      {dialog === 'groups' && (
        <Modal title={t('settings.groupsTitle')} hint={t('settings.groupsHint')} onClose={() => setDialog(null)}>
          {groups.length === 0 ? (
            <p class="muted">{t('settings.groupsEmpty')}</p>
          ) : (
            <div class="options">
              {groups.map((group, index) => {
                const blocked = current.blockedGroups.includes(group);
                return (
                  <Focusable
                    key={group}
                    class="option"
                    aria-selected={blocked}
                    autofocus={index === 0}
                    onClick={() => {
                      const blockedGroups = blocked
                        ? current.blockedGroups.filter((item) => item !== group)
                        : [...current.blockedGroups, group];
                      updatePrefs({ blockedGroups });
                    }}
                  >
                    <div>
                      {blocked ? '✓ ' : ''}
                      {group}
                    </div>
                    <div class="setting__hint">{blocked ? t('settings.groupBlocked') : t('settings.groupFree')}</div>
                  </Focusable>
                );
              })}
            </div>
          )}
        </Modal>
      )}

      {dialog === 'privacy' && (
        <Modal title={t('settings.privacy')} onClose={() => setDialog(null)} wide>
          <div class="stack" style={{ gap: '0.8rem' }}>
            <p class="muted">
              O LeveIPTV não hospeda, distribui nem vende conteúdo. O aplicativo apenas reproduz a lista que você
              cadastra. Suas credenciais ficam ofuscadas neste aparelho e não são enviadas para servidores do
              aplicativo.
            </p>
            <p class="muted">
              Não usamos rastreadores, anúncios ou SDKs de terceiros. Dados de uso (favoritos, histórico e progresso)
              permanecem no dispositivo, separados por perfil. O acesso ao provedor acontece direto entre a sua TV e o
              endereço informado por você.
            </p>
            <p class="muted">{t('onboarding.httpNotice')}</p>
            <p class="muted">Contato de privacidade: privacidade@leveiptv.app</p>
          </div>
        </Modal>
      )}

      {dialog === 'terms' && (
        <Modal title={t('settings.terms')} onClose={() => setDialog(null)} wide>
          <div class="stack" style={{ gap: '0.8rem' }}>
            <p class="muted">
              Você é responsável pela origem e pelo uso da lista cadastrada, incluindo a legalidade do acesso ao
              conteúdo e a assinatura junto ao seu provedor.
            </p>
            <p class="muted">
              O aplicativo é fornecido no estado em que se encontra, sem garantia de disponibilidade dos canais de
              terceiros. O LeveIPTV não controla a qualidade, a programação ou a continuidade do serviço do provedor.
            </p>
          </div>
        </Modal>
      )}

      {dialog === 'support' && (
        <Modal title={t('settings.about')} onClose={() => setDialog(null)}>
          <div class="stack" style={{ gap: '0.5rem' }}>
            <p>LeveIPTV {APP_VERSION}</p>
            <p class="muted">Suporte: suporte@leveiptv.app</p>
            <p class="muted">
              Plataformas: LG webOS, Samsung Tizen, Android TV e navegador. O canal Roku está planejado para a fase 2.
            </p>
            <p class="muted">{t('settings.serverUpdated', { date: providerServersUpdatedAt.value })}</p>
          </div>
        </Modal>
      )}
    </section>
  );
}
