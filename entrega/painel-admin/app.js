(function () {
  'use strict';

  var CONFIG_KEY = 'leveiptv.admin.config';
  var SESSION_KEY = 'leveiptv.admin.session';

  var state = {
    config: null,
    session: null,
    clientes: [],
    servidores: [],
    listas: [],
    projetos: [],
    projetosIndisponiveis: false,
    tab: 'clientes',
    dialogSubmit: null
  };

  function $(id) {
    return document.getElementById(id);
  }

  function show(el) {
    el.hidden = false;
  }

  function hide(el) {
    el.hidden = true;
  }

  function normalizeMac(value) {
    var clean = String(value == null ? '' : value).trim().replace(/\s+/g, '').toUpperCase();
    // Só converte hífen em dois-pontos quando o valor é um MAC; TV-... e ATV-... mantêm o hífen.
    if (/^[0-9A-F]{2}([:-][0-9A-F]{2}){5}$/.test(clean)) return clean.replace(/-/g, ':');
    return clean;
  }

  function normalizeServer(value) {
    var raw = String(value == null ? '' : value).trim().replace(/\/+$/, '');
    if (!raw) return '';
    if (!/^https?:\/\//i.test(raw)) raw = 'http://' + raw;
    return raw;
  }

  function isHttpUrl(value) {
    try {
      var url = new URL(value);
      return url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
      return false;
    }
  }

  /* ---------- Configuração e sessão ---------- */

  function presetConfig() {
    var preset = window.LEVEIPTV_ADMIN || {};
    return {
      url: String(preset.url || '').trim().replace(/\/+$/, ''),
      anonKey: String(preset.anonKey || '').trim()
    };
  }

  function loadConfig() {
    var preset = presetConfig();
    try {
      var saved = JSON.parse(window.localStorage.getItem(CONFIG_KEY) || 'null');
      if (saved && isHttpUrl(saved.url) && saved.anonKey) {
        return { url: String(saved.url).replace(/\/+$/, ''), anonKey: String(saved.anonKey) };
      }
    } catch {
      /* configuração local inválida: usa o preset */
    }
    return preset;
  }

  function saveConfig() {
    try {
      window.localStorage.setItem(CONFIG_KEY, JSON.stringify(state.config));
    } catch {
      /* sem armazenamento local: a configuração vale só nesta aba */
    }
  }

  function loadSession() {
    try {
      var saved = JSON.parse(window.sessionStorage.getItem(SESSION_KEY) || 'null');
      if (saved && saved.access_token) return saved;
    } catch {
      /* ignore */
    }
    return null;
  }

  function saveSession() {
    try {
      if (state.session) window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(state.session));
      else window.sessionStorage.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
  }

  /* ---------- Supabase (Auth + REST) ---------- */

  function authHeaders(extra) {
    var headers = {
      apikey: state.config.anonKey,
      'Content-Type': 'application/json'
    };
    Object.keys(extra || {}).forEach(function (key) {
      headers[key] = extra[key];
    });
    return headers;
  }

  async function signIn(email, password) {
    var response = await fetch(state.config.url + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ email: email, password: password })
    });
    var data = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }
    if (!response.ok || !data.access_token) {
      throw new Error(data.error_description || data.msg || data.error || 'E-mail ou senha incorretos.');
    }
    return {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      email: (data.user && data.user.email) || email
    };
  }

  async function refreshSession() {
    if (!state.session || !state.session.refresh_token) {
      var expired = new Error('Sessão expirada. Entre novamente.');
      expired.status = 401;
      throw expired;
    }
    var response = await fetch(state.config.url + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ refresh_token: state.session.refresh_token })
    });
    var data = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }
    if (!response.ok || !data.access_token) {
      var error = new Error('Sessão expirada. Entre novamente.');
      error.status = 401;
      throw error;
    }
    state.session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token || state.session.refresh_token,
      email: (data.user && data.user.email) || state.session.email
    };
    saveSession();
  }

  function restHeaders(token, extra) {
    var headers = {
      apikey: state.config.anonKey,
      Authorization: 'Bearer ' + token,
      // Sem Content-Type o PostgREST recebe text/plain e recusa gravações (400).
      'Content-Type': 'application/json',
      Accept: 'application/json'
    };
    Object.keys(extra || {}).forEach(function (key) {
      headers[key] = extra[key];
    });
    return headers;
  }

  function rawApi(path, options, token) {
    var init = {
      method: options.method || 'GET',
      headers: restHeaders(token, options.headers)
    };
    if (options.body !== undefined) init.body = JSON.stringify(options.body);
    return fetch(state.config.url + path, init);
  }

  async function api(path, options) {
    options = options || {};
    if (!state.session || !state.session.access_token) {
      var expired = new Error('Sessão expirada. Entre novamente.');
      expired.status = 401;
      throw expired;
    }
    var response = await rawApi(path, options, state.session.access_token);
    if (response.status === 401) {
      await refreshSession();
      response = await rawApi(path, options, state.session.access_token);
    }
    var text = await response.text();
    var data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }
    if (!response.ok) {
      var message =
        (data && (data.message || data.error_description || data.error || data.hint)) ||
        'O Supabase respondeu ' + response.status + '.';
      if (data && data.code === '23505') message = 'Já existe uma TV cadastrada com este MAC/código.';
      if (data && data.code === '23503') message = 'Este item está em uso por uma TV e não pode ser excluído.';
      if (data && data.code === '23502') message = 'Preencha todos os campos obrigatórios.';
      if (response.status === 401) message = 'Sessão expirada. Entre novamente.';
      var error = new Error(message);
      error.status = response.status;
      throw error;
    }
    return data;
  }

  /* ---------- Dados ---------- */

  async function loadAll() {
    // A tabela de projetos é opcional: se ainda não existir, o resto do painel continua funcionando.
    var projetosReq = api('/rest/v1/projetos?select=*&order=nome.asc').catch(function () {
      return null;
    });
    var results = await Promise.all([
      api('/rest/v1/clientes?select=*,servidores(nome,url_base),listas(nome,url,ativo)&order=criado_em.desc'),
      api('/rest/v1/servidores?select=*&order=nome.asc'),
      api('/rest/v1/listas?select=*&order=nome.asc'),
      projetosReq
    ]);
    state.clientes = Array.isArray(results[0]) ? results[0] : [];
    state.servidores = Array.isArray(results[1]) ? results[1] : [];
    state.listas = Array.isArray(results[2]) ? results[2] : [];
    state.projetosIndisponiveis = !Array.isArray(results[3]);
    state.projetos = state.projetosIndisponiveis ? [] : results[3];
    renderClientes();
    renderServidores();
    renderListas();
    renderProjetos();
  }

  /* ---------- Mensagens ---------- */

  var statusTimer = 0;

  function showStatus(message, tone) {
    var el = $('status');
    el.textContent = message;
    el.className = 'alert ' + (tone === 'error' ? 'alert--error' : 'alert--ok');
    el.hidden = false;
    window.clearTimeout(statusTimer);
    statusTimer = window.setTimeout(
      function () {
        el.hidden = true;
      },
      tone === 'error' ? 8000 : 3500
    );
  }

  function showLoginError(message) {
    var el = $('login-error');
    el.textContent = message;
    el.hidden = false;
  }

  function handleError(error) {
    if (error && error.status === 401) {
      state.session = null;
      saveSession();
      showLogin();
      showLoginError(error.message || 'Sessão expirada. Entre novamente.');
      return;
    }
    showStatus((error && error.message) || 'Algo deu errado.', 'error');
  }

  async function runAction(action) {
    try {
      await action();
    } catch (error) {
      handleError(error);
    }
  }

  /* ---------- Renderização ---------- */

  function td(text, className) {
    var el = document.createElement('td');
    el.textContent = text == null || text === '' ? '—' : String(text);
    if (className) el.className = className;
    return el;
  }

  function activeBadge(active) {
    var span = document.createElement('span');
    span.className = 'badge ' + (active ? 'badge--on' : 'badge--off');
    span.textContent = active ? 'Ativo' : 'Inativo';
    return span;
  }

  function button(label, className, onClick) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    return btn;
  }

  function serverOf(cliente) {
    var srv = cliente.servidores;
    if (Array.isArray(srv)) return srv[0] || null;
    return srv || null;
  }

  function listaOf(cliente) {
    var lista = cliente.listas;
    if (Array.isArray(lista)) return lista[0] || null;
    return lista || null;
  }

  function isM3u(cliente) {
    return cliente.tipo === 'm3u';
  }

  function renderClientes() {
    var body = $('clientes-body');
    body.textContent = '';
    var term = String($('busca').value || '').trim().toLowerCase();
    var list = state.clientes.filter(function (cliente) {
      if (!term) return true;
      var lista = listaOf(cliente);
      return [cliente.nome, cliente.mac_address, cliente.usuario_iptv, lista ? lista.nome : ''].some(function (value) {
        return String(value || '').toLowerCase().indexOf(term) !== -1;
      });
    });
    var empty = $('clientes-empty');
    empty.hidden = list.length > 0;
    empty.textContent =
      state.clientes.length === 0 ? 'Nenhuma TV cadastrada. Clique em "Nova TV".' : 'Nenhuma TV encontrada para esta busca.';

    list.forEach(function (cliente) {
      var tr = document.createElement('tr');
      tr.appendChild(td(cliente.nome || 'Sem nome'));
      tr.appendChild(td(cliente.mac_address, 'mono'));
      var m3u = isM3u(cliente);
      tr.appendChild(td(m3u ? 'Lista M3U' : 'Xtream · ' + (cliente.usuario_iptv || '—')));
      if (m3u) {
        var lista = listaOf(cliente);
        tr.appendChild(td(lista ? lista.nome + ' · ' + lista.url : 'Sem lista'));
      } else {
        var srv = serverOf(cliente);
        tr.appendChild(td(srv ? srv.nome + ' · ' + srv.url_base : 'Sem servidor'));
      }
      var statusCell = document.createElement('td');
      statusCell.appendChild(activeBadge(cliente.ativo));
      tr.appendChild(statusCell);

      var actions = document.createElement('td');
      actions.className = 'actions';
      actions.appendChild(
        button('Editar', 'btn btn--small', function () {
          openClienteDialog(cliente);
        })
      );
      actions.appendChild(
        button(cliente.ativo ? 'Desativar' : 'Ativar', 'btn btn--small', function () {
          void runAction(async function () {
            await api('/rest/v1/clientes?id=eq.' + encodeURIComponent(cliente.id), {
              method: 'PATCH',
              headers: { Prefer: 'return=minimal' },
              body: { ativo: !cliente.ativo }
            });
            await loadAll();
            showStatus('TV ' + (cliente.ativo ? 'desativada' : 'ativada') + '.', 'ok');
          });
        })
      );
      actions.appendChild(
        button('Excluir', 'btn btn--small btn--danger', function () {
          if (!window.confirm('Excluir a TV "' + (cliente.nome || cliente.mac_address) + '"? O aparelho perde o acesso.')) {
            return;
          }
          void runAction(async function () {
            await api('/rest/v1/clientes?id=eq.' + encodeURIComponent(cliente.id), {
              method: 'DELETE',
              headers: { Prefer: 'return=minimal' }
            });
            await loadAll();
            showStatus('TV excluída.', 'ok');
          });
        })
      );
      tr.appendChild(actions);
      body.appendChild(tr);
    });
  }

  function renderServidores() {
    var body = $('servidores-body');
    body.textContent = '';
    var empty = $('servidores-empty');
    empty.hidden = state.servidores.length > 0;
    state.servidores.forEach(function (servidor) {
      var tr = document.createElement('tr');
      tr.appendChild(td(servidor.nome));
      tr.appendChild(td(servidor.url_base, 'mono'));
      var statusCell = document.createElement('td');
      statusCell.appendChild(activeBadge(servidor.ativo));
      tr.appendChild(statusCell);

      var actions = document.createElement('td');
      actions.className = 'actions';
      actions.appendChild(
        button('Editar', 'btn btn--small', function () {
          openServidorDialog(servidor);
        })
      );
      actions.appendChild(
        button(servidor.ativo ? 'Desativar' : 'Ativar', 'btn btn--small', function () {
          void runAction(async function () {
            await api('/rest/v1/servidores?id=eq.' + encodeURIComponent(servidor.id), {
              method: 'PATCH',
              headers: { Prefer: 'return=minimal' },
              body: { ativo: !servidor.ativo }
            });
            await loadAll();
            showStatus('Servidor ' + (servidor.ativo ? 'desativado' : 'ativado') + '.', 'ok');
          });
        })
      );
      actions.appendChild(
        button('Excluir', 'btn btn--small btn--danger', function () {
          if (!window.confirm('Excluir o servidor "' + servidor.nome + '"? Só é possível se nenhuma TV estiver ligada a ele.')) {
            return;
          }
          void runAction(async function () {
            await api('/rest/v1/servidores?id=eq.' + encodeURIComponent(servidor.id), {
              method: 'DELETE',
              headers: { Prefer: 'return=minimal' }
            });
            await loadAll();
            showStatus('Servidor excluído.', 'ok');
          });
        })
      );
      tr.appendChild(actions);
      body.appendChild(tr);
    });
  }

  function renderListas() {
    var body = $('listas-body');
    body.textContent = '';
    var empty = $('listas-empty');
    empty.hidden = state.listas.length > 0;
    state.listas.forEach(function (lista) {
      var tr = document.createElement('tr');
      tr.appendChild(td(lista.nome));
      tr.appendChild(td(lista.url, 'mono'));
      var statusCell = document.createElement('td');
      statusCell.appendChild(activeBadge(lista.ativo));
      tr.appendChild(statusCell);

      var actions = document.createElement('td');
      actions.className = 'actions';
      actions.appendChild(
        button('Editar', 'btn btn--small', function () {
          openListaDialog(lista);
        })
      );
      actions.appendChild(
        button(lista.ativo ? 'Desativar' : 'Ativar', 'btn btn--small', function () {
          void runAction(async function () {
            await api('/rest/v1/listas?id=eq.' + encodeURIComponent(lista.id), {
              method: 'PATCH',
              headers: { Prefer: 'return=minimal' },
              body: { ativo: !lista.ativo }
            });
            await loadAll();
            showStatus('Lista ' + (lista.ativo ? 'desativada' : 'ativada') + '.', 'ok');
          });
        })
      );
      actions.appendChild(
        button('Excluir', 'btn btn--small btn--danger', function () {
          if (!window.confirm('Excluir a lista "' + lista.nome + '"? Só é possível se nenhuma TV estiver ligada a ela.')) {
            return;
          }
          void runAction(async function () {
            await api('/rest/v1/listas?id=eq.' + encodeURIComponent(lista.id), {
              method: 'DELETE',
              headers: { Prefer: 'return=minimal' }
            });
            await loadAll();
            showStatus('Lista excluída.', 'ok');
          });
        })
      );
      tr.appendChild(actions);
      body.appendChild(tr);
    });
  }

  function estadoLabel(value) {
    var labels = {
      verificado: 'Verificado',
      implementado_nao_testado: 'Implementado (sem teste em aparelho)',
      fora_do_escopo: 'Fora do escopo',
      pendente: 'Pendente'
    };
    return labels[value] || String(value || '—');
  }

  function dateLabel(value) {
    if (!value) return '—';
    var date = new Date(value);
    if (isNaN(date.getTime())) return String(value);
    return date.toLocaleString('pt-BR');
  }

  function connectedBadge(connected) {
    var span = document.createElement('span');
    span.className = 'badge ' + (connected ? 'badge--on' : 'badge--off');
    span.textContent = connected ? 'Conectado' : 'Não conectado';
    return span;
  }

  function renderProjetos() {
    var body = $('projetos-body');
    body.textContent = '';
    var empty = $('projetos-empty');
    empty.hidden = state.projetos.length > 0;
    empty.textContent = state.projetosIndisponiveis
      ? 'Tabela de projetos não encontrada no banco. Rode o supabase/schema.sql no SQL Editor.'
      : 'Nenhum projeto salvo. Rode scripts/save-project-status.mjs para gravar.';
    state.projetos.forEach(function (projeto) {
      var tr = document.createElement('tr');
      tr.appendChild(td(projeto.nome || projeto.chave));
      tr.appendChild(td(projeto.plataforma));
      tr.appendChild(td(projeto.pacote, 'mono'));
      var connCell = document.createElement('td');
      connCell.appendChild(connectedBadge(projeto.conectado_painel === true));
      tr.appendChild(connCell);
      tr.appendChild(td(estadoLabel(projeto.estado)));
      tr.appendChild(td(dateLabel(projeto.atualizado_em)));
      tr.appendChild(td(projeto.observacao));
      body.appendChild(tr);
    });
  }

  /* ---------- Diálogos ---------- */

  function field(labelText, control, hint) {
    var label = document.createElement('label');
    var caption = document.createElement('span');
    caption.className = 'field-caption';
    caption.textContent = labelText;
    label.appendChild(caption);
    label.appendChild(control);
    if (hint) {
      var small = document.createElement('small');
      small.className = 'muted';
      small.textContent = hint;
      label.appendChild(small);
    }
    return label;
  }

  function textInput(name, value, placeholder) {
    var input = document.createElement('input');
    input.type = 'text';
    input.name = name;
    input.value = value == null ? '' : String(value);
    if (placeholder) input.placeholder = placeholder;
    input.autocomplete = 'off';
    input.spellcheck = false;
    return input;
  }

  function checkbox(name, labelText, checked) {
    var label = document.createElement('label');
    label.className = 'check';
    var input = document.createElement('input');
    input.type = 'checkbox';
    input.name = name;
    input.checked = checked !== false;
    label.appendChild(input);
    label.appendChild(document.createTextNode(' ' + labelText));
    return label;
  }

  function openDialog(title, bodyNodes, submitLabel, onSubmit) {
    var body = $('dialog-body');
    body.textContent = '';
    bodyNodes.forEach(function (node) {
      body.appendChild(node);
    });
    $('dialog-title').textContent = title;
    $('dialog-save').textContent = submitLabel;
    $('dialog-error').hidden = true;
    state.dialogSubmit = onSubmit;
    var dialog = $('dialog');
    dialog.classList.add('is-open');
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    var first = body.querySelector('input, select');
    if (first) first.focus();
  }

  function closeDialog() {
    state.dialogSubmit = null;
    var dialog = $('dialog');
    dialog.classList.remove('is-open');
    if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    else dialog.removeAttribute('open');
  }

  function formValue(name) {
    var el = $('dialog-form').elements[name];
    if (!el) return '';
    if (el.type === 'checkbox') return el.checked;
    return el.value;
  }

  function openClienteDialog(cliente) {
    var editing = Boolean(cliente);
    cliente = cliente || { nome: '', mac_address: '', tipo: 'xtream', usuario_iptv: '', senha_iptv: '', servidor_id: '', lista_id: '', ativo: true };
    var nodes = [];
    nodes.push(field('Nome (identificação)', textInput('nome', cliente.nome, 'Ex.: TV da sala')));
    nodes.push(
      field(
        'MAC / código do aparelho',
        textInput('mac', cliente.mac_address, 'AA:BB:CC:DD:EE:FF'),
        'Use o código exibido na tela de ativação da TV.'
      )
    );

    // Tipo de conexão: conta Xtream (servidor + usuário + senha) ou lista M3U.
    var tipoSelect = document.createElement('select');
    tipoSelect.name = 'tipo';
    [
      ['xtream', 'Conta Xtream (servidor, usuário e senha)'],
      ['m3u', 'Lista M3U (link da lista)']
    ].forEach(function (item) {
      var option = document.createElement('option');
      option.value = item[0];
      option.textContent = item[1];
      if (item[0] === (cliente.tipo || 'xtream')) option.selected = true;
      tipoSelect.appendChild(option);
    });
    nodes.push(field('Tipo de conexão', tipoSelect));

    var xtreamBox = document.createElement('div');
    var m3uBox = document.createElement('div');

    var select = document.createElement('select');
    select.name = 'servidor_id';
    var emptyOption = document.createElement('option');
    emptyOption.value = '';
    emptyOption.textContent = 'Selecione…';
    select.appendChild(emptyOption);
    state.servidores.forEach(function (servidor) {
      var option = document.createElement('option');
      option.value = servidor.id;
      option.textContent = servidor.nome + ' · ' + servidor.url_base + (servidor.ativo ? '' : ' (inativo)');
      if (servidor.id === cliente.servidor_id) option.selected = true;
      select.appendChild(option);
    });
    xtreamBox.appendChild(
      field(
        'Servidor do provedor',
        select,
        state.servidores.length === 0 ? 'Cadastre um servidor na aba Servidores primeiro.' : ''
      )
    );
    xtreamBox.appendChild(field('Usuário IPTV', textInput('usuario', cliente.usuario_iptv, 'Usuário criado no painel do provedor')));
    xtreamBox.appendChild(field('Senha IPTV', textInput('senha', cliente.senha_iptv, 'Senha criada no painel do provedor')));

    var listaSelect = document.createElement('select');
    listaSelect.name = 'lista_id';
    var emptyLista = document.createElement('option');
    emptyLista.value = '';
    emptyLista.textContent = 'Selecione…';
    listaSelect.appendChild(emptyLista);
    state.listas.forEach(function (lista) {
      var option = document.createElement('option');
      option.value = lista.id;
      option.textContent = lista.nome + (lista.ativo ? '' : ' (inativa)');
      if (lista.id === cliente.lista_id) option.selected = true;
      listaSelect.appendChild(option);
    });
    m3uBox.appendChild(
      field(
        'Lista M3U',
        listaSelect,
        state.listas.length === 0
          ? 'Cadastre a lista na aba Listas M3U primeiro.'
          : 'A TV abre o app com o link desta lista.'
      )
    );

    function syncTipo() {
      var m3u = tipoSelect.value === 'm3u';
      xtreamBox.hidden = m3u;
      m3uBox.hidden = !m3u;
    }
    tipoSelect.addEventListener('change', syncTipo);
    syncTipo();

    nodes.push(xtreamBox);
    nodes.push(m3uBox);
    nodes.push(checkbox('ativo', 'TV liberada para abrir o app', cliente.ativo));

    openDialog(editing ? 'Editar TV' : 'Nova TV', nodes, 'Salvar', async function () {
      var mac = normalizeMac(formValue('mac'));
      var tipo = String(formValue('tipo')) === 'm3u' ? 'm3u' : 'xtream';
      if (!mac) throw new Error('Informe o MAC ou o código do aparelho.');
      if (!/^[A-Z0-9:.-]{4,64}$/.test(mac)) throw new Error('Código inválido. Copie o código exibido na TV.');
      var payload = {
        nome: String(formValue('nome')).trim(),
        mac_address: mac,
        tipo: tipo,
        ativo: Boolean(formValue('ativo'))
      };
      if (tipo === 'm3u') {
        var listaId = String(formValue('lista_id'));
        if (!listaId) throw new Error('Escolha a lista M3U.');
        payload.lista_id = listaId;
        payload.servidor_id = null;
        payload.usuario_iptv = null;
        payload.senha_iptv = null;
      } else {
        var usuario = String(formValue('usuario')).trim();
        var senha = String(formValue('senha'));
        var servidorId = String(formValue('servidor_id'));
        if (!servidorId) throw new Error('Escolha o servidor do provedor.');
        if (!usuario) throw new Error('Informe o usuário IPTV.');
        if (!senha) throw new Error('Informe a senha IPTV.');
        payload.servidor_id = servidorId;
        payload.usuario_iptv = usuario;
        payload.senha_iptv = senha;
        payload.lista_id = null;
      }
      if (editing) {
        await api('/rest/v1/clientes?id=eq.' + encodeURIComponent(cliente.id), {
          method: 'PATCH',
          headers: { Prefer: 'return=minimal' },
          body: payload
        });
      } else {
        await api('/rest/v1/clientes', {
          method: 'POST',
          headers: { Prefer: 'return=minimal' },
          body: payload
        });
      }
      await loadAll();
      showStatus(editing ? 'TV atualizada.' : 'TV cadastrada.', 'ok');
    });
  }

  function openListaDialog(lista) {
    var editing = Boolean(lista);
    lista = lista || { nome: '', url: '', epg_url: '', ativo: true };
    var nodes = [];
    nodes.push(field('Nome', textInput('nome', lista.nome, 'Ex.: Lista principal')));
    nodes.push(
      field(
        'Link da lista M3U',
        textInput('url', lista.url, 'http://provedor.top/get.php?username=...&password=...&type=m3u_plus'),
        'URL completa da lista fornecida pelo provedor. Use http:// ou https://.'
      )
    );
    nodes.push(
      field(
        'Link do EPG (opcional)',
        textInput('epg_url', lista.epg_url, 'http://provedor.top/xmltv.php?username=...&password=...'),
        'Guia de programação XMLTV. Deixe em branco se não usar.'
      )
    );
    nodes.push(checkbox('ativo', 'Lista disponível para TV', lista.ativo));

    openDialog(editing ? 'Editar lista M3U' : 'Nova lista M3U', nodes, 'Salvar', async function () {
      var nome = String(formValue('nome')).trim();
      var url = String(formValue('url')).trim();
      var epg = String(formValue('epg_url')).trim();
      if (!nome) throw new Error('Informe o nome da lista.');
      if (!isHttpUrl(url)) throw new Error('Informe o link da lista M3U, ex.: http://provedor.top/get.php?...');
      if (epg && !isHttpUrl(epg)) throw new Error('O link do EPG deve começar com http:// ou https://.');
      var payload = { nome: nome, url: url, epg_url: epg || null, ativo: Boolean(formValue('ativo')) };
      if (editing) {
        await api('/rest/v1/listas?id=eq.' + encodeURIComponent(lista.id), {
          method: 'PATCH',
          headers: { Prefer: 'return=minimal' },
          body: payload
        });
      } else {
        await api('/rest/v1/listas', {
          method: 'POST',
          headers: { Prefer: 'return=minimal' },
          body: payload
        });
      }
      await loadAll();
      showStatus(editing ? 'Lista atualizada.' : 'Lista cadastrada.', 'ok');
    });
  }

  function openServidorDialog(servidor) {
    var editing = Boolean(servidor);
    servidor = servidor || { nome: '', url_base: '', ativo: true };
    var nodes = [];
    nodes.push(field('Nome', textInput('nome', servidor.nome, 'Ex.: DNS 1')));
    nodes.push(
      field(
        'URL base',
        textInput('url', servidor.url_base, 'http://provedor.top'),
        'Sem barra no final. Use http:// ou https://.'
      )
    );
    nodes.push(checkbox('ativo', 'Servidor disponível para novas TVs', servidor.ativo));

    openDialog(editing ? 'Editar servidor' : 'Novo servidor', nodes, 'Salvar', async function () {
      var nome = String(formValue('nome')).trim();
      var url = normalizeServer(formValue('url'));
      if (!nome) throw new Error('Informe o nome do servidor.');
      if (!isHttpUrl(url)) throw new Error('Informe uma URL válida, ex.: http://provedor.top');
      var payload = { nome: nome, url_base: url, ativo: Boolean(formValue('ativo')) };
      if (editing) {
        await api('/rest/v1/servidores?id=eq.' + encodeURIComponent(servidor.id), {
          method: 'PATCH',
          headers: { Prefer: 'return=minimal' },
          body: payload
        });
      } else {
        await api('/rest/v1/servidores', {
          method: 'POST',
          headers: { Prefer: 'return=minimal' },
          body: payload
        });
      }
      await loadAll();
      showStatus(editing ? 'Servidor atualizado.' : 'Servidor cadastrado.', 'ok');
    });
  }

  /* ---------- Telas ---------- */

  function showLogin() {
    hide($('app-view'));
    hide($('session-box'));
    hide($('login-error'));
    show($('login-view'));
    var config = state.config || { url: '', anonKey: '' };
    if (!$('login-url').value) $('login-url').value = config.url || '';
    if (!$('login-key').value) $('login-key').value = config.anonKey || '';
    if (state.session && state.session.email && !$('login-email').value) $('login-email').value = state.session.email;
  }

  async function showApp() {
    hide($('login-view'));
    show($('app-view'));
    show($('session-box'));
    $('session-email').textContent = (state.session && state.session.email) || '';
    switchTab(state.tab || 'clientes');
    try {
      await loadAll();
    } catch (error) {
      handleError(error);
    }
  }

  function switchTab(name) {
    state.tab = name;
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (tab) {
      var active = tab.getAttribute('data-tab') === name;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    $('tab-clientes').hidden = name !== 'clientes';
    $('tab-servidores').hidden = name !== 'servidores';
    $('tab-listas').hidden = name !== 'listas';
    $('tab-projetos').hidden = name !== 'projetos';
  }

  function bindEvents() {
    $('login-form').addEventListener('submit', function (event) {
      event.preventDefault();
      hide($('login-error'));
      var url = String($('login-url').value || '').trim().replace(/\/+$/, '');
      var anonKey = String($('login-key').value || '').trim();
      var email = String($('login-email').value || '').trim();
      var password = $('login-password').value;
      if (!isHttpUrl(url)) return showLoginError('Informe a URL do projeto Supabase (ex.: https://seu-projeto.supabase.co).');
      if (!anonKey) return showLoginError('Informe a chave anon (public) do projeto.');
      if (!email || !password) return showLoginError('Informe o e-mail e a senha do administrador.');
      state.config = { url: url, anonKey: anonKey };
      var submit = $('login-form').querySelector('button[type="submit"]');
      submit.disabled = true;
      signIn(email, password)
        .then(function (session) {
          state.session = session;
          saveConfig();
          saveSession();
          $('login-password').value = '';
          return showApp();
        })
        .catch(function (error) {
          showLoginError((error && error.message) || 'Não foi possível entrar.');
        })
        .then(function () {
          submit.disabled = false;
        });
    });

    $('logout').addEventListener('click', function () {
      state.session = null;
      saveSession();
      state.clientes = [];
      state.servidores = [];
      state.listas = [];
      state.projetos = [];
      showLogin();
    });

    $('busca').addEventListener('input', renderClientes);

    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (tab) {
      tab.addEventListener('click', function () {
        var name = tab.getAttribute('data-tab');
        switchTab(name);
        if (name === 'projetos') {
          void runAction(async function () {
            await loadAll();
          });
        }
      });
    });

    $('nova-tv').addEventListener('click', function () {
      openClienteDialog(null);
    });
    $('novo-servidor').addEventListener('click', function () {
      openServidorDialog(null);
    });
    $('nova-lista').addEventListener('click', function () {
      openListaDialog(null);
    });
    $('atualizar-projetos').addEventListener('click', function () {
      void runAction(async function () {
        await loadAll();
        showStatus('Projetos atualizados.', 'ok');
      });
    });

    $('dialog-cancel').addEventListener('click', closeDialog);
    $('dialog-form').addEventListener('submit', function (event) {
      event.preventDefault();
      if (!state.dialogSubmit) return;
      var errorEl = $('dialog-error');
      errorEl.hidden = true;
      var save = $('dialog-save');
      save.disabled = true;
      Promise.resolve()
        .then(function () {
          return state.dialogSubmit();
        })
        .then(function () {
          closeDialog();
        })
        .catch(function (error) {
          if (error && error.status === 401) {
            closeDialog();
            handleError(error);
            return;
          }
          errorEl.textContent = (error && error.message) || 'Não foi possível salvar.';
          errorEl.hidden = false;
        })
        .then(function () {
          save.disabled = false;
        });
    });

    $('dialog').addEventListener('close', function () {
      state.dialogSubmit = null;
      $('dialog').classList.remove('is-open');
    });
  }

  function boot() {
    state.config = loadConfig();
    state.session = loadSession();
    bindEvents();
    if (state.config.url && state.config.anonKey && state.session) {
      void showApp();
    } else {
      showLogin();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
