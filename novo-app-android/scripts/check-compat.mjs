// Lê o CSS construído e falha em qualquer sintaxe indisponível no Chromium 53
// (webOS 4.0 / Tizen 5.5) conforme a decisão D1 do documento de correções.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dir = 'apps/web/dist/assets';
if (!existsSync(dir)) {
  console.error('CSS construído não encontrado. Rode "npm run build" antes de check:compat.');
  process.exit(1);
}

const files = readdirSync(dir).filter((file) => file.endsWith('.css'));
if (files.length === 0) {
  console.error('Nenhum arquivo .css em apps/web/dist/assets.');
  process.exit(1);
}

const forbidden = [
  { name: 'gap', pattern: /(^|[;{\s])gap\s*:/ },
  { name: 'inset', pattern: /(^|[;{\s])inset\s*:/ },
  { name: 'aspect-ratio', pattern: /aspect-ratio\s*:/ },
  { name: 'color-mix()', pattern: /color-mix\(/ },
  { name: 'clamp()', pattern: /clamp\(/ },
  { name: ':has()', pattern: /:has\(/ },
  { name: 'dvh', pattern: /\bdvh\b/ },
  { name: 'display: grid', pattern: /display\s*:\s*grid/ },
  { name: 'backdrop-filter', pattern: /backdrop-filter/ },
  { name: 'place-items', pattern: /place-items\s*:/ },
  { name: 'scroll-behavior', pattern: /scroll-behavior\s*:/ }
];

let failures = 0;
for (const file of files) {
  const css = readFileSync(join(dir, file), 'utf8');
  const lines = css.split('\n');
  for (const rule of forbidden) {
    lines.forEach((line, index) => {
      if (rule.pattern.test(line)) {
        failures += 1;
        console.error(`FALHA  ${file}:${index + 1} usa ${rule.name} → ${line.trim().slice(0, 120)}`);
      }
    });
  }
}

console.log(`\n${files.length} arquivo(s) CSS verificado(s).`);
if (failures > 0) {
  console.error(`${failures} ocorrência(s) incompatível(is) com Chrome 53.`);
  process.exit(1);
}
console.log('0 ocorrências para Chrome 53.');
