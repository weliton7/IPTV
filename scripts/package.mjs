import { execSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = process.argv[2];

if (!['webos', 'tizen', 'android', 'firetv', 'tcl', 'vidaa', 'roku'].includes(target)) {
  console.error('Uso: node scripts/package.mjs <webos|tizen|android|firetv|tcl|vidaa|roku>');
  process.exit(1);
}

const dist = join(root, 'apps/web/dist');
// As variáveis VITE_* (ativação Supabase) entram no build web; por isso ele é
// refeito sempre antes de empacotar, mesmo que dist/ já exista.
console.log('Gerando o build web…');
execSync('npm run build', { cwd: root, stdio: 'inherit' });

function stage(dir) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  return dir;
}

function hasCommand(name, arg) {
  const result = spawnSync(`"${name}" ${arg}`, { shell: true, stdio: 'ignore' });
  return result.status === 0;
}

/** Acha o Tizen CLI no PATH ou no Tizen Studio padrão (TIZEN_CLI sobrescreve). */
function findTizenCli() {
  if (process.env.TIZEN_CLI && existsSync(process.env.TIZEN_CLI)) return process.env.TIZEN_CLI;
  if (hasCommand('tizen', 'version')) return 'tizen';
  const candidates = [
    'C:\\tizen-studio\\tools\\ide\\bin\\tizen.bat',
    join(homedir(), 'tizen-studio', 'tools', 'ide', 'bin', 'tizen.bat'),
    'C:\\Program Files\\Tizen Studio\\tools\\ide\\bin\\tizen.bat'
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate) && hasCommand(candidate, 'version')) return candidate;
  }
  return '';
}

/** Lista os perfis do Tizen Studio e marca o ativo (coluna O). */
function listTizenProfiles(tizenCli) {
  const result = spawnSync(`"${tizenCli}" security-profiles list`, { shell: true, encoding: 'utf8' });
  return String(result.stdout || '')
    .split(/\r?\n/)
    .map((line) => line.match(/^\s*(\S+)(\s+O)?\s*$/))
    .filter(Boolean)
    .map((match) => ({ name: match[1], active: Boolean(match[2]) }));
}

/** Usa o perfil ativo do Tizen Studio (TIZEN_PROFILE sobrescreve). */
function findTizenProfile(tizenCli) {
  if (process.env.TIZEN_PROFILE) return process.env.TIZEN_PROFILE;
  return listTizenProfiles(tizenCli).find((profile) => profile.active)?.name ?? 'SEU_PERFIL';
}

/**
 * Perfil Tizen local para o emulador TV 7.0 (TIZEN_EMULATOR_PROFILE sobrescreve).
 * O emulador só aceita o .wgt com autor Tizen + distribuidor público; o perfil
 * Samsung fica preso ao DUID de uma TV real.
 */
function findEmulatorProfile(tizenCli, activeProfile) {
  const name =
    process.env.TIZEN_EMULATOR_PROFILE ||
    listTizenProfiles(tizenCli).find((profile) => /emu/i.test(profile.name))?.name;
  return name && name !== activeProfile ? name : '';
}

/** Remove assinaturas e artefatos de pacotes anteriores da pasta do app. */
function cleanTizenArtifacts(app) {
  for (const name of ['author-signature.xml', 'signature1.xml', '.manifest.tmp']) {
    rmSync(join(app, name), { force: true });
  }
  rmSync(join(app, 'Debug'), { recursive: true, force: true });
}

/**
 * TVs webOS 5/6 e Tizen 5.5/6.0 usam Chromium 69 a 79, que aceita <script
 * type="module"> mas bloqueia módulos em file:// por CORS. O fallback nomodule
 * do Vite também não roda nesses Chromium (eles suportam módulos). Por isso o
 * pacote de TV carrega só o bundle clássico (SystemJS), sem type="module".
 * O SystemJS marca crossOrigin="anonymous" em file://; o Chromium bloqueia,
 * então o polyfill gerado é ajustado para carregar os scripts sem CORS.
 * O Tizen aplica CSP padrão `script-src 'self'` sem `unsafe-inline` quando o
 * config.xml não declara CSP; por isso o System.import inline do Vite vai para
 * um arquivo externo do próprio pacote (tv-boot.js).
 */
