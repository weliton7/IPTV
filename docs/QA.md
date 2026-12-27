# Checklist de QA

Legenda: **[x]** verificado nesta entrega · **[ ]** pendente (motivo indicado) · **manual** depende de aparelho/conta.

## Build e testes automatizados

- [x] `npm install` conclui sem erros
- [x] `npm run typecheck` sem erros (core + web, TypeScript estrito)
- [x] `npm test` — **142 testes** em 23 arquivos (inclui troca de servidor da TV ativada descartando o catálogo em cache, retry anti-cache para lista/EPG com 0 bytes, descarte de títulos nulos no catálogo Xtream e cache `v2:`): parser M3U (atributos, `#EXTGRP`, entradas inválidas, caracteres de controle), XMLTV (datas com offset, entidades, programa atual/próximo, `parseXmltvAsync`), cache (TTL, persistência, cota, corrupção, clear), retomada/próximo episódio, servidores padrão/descoberta de porta e lista atualizável (`loadProviderServers` válido/inválido/fallback), normalização de servidor, descoberta de porta com vantagem para a porta padrão (incluindo garantia de **uma única requisição** quando a porta 80 responde, 404 ou HTML), `XtreamClient.checkLogin` (ativo, 404, 526, HTML, `auth: 0`, expirada por data/status, desativada), ciclo do adaptador AVPlay com API falsa; IndexedDB (gravação, expiração, cota, migração), EPG com teto de 30 MB/30 mil programas, SRT→WebVTT com ISO-8859-1, conteúdo misto nos dois adaptadores e janelas de virtualização com 48 mil itens, bloqueio por categoria, URL de catch-up Xtream, fila de imagens (máx. 6), classificação de falhas (offline, desativada, expiração via relógio, máscara de senha nos detalhes), estado da conta (expirada antes de bloqueada), SHA-256 em JavaScript puro igual ao WebCrypto, `verifyPin(pin, null) = false`, `writeJSON` com cota cheia, favoritos/histórico separados por perfil e PIN parental sem hash
- [x] `npm run build` gera `apps/web/dist` com JS inicial de 57,48 kB gzip (meta ≤ 250 kB), hls.js em chunk separado e `index.html` sem `crossorigin`
- [x] `npm run assets` gera ícones e splash de webOS, Tizen e Android TV
- [x] `npm run test:e2e` — 19 fluxos Playwright verdes (2 novos em `alternatives.spec.ts`: **Entrar com link M3U** abre o formulário M3U, e a demonstração persiste após recarregar): onboarding → Home, foco com setas/Enter, player com play/pause/±10 s, pilha de Voltar, login só com o controle em 1080p/720p/1368×760 (teclado abre no foco, `2 6 9` direto, `●●●`, Shift e `@ _ !`, Backspace/⌫, Pronto devolve o foco, Escape sem sair, CONECTAR alcançável), regressão de zapping fora do onboarding, guia de programação pelo botão do canal, seleção de categoria bloqueada, PIN ao abrir canal da categoria bloqueada, troca de DNS com catálogo recarregado, CORS bloqueado, timeout de 6 s e conta Expirada/Bloqueada

## Funcional (verificado no navegador de desenvolvimento)

