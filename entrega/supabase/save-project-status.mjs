/**
 * Grava no Supabase (tabela public.projetos) o estado de conectividade de cada
 * projeto/aplicativo com o painel de gerenciamento.
 *
 * Lê VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY e o login do administrador de
 * apps/web/.env.local (ou do ambiente). A tabela vem de supabase/schema.sql;
 * rode o schema.sql no SQL Editor antes (uma vez).
 *
 * Uso: node scripts/save-project-status.mjs
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function readEnvFile(file) {
  const result = {};
  if (!existsSync(file)) return result;
  for (const rawLine of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    result[match[1]] = value;
  }
  return result;
}

const fileEnv = readEnvFile(join(root, 'apps/web/.env.local'));
const url = String(process.env.VITE_SUPABASE_URL || fileEnv.VITE_SUPABASE_URL || '')
  .trim()
  .replace(/\/+$/, '');
const anonKey = String(process.env.VITE_SUPABASE_ANON_KEY || fileEnv.VITE_SUPABASE_ANON_KEY || '').trim();
const email = String(process.env.LEVEIPTV_ADMIN_EMAIL || fileEnv.LEVEIPTV_ADMIN_EMAIL || '').trim();
const password = String(process.env.LEVEIPTV_ADMIN_PASSWORD || fileEnv.LEVEIPTV_ADMIN_PASSWORD || '');

if (!url || !anonKey || !email || !password) {
  console.error('Faltam VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, LEVEIPTV_ADMIN_EMAIL ou LEVEIPTV_ADMIN_PASSWORD.');
  process.exit(1);
}

/** Estado atual dos projetos (atualize neste quadro quando um teste mudar). */
export const PROJECT_STATUS = [
  {
    chave: 'webos',
    nome: 'LeveIPTV webOS',
    plataforma: 'LG webOS',
    pacote: 'LeveIPTV-webos.ipk',
    conectado_painel: true,
    estado: 'verificado',
    observacao:
      'Ativação pelo painel verificada (código não cadastrado -> bloqueado; cadastrado -> Home). Reprodução validada em Chromium; falta TV física.'
  },
  {
    chave: 'firetv',
    nome: 'LeveIPTV Fire TV',
    plataforma: 'Amazon Fire TV',
    pacote: 'LeveIPTV-firetv.apk',
    conectado_painel: true,
    estado: 'verificado',
    observacao:
      'APK release assinado. Ativação verificada no build empacotado com a ponte Android; reprodução em APK debug no emulador; falta Fire TV física.'
  },
  {
    chave: 'tcl',
    nome: 'LeveIPTV TCL',
    plataforma: 'TCL Android TV / Google TV',
    pacote: 'LeveIPTV-tcl.apk',
    conectado_painel: true,
    estado: 'verificado',
    observacao:
      'Ativação ao vivo no emulador com o APK release (código ATV-C7358F292C80774E): bloqueado antes do cadastro e Home depois. Reprodução em APK debug; falta TV física.'
  },
  {
    chave: 'vidaa',
    nome: 'LeveIPTV VIDAA',
    plataforma: 'Hisense VIDAA',
    pacote: 'LeveIPTV-vidaa.zip',
    conectado_painel: true,
    estado: 'verificado',
    observacao:
      'Ativação pelo painel e reprodução verificadas em Chromium com agente VIDAA; falta TV física.'
  },
  {
    chave: 'roku',
    nome: 'LeveIPTV Roku',
    plataforma: 'Roku OS',
    pacote: 'LeveIPTV-roku.zip',
    conectado_painel: false,
    estado: 'implementado_nao_testado',
    observacao:
      'Ativação pelo painel implementada (código RKU-<ID do Roku>); bsc 0 erros e 17 casos de lógica no brs. Sem aparelho Roku para teste real.'
  },
  {
    chave: 'web',
    nome: 'LeveIPTV Web',
    plataforma: 'Web (build estático)',
    pacote: 'entrega/web',
    conectado_painel: true,
    estado: 'verificado',
    observacao: 'Build com URL e chave pública do painel; base dos apps webOS, VIDAA, Fire TV, TCL e Android TV.'
  },
  {
    chave: 'painel-admin',
    nome: 'Painel de gerenciamento',
    plataforma: 'Web (painel)',
    pacote: 'entrega/painel-admin',
    conectado_painel: true,
    estado: 'verificado',
    observacao: 'Login do administrador e leitura/gravação no Supabase verificados.'
  },
  {
    chave: 'android-tv',
    nome: 'LeveIPTV Android TV',
    plataforma: 'Android TV (caixa)',
    pacote: 'LeveIPTV-android-tv.apk',
    conectado_painel: false,
    estado: 'fora_do_escopo',
    observacao: 'Fora do escopo dos testes pedidos; pacote mantido para referência.'
  },
  {
    chave: 'tizen',
    nome: 'LeveIPTV Tizen',
    plataforma: 'Samsung Tizen',
    pacote: 'LeveIPTV-tizen.wgt',
    conectado_painel: false,
    estado: 'fora_do_escopo',
    observacao: 'Fora do escopo dos testes pedidos; pacote mantido para referência.'
  }
];

async function run() {
  const login = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  const session = await login.json();
  if (!login.ok || !session.access_token) {
    console.error('Falha no login do administrador:', login.status);
    process.exit(1);
  }
  const headers = {
    apikey: anonKey,
    Authorization: `Bearer ${session.access_token}`,
    'Content-Type': 'application/json',
    Accept: 'application/json'
  };

  const check = await fetch(`${url}/rest/v1/projetos?select=chave`, { headers });
  if (!check.ok) {
    const body = await check.text();
    console.error('Tabela public.projetos indisponível (HTTP ' + check.status + ').');
    console.error('Rode o arquivo supabase/schema.sql no SQL Editor do Supabase e execute de novo.');
    console.error(body.slice(0, 200));
    process.exit(1);
  }

  const res = await fetch(`${url}/rest/v1/projetos?on_conflict=chave`, {
    method: 'POST',
    headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify(PROJECT_STATUS)
  });
  const text = await res.text();
  if (!res.ok) {
    console.error('Falha ao gravar projetos:', res.status, text.slice(0, 300));
    process.exit(1);
  }
  const saved = JSON.parse(text);
  console.log(`Gravados ${saved.length} projetos:`);
  for (const item of saved) {
    console.log(
      `  ${item.chave}: conectado=${item.conectado_painel} estado=${item.estado} atualizado=${item.atualizado_em}`
    );
  }

  const read = await fetch(
    `${url}/rest/v1/projetos?select=chave,nome,conectado_painel,estado,atualizado_em&order=chave.asc`,
    { headers }
  );
  console.log('Leitura de conferência (HTTP ' + read.status + '):');
  for (const item of await read.json()) {
    console.log(`  ${item.chave} | ${item.nome} | conectado=${item.conectado_painel} | ${item.estado}`);
  }
}

if (process.argv[1] && process.argv[1].endsWith('save-project-status.mjs')) {
  await run();
}
