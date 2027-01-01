import { Focusable } from './Focusable';
import { navigate, route, type TabName } from '../navigation/router';
import { t } from '../i18n';

const tabs: Array<{ id: TabName; label: string }> = [
  { id: 'home', label: t('nav.home') },
  { id: 'movies', label: t('nav.movies') },
  { id: 'series', label: t('nav.series') },
  { id: 'live', label: t('nav.live') }
];

export function TopBar() {
  const current = route.value.name;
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
        onClick={() => navigate({ name: 'search' })}
      >
        🔍 {t('nav.search')}
      </Focusable>
      <Focusable
        class="nav__item"
        role="link"
        aria-label={t('nav.settings')}
        onClick={() => navigate({ name: 'settings' })}
      >
        ⚙ {t('nav.settings')}
      </Focusable>
    </header>
  );
}