- [x] Onboarding abre direto no **login do painel** (usuário e senha) com **Entrar com link M3U** e **Ver demonstração** logo abaixo e aviso de HTTP sem criptografia; os DNS do provedor ficam em “Ajustar servidor” / Configurações → Conta
- [x] Descoberta de porta: `candidateBases` testa a URL informada e as portas usuais quando não há porta explícita (testes unitários), e a base que responde é gravada no perfil
- [x] Troca de servidor em Configurações → Conta: teste com orçamento de 6 s, `aria-busy`/`aria-live`, base resolvida salva, cache do catálogo limpo, catálogo forçado e retorno de foco; campo manual desabilitado durante o teste; falhas mantêm o modal e classificam `credentials`, `disabled`, `blocked`, `unreachable`, `timeout` ou `expired`, com botão **Detalhes** (URL sem senha, status HTTP, tempo) (E2E com `page.route`, sem credenciais reais)
- [x] Mensagem de erro própria para conta expirada/bloqueada, certificado 526, 404, HTML no lugar da API e MPEG-TS no player web; provedor offline não sugere troca de DNS (testes unitários)
- [x] Linha `Status da conta` em Configurações → Conta: `Ativa`, `Teste`, `Expirada` e `Bloqueada`, com tempo restante de `exp_date`, aviso em `--state-live` nos últimos 30 min e novo teste ao tocar na linha; sessão só em memória
- [x] **Login real validado** (07/11/2026) com conta do painel no DNS 1: `auth: 1`, `Active`, catálogo com 50 categorias, 2.966 canais, 33.738 filmes e 11.292 séries; perfil salvo com `server=http://whdhehshe.top` e Home carregando TV ao vivo e filmes
- [ ] DNS 2 e DNS 3 pelo app: o servidor redireciona para HTTPS e o navegador rejeita o TLS (`ERR_SSL_VERSION_OR_CIPHER_MISMATCH`); DNS 1 é o padrão e funciona. Confirmar em TV real se o WebView aceita esse certificado
- [x] **Reprodução real no navegador (07/11/2026):** canal ao vivo por HLS com hls.js (MSE/blob, `readyState 4`, buffer 5,8–46,7 s, tempo avançando) e filme MP4 progressivo (`206`, `readyState 4`, duração 58:25, buffer 0–69,8 s)
- [ ] Reprodução em TV real via AVPlay (Tizen) — sem aparelho neste ambiente. Requisitos do Tizen conferidos no pacote (script `$WEBAPIS/webapis/webapis.js`, privilégio `avplay`, `<object type="application/avplayer">`) e ciclo do adaptador coberto por teste unitário com API falsa
- [x] Reprodução no emulador Android TV (API 33 / Android 13) via Media3/ExoPlayer em 25/12/2026: TV ao vivo real tocou (canal TBC - TV Brasil Central, áudio/legenda detectados), zapping CH+ trocou de canal, HLS ao vivo recarregou aos ~10 s, filme real tocou em ~8 s e episódio de série real em ~2 s; APK debug com `allowBackup="false"`, `targetSdk 36` e assets atuais
- [ ] Reprodução em Android TV física — o emulador x86 (API 33) é a evidência disponível; falta aparelho real para medir desempenho e memória em uso contínuo

## Testes com conta e listas reais (25/12/2026 — emulador Android TV e simulador webOS 26)

