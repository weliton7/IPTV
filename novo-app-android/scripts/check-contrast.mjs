// Verifica contraste de todos os pares texto × fundo usados no CSS.
// Falha (exit 1) se texto < 4,5:1 ou gráfico < 3:1 (WCAG 2.1 AA).
import { readFileSync } from 'node:fs';

const tokens = readFileSync('apps/web/src/theme/tokens.css', 'utf8');

function tokenBlock(selector) {
  const start = tokens.indexOf(selector);
  if (start < 0) throw new Error(`Bloco ${selector} não encontrado em tokens.css`);
  const open = tokens.indexOf('{', start);
  const close = tokens.indexOf('}', open);
  const body = tokens.slice(open + 1, close);
  const map = new Map();
  for (const match of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    map.set(match[1], match[2].trim());
  }
  return map;
}

const light = tokenBlock(':root {');
const dark = tokenBlock("[data-theme='dark'] {");

function resolve(name, scope) {
  const value = name.startsWith('--') ? (scope.get(name) ?? light.get(name)) : name;
  if (!value) throw new Error(`Token ausente: ${name}`);
  if (!/^#[0-9a-f]{3,8}$/i.test(value)) throw new Error(`Cor não hexadecimal em ${name}: ${value}`);
  return value;
}

function channels(hex) {
  let value = hex.slice(1);
  if (value.length === 3)
    value = value
      .split('')
      .map((char) => char + char)
      .join('');
  if (value.length === 6) value += 'ff';
  return [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16) / 255);
}

function luminance(hex) {
  const [r, g, b] = channels(hex).map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(fg, bg) {
  const a = luminance(fg);
  const b = luminance(bg);
  const [high, low] = a > b ? [a, b] : [b, a];
  return (high + 0.05) / (low + 0.05);
}

// Cada par corresponde a uma regra real do global.css.
const pairs = [
  // Texto — tema claro
  { use: 'texto base', fg: '--text-primary', bg: '--bg-base', kind: 'text' },
  { use: 'texto base em card', fg: '--text-primary', bg: '--bg-elevated', kind: 'text' },
  { use: 'metadados', fg: '--text-secondary', bg: '--bg-base', kind: 'text' },
  { use: 'metadados em card', fg: '--text-secondary', bg: '--bg-elevated', kind: 'text' },
  { use: 'metadados em campo', fg: '--text-secondary', bg: '--bg-soft', kind: 'text' },
  { use: 'botão primário', fg: '--text-inverse', bg: '--brand-primary', kind: 'text' },
  { use: 'badge AO VIVO', fg: '--text-inverse', bg: '--state-live', kind: 'text' },
  { use: 'badge de card', fg: '--text-inverse', bg: '--bg-badge', kind: 'text' },
  { use: 'badge favorito', fg: '--ink-warm', bg: '--accent-warm', kind: 'text' },
  { use: 'item de navegação ativo', fg: '--brand-primary', bg: '--bg-elevated', kind: 'text' },
  { use: 'link / ação', fg: '--brand-primary-dark', bg: '--bg-base', kind: 'text' },
  { use: 'alerta informativo', fg: '--brand-primary-dark', bg: '--bg-info', kind: 'text' },
  { use: 'alerta de erro', fg: '--ink-danger', bg: '--bg-danger', kind: 'text' },
  { use: 'banner offline', fg: '--ink-warning', bg: '--state-warning', kind: 'text' },
  { use: 'texto de aviso', fg: '--state-warning-ink', bg: '--bg-base', kind: 'text' },
  { use: 'aviso do player', fg: '--ink-warning', bg: '--state-warning', kind: 'text' },
  { use: 'legenda do player', fg: '--text-inverse', bg: '--bg-player', kind: 'text' },
  // Gráficos — tema claro
  { use: 'anel de foco', fg: '--brand-focus', bg: '--bg-elevated', kind: 'graphic' },
  { use: 'anel de foco no fundo', fg: '--brand-focus', bg: '--bg-base', kind: 'graphic' },
  { use: 'barra de progresso', fg: '--brand-primary', bg: '--bg-base', kind: 'graphic' },
  // Texto — tema escuro
  { use: 'texto base (escuro)', fg: '--text-primary', bg: '--bg-base', kind: 'text', scope: dark },
  { use: 'metadados (escuro)', fg: '--text-secondary', bg: '--bg-base', kind: 'text', scope: dark },
  { use: 'botão primário (escuro)', fg: '--text-inverse', bg: '--brand-primary', kind: 'text', scope: dark },
  { use: 'badge AO VIVO (escuro)', fg: '--text-inverse', bg: '--state-live-fill', kind: 'text', scope: dark },
  { use: 'aviso (escuro)', fg: '--state-warning-ink', bg: '--bg-elevated', kind: 'text', scope: dark },
  { use: 'sucesso (escuro)', fg: '--state-success', bg: '--bg-elevated', kind: 'text', scope: dark },
  { use: 'erro (escuro)', fg: '--state-live', bg: '--bg-elevated', kind: 'text', scope: dark }
];

let failures = 0;
for (const pair of pairs) {
  const scope = pair.scope ?? light;
  const fg = resolve(pair.fg, scope);
  const bg = resolve(pair.bg, scope);
  const value = ratio(fg, bg);
  const minimum = pair.kind === 'text' ? 4.5 : 3;
  const ok = value >= minimum;
  if (!ok) failures += 1;
  console.log(
    `${ok ? 'OK  ' : 'FALHA'} ${pair.use.padEnd(30)} ${fg} sobre ${bg} = ${value.toFixed(2)}:1 (mínimo ${minimum}:1)`
  );
}

console.log(`\n${pairs.length - failures}/${pairs.length} pares aprovados.`);
if (failures > 0) {
  console.error(`${failures} par(es) abaixo do mínimo.`);
  process.exit(1);
}