function makeTvHtml(html, app) {
  let classic = html
    .replace(/<script type="module"[^>]*>[\s\S]*?<\/script>\s*/g, '')
    .replace(/<script nomodule>[\s\S]*?<\/script>\s*/g, '')
    .replace(/<script nomodule id=/g, '<script id=');
  const assetsDir = join(app, 'assets');
  for (const file of readdirSync(assetsDir)) {
    if (!/^polyfills-legacy-.*\.js$/.test(file)) continue;
    const filePath = join(assetsDir, file);
    const source = readFileSync(filePath, 'utf8');
    const patched = source.replace('r.crossOrigin="anonymous"', '0');
    if (patched !== source) writeFileSync(filePath, patched);
  }
  classic = classic.replace(
    /<script id="vite-legacy-entry" data-src="([^"]+)">([\s\S]*?)<\/script>/,
    (match, src, inline) => {
      if (!inline.trim()) return match;
      writeFileSync(join(assetsDir, 'tv-boot.js'), `${inline.trim()}\n`);
      return `<script id="vite-legacy-entry" data-src="${src}"></script>\n    <script src="./assets/tv-boot.js"></script>`;
    }
  );
  return classic;
}

if (target === 'webos') {
  const app = stage(join(root, 'build/webos/app'));
  cpSync(dist, app, { recursive: true });
  cpSync(join(root, 'apps/webos/appinfo.json'), join(app, 'appinfo.json'));
  cpSync(join(root, 'apps/webos/icons'), join(app, 'icons'), { recursive: true });
  cpSync(join(root, 'apps/webos/webOSTVjs-1.2.13'), join(app, 'webOSTVjs-1.2.13'), { recursive: true });

  // O script webOSTV.js expõe window.webOS (AVPlay e serviços) antes do bundle do app.
  const webosIndex = join(app, 'index.html');
  let webosHtml = makeTvHtml(readFileSync(webosIndex, 'utf8'), app);
  if (!webosHtml.includes('webOSTV.js')) {
    webosHtml = webosHtml.replace(
      '</head>',
      '    <script type="text/javascript" src="./webOSTVjs-1.2.13/webOSTV.js"></script>\n  </head>'
    );
  }
  writeFileSync(webosIndex, webosHtml);

  // ares-package pode estar instalado só no cache do npx (sem estar no PATH).
  let ares = '';
  if (hasCommand('ares-package', '--version')) ares = 'ares-package';
  else if (hasCommand('npx', '--no-install ares-package --version')) ares = 'npx --no-install ares-package';

  if (ares) {
    mkdirSync(join(root, 'dist'), { recursive: true });
    execSync(`${ares} "${app}" -o "${join(root, 'dist')}"`, { cwd: root, stdio: 'inherit', shell: true });
    console.log('Pacote .ipk gerado em dist/. Assine/instale com ares-install e a TV em Developer Mode.');
  } else {
    console.log('webOS CLI não encontrada. Estrutura pronta em build/webos/app.');
    console.log('Instale o webOS TV CLI (npm i -g @webos-tools/cli) e rode: ares-package build/webos/app -o dist');
  }
}