- [x] Conta Xtream real: login ~4,5 s; catálogo ~20 s com 2.805 canais, 44.452 filmes e 7.602 séries (dedupe de 72.466/12.921 originais), 14,8 MB no IndexedDB, PSS ~90–110 MB
- [x] Busca real “duna”: resultados em ~2,5 s
- [x] Configurações: conta “Ativa · expira em 283 h 50 min”; troca para DNS 2 validou/conectou em <500 ms; DNS alternativo `37274eyrw.shop` (HTML “XUI.one - Debug Mode”) mostrou “Acesso bloqueado” com detalhes; retorno ao DNS 1
- [x] Lista M3U real HLS (134 MB, ~464 mil entradas): com o teto antigo de 40 MB o WebView caiu (SIGTRAP); correção para 12 MB/60 mil entradas, parser sem `split`, `Set` em `addEpisode`, `Catalog.truncated` e aviso na Home. Recarga: 12 MB, 44.957 canais + 6.348 filmes + 271 séries, `truncated: true`, PSS ~120 MB estável, sem crash; canal M3U real tocou
- [x] Listas TS/SSIPTV: TS do DNS 1 responde HTTP 200 com 0 bytes (quebrada no provedor); DNS 2 retorna 137 MB; SSIPTV veio malformada (`http://e.http://…`) e retorna 404
- [x] Simulador webOS 26 com o build atual: app abre e renderiza; com a conta real (via proxy de teste) carregou Home real, TV ao Vivo com 2.805 canais + EPG e o player HTML5/HLS tocou stream real (redirect 302 para edge `.xyz`; o canal 201027 tem aviso de falha do provedor)
- [x] Filmes, Séries, Busca, TV ao vivo e player no simulador webOS 26 (1.5.0, Electron/Chromium 132, build `build/webos/app`): Filmes 44.469 títulos e 60 cards na grade; filme "...E Frankenstein Criou a Mulher" tocou 14,4 s (1800×1080, `readyState 4`); série "(AB) A Lei da Atração" (1 temporada, E01–E24) com episódio tocando 15,9 s (1280×1707, `readyState 4`); busca "duna" com 14 resultados (mesmo resultado do Chrome `file://`); TV ao vivo "DICAS DA SEMANA bx" 23,6 s via hls.js (1920×1080, `readyState 4`); sem erro na tela nem na camada de vídeo
- [ ] TV física: AVPlay Tizen, Widevine/DRM, 60 fps, memória em 1 h, soak de 2 h
- [x] Onboarding: login-first com alternativas **Entrar com link M3U** e **Ver demonstração**; o fluxo com escolha de fonte continua disponível para M3U
- [x] Home com hero, continuar assistindo, TV ao vivo, filmes, séries, favoritos e recentes carregando em seções independentes
- [x] Catálogo real do provedor: 4 seções na Home (TV ao vivo 10, Filmes 16, Séries 16, Recentes 12), sem avisos de chave duplicada e sem erros no console; listas duplicadas são unificadas por `id` e cada lista tem uma nova tentativa em caso de falha do CDN
- [x] Filmes e Séries com filtro por categoria, ordenação e grade incremental
- [x] TV ao Vivo com categorias à esquerda, canais à direita, EPG “Agora/A seguir”, guia dedicado e zapping numérico
- [x] Guia de programação abre pelo botão “Guia” de cada canal e lista os programas (antes o modal existia sem gatilho)
- [x] Catch-up Xtream: canais com `tv_archive`/`tv_archive_duration` mostram os dias de replay; programas passados dentro da janela abrem `streaming/timeshift.php` (URL coberta por teste unitário; falta validar com provedor real)
- [x] Imagens de pôsteres, logos e hero com fila global de 6 downloads, cache em `CacheStorage` (120 itens) e fallback direto quando o CDN não permite CORS
- [x] Busca com teclado virtual renderizado, inserção de caractere por clique/OK e campo ligado a `searchCatalog`
- [ ] Digitação por teclado físico e lista de resultados da busca — não verificadas no navegador automatizado (aba em segundo plano suspende os `useEffect` do teclado); testar manualmente
- [x] Filtro em memória instantâneo (sem requisição por tecla); o debounce de 300 ms do escopo era para busca em rede e não é necessário aqui
- [x] Detalhe de filme/série com temporadas, episódios, progresso e favorito
- [x] Player: abertura, overlay, controles de play/pause, ±10 s, áudio, legendas, qualidade, volume, reconexão e próximo episódio com contagem implementados; abertura e título verificados no navegador
- [ ] Reprodução real do vídeo: o stream público de demonstração foi bloqueado pelo navegador (`ERR_BLOCKED_BY_ORB`, vídeo externo sem CORS). Decodificação, HLS e AVPlay precisam ser validados em TV/rede real
- [x] Configurações: playlists, idioma, legendas, autoplay, qualidade, tema, som, controle parental, privacidade/termos
- [x] Persistência após recarregar: perfil demo e preferências restaurados, Home aberta sem onboarding
- [x] Favoritos e histórico por perfil (chave `perfil|tipo:id`), com migração do formato legado, remoção junto com o perfil e testes unitários de separação; recarregar a página ponta a ponta não foi exercitado em E2E
- [x] Aviso de seções parciais no catálogo Xtream (`warnings` para canais/filmes/séries) com botão de tentar de novo
- [x] Navegação por D-pad: setas movendo o foco entre hero, chips e barra superior; Enter acionando itens; Escape/Voltar retornando de player e detalhes
- [x] Telas verificadas no navegador: Onboarding, Home, Filmes, Detalhe de filme, Séries, Detalhe de série (temporadas/episódios), TV ao Vivo (8 grupos, EPG Agora/A seguir), Busca e Configurações (16 linhas, 4 grupos)
- [x] Voltar em modal fecha o modal; na Home abre confirmação de saída

## Correções verificadas em 25/12 (bloco 14)

