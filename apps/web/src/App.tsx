import { useEffect, useState } from 'preact/hooks';
import { back as goBack, navigate, route, routeKey, type Route } from './navigation/router';
import { focusFirst, setBackHandler } from './navigation/spatial';
import { resetViews, restoreView } from './navigation/viewState';
import { pushBackHandler, runBackHandlers } from './ui/backHandlers';
import { pinRequest, resolvePin } from './ui/parental';
import {
  activationRequired,
  activeProfileId,
  catalog,
  catalogError,
  catalogLoading,
  ensureCatalog,
  needsOnboarding,
  online,
  profiles,
  showToast,
  toastMessage
} from './store';
import { TopBar } from './components/TopBar';
import { PinPrompt } from './components/PinPrompt';
import { Modal } from './components/Modal';
import { Button } from './components/Button';
import { ActivationScreen } from './screens/Activation';
import { OnboardingScreen } from './screens/Onboarding';
import { HomeScreen } from './screens/Home';
import { MoviesScreen } from './screens/Movies';
import { SeriesScreen } from './screens/Series';
import { LiveScreen } from './screens/Live';
import { SearchScreen } from './screens/Search';
import { DetailScreen } from './screens/Detail';
import { SettingsScreen } from './screens/Settings';
import { PlayerScreen } from './screens/Player';
import { t } from './i18n';

function Screen({ current }: { current: Route }) {
  switch (current.name) {
    case 'home':
      return <HomeScreen />;
    case 'movies':
      return <MoviesScreen />;
    case 'series':
      return <SeriesScreen />;
    case 'live':
      return <LiveScreen />;
    case 'search':
      return <SearchScreen />;
    case 'settings':
      return <SettingsScreen />;
    case 'detail':
      return <DetailScreen />;
    default:
      return null;
  }
}

function exitApplication(): void {
  const scope = window as unknown as {
    LeveIPTVNative?: { exit?: () => void };
    webOS?: { platformBack?: () => void };
    tizen?: { application?: { getCurrentApplication?: () => { exit: () => void } } };
  };
  // Android TV: a casca nativa fecha a Activity (window.close não funciona no WebView).
  try {
    if (typeof scope.LeveIPTVNative?.exit === 'function') {
      scope.LeveIPTVNative.exit();
      return;
    }
  } catch {
    /* ignore */
  }
  try {
    scope.webOS?.platformBack?.();
  } catch {
    /* ignore */
  }
  try {
    scope.tizen?.application?.getCurrentApplication?.()?.exit();
  } catch {
    /* ignore */
  }
  try {
    window.close();
  } catch {
    /* ignore */
  }
  showToast('Use o botão Início/Sair do controle para fechar o app.');
}

export function App() {
  const current = route.value;
  const [exitOpen, setExitOpen] = useState(false);
  const onboarding = needsOnboarding.value;
  const activationPending = activationRequired.value;

  useEffect(() => {
    if (onboarding) return;
    if (catalog.value || catalogLoading.value || catalogError.value) return;
    if (profiles.value.length > 0) void ensureCatalog();
  }, [onboarding, catalog.value, catalogLoading.value, catalogError.value, profiles.value.length]);

  // Troca de perfil/lista zera categoria, foco e rolagem guardados.
  useEffect(() => {
    resetViews();
  }, [activeProfileId.value]);

  useEffect(() => {
    const screen = document.getElementById('screen');
    if (!screen) return;
    // Ao voltar para uma tela (do detalhe/player ou de outra aba), devolve o
    // foco ao item que estava selecionado; senão usa o foco padrão da tela.
    if (restoreView(routeKey(current))) return;
    const timer = window.setTimeout(() => {
      if (!screen.contains(document.activeElement)) focusFirst(screen);
    }, 100);
    return () => window.clearTimeout(timer);
  }, [routeKey(current), Boolean(catalog.value), onboarding]);

  useEffect(() => {
    if (!exitOpen) return;
    return pushBackHandler(() => {
      setExitOpen(false);
      return true;
    });
  }, [exitOpen]);

  useEffect(() => {
    setBackHandler(() => {
      if (pinRequest.value) {
        resolvePin(false);
        return true;
      }
      if (runBackHandlers()) return true;

      const active = route.value;
      if (active.name === 'player') return goBack();
      if (active.name === 'detail' || active.name === 'search' || active.name === 'settings') {
        if (goBack()) return true;
        navigate({ name: 'home' });
        return true;
      }
      if (active.name === 'home') {
        setExitOpen(true);
        return true;
      }
      navigate({ name: 'home' });
      return true;
    });
    return () => setBackHandler(null);
  }, []);

  if (activationPending) return <ActivationScreen />;

  if (onboarding) return <OnboardingScreen />;

  if (current.name === 'player') {
    return (
      <>
        <PlayerScreen />
        <PinPrompt />
      </>
    );
  }

  return (
    <div class="app">
      {!online.value && <div class="offline-banner">{t('error.offline')}</div>}

      <TopBar />

      <main
        id="screen"
        class={`screen ${
          current.name === 'live' || current.name === 'movies' || current.name === 'series' ? 'screen--fixed' : ''
        }`}
      >
        <Screen current={current} />
      </main>

      <PinPrompt />

      {toastMessage.value && <div class="toast">{toastMessage.value}</div>}

      {exitOpen && (
        <Modal
          title={t('exit.title')}
          hint={t('exit.hint')}
          onClose={() => setExitOpen(false)}
          footer={
            <Button variant="primary" onClick={exitApplication} autofocus>
              Sair
            </Button>
          }
        >
          <p class="muted">
            Você também pode fechar pelo botão Início do controle. Suas listas, favoritos e progresso permanecem salvos.
          </p>
        </Modal>
      )}

      {profiles.value.length > 0 && !catalog.value && !catalogLoading.value && (
        <button class="sr-only" onClick={() => void ensureCatalog(true)}>
          Recarregar lista
        </button>
      )}
    </div>
  );
}
