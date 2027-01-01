import { Focusable } from './Focusable';
import { activeTabName, navigate, type TabName } from '../navigation/router';
import { t } from '../i18n';

const tabs: Array<{ id: TabName; label: string }> = [
  { id: 'home', label: t('nav.home') },
  { id: 'movies', label: t('nav.movies') },
  { id: 'series', label: t('nav.series') },
  { id: 'live', label: t('nav.live') }
];

export function TopBar() {
  const current = activeTabName();
  return (
    <header class="topbar">
      <div class="brand" aria-label="LeveIPTV">
        <span class="brand__mark" aria-hidden="true">
          ▶
        </span>
        LeveIPTV
      </div>
      <nav class="nav" aria-label="Navegação principal">
        {tabs.map((tab) => (
          <Focusable
            key={tab.id}
            class="nav__item"
            role="link"
            aria-label={tab.label}
            aria-current={current === tab.id ? 'true' : 'false'}
            onClick={() => navigate({ name: tab.id })}
          >
            {tab.label}
          </Focusable>
        ))}
      </nav>
      <Focusable
        class="nav__item"
        role="link"
        aria-label={t('nav.search')}
        aria-current={current === 'search' ? 'true' : 'false'}
        onClick={() => navigate({ name: 'search' })}
      >
        🔍 {t('nav.search')}
      </Focusable>
      <Focusable
        class="nav__item"
        role="link"
        aria-label={t('nav.settings')}
        aria-current={current === 'settings' ? 'true' : 'false'}
        onClick={() => navigate({ name: 'settings' })}
      >
        ⚙
      </Focusable>
    </header>
  );
}