- [x] **CSS em `file://`**: HTML gerado sem `crossorigin`; no Chrome com `build/webos/app`, barra em flex e cards de 340 px, Home com 54 cards e destaque com título real
- [x] **Títulos nulos do provedor**: 7 filmes e 4 séries sem `name` são descartados; Home e A–Z abrem em “…E Frankenstein Criou a Mulher”, “…E o Vento Levou” etc.
- [x] **Lista/EPG com 0 bytes**: `fetchListText` repete até 3 vezes com `_=` anti-cache; M3U HLS real mostrou `get.php` sem `_` e depois com `_` e carregou; mensagem própria se continuar vazia
- [x] **TV ao vivo no Android TV**: HLS ao vivo com `targetOffsetMs = 4000` e reinício automático na borda ao sair da janela (`BehindLiveWindowException`), máx. 5 em 60 s; DICAS 70 s e TCM 25 s contínuos com quadros mudando, AMC FHD recuperou 1 vez sozinho e seguiu, Canal Brasil 30 s; sem “Reconectando…” na tela (corrige o recarregamento a cada ~10 s do bloco 13)
- [x] **Fluxos no Android TV com o catálogo novo**: filme, série (24 episódios) e busca “duna” ok
- [x] **M3U HLS e TS reais**: lista parcial com aviso, 80 canais, canal “DICAS DA SEMANA bx” tocou 24 s nos dois formatos
- [x] **SSIPTV malformado** (`http://e.http://…`): erro claro “Não foi possível conectar. Verifique a internet e a URL.” com “Tentar novamente”, sem travar; provedor sem rota SSIPTV (404)
- [x] **Fluxos web `file://`**: TV ao Vivo 22 s, Filmes 14 s, episódio de série 14 s e busca “duna” (14 resultados) no Chrome com o build webOS
- [ ] TV física: AVPlay Tizen/webOS, Widevine/DRM, 60 fps, memória em 1 h, soak de 2 h
- [x] Simulador webOS 26: Home, Filmes, Séries, Busca, TV ao vivo e player (filme e episódio) executados no próprio simulador (seção "Testes com conta e listas reais"); o Chrome `file://` continua como referência do build legado
- [x] **Soak Android TV (emulador API 33)**: 2 h (14:40–16:40 UTC), 25 medições a cada 5 min; ao vivo 61 min (DICAS → zapping 170 → TCM 10 HD *), filme 29 min, série 30 min com autoplay (S01E01→E04, E06, E07); PSS 98,8–139,8 MB (em 1 h: 122,8 MB; máximo 125,9 MB), 0 erro na tela, 0 `FATAL EXCEPTION`, 14 reinícios silenciosos na borda do ao vivo recuperados pelo app; `MONITOR_DONE`
- [x] **AMC FHD (canal 141)** no emulador: tocou 23,2 s com EPG ("Crepúsculo · 16:00–18:15"), sem erro
- [x] **AAB de teste assinado**: `bundleRelease` com keystore descartável (BUILD SUCCESSFUL em 3m10s), `app-release.aab` 4.191.102 bytes, `jarsigner -verify` exit 0 ("jar verified."); keystore e AAB apagados
- [x] **FPS de referência** (Chrome headless, build webOS, 1920×1080): rolagem a 44,4 fps (164 quadros em 3,69 s), 0 erro; não mede TV
- [x] **AVPlay revisado na API Samsung**: ordem `open`/`setListener`/`setDisplayRect`/`prepareAsync`/`play`, `<object type="application/avplayer">` dinâmico, `setVolume` inexistente (tratado como opcional), DRM via `setDrm('WIDEVINE_CDM', 'widevine_license_data', ...)`
- [x] **Widevine no emulador**: `android.hardware.drm.IDrmFactory/widevine` presente; provedor entrega streams claros, sem licença DRM para testar

## Verificação final em 25/12 (bloco 15)

