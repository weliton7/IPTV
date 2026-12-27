import { writeFileSync } from 'node:fs';

/**
 * Gera o config.js do painel a partir de variáveis do ambiente.
 * Usado no workflow do GitHub Pages para preencher URL e chave anon quando os
 * secrets do Supabase existem. A chave anon é pública; a proteção real está nas
 * regras RLS do banco.
 */
const target = process.argv[2];
const url = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '')
  .trim()
  .replace(/\/+$/, '');
const anonKey = String(process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();

if (!target || !url || !anonKey) {
  console.error('Uso: SUPABASE_URL=... SUPABASE_ANON_KEY=... node scripts/make-admin-config.mjs <arquivo>');
  process.exit(1);
}

writeFileSync(target, `window.LEVEIPTV_ADMIN = ${JSON.stringify({ url, anonKey }, null, 2)};\n`);
console.log(`Configuração do painel gravada em ${target}.`);