if (target === 'tizen') {
  const app = stage(join(root, 'build/tizen/app'));
  cpSync(dist, app, { recursive: true });
  cpSync(join(root, 'apps/tizen/config.xml'), join(app, 'config.xml'));
  cpSync(join(root, 'apps/tizen/icons'), join(app, 'icons'), { recursive: true });

  // Tizen só expõe webapis.avplay com a biblioteca WebAPI carregada no index.html.
  const tizenIndex = join(app, 'index.html');
  let html = makeTvHtml(readFileSync(tizenIndex, 'utf8'), app);
  if (!html.includes('$WEBAPIS/webapis/webapis.js')) {
    html = html.replace(
      '</head>',
      '    <script type="text/javascript" src="$WEBAPIS/webapis/webapis.js"></script>\n  </head>'
    );
  }
  writeFileSync(tizenIndex, html);

  const tizenCli = findTizenCli();
  if (tizenCli) {
    const profile = findTizenProfile(tizenCli);
    const emulatorProfile = findEmulatorProfile(tizenCli, profile);
    const outDir = join(root, 'dist');
    mkdirSync(outDir, { recursive: true });

    // Primeiro o pacote do emulador (perfil local), depois o da TV (perfil ativo).
    if (emulatorProfile) {
      const emulatorOut = stage(join(root, 'build/tizen/emulator-dist'));
      cleanTizenArtifacts(app);
      console.log(`Gerando .wgt do emulador com o Tizen CLI (perfil de certificado ${emulatorProfile}):`);
      execSync(`"${tizenCli}" package -t wgt -s ${emulatorProfile} -- "${app}" -o "${emulatorOut}"`, {
        cwd: root,
        stdio: 'inherit',
        shell: true
      });
      const emulatorWgt = join(emulatorOut, 'LeveIPTV.wgt');
      if (existsSync(emulatorWgt)) {
        cpSync(emulatorWgt, join(outDir, 'LeveIPTV-emulador.wgt'));
        console.log('Pacote do emulador: dist/LeveIPTV-emulador.wgt');
        console.log('Com o emulador ligado, instale e abra com: npm run tizen:emulator');
      }
    }

    cleanTizenArtifacts(app);
    console.log(`Gerando .wgt com o Tizen CLI (perfil de certificado ${profile}):`);
    console.log(`  tizen package -t wgt -s ${profile} -- "${app}" -o "${outDir}"`);
    execSync(`"${tizenCli}" package -t wgt -s ${profile} -- "${app}" -o "${outDir}"`, {
      cwd: root,
      stdio: 'inherit',
      shell: true
    });
  } else {
    console.log('Tizen CLI não encontrada. Estrutura pronta em build/tizen/app.');
    console.log('Defina TIZEN_CLI com o caminho do tizen.bat ou instale o Tizen Studio.');
    console.log('No Tizen Studio: crie/abra o projeto web, aponte para essas pastas e use Package > Tizen Package.');
  }
}

if (target === 'android') {
  const assets = join(root, 'apps/androidtv/app/src/main/assets/www');
  stage(assets);
  cpSync(dist, assets, { recursive: true });
  console.log('Build web copiado para apps/androidtv/app/src/main/assets/www');
  const androidDir = join(root, 'apps/androidtv');
  const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
  const wrapper = join(androidDir, gradlew);
  const gradle = process.env.LEVEIPTV_GRADLE || (process.platform === 'win32' ? 'gradle.bat' : 'gradle');
  if (existsSync(wrapper)) {
    execSync(`${gradlew} bundleRelease`, { cwd: androidDir, stdio: 'inherit', shell: true });
    console.log('AAB gerado em apps/androidtv/app/build/outputs/bundle/release/');
  } else if (process.env.LEVEIPTV_GRADLE || hasCommand(gradle, '--version')) {
    execSync(`${gradle} bundleRelease`, { cwd: androidDir, stdio: 'inherit', shell: true });
    console.log('AAB gerado em apps/androidtv/app/build/outputs/bundle/release/');
  } else {
    console.log('Gradle wrapper ausente e Gradle fora do PATH. Estrutura web já está em assets/www.');
    console.log('Opções: abra apps/androidtv no Android Studio (Build > Generate Signed Bundle) ou');
    console.log('defina LEVEIPTV_GRADLE apontando para o gradle.bat e rode: npm run package:android');
  }
}

/** Zipa uma pasta em .zip sem dependência externa (PowerShell no Windows, zip no Unix). */
function zipDir(dir, outFile) {
  mkdirSync(dirname(outFile), { recursive: true });
  rmSync(outFile, { force: true });
  if (process.platform === 'win32') {
    // O Compress-Archive grava as entradas com barra invertida ("assets\\x.js"),
    // o que quebra o unzip em Linux/TV. O tar do Windows (bsdtar) grava zip
    // com barras normais.
    const bsdtar = 'C:\\Windows\\System32\\tar.exe';
    if (existsSync(bsdtar)) {
      execSync(`"${bsdtar}" -a -c -f "${outFile}" -C "${dir}" .`, { cwd: root, stdio: 'inherit' });
    } else {
      execSync(
        `powershell.exe -NoProfile -Command "Compress-Archive -Path '${dir}\\*' -DestinationPath '${outFile}' -Force"`,
        { cwd: root, stdio: 'inherit' }
      );
    }
  } else {
    execSync(`cd "${dir}" && zip -qr "${outFile}" .`, { cwd: root, stdio: 'inherit', shell: true });
  }
  console.log(`Pacote gerado em ${outFile.replace(root, '').replace(/^[\\/]/, '')}`);
}