- [x] Simulador webOS 26 com a conta real: Home (56 cards), Filmes (44.469 títulos; filme 14,4 s, 1800×1080), Séries (7.603; episódio 15,9 s, 1280×1707), Busca "duna" (14 resultados, igual ao Chrome), TV ao vivo "DICAS DA SEMANA bx" 23,6 s via hls.js; sem erro; dados do app apagados ao final
- [x] Soak Android TV de 2 h no emulador (API 33, APK debug): memória estável (PSS ~99–140 MB; pico de 139,8 MB na troca de episódio; em 1 h de ao vivo 122,8 MB), sem crash nem falha fatal; 14 reinícios automáticos na borda do HLS ao vivo (software decode do emulador), todos recuperados
- [ ] TV física: AVPlay Tizen/webOS, Widevine/DRM real, 60 fps, memória em 1 h em aparelho, boot a frio, zapping em hardware
- [ ] `.wgt` e `.aab` de loja: dependem dos certificados do usuário; o AAB de teste com keystore descartável foi gerado, verificado com `jarsigner -verify` e apagado

## Emuladores Tizen/webOS e Widevine no PC (25/12, bloco 16)

- [x] **Emulador webOS 6.0** (VM VirtualBox, headless, app `.ipk` instalado e lançado): Home com a conta real (destaque "...E Frankenstein Criou a Mulher", 54 cards, navegação completa); TV ao vivo "DICAS DA SEMANA bx" via hls.js (1920×1080, `readyState 4`, 7,02 s); zapping numérico `1` → `2` trocou para "FILMES ADICIONADOS NA SEMANA bx" tocando (1920×1080, `readyState 4`, 48,9 s); heap JS 61 MB
- [x] **HTML de TV em `file://`**: pacotes webOS/Tizen usam só o bundle clássico (SystemJS, sem `type="module"`/`nomodule`) e o `crossOrigin` do polyfill foi removido — o Chromium 79 bloqueava módulos em `file://` (tela branca)
- [x] **Emulador Tizen TV 10.0 com HAXM 7.6.5**: boot em ~30 s e `sdb devices` = `emulator-26101 device LeveTV`; sem HAXM (TCG) o `launchpad` crasha e não há `sdb`
- [x] **`.wgt` de teste gerado** com certificado de autor Tizen (`LeveDev`) e distribuidor público do SDK (`LeveIPTV.wgt`, 572.914 bytes)
- [ ] **Instalar/rodar o app no emulador Tizen**: `tizen install` → `118, -4 Operation not allowed : Load archive info fail`; desde a Samsung TV Extension 7.0.1 o emulador TV só instala app assinado com certificado Samsung (online, exige conta Samsung/DUID)
- [x] **Widevine L3 no Chrome 152 do PC**: Shaka 4.7.11 + `angel-one-widevine/dash.mpd` + `cwip-shaka-proxy.appspot.com/no_auth` → `loadOk: true`, VP9 768×576 tocando (`readyState 4`, 2,62 s); é preciso remover `--disable-component-update` (padrão do Playwright), que faz `com.widevine.alpha` retornar `NotSupportedError`
- [ ] AVPlay no emulador webOS 6.0 e Widevine nos emuladores: `window.webOS.avplay` é `undefined` e Widevine não existe no emulador webOS 6.0; o emulador Tizen 10 não tem DRM
- [ ] FPS/memória/boot de TV: na VM webOS, rolagem a ~3,9 fps (software) e marcas `boot` 197 ms → `home-ready` 212 ms (sem contar o carregamento dos scripts) — não medem TV
- [x] Checks após a mudança em `scripts/package.mjs`: typecheck 0, 131/131 testes, lint 0 erros (9 avisos), format OK, contrast 27/27, legibility 52/52, compat 0, store OK

## Emulador Tizen TV 7.0 com certificado Tizen local (25/12, bloco 17)

