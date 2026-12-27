import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const device = process.argv[2] || process.env.TIZEN_DEVICE || 'emulator-26101';
const appId = 'LeveIPTV00.LeveIPTV';
const wgt = join(root, 'dist/LeveIPTV-emulador.wgt');

/** Acha o Tizen CLI no PATH ou no Tizen Studio padrão (TIZEN_CLI sobrescreve). */
function findTizenCli() {
  if (process.env.TIZEN_CLI && existsSync(process.env.TIZEN_CLI)) return process.env.TIZEN_CLI;
  const candidates = [
    'tizen',
    'C:\\tizen-studio\\tools\\ide\\bin\\tizen.bat',
    join(homedir(), 'tizen-studio', 'tools', 'ide', 'bin', 'tizen.bat'),
    'C:\\Program Files\\Tizen Studio\\tools\\ide\\bin\\tizen.bat'
  ];
  for (const candidate of candidates) {
    if (candidate !== 'tizen' && !existsSync(candidate)) continue;
    const check = spawnSync(`"${candidate}" version`, { shell: true, stdio: 'ignore' });
    if (check.status === 0) return candidate;
  }
  return '';
}

if (!existsSync(wgt)) {
  console.error('Pacote do emulador não encontrado em dist/LeveIPTV-emulador.wgt.');
  console.error('Rode npm run tizen:emulator (gera os pacotes, instala e abre) ou npm run package:tizen.');
  process.exit(1);
}

const tizenCli = findTizenCli();
if (!tizenCli) {
  console.error('Tizen CLI não encontrada. Defina TIZEN_CLI com o caminho do tizen.bat ou instale o Tizen Studio.');
  process.exit(1);
}

function runTizen(args) {
  const result = spawnSync(`"${tizenCli}" ${args}`, { cwd: root, encoding: 'utf8', shell: true });
  process.stdout.write(result.stdout || '');
  process.stderr.write(result.stderr || '');
  return `${result.stdout || ''}${result.stderr || ''}`;
}

console.log(`Instalando dist/LeveIPTV-emulador.wgt em ${device}…`);
const installOut = runTizen(`install -n "${wgt}" -s ${device}`);
if (!/successfully installed/i.test(installOut) || /install failed|Failed to install/i.test(installOut)) {
  console.error(`Falha ao instalar no alvo ${device}. Confira se o emulador está ligado (tizen devices).`);
  process.exit(1);
}

console.log(`Abrindo ${appId} em ${device}…`);
const runOut = runTizen(`run -p ${appId} -s ${device}`);
if (!/successfully launched/i.test(runOut)) {
  console.error('O pacote foi instalado, mas o app não abriu.');
  process.exit(1);
}
