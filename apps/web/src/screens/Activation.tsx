import { useEffect, useRef } from 'preact/hooks';
import { activationDeviceId, activationError, activationStatus, ensureActivation, enterDemoMode } from '../store';
import { Button } from '../components/Button';
import { Focusable } from '../components/Focusable';
import { focusFirst } from '../navigation/spatial';
import { t } from '../i18n';

export function ActivationScreen() {
  const status = activationStatus.value;
  const deviceId = activationDeviceId.value;
  const error = activationError.value;
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // 'idle': primeira abertura. 'active' com esta tela visível = a lista ativada
    // foi removida; consulta de novo para recriar o perfil e fechar a tela.
    if (activationStatus.value === 'idle' || activationStatus.value === 'active') {
      void ensureActivation(activationStatus.value === 'active');
    }
  }, []);

  useEffect(() => {
    if (status === 'checking' || status === 'idle') return;
    const timer = window.setTimeout(() => focusFirst(panelRef.current ?? document), 80);
    return () => window.clearTimeout(timer);
  }, [status]);

  return (
    <div class="onboarding onboarding--login activation">
      <div class="onboarding__panel" ref={panelRef}>
        <h1 class="login__brand" translate={false}>
          Leve<span class="login__brand-mark">IPTV</span>
        </h1>

        {status === 'checking' || status === 'idle' ? (
          <div aria-live="polite">
            <h2 class="activation__title">{t('activation.loadingTitle')}</h2>
            <p class="muted">{t('activation.loadingHint')}</p>
          </div>
        ) : (
          <div>
            <h2 class="activation__title">
              {status === 'error' ? t('activation.errorTitle') : t('activation.blockedTitle')}
            </h2>
            <p class="muted">{status === 'error' ? error : t('activation.blockedHint')}</p>
            <div class="field activation__field">
              <span class="field__label">{t('activation.codeLabel')}</span>
              <div class="activation__code" translate={false}>
                {deviceId || '—'}
              </div>
            </div>
            <Button variant="primary" onClick={() => void ensureActivation(true)} autofocus>
              {t('activation.retry')}
            </Button>
            <div class="stack" style={{ marginTop: '0.9rem', alignItems: 'flex-start' }}>
              <Focusable class="btn btn--ghost" onClick={enterDemoMode}>
                {t('onboarding.orDemo')}
              </Focusable>
              <p class="muted" style={{ fontSize: 'var(--fs-caption)', margin: 0 }}>
                {t('activation.demoHint')}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