- [x] **Instalar com certificado Tizen local**: TV Extension 7.0 (imagem pública 7.0.6) sobre o Tizen Studio 10; `package` `LeveIPTV00` (10 caracteres) e app `LeveIPTV00.LeveIPTV`; perfil `LeveDev` (autor Tizen + distribuidor público do SDK); `tizen package -t wgt -s LeveDev` + `tizen install` → `install completed`
- [x] **Tela branca por CSP**: `makeTvHtml` move o `System.import` inline para `assets/tv-boot.js` (script externo); a tela de login ("LeveIPTV / USUÁRIO / SENHA / Entrar / Entrar com link M3U / Ver demonstração") apareceu
- [x] **Login e catálogo reais**: Home com destaque "...E Frankenstein Criou a Mulher" (1967), "TV ao vivo agora", "Filmes em destaque" e menu superior; TV ao Vivo com 2.805 canais, grupos e EPG ("AGORA 14:00 JOGOS DO DIA")
- [x] **Player AVPlay inicia o stream**: HLS H.264 1920×1080 (`v_decoder_type=HW`); ~95 s de reprodução até o provedor devolver 404 num segmento (`x-canal-causa: seq_no_passado`) e o AVPlay emitir `onErrorMsg`; canal 5 "FUTEBOL - JOGOS DO DIA **" → `Prepare done` → `PLAYING`; Voltar do player retorna à Home
- [x] **Imagem no emulador (bloco 18)**: o AVPlay do emulador não renderiza o plano de vídeo (TDM/vigs commita `dst 1x1`; `compositing garbage` no stdout); o app detecta o emulador (`isTizenEmulator()` — `webapis.productinfo.getModel()` lança `NotSupportedError` "pepper plugin" no emulador) e usa o `Html5Player` (`<video>` com HLS nativo); canal 1 "DICAS DA SEMANA bx" mostrou imagem em movimento (ficha "Da Magia à Sedução" com clipe) e os controles (Voltar/Pausar/Áudio/Legendas/Vol−/Vol+). Na TV real segue o AVPlay com `data-native-video`.
- [x] **Zapping no player do emulador (bloco 18)**: números funcionaram (1 → 204059, 2 → 204060, 3 → 201027, confirmado pelo `Curl .../<stream>.m3u8` no log do Streaming Engine), com imagem no 204059 e no 204060 ("Filmes Atualizados na semana"); o 201027 ficou preto. `PageUp` (CH+) mudou o canal na 1ª rodada (204059 → 204060), mas nas seguintes o `PageUp`/`PageDown` via SendInput não acenderam o overlay nem mudaram o canal; `CH+/CH−` do controle remoto real (keyCode 427/428) não pôde ser exercitado. `sdb shell` continua vazio/"closed" e `sdb forward tcp:9222 localabstract:...` → "error: unsupported transmission protocol" (sdb 4.2.36), sem CDP/Web Inspector.
- [x] **Checks após a mudança em `scripts/package.mjs`**: typecheck 0, 131/131 testes, lint 0 erros (9 avisos), format OK, contrast 27/27, legibility 52/52, compat 0, store OK

## Emulador Tizen TV 7.0 com ativação Supabase (27/12, bloco 23)

- [x] **Instalar no emulador**: `dist/LeveIPTV.wgt` (perfil `LeveSamsung`) foi recusado com `install failed[118, -12]` (distribuidor preso ao DUID da TV real `P7CJJ2SSUB3DW`); o mesmo `build/tizen/app` assinado com o perfil local `LeveDevEmu` instalou (`Installed the package: LeveIPTV00.LeveIPTV`) e abriu (`tizen run`) no `emulator-26101`
- [x] **Tela de bloqueio**: "Dispositivo não ativado" com o código `TV-GUPQ8IZ2` (o emulador não devolve MAC/DUID válido; usa o código local salvo)
- [x] **Entrar depois de cadastrar a TV**: TV cadastrada no painel online com `DNS 1 · http://whdhehshe.top` e credenciais de teste; "Atualizar / Tentar novamente" fechou a ativação e abriu a interface principal (Início, Filmes, Séries, TV ao Vivo). A lista mostrou erro de conexão porque o provedor responde HTTP 404 em `player_api.php` (os quatro DNS estão fora da API em 27/12/2026)
- [x] **Voltar ao bloqueio depois de excluir a TV**: TV excluída no painel; diálogo "Sair do LeveIPTV?" (Voltar → Sair) e novo `tizen run` (`pid` 4628) → "Dispositivo não ativado" com o mesmo `TV-GUPQ8IZ2`
- [x] **Automação**: `npm run package:tizen` gera `dist/LeveIPTV.wgt` (TV) e `dist/LeveIPTV-emulador.wgt` (emulador) quando o perfil `LeveDevEmu` existe; `npm run tizen:emulator` refaz os pacotes, instala e abre no emulador
- [ ] Catálogo/canais no emulador com a ativação: depende do provedor responder de novo
- [ ] Instalar o `.wgt` com ativação na TV real `UN50AU7700GXZD`: a TV não respondeu em `192.168.18.10:26101` em 27/12/2026 (o `.wgt` assinado com o DUID dela já está em `dist/LeveIPTV.wgt`; ao abrir, a TV mostra o código de ativação)

