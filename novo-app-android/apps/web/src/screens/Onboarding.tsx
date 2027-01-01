import { useState } from 'preact/hooks';
import type { Profile } from '@leveiptv/core';
import { addProfile, ensureCatalog } from '../store';
import { resetTo } from '../navigation/router';
import { SourceForm } from '../components/SourceForm';
import { Focusable } from '../components/Focusable';
import { t } from '../i18n';

function demoProfile(): Profile {
  return {
    id: 'demo',
    name: 'Demonstração',
    kind: 'm3u',
    demo: true,
    createdAt: Date.now()
  };
}

export function OnboardingScreen() {
  const [step, setStep] = useState<'login' | 'm3u'>('login');

  const finish = (profile: Profile) => {
    addProfile(profile);
    void ensureCatalog();
    resetTo({ name: 'home' });
  };

  return (
    <div class="onboarding onboarding--login">
      <div class="onboarding__panel">
        {/* `translate={false}` vira translate="no" no DOM. O "IPTV" tem tracking
            próprio porque o I sem serifa lia como "LevelPTV". */}
        <h1 class="login__brand" translate={false}>
          Leve<span class="login__brand-mark">IPTV</span>
        </h1>
        {step === 'login' ? (
          <SourceForm
            key="login"
            mode="login"
            initialKind="xtream"
            onDone={finish}
            footerExtra={
              <div class="stack" style={{ marginTop: '0.8rem' }}>
                <p class="muted" style={{ fontSize: 'var(--fs-caption)', margin: 0 }}>
                  {t('onboarding.httpNotice')}
                </p>
                <Focusable class="btn btn--ghost" onClick={() => setStep('m3u')}>
                  {t('onboarding.orM3u')}
                </Focusable>
                <Focusable class="btn btn--ghost" onClick={() => finish(demoProfile())}>
                  {t('onboarding.orDemo')}
                </Focusable>
              </div>
            }
          />
        ) : (
          // `key` remonta o formulário: sem isto o Preact reaproveita o estado
          // `kind="xtream"` do login e o botão M3U abria o formulário Xtream.
          <SourceForm key="m3u" mode="full" initialKind="m3u" onBack={() => setStep('login')} onDone={finish} />
        )}
      </div>
    </div>
  );
}
