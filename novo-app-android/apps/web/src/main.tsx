import './polyfills/abort';
import { render } from 'preact';
import { App } from './App';
import { loadProviderServers } from './config/servers';
import { initSpatialNavigation } from './navigation/spatial';
import { platform, registerTizenKeys } from './platform';
import './theme/global.css';

function mark(name: string): void {
  try {
    performance.mark(name);
  } catch {
    /* ambiente sem Performance API */
  }
}

mark('boot');
// O CSS usa data-platform para escalar a raiz no Android (celular, tablet, TVBOX).
document.documentElement.dataset.platform = platform;
initSpatialNavigation();
registerTizenKeys();
// Lista de DNS atualizável sem novo release; a embutida continua valendo offline.
void loadProviderServers();

const root = document.getElementById('app');
if (root) {
  render(<App />, root);
  requestAnimationFrame(() => {
    mark('home-ready');
    try {
      performance.measure('boot-to-home', 'boot', 'home-ready');
    } catch {
      /* measure indisponível */
    }
  });
}