## Controle parental

- [x] PIN de 4 dígitos com hash SHA-256 (`crypto.subtle`) e fallback em JavaScript puro (`sha256Hex`) para WebViews sem WebCrypto; `verifyPin(pin, null)` retorna `false`
- [x] Controle parental ativo sem hash guardado bloqueia o conteúdo até definir um novo PIN em Configurações
- [x] Alterar PIN, desligar o controle parental e trocar a lista exigem o PIN atual (modal “Confirme o PIN atual”)
- [x] Bloqueio por classificação máxima configurável, com prompt antes de assistir, inclusive em “Continuar assistindo” (passa a classificação do filme/série)
- [x] Bloqueio por categoria/grupo: seleção em Configurações, mesma regra para canais, filmes e séries, e PIN antes de abrir canal da categoria bloqueada (E2E com modo demonstração)

## Desempenho (metas da seção 8)

| Métrica | Meta | Situação |
|---|---|---|
| JS inicial (gzip) | ≤ 250 KB | [x] 57,48 kB no build moderno (bloco 14), com hls.js em chunk separado |
| Pacote instalado | ≤ 15 MB | [x] base web ~250 KB; `.ipk/.wgt/.aab` dependem do empacotador |
| Início a frio em TV 2019 | ≤ 3 s | [ ] requer TV real; marcas `performance.mark('boot')` → `'home-ready'` e medida `boot-to-home` instrumentadas em `main.tsx`; no Chrome com a conta real, Home pronta em ~9 s (inclui login e catálogo, não é boot a frio) |
| 60 fps de rolagem | estável | [ ] requer TV real; referência no Chrome headless (1920×1080, 54 cards): 44,4 fps durante rolagem (bloco 15) |
| Memória em 1 h de ao vivo | ≤ 150 MB | [ ] requer TV real (`ares-inspect`); no emulador API 33: 122,8 MB em 1 h, máximo 125,9 MB (PSS) |
| Zapping ≤ 1,5 s / VOD ≤ 2,5 s | metas | [ ] requer TV real e rede de 20 Mbps |
| 2 h de soak test sem crash | 0 crashes | [ ] requer TV real; no emulador API 33: 2 h sem falha fatal, 14 reinícios recuperados na borda do ao vivo |

## Loja

- [x] `appinfo.json` webOS, `config.xml` Tizen, manifesto Android TV com leanback/banner
- [x] Ícones/splash de todas as plataformas gerados
- [x] Textos pt-BR, política de privacidade e termos de uso
- [x] `.ipk` gerado em `dist/` (≈ 573 KB; 573.050 bytes) via `npx --no-install ares-package` e build legado; **sem assinatura** (Developer Mode)
- [x] APK debug Android TV compilado (`apps/androidtv/app/build/outputs/apk/debug/app-debug.apk`) com `allowBackup="false"` e assets web atuais
- [x] **APK e AAB de release assinados** (27/12/2026, bloco 24): `dist/LeveIPTV-android-tv.apk` (5.584.190 bytes) e `dist/LeveIPTV-android-tv.aab` (4.196.986 bytes), `apksigner verify` OK, `zipalign` OK; chave local em `C:/Users/Usuario/android-build-tools/keystore/leveiptv-release.jks` (fora do Git) — gerados com Gradle 8.7 + JDK 17 + SDK 36 locais
- [x] `compileSdk 36` e `targetSdk 36` em `apps/androidtv/app/build.gradle` (exigência da Play para novos apps desde 31/08/2026); `aapt` confirma `targetSdkVersion:'36'` no APK debug; `android.suppressUnsupportedCompileSdk=36` em `gradle.properties` porque o AGP do projeto é 8.5.2
- [ ] `.wgt`/`.aab` assinados de loja — exigem certificados das fabricantes (`SEU_...`); o AAB de teste com keystore descartável foi gerado e validado com `jarsigner -verify` (bloco 15)
- [x] Screenshots 1920×1080 em `docs/screenshots/` (Home, TV ao Vivo, Detalhe), geradas por `scripts/capture-screenshots.mjs` a partir do preview real
- [ ] Roku — fase 2

