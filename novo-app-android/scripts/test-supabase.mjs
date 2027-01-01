import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Teste de fumaça contra um projeto Supabase real.
 *
 * Lê VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY de apps/web/.env.local (ou do
 * ambiente) e usa LEVEIPTV_ADMIN_EMAIL / LEVEIPTV_ADMIN_PASSWORD (ambiente ou
 * apps/web/.env.local; nomes sem VITE_ não entram no bundle do app) para os
 * testes de Auth, RLS e CRUD do painel. Cria dados "Teste ..." e apaga tudo
 * no final. Nunca imprime a chave nem a senha.
 */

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

if (!url || !anonKey) {
  console.error('Faltam VITE_SUPABASE_URL e/ou VITE_SUPABASE_ANON_KEY em apps/web/.env.local (ou no ambiente).');
  process.exit(1);
}

const adminReady = Boolean(email && password);
if (!adminReady) {
  console.error('Aviso: defina LEVEIPTV_ADMIN_EMAIL e LEVEIPTV_ADMIN_PASSWORD para rodar Auth, RLS e CRUD.');
}

let passed = 0;
let failed = 0;

function check(name, condition, detail) {
  if (condition) {
    passed += 1;
    console.log(`  ok    ${name}`);
  } else {
    failed += 1;
    console.log(`  FALHA ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

/**
 * `token` ausente = chave anon; `token: null` = sem Authorization (Auth);
 * `token: '...'` = sessão do administrador.
 */
async function request(path, options = {}) {
  const { method = 'GET', token, body, headers = {} } = options;
  const useAnon = token === undefined;
  const authToken = useAnon ? anonKey : token;
  const response = await fetch(`${url}${path}`, {
    method,
    headers: {
      apikey: anonKey,
      Accept: 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  return { status: response.status, ok: response.ok, data };
}

function rpc(mac) {
  return request('/rest/v1/rpc/ativar_dispositivo', { method: 'POST', body: { p_mac: mac } });
}

const stamp = Date.now().toString(36).toUpperCase();
const randomHex = Math.floor(Math.random() * 0x10000)
  .toString(16)
  .padStart(4, '0')
  .toUpperCase();
const mac = `AA:BB:CC:DD:${randomHex.slice(0, 2)}:${randomHex.slice(2, 4)}`;
const macLowerDashes = mac.replace(/:/g, '-').toLowerCase();
const code = `TV-TESTE-${stamp}`;
const serverUrl = 'http://teste-ativacao.invalid';

let token = null;
let servidorId = null;
let listaId = null;
let clienteMacId = null;
let clienteCodeId = null;
let clienteM3uId = null;
const listaUrl = 'http://teste-ativacao.invalid/get.php?username=u&password=s&type=m3u_plus';
const listaEpgUrl = 'http://teste-ativacao.invalid/xmltv.php?username=u&password=s';
const macM3u = `AA:BB:CC:EE:${randomHex.slice(0, 2)}:${randomHex.slice(2, 4)}`;

try {
  console.log('1. Chave anon e RPC de ativação');
  const unknown = await rpc('NAO-CADASTRADO-TESTE');
  check(
    'RPC responde HTTP 200 para código não cadastrado',
    unknown.status === 200,
    `HTTP ${unknown.status}: ${JSON.stringify(unknown.data)}`
  );
  check(
    'Código não cadastrado devolve lista vazia',
    Array.isArray(unknown.data) && unknown.data.length === 0,
    JSON.stringify(unknown.data)
  );

  for (const table of ['clientes', 'servidores', 'listas']) {
    const read = await request(`/rest/v1/${table}?select=*&limit=1`);
    check(`anon não lê ${table}`, !read.ok, `HTTP ${read.status}: ${JSON.stringify(read.data)}`);
  }
  const writeAnon = await request('/rest/v1/servidores', {
    method: 'POST',
    body: { nome: 'anon', url_base: serverUrl, ativo: true }
  });
  check('anon não grava servidores', !writeAnon.ok, `HTTP ${writeAnon.status}: ${JSON.stringify(writeAnon.data)}`);

  if (adminReady) {
    console.log('2. Login de administrador (Supabase Auth)');
    const bad = await request('/auth/v1/token?grant_type=password', {
      method: 'POST',
      token: null,
      body: { email, password: `${password}-errado` }
    });
    check('senha errada é recusada', !bad.ok, `HTTP ${bad.status}`);

    const good = await request('/auth/v1/token?grant_type=password', {
      method: 'POST',
      token: null,
      body: { email, password }
    });
    token = good.data && good.data.access_token;
    check('login do administrador funciona', Boolean(token), `HTTP ${good.status}`);

    if (token) {
      console.log('3. CRUD do painel (servidores e TVs)');
      const server = await request('/rest/v1/servidores', {
        method: 'POST',
        token,
        headers: { Prefer: 'return=representation' },
        body: { nome: `Servidor teste ${stamp}`, url_base: serverUrl, ativo: true }
      });
      servidorId = Array.isArray(server.data) ? server.data[0]?.id : null;
      check(
        'cadastrar servidor',
        server.status === 201 && Boolean(servidorId),
        `HTTP ${server.status}: ${JSON.stringify(server.data)}`
      );

      const tv = await request('/rest/v1/clientes', {
        method: 'POST',
        token,
        headers: { Prefer: 'return=representation' },
        body: {
          nome: 'TV teste MAC',
          mac_address: macLowerDashes,
          usuario_iptv: 'usuario_teste',
          senha_iptv: 'senha_teste',
          servidor_id: servidorId,
          ativo: true
        }
      });
      const createdTv = Array.isArray(tv.data) ? tv.data[0] : null;
      clienteMacId = createdTv?.id || null;
      check(
        'cadastrar TV (MAC em minúsculas com hífen)',
        tv.status === 201 && Boolean(clienteMacId),
        `HTTP ${tv.status}: ${JSON.stringify(tv.data)}`
      );
      check(
        'MAC salvo normalizado em maiúsculas com dois-pontos',
        createdTv?.mac_address === mac,
        `salvo: ${createdTv?.mac_address}, esperado: ${mac}`
      );

      const codeTv = await request('/rest/v1/clientes', {
        method: 'POST',
        token,
        headers: { Prefer: 'return=representation' },
        body: {
          nome: 'TV teste código',
          mac_address: code.toLowerCase(),
          usuario_iptv: 'usuario_codigo',
          senha_iptv: 'senha_codigo',
          servidor_id: servidorId,
          ativo: true
        }
      });
      const createdCode = Array.isArray(codeTv.data) ? codeTv.data[0] : null;
      clienteCodeId = createdCode?.id || null;
      check(
        'cadastrar TV com código TV-...',
        codeTv.status === 201 && Boolean(clienteCodeId),
        `HTTP ${codeTv.status}: ${JSON.stringify(codeTv.data)}`
      );
      check(
        'código TV-... mantém o hífen no banco',
        createdCode?.mac_address === code,
        `salvo: ${createdCode?.mac_address}, esperado: ${code}`
      );

      const lista = await request('/rest/v1/listas', {
        method: 'POST',
        token,
        headers: { Prefer: 'return=representation' },
        body: { nome: `Lista teste ${stamp}`, url: listaUrl, epg_url: listaEpgUrl, ativo: true }
      });
      listaId = Array.isArray(lista.data) ? lista.data[0]?.id : null;
      check(
        'cadastrar lista M3U',
        lista.status === 201 && Boolean(listaId),
        `HTTP ${lista.status}: ${JSON.stringify(lista.data)}`
      );

      const tvM3u = await request('/rest/v1/clientes', {
        method: 'POST',
        token,
        headers: { Prefer: 'return=representation' },
        body: {
          nome: 'TV teste M3U',
          mac_address: macM3u,
          tipo: 'm3u',
          lista_id: listaId,
          ativo: true
        }
      });
      const createdM3u = Array.isArray(tvM3u.data) ? tvM3u.data[0] : null;
      clienteM3uId = createdM3u?.id || null;
      check(
        'cadastrar TV ligada a uma lista M3U',
        tvM3u.status === 201 && Boolean(clienteM3uId),
        `HTTP ${tvM3u.status}: ${JSON.stringify(tvM3u.data)}`
      );
      check(
        'TV M3U não exige usuário, senha nem servidor',
        createdM3u?.tipo === 'm3u' && createdM3u?.usuario_iptv == null && createdM3u?.servidor_id == null,
        JSON.stringify(createdM3u)
      );

      const dup = await request('/rest/v1/clientes', {
        method: 'POST',
        token,
        body: {
          nome: 'TV duplicada',
          mac_address: mac,
          usuario_iptv: 'u',
          senha_iptv: 's',
          servidor_id: servidorId,
          ativo: true
        }
      });
      check(
        'MAC duplicado é recusado (23505)',
        dup.status === 409 && dup.data?.code === '23505',
        `HTTP ${dup.status}: ${JSON.stringify(dup.data)}`
      );

      const emptyMac = await request('/rest/v1/clientes', {
        method: 'POST',
        token,
        body: {
          nome: 'TV sem código',
          mac_address: '   ',
          usuario_iptv: 'u',
          senha_iptv: 's',
          servidor_id: servidorId,
          ativo: true
        }
      });
      check(
        'código vazio é recusado (23502)',
        !emptyMac.ok && emptyMac.data?.code === '23502',
        `HTTP ${emptyMac.status}: ${JSON.stringify(emptyMac.data)}`
      );

      const deleteInUse = await request(`/rest/v1/servidores?id=eq.${encodeURIComponent(servidorId)}`, {
        method: 'DELETE',
        token,
        headers: { Prefer: 'return=minimal' }
      });
      check(
        'servidor em uso não pode ser excluído (23503)',
        !deleteInUse.ok && deleteInUse.data?.code === '23503',
        `HTTP ${deleteInUse.status}: ${JSON.stringify(deleteInUse.data)}`
      );

      const deleteListaInUse = await request(`/rest/v1/listas?id=eq.${encodeURIComponent(listaId)}`, {
        method: 'DELETE',
        token,
        headers: { Prefer: 'return=minimal' }
      });
      check(
        'lista M3U em uso não pode ser excluída (23503)',
        !deleteListaInUse.ok && deleteListaInUse.data?.code === '23503',
        `HTTP ${deleteListaInUse.status}: ${JSON.stringify(deleteListaInUse.data)}`
      );

      console.log('4. Ativação pela chave anon (RPC)');
      const byMac = await rpc(mac);
      const row = Array.isArray(byMac.data) ? byMac.data[0] : null;
      check(
        'MAC cadastrado devolve credenciais',
        byMac.status === 200 &&
          byMac.data.length === 1 &&
          row?.tipo === 'xtream' &&
          row?.usuario_iptv === 'usuario_teste' &&
          row?.senha_iptv === 'senha_teste' &&
          row?.servidor_url === serverUrl,
        `HTTP ${byMac.status}: ${JSON.stringify(byMac.data)}`
      );
      const byM3u = await rpc(macM3u);
      const rowM3u = Array.isArray(byM3u.data) ? byM3u.data[0] : null;
      check(
        'TV com lista M3U devolve o link e o EPG',
        byM3u.status === 200 &&
          byM3u.data.length === 1 &&
          rowM3u?.tipo === 'm3u' &&
          rowM3u?.lista_m3u === listaUrl &&
          rowM3u?.epg_url === listaEpgUrl &&
          rowM3u?.servidor_url == null,
        `HTTP ${byM3u.status}: ${JSON.stringify(byM3u.data)}`
      );
      const byDashes = await rpc(macLowerDashes);
      check(
        'RPC normaliza MAC em minúsculas com hífen',
        byDashes.status === 200 && Array.isArray(byDashes.data) && byDashes.data.length === 1,
        `HTTP ${byDashes.status}: ${JSON.stringify(byDashes.data)}`
      );
      const byCode = await rpc(code);
      check(
        'código TV-... devolve credenciais',
        byCode.status === 200 &&
          Array.isArray(byCode.data) &&
          byCode.data.length === 1 &&
          byCode.data[0]?.usuario_iptv === 'usuario_codigo',
        `HTTP ${byCode.status}: ${JSON.stringify(byCode.data)}`
      );

      console.log('5. Bloqueio por status');
      const offTv = await request(`/rest/v1/clientes?id=eq.${encodeURIComponent(clienteMacId)}`, {
        method: 'PATCH',
        token,
        headers: { Prefer: 'return=minimal' },
        body: { ativo: false }
      });
      check('desativar TV', offTv.ok, `HTTP ${offTv.status}`);
      const blockedTv = await rpc(mac);
      check(
        'TV inativa não recebe credenciais',
        Array.isArray(blockedTv.data) && blockedTv.data.length === 0,
        JSON.stringify(blockedTv.data)
      );
      await request(`/rest/v1/clientes?id=eq.${encodeURIComponent(clienteMacId)}`, {
        method: 'PATCH',
        token,
        headers: { Prefer: 'return=minimal' },
        body: { ativo: true }
      });

      const offServer = await request(`/rest/v1/servidores?id=eq.${encodeURIComponent(servidorId)}`, {
        method: 'PATCH',
        token,
        headers: { Prefer: 'return=minimal' },
        body: { ativo: false }
      });
      check('desativar servidor', offServer.ok, `HTTP ${offServer.status}`);
      const blockedServer = await rpc(mac);
      check(
        'servidor inativo bloqueia a TV',
        Array.isArray(blockedServer.data) && blockedServer.data.length === 0,
        JSON.stringify(blockedServer.data)
      );
      await request(`/rest/v1/servidores?id=eq.${encodeURIComponent(servidorId)}`, {
        method: 'PATCH',
        token,
        headers: { Prefer: 'return=minimal' },
        body: { ativo: true }
      });

      const recheck = await rpc(mac);
      check(
        'reativar TV e servidor libera de novo',
        Array.isArray(recheck.data) && recheck.data.length === 1,
        JSON.stringify(recheck.data)
      );

      const offLista = await request(`/rest/v1/listas?id=eq.${encodeURIComponent(listaId)}`, {
        method: 'PATCH',
        token,
        headers: { Prefer: 'return=minimal' },
        body: { ativo: false }
      });
      check('desativar lista M3U', offLista.ok, `HTTP ${offLista.status}`);
      const blockedLista = await rpc(macM3u);
      check(
        'lista M3U inativa bloqueia a TV',
        Array.isArray(blockedLista.data) && blockedLista.data.length === 0,
        JSON.stringify(blockedLista.data)
      );
    }
  }
} catch (error) {
  failed += 1;
  console.log(`  FALHA inesperada: ${error?.message || error}`);
} finally {
  if (token) {
    console.log('6. Limpeza');
    const ids = [clienteMacId, clienteCodeId, clienteM3uId].filter(Boolean);
    for (const id of ids) {
      const result = await request(`/rest/v1/clientes?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        token,
        headers: { Prefer: 'return=minimal' }
      });
      if (!result.ok) console.log(`  aviso: não foi possível apagar a TV de teste ${id} (HTTP ${result.status})`);
    }
    if (listaId) {
      const result = await request(`/rest/v1/listas?id=eq.${encodeURIComponent(listaId)}`, {
        method: 'DELETE',
        token,
        headers: { Prefer: 'return=minimal' }
      });
      if (!result.ok) {
        console.log(`  aviso: não foi possível apagar a lista de teste ${listaId} (HTTP ${result.status})`);
      }
    }
    if (servidorId) {
      const result = await request(`/rest/v1/servidores?id=eq.${encodeURIComponent(servidorId)}`, {
        method: 'DELETE',
        token,
        headers: { Prefer: 'return=minimal' }
      });
      if (!result.ok) {
        console.log(`  aviso: não foi possível apagar o servidor de teste ${servidorId} (HTTP ${result.status})`);
      }
    }
  }
}

console.log(`\n${passed} passaram, ${failed} falharam.`);
if (!adminReady)
  console.log('Defina LEVEIPTV_ADMIN_EMAIL e LEVEIPTV_ADMIN_PASSWORD para rodar os testes de Auth/RLS/CRUD.');
process.exit(failed === 0 && adminReady ? 0 : 1);