/** Fire TV (Fire OS / Amazon Appstore): mesmo casco Android, mas APK com features da Amazon. */
if (target === 'firetv') {
  const assets = join(root, 'apps/firetv/app/src/main/assets/www');
  stage(assets);
  cpSync(dist, assets, { recursive: true });
  console.log('Build web copiado para apps/firetv/app/src/main/assets/www');
  const firetvDir = join(root, 'apps/firetv');
  const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
  const wrapper = join(firetvDir, gradlew);
  const gradle = process.env.LEVEIPTV_GRADLE || (process.platform === 'win32' ? 'gradle.bat' : 'gradle');
  if (existsSync(wrapper)) {
    execSync(`${gradlew} assembleRelease`, { cwd: firetvDir, stdio: 'inherit', shell: true });
    console.log('APK gerado em apps/firetv/app/build/outputs/apk/release/');
  } else if (process.env.LEVEIPTV_GRADLE || hasCommand(gradle, '--version')) {
    execSync(`${gradle} assembleRelease`, { cwd: firetvDir, stdio: 'inherit', shell: true });
    console.log('APK gerado em apps/firetv/app/build/outputs/apk/release/');
  } else {
    console.log('Gradle wrapper ausente e Gradle fora do PATH. Estrutura web já está em assets/www.');
    console.log('Abra apps/firetv no Android Studio (Build > Build APK) ou rode com LEVEIPTV_GRADLE.');
  }
}

/** TCL (Google TV / Android TV): mesmo casco Android, mas AAB com applicationId br.com.leveiptv.tcl. */
if (target === 'tcl') {
  const assets = join(root, 'apps/tcl/app/src/main/assets/www');
  stage(assets);
  cpSync(dist, assets, { recursive: true });
  console.log('Build web copiado para apps/tcl/app/src/main/assets/www');
  const tclDir = join(root, 'apps/tcl');
  const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
  const wrapper = join(tclDir, gradlew);
  const gradle = process.env.LEVEIPTV_GRADLE || (process.platform === 'win32' ? 'gradle.bat' : 'gradle');
  if (existsSync(wrapper)) {
    execSync(`${gradlew} bundleRelease`, { cwd: tclDir, stdio: 'inherit', shell: true });
    console.log('AAB gerado em apps/tcl/app/build/outputs/bundle/release/');
  } else if (process.env.LEVEIPTV_GRADLE || hasCommand(gradle, '--version')) {
    execSync(`${gradle} bundleRelease`, { cwd: tclDir, stdio: 'inherit', shell: true });
    console.log('AAB gerado em apps/tcl/app/build/outputs/bundle/release/');
  } else {
    console.log('Gradle wrapper ausente e Gradle fora do PATH. Estrutura web já está em assets/www.');
    console.log('Abra apps/tcl no Android Studio (Build > Generate Signed Bundle) ou rode com LEVEIPTV_GRADLE.');
  }
}

/** Hisense VIDAA (HTML5): build web + manifest.json da plataforma em um .zip. */
if (target === 'vidaa') {
  const app = stage(join(root, 'build/vidaa/app'));
  cpSync(dist, app, { recursive: true });
  cpSync(join(root, 'apps/vidaa/manifest.json'), join(app, 'manifest.json'));
  cpSync(join(root, 'apps/vidaa/icons'), join(app, 'icons'), { recursive: true });
  zipDir(app, join(root, 'dist/LeveIPTV-vidaa.zip'));
  console.log('Envie o .zip no processo de parceiro VIDAA (Partner Engagement) ou publique o build em HTTPS.');
}

/** Roku (SceneGraph/BrightScript): canal nativo empacotado em .zip para o Dashboard. */
if (target === 'roku') {
  const app = stage(join(root, 'build/roku/app'));
  cpSync(join(root, 'apps/roku'), app, { recursive: true });
  zipDir(app, join(root, 'dist/LeveIPTV-roku.zip'));
  console.log('Envie o .zip no Roku Developer Dashboard ou instale em modo desenvolvedor.');
}