## Pendências e justificativa

1. **Testes em TV real**: não há aparelho disponível neste ambiente. O emulador Android TV (API 33 / Android 13) e o simulador webOS 26 já foram exercitados com conta e listas reais (seção acima). Validar AVPlay (webOS/Tizen), memória, zapping e início a frio com `ares-inspect`/Tizen Web Inspector.
2. **DRM Widevine**: o adaptador repassa o stream ao AVPlay, que já negocia Widevine L1/L3 quando o provedor exige; o emulador expõe `IDrmFactory/widevine`, mas o provedor atual entrega streams claros (sem DRM), então não há licença para exercitar. Falta um caso de teste com provedor real e TV física.
3. **Catch-up/Timeshift**: implementado para contas Xtream com `tv_archive` (dias limitados pelo provedor); a URL é coberta por teste unitário, mas falta validar a reprodução com uma conta/canal que realmente tenha arquivo. Provedores M3U com catch-up proprietário não estão cobertos.
4. **Testes E2E**: 19 fluxos verdes no Chromium do Playwright. A mídia de teste (MP4, MPEG-TS, HLS e áudio duplo) é gerada com ffmpeg; a reprodução em TV real (AVPlay no Tizen, Media3 no Android) continua pendente.
7. **CSP estrita**: adiada porque o `@vitejs/plugin-legacy` injeta script inline no `index.html`; aplicar apenas com hash/nonce e testar no Chromium 53.
8. **Limitações conhecidas**: MPEG-TS progressivo não toca no player web (aviso claro; TVs usam AVPlay/Media3); legendas externas não são enviadas ao player nativo; `get_short_epg` não é usado como fonte do guia; webOS usa HTML5/HLS.
5. **Roku**: fora do escopo desta fase por exigir UI nativa SceneGraph.
6. **Bloqueio parental por categoria**: UI e regra implementadas e exercitadas no modo demonstração; falta repetir com o catálogo real do provedor.

## Verificação em 27/12/2026 (bloco 24)

- [x] `npx vitest run` — **142/142** em 23 arquivos (novo teste da troca de servidor da TV ativada); `npm run typecheck` 0; `npm run lint` 0 erros; `npm run format:check` OK
- [x] APK e AAB de release Android TV assinados (`dist/LeveIPTV-android-tv.apk` 5.584.190 bytes; `.aab` 4.196.986 bytes); `apksigner verify` v1+v2 OK, `zipalign` OK, `targetSdkVersion 36`, leanback presente
- [x] Provedor de volta em 27/12/2026 (conta real): DNS 1, 2 e 3 com `auth: 1`, `Active`; `get_live_categories` e `get_live_streams` em JSON
- [x] Emulador Tizen TV 7.0 com a conta real no `DNS 1`: Home com catálogo (44.562 filmes, 7.629 séries), TV ao Vivo com 2.816 canais, categorias e EPG; Filmes e Séries abrem
- [x] Troca de servidor pelo painel chega à TV ao fechar e abrir o app: `DNS 1` → `Alternativo` (HTML XUI) mostra "O endereço respondeu, mas não encontrou a API Xtream" (cache antigo descartado); `Alternativo` → `DNS 2` → `DNS 1` carrega o catálogo de novo, sem reinstalar
- [x] Lista M3U TS real com o parser do app: 60.000 entradas (teto), 2.817 canais TS, 106 grupos; stream do primeiro canal 200 `video/mp2t` (sync `0x47`); `get.php` do DNS 1 só responde com cache-buster `&_=`
- [ ] Imagem do canal no emulador Tizen: o player abre e o spinner some, mas a área de vídeo fica preta nas capturas (GDI e DXGI) e o overlay não aparece; Esc volta à lista. Confirmar imagem/AVPlay na TV real
- [x] Painel: `DNS 2` e `DNS 3` cadastrados (ativos, funcionando); TV de teste removida e servidor `Alternativo` removido ao final
