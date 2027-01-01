// Verifica pendências de publicação: ids reais, release sem chave de debug,
// ícones/banners declarados e screenshots das três telas.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

let failures = 0;
function fail(message) {
  failures += 1;
  console.error(`FALHA  ${message}`);
}
function ok(message) {
  console.log(`OK     ${message}`);
}

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : walk(path);
    return [path];
  });
}

// 1. Nenhum placeholder de domínio em configuração de app.
for (const file of [
  ...walk('apps/tizen'),
  ...walk('apps/webos'),
  ...walk('apps/androidtv'),
  ...walk('apps/firetv'),
  ...walk('apps/tcl'),
  ...walk('apps/vidaa')
]) {
  if (!/\.(xml|json|gradle|properties)$/.test(file)) continue;
  if (/yourdomain/i.test(readFileSync(file, 'utf8'))) fail(`${file} contém placeholder "yourdomain"`);
}
if (failures === 0) ok('nenhum placeholder de domínio nas configurações');

// 2. Release Android não pode assinar com a chave de debug.
const gradle = readFileSync('apps/androidtv/app/build.gradle', 'utf8');
const releaseBlock = /release\s*{([\s\S]*?)}/.exec(gradle)?.[1] ?? '';
if (/signingConfigs\.debug/.test(releaseBlock)) fail('build.gradle usa signingConfigs.debug no release');
else ok('release Android não usa chave de debug');

// 3. Ícones e banners declarados em docs/STORE.md existem e têm o tamanho certo.
function pngSize(path) {
  const buffer = readFileSync(path);
  if (buffer.toString('ascii', 1, 4) !== 'PNG') return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

const expected = [
  ['apps/webos/icons/icon.png', 80, 80],
  ['apps/webos/icons/largeIcon.png', 130, 130],
  ['apps/webos/icons/splashBackground.png', 1920, 1080],
  ['apps/tizen/icons/icon.png', 232, 232],
  ['apps/tizen/icons/icon-150.png', 150, 150],
  ['apps/tizen/icons/icon-232.png', 232, 232],
  ['apps/tizen/icons/store-512x512.png', 512, 512],
  ['apps/tizen/icons/splash-1920x1080.png', 1920, 1080],
  ['apps/androidtv/store/banner-320x180.png', 320, 180],
  ['apps/androidtv/store/icon-512.png', 512, 512],
  ['apps/firetv/store/banner-320x180.png', 320, 180],
  ['apps/firetv/store/icon-512.png', 512, 512],
  ['apps/tcl/store/banner-320x180.png', 320, 180],
  ['apps/tcl/store/icon-512.png', 512, 512],
  ['apps/vidaa/icons/icon-512.png', 512, 512],
  ['apps/vidaa/icons/icon-192.png', 192, 192],
  ['apps/vidaa/icons/splash-1920x1080.png', 1920, 1080],
  ['apps/roku/images/icon-hd-290x218.png', 290, 218],
  ['apps/roku/images/icon-sd-246x140.png', 246, 140],
  ['apps/roku/images/splash-1920x1080.png', 1920, 1080],
  ['docs/screenshots/home-1920x1080.png', 1920, 1080],
  ['docs/screenshots/live-1920x1080.png', 1920, 1080],
  ['docs/screenshots/detail-1920x1080.png', 1920, 1080]
];

for (const [path, width, height] of expected) {
  if (!existsSync(path)) {
    fail(`${path} ausente`);
    continue;
  }
  const size = pngSize(path);
  if (!size) {
    fail(`${path} não é PNG`);
    continue;
  }
  if (size.width !== width || size.height !== height) {
    fail(`${path} mede ${size.width}×${size.height}, esperado ${width}×${height}`);
    continue;
  }
  ok(`${path} ${size.width}×${size.height}`);
}

// 4. Id do widget Tizen precisa ser um domínio real.
const config = readFileSync('apps/tizen/config.xml', 'utf8');
const widgetId = /<widget[^>]*\bid="([^"]+)"/.exec(config)?.[1];
if (!widgetId || !/^https?:\/\/[^/]+\.[^/]+/.test(widgetId)) fail(`id do widget Tizen inválido: ${widgetId}`);
else ok(`id do widget Tizen: ${widgetId}`);

console.log(`\n${failures === 0 ? 'Loja pronta para assinatura.' : `${failures} pendência(s) de loja.`}`);
if (failures > 0) process.exit(1);
