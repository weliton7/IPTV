// Verifica a escala tipográfica: nenhum font-size pode render menos de 18 px
// e font-size não pode usar vw/clamp.
import { readFileSync } from 'node:fs';

const globalCss = readFileSync('apps/web/src/theme/global.css', 'utf8');
const tokensCss = readFileSync('apps/web/src/theme/tokens.css', 'utf8');

const rootMatch = /html[^{]*{[^}]*?font-size:\s*([\d.]+)px/s.exec(globalCss);
const root = rootMatch ? Number(rootMatch[1]) : 16;

const tokens = new Map();
for (const match of tokensCss.matchAll(/(--fs-[\w-]+)\s*:\s*([^;]+);/g)) {
  tokens.set(match[1], match[2].trim());
}

function toPx(value, context = root) {
  const clean = value.trim();
  const tokenMatch = /^var\((--fs-[\w-]+)\)$/.exec(clean);
  if (tokenMatch) {
    const tokenValue = tokens.get(tokenMatch[1]);
    if (!tokenValue) return null;
    return toPx(tokenValue, context);
  }
  const rem = /^([\d.]+)rem$/.exec(clean);
  if (rem) return Number(rem[1]) * root;
  const em = /^([\d.]+)em$/.exec(clean);
  if (em) return Number(em[1]) * context;
  const px = /^([\d.]+)px$/.exec(clean);
  if (px) return Number(px[1]);
  const pct = /^([\d.]+)%$/.exec(clean);
  if (pct) return (Number(pct[1]) / 100) * context;
  return null;
}

const declarations = [...globalCss.matchAll(/font-size:\s*([^;]+);/g)].map((match) => match[1].trim());
let failures = 0;
let unscoped = 0;

for (const value of declarations) {
  if (/vw|vh|clamp\(|calc\(/i.test(value)) {
    console.error(`FALHA  font-size com unidade dinâmica: ${value}`);
    failures += 1;
    continue;
  }
  const px = toPx(value);
  if (px === null) {
    unscoped += 1;
    console.error(`FALHA  font-size não resolvido: ${value}`);
    failures += 1;
    continue;
  }
  if (px < 18) {
    failures += 1;
    console.error(`FALHA  ${value} = ${px.toFixed(2)}px (mínimo 18px)`);
  }
}

console.log(`\n${declarations.length} declarações verificadas, ${declarations.length - failures} aprovadas.`);
if (unscoped > 0) console.log(`${unscoped} declaração(ões) sem resolução numérica.`);
if (failures > 0) {
  console.error(`${failures} declaração(ões) abaixo de 18px ou com unidade proibida.`);
  process.exit(1);
}
console.log('0 declarações abaixo de 18px.');
