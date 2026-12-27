import { render } from 'preact';
import { App } from './App';
import { loadProviderServers } from './config/servers';
import { initSpatialNavigation } from './navigation/spatial';
import { registerTizenKeys } from './platform';
import './theme/global.css';

function mark(name: string): void {
  try {
    performance.mark(name);
  } catch {
    /* ambiente sem Performance API */
  }
}

mark('boot');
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
