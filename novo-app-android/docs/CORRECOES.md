# Correções dos itens reprovados — LeveIPTV

Data: 07/11/2026 · Base: relatório `docs/AUDITORIA-SPEC.md` e `PROMPT-CORRECOES-LeveIPTV.md`.
Todos os números abaixo saíram de execução local (Windows, Node 24, Chromium 158 do Playwright e preview do Vite).

## BLOCO 1 — Contraste

**Defeito:** branco sobre `#4C8DFF` = 3,20:1; `#FF5C7A` + branco = 2,97:1; `#3ECF8E` sobre o fundo = 1,87:1; `#66788C` sobre `#F5F8FC` = 4,26:1.

**Correção:** `apps/web/src/theme/tokens.css` passou a usar `--brand-primary: #2f6fe0` (4,70:1 com branco), `--brand-focus: #4c8dff` só para anel/brilho, `--brand-primary-dark: #1f57b8`, `--text-secondary: #55677c` (5,45:1), `--state-live: #d92d4b` (4,74:1 com branco), `--state-live-fill: #c22743` para preenchimento com texto branco, `--state-success: #157a52`, `--state-warning-ink: #8a5200` e superfícies sólidas `--bg-info`, `--bg-danger`, `--bg-badge`. O gradiente da marca termina em `--brand-primary-dark` (texto branco seguro). No tema escuro, os estados foram redefinidos e o badge AO VIVO continua usando `--state-live-fill`.

**Evidência:** `npm run check:contrast` → 27 pares, **27 aprovados** (texto ≥ 4,5:1; gráfico ≥ 3:1).

**Pendente:** nenhum. O par `#4c8dff` sobre `#f5f8fc` mede exatamente 3,00:1 e é usado apenas como anel de foco (gráfico), não como texto.

---

## BLOCO 2 — Legibilidade

**Defeito:** raiz em 17 px e 36 de 48 declarações de `font-size` abaixo de 18 px, chegando a 11,22 px.

**Correção:** `html/body` em **20 px**, escala em tokens (`--fs-caption` 18 px, `--fs-body` 20 px, `--fs-card` 23 px, `--fs-subtitle` 27 px, `--fs-section` 32 px, `--fs-hero` 48 px). Todas as 51 declarações de `global.css` usam a escala; `clamp()`/`vw` eliminados do hero e do detalhe; tamanhos inline das telas trocados por tokens. Cards ganharam largura/altura proporcionais (12,5 rem × 18,75 rem) para o texto maior não estourar.

**Evidência:** `npm run check:legibility` → `51 declarações verificadas, 51 aprovadas · 0 declarações abaixo de 18px`.

**Pendente:** conferência visual em TV de 32" a 3 m — requer aparelho (seção 11).

---

## BLOCO 3 — Compatibilidade Chromium 53

**Defeito:** 40 `gap:`, 10 `inset:`, 11 `display: grid`, 2 `aspect-ratio`, 2 `clamp()`, 13 `color-mix()`, `backdrop-filter`, `place-items` e `scroll-behavior: smooth` no CSS.

**Correção:** `global.css` reescrito com flex + margens entre irmãos, longhands `top/right/bottom/left`, altura fixa de pôster (2:3 por dimensão), cores estáticas no lugar de `color-mix()`, `min()`/`max()` trocados por `width + max-width`, `backdrop-filter` removido (fundo sólido translúcido), rolagem nativa sem `smooth`. `vite.config.ts` com `target`/`cssTarget: 'chrome53'` e `postcss-preset-env` (`stage: 3`) + `.browserslistrc` com `Chrome 53`.

**Evidência:** `npm run build` → OK (JS moderno **41,67 kB gzip**, hls em chunk separado; build legado com polyfills **90,86 kB gzip** inicial); `npm run check:compat` → `0 ocorrências para Chrome 53`. O runtime também foi coberto: `@vitejs/plugin-legacy` gera bundle SystemJS `nomodule`, pois o Chromium 53 não executa `<script type="module">` — sem isso a TV abriria em tela preta. O build usa `base: './'` para funcionar em `file://` dentro do `.ipk`.

**Pendente:** render real em webOS 4.0/Tizen 5.5 — requer TV; `check:compat` prova ausência de sintaxe, não layout.

---

## BLOCO 4 — Loja e assinatura

**Defeito:** `id="http://yourdomain/leveiptv"` no Tizen, release Android assinado com chave de debug, sem script `package:android` e sem screenshots.

**Correção:** `apps/tizen/config.xml` → `id="http://leveiptv.app/leveiptv"`; `apps/androidtv/app/build.gradle` lê `keystore.properties`/`LEVEIPTV_*` e falha `bundleRelease`/`assembleRelease` com `GradleException` quando não há assinatura, sem nunca usar `signingConfigs.debug`; `package.json` ganhou `package:android` (já suportado por `scripts/package.mjs`, que copia o build e chama `bundleRelease` quando há wrapper); `scripts/capture-screenshots.mjs` gerou `docs/screenshots/{home,live,detail}-1920x1080.png` a partir do preview real.

**Evidência:** `npm run check:store` → nenhum placeholder, release sem chave de debug, 9 ícones/banners com dimensões corretas, 3 screenshots 1920×1080, id do widget válido → **“Loja pronta para assinatura.”** O CLI webOS instalado como devDependency gerou `dist/br.com.leveiptv.app_1.0.0_all.ipk` (**532 KB**, 1,7 MB descompactado), com `requiredACG: []` no `appinfo.json`.

**Pendente:** `.ipk`, `.wgt` e `.aab` **NÃO ASSINADOS** — exigem certificados das fabricantes, Tizen Studio/webOS CLI e Android SDK; `build/webos/app` e `build/tizen/app` ficam prontos. Ver seção 11.

---

## BLOCO 5 — Dados e listas

**Defeito:** catálogo/EPG em `localStorage` (limite de 2,5 MB), EPG baixado inteiro sem teto e listas montando todos os cards.

**Correção:** novo `data/idb.ts` (open/get/put/delete/clearByAge, sem dependência), `data/catalogStore.ts` (cache IDB por perfil, fallback em memória, descarte de EPG antigo → catálogo em `QuotaExceededError`, aviso único via `console.warn`, migração única do `localStorage` antigo), `data/http.ts` com leitura em streaming e teto de 30 MB fechando o XML no último `<programme>`; `loadEpgData` filtra programas para `[-1 dia, +7 dias]`, limita a 30 mil e marca `truncated` (a tela TV ao Vivo mostra “Guia parcial”). `PosterGrid` renderiza janelas de 60 itens com `IntersectionObserver` e mantém o item focado montado; `Row` limita a 60 itens e expande ao rolar.

**Evidência:** `npm test` → **66 testes** (13 arquivos), incluindo IDB/expiração/migração/cota, teto de EPG e janelas com 48 mil itens. `RISKS.md` R4 e código agora dizem 30 mil/30 MB.

**Pendente:** medir `document.querySelectorAll('.card').length` com o catálogo real no preview — o catálogo real exige a conta do provedor; o teste unitário cobre 48 mil itens.

---

## BLOCO 6 — Player e processo

**Defeito:** sem SRT→WebVTT/ISO-8859-1, sem aviso de conteúdo misto, sem ESLint/Prettier e sem E2E.

**Correção:** `packages/core/src/subs/srt.ts` (BOM, UTF-8 estrito com fallback ISO-8859-1, CRLF, vírgula→ponto, remoção de tags) exportado pelo core; `Html5Player.addSubtitle()` cria `<track>` via `URL.createObjectURL` e revoga em `destroy()`; `player/mixedContent.ts` bloqueia HTTP em app HTTPS nos dois adaptadores com mensagem clara; ESLint 9 (flat) + Prettier configurados; Playwright com 4 fluxos e clipe WebM gerado em runtime (o ambiente não tem ffmpeg para MP4).

**Evidência:** `npm run lint` → **0 erros** (8 avisos de hooks); `npm run format:check` → OK; `npm run test:e2e` → **4 passed** (onboarding→Home, foco com setas/Enter, play/pause/±10 s, pilha de Voltar).

**Pendente:** AVPlay real em TV, boot a frio/60 fps/memória/zapping e DRM — seção 11. O clipe de teste é WebM por ausência de codificador MP4 no ambiente.

---

## BLOCO 8 — Login digitável só com o controle

**Defeito (medido):** `.onboarding` usava `min-height: 100%` com `overflow-y: auto`, então a caixa crescia até 1714 px e `clientHeight == scrollHeight` — não havia rolagem própria; o `body` com `overflow: hidden` cortava o painel. Além disso, o teclado só montava no OK do campo e, com ele fechado, dígitos iam para `leveiptv:channel` (no-op no onboarding): USUÁRIO/SENHA ficavam em `—`. O teclado também exibia maiúsculas e inseria minúsculas, sem símbolos.

**Correção:** `.onboarding` com `height: 100vh`/`min-height: 0`, `overflow-y: auto`, `scroll-padding-bottom` e `scroll-margin-block` no grupo do teclado; teclado abre no foco do campo (com supressão ao fechar e sem roubar o foco de quem já navegou); Shift + linha de símbolos inserindo exatamente o que a tecla mostra; inserção/⌫/Limpar por atualização funcional (sem perder caractere em digitação rápida); guarda de `event.repeat` mantida; Escape/Voltar fecha sem sair.

**Evidência:** `npx playwright test apps/web/e2e/password-keyboard.spec.ts` → 3/3 viewports (1920×1080, 1280×720, 1368×760): teclado abre no foco, `2 6 9` direto = `269`, senha `●●●`, teclado inteiro visível, Shift/`@ _ !`, Backspace/⌫, setas + OK, Pronto devolve o foco, Escape mantém a tela, CONECTAR alcançável e zapping preservado. Suíte 8/8 E2E, 66/66 unitários, lint 0 erros, gates de contraste/legibilidade/Chrome 53/loja verdes. Laudo: [`docs/DIAGNOSTICO-SENHA.md`](DIAGNOSTICO-SENHA.md).

**Pendente:** login real contra o provedor (o `player_api.php` recebendo a senha) e teste no simulador/TV não são automatizáveis aqui.

## BLOCO 9 — Catch-up, guia alcançável e bloqueio por categoria

**Defeito:** o modal de guia existia, mas nenhum controle chamava `setGuide`, então era inalcançável; não havia como montar a URL `streaming/timeshift.php`; `blockedGroups` existia nas preferências sem UI nem uso na regra de PIN.

**Correção:** canais Xtream carregam `tv_archive`/`tv_archive_duration` em `Channel.archiveDays`; `timeshiftUrl()` monta a URL de replay com usuário, senha, stream e início local; cada canal ganhou o botão “Guia”, e programas passados dentro da janela abrem o replay. `blockedGroups` ganhou seleção em Configurações e `requiresPin(rating, group)` bloqueia canais, filmes e séries por categoria em Home, TV ao Vivo, Busca, Detalhe e zapping. O ícone Tizen de loja passou a 512×512.

**Evidência:** na entrega final, `npx vitest run` → **90/90** e `npx playwright test` → **17/17** (guia abre pelo botão do canal; categoria bloqueada fica marcada e persiste; canal da categoria bloqueada pede PIN). `npm run typecheck` 0; `npm run lint` 0 erros (8 avisos de hooks); `npm run check:store` válida o ícone 512×512; build 49,42 kB gzip e `.ipk` 548.384 bytes (`index-D8_EwYIw.js`, SHA-256 `37be65b3…`).

**Pendente:** reproduzir o catch-up com uma conta/canal que realmente tenha arquivo (o teste cobre a URL, não o stream do provedor); M3U com catch-up proprietário continua fora do escopo.

## BLOCO 10 — Imagens: concorrência e cache

**Defeito:** pôsteres, logos e hero usavam `<img>` direto; não havia limite de 6 downloads simultâneos nem cache em disco (LV-016, §8).

**Correção:** `components/imageLoader.ts` ganhou uma fila global com **6** downloads simultâneos e cache `CacheStorage` (`leveiptv-images-v1`, 120 itens). `components/AppImage.tsx` usa a fila em pôsteres, logos de canal e arte do hero, revoga blobs ao desmontar e cai para a URL direta quando o CDN não permite CORS (a imagem continua aparecendo; só o cache deixa de valer nesse caso).

**Evidência:** `npx vitest run` → **90/90** (2 testes da fila, incluindo pico de 6 e liberação após falha); `npx playwright test` → **17/17**; build 49,42 kB gzip; `npm run check:contrast`, `check:legibility`, `check:compat` e `check:store` verdes. Cache só é efetivo em CDN com CORS; sem CORS o navegador carrega direto, sem ultrapassar os 6 fetches tentados pela fila.

## BLOCO 11 — Troca de servidor validada e estado da conta

**Defeito:** escolher um DNS em Configurações → Conta apenas gravava a URL e mostrava “Servidor atualizado”; não havia resposta HTTP, limpeza do catálogo, invalidação da base memorizada nem distinção entre servidor fora do ar e servidor que bloqueia o app. A conta trial de 4 h também não exibia validade.

**Correção:** `ServerPicker` ganhou operação assíncrona com `aria-busy` no item, `aria-live` “Testando DNS 2…”, orçamento total de **6 s** (4000 ms por candidato só neste caminho), cancelamento por Voltar/Fechar e foco de volta à lista em caso de falha. Só uma resposta `200` com `auth: 1` salva a **base resolvida**; falha mantém o modal e é classificada por `describeServerFailure` em `credentials`, `blocked`, `unreachable`, `timeout` ou `expired` — `Failed to fetch` é `blocked`, nunca `unreachable`. O sucesso chama `clearCatalogCache(active.id)` + `ensureCatalog(true)`, invalida o carregamento antigo por geração e confirma com `Conectado · DNS 2`. `user_info` fica em `data/session.ts` apenas em memória e alimenta a linha `Status da conta` (`Ativa`, `Teste`, `Expirada`, `Bloqueada`, tempo restante e `--state-live` abaixo de 30 min). O mesmo teste no “Ajustar servidor” da entrada grava a base no campo, sem criar perfil.

**Evidência:** `npx vitest run` → **90/90** (16 novos: 6 da classificação, 6 do estado da conta e 4 da troca/orçamento/cache); `npx playwright test` → **17/17** (sucesso com catálogo recarregado, foco e hint “responde em”, CORS bloqueado, timeout de 6 s, expirada e bloqueada; nenhuma credencial real nas fixtures); `typecheck` 0; lint 0 erros; build 49,42 kB gzip; `.ipk` 548.384 bytes (`index-D8_EwYIw.js`, SHA-256 `37be65b3…`). `check:contrast` 27/27; `check:legibility` 52/52; `check:compat` 0.

**Pendente:** repetir a troca com os quatro DNS e uma conta real no aparelho; o E2E usa `page.route` e o teste manual com credenciais reais não é versionado.

## Definição de pronto — saída dos comandos

| Comando | Resultado |
|---|---|
| `npm run typecheck` | 0 erros (core + web) |
| `npm test` | 90/90 |
| `npm run build` | OK, JS moderno 49,42 kB gzip; legado com polyfills |
| `npm run check:contrast` | 27/27 pares |
| `npm run check:legibility` | 52/52 declarações |
| `npm run check:compat` | 0 ocorrências Chrome 53 |
| `npm run lint` | 0 erros |
| `npm run test:e2e` | 17/17 |
| `npm run check:store` | loja pronta (ícones + screenshots + id) |

## Veredito

**APROVADO COM RESSALVAS.** Os gates G0–G6 estão verdes e os blocos 1–6 têm comando e saída correspondentes. Permanecem **não verificados**, sem maquiagem (seção 11 do documento): AVPlay real, boot/60 fps/memória/zapping, soak de 2 h, DRM Widevine, assinatura `.ipk/.wgt/.aab` e render em TV Chromium 53.

---

## BLOCO 12 — Mapa completo P0/P1/P2/P3 (24/12/2026)

**Defeito (auditoria):** onboarding sem M3U/demonstração; bypass de PIN (`verifyPin(pin, null)` e parental sem hash) e classificação ignorada em “Continuar assistindo”; `allowBackup="true"`; `.ipk` antigo; resolução Xtream sondando portas mesmo com resposta HTTP e sem mensagens por causa; webOS prometendo AVPlay sem ter a API no pacote; teclas de mídia Tizen não registradas; Android sem `pauseMedia` garantido, sem teclas de mídia/canal, sem faixas e sem `exit`; reconexão infinita do player; listeners recriados a cada poll; `prefs.quality/subtitles/sounds` não aplicadas; catálogo não recarregado ao remover perfil; `ensureEpg` sem token; TV ao Vivo sem janela; XMLTV síncrono; M3U sem teto; falta de aviso HTTP; cache descartando na ordem errada; favoritos/histórico globais; teclado sem acentos; hash de PIN dependente de WebCrypto; textos fixos sem i18n; documentação desatualizada.

**Correção (arquivos principais):** `packages/core/src/parse/xtream.ts` (kinds `expired`/`disabled`/404/526/HTML, `httpMessage`), `parse/xmltv.ts` (`parseXmltvAsync`), `models.ts` (`Catalog.warnings`, `HistoryEntry.profileId`); `apps/web/src/data/{storage,session,connectionError,repository,http,catalogStore}.ts` (SHA-256 puro, `verifyPin(null)=false`, `writeJSON` booleano, expirada antes de bloqueada, offline→inacessível, `maskUrl`/`failureDetails`, M3U 40 MB, `results`/`shouldProbe`, EPG assíncrono, descarte EPG→catálogo); `config/servers.ts` + `public/servers.json`; `store.ts` (perfis, favoritos/histórico por perfil com migração, cargas por token, parental sem hash bloqueia); `Onboarding/SourceForm` (M3U e demonstração abaixo do login), `ServerPicker` (Detalhes, campo travado no teste), `Settings` (PIN atual para alterar/desligar, servidores dinâmicos), `Home` (classificação no continuar assistindo, avisos parciais), `Player` (refs estáveis, reconexão com limite real, reset ao tocar, overlay ao voltar do segundo plano, preferências de legenda/qualidade), `html5.ts` (qualidade por altura, aviso de MPEG-TS), `native.ts` + `MainActivity.java` (faixas, teclas, `pauseMedia` incondicional, `foreground`, `exit`), `Live` (janela de 80 canais), `VirtualKeyboard` (acentos), `platform.ts`/`main.tsx` (teclas Tizen/mídia/canal), `ui/sounds.ts`, `i18n` (novas chaves pt/en/es), `scripts/package.mjs` (`npx --no-install ares-package`, `LEVEIPTV_GRADLE`), `AndroidManifest.xml` (`allowBackup=false`).

**Evidência:** `npm run typecheck` 0; `npx vitest run` → **126/126** (22 arquivos; novos: `xtream.test.ts`, `storage.test.ts`, `store.test.ts` e ampliações em conexão/sessão/servidores/repositório); `npm run lint` 0 erros (9 avisos de hooks); `npm run test:e2e` → **17/17**; `npm run build` OK (56,64 kB gzip + hls em chunk separado); `check:contrast` 27/27, `check:legibility` 52/52, `check:compat` 0, `check:store` OK; `package:webos` gerou `dist/br.com.leveiptv.app_1.0.0_all.ipk` (571.244 bytes) via `npx --no-install ares-package`; `package:tizen` gerou `build/tizen/app`; APK debug compilado com Gradle 8.7 (`app-debug.apk`, 6.724.131 bytes; `aapt` confirma `allowBackup=0`, `targetSdkVersion=34` e assets `index-CuuL6ghD.js`/`index-legacy-DsPanHUe.js`). `npm run format:check` OK.

**Pendente / limitações documentadas:** execução em TV/emulador (AVPlay Tizen, Media3, D-pad Android, pausa ao sair, transparência, memória/CPU); `targetSdk 36` exige SDK mais novo; CSP adiada por causa do script inline do `plugin-legacy`; webOS sem AVPlay usa HTML5/HLS; MPEG-TS progressivo não toca no player web (aviso); legendas externas não vão ao player nativo; `get_short_epg` não é fonte do guia; `.aab/.wgt` assinados dependem de keystore/certificado do usuário. Guia criado em [`docs/DIAGNOSTICO-CONEXAO.md`](DIAGNOSTICO-CONEXAO.md).

---

## BLOCO 13 — Testes com conta e listas reais (25/12/2026)

**Ambiente:** emulador Android TV (Android 13 / API 33, x86, `LeveIPTV_TV`), APK debug; simulador webOS 26 (1.5.0, Electron) com o build `build/webos/app`. Acesso à internet do emulador por proxy local de teste (porta 8098) e, no simulador webOS, proxy local TLS→HTTP:80 (porta 8110) — nenhum dos dois faz parte do app. Credenciais e listas ficaram só em `/tmp` e foram removidas ao final.

### Conta Xtream real (emulador Android TV)

- [x] Login real: ~4,5 s; catálogo em ~20 s: 2.805 canais, 44.452 filmes e 7.602 séries (72.466/12.921 originais com IDs repetidos por categoria; dedupe), 14,8 MB no IndexedDB, PSS ~90–110 MB; Home ok.
- [x] TV ao Vivo real: canal “TBC - TV Brasil Central” tocou (vídeo real, áudio/legenda detectados); zapping CH+ trocou para “24H Naruto Shippuden”; HLS ao vivo recarregou aos ~10 s (`currentTime` reseta, buffering).
- [x] Filme real “A Força em Alerta 2” (1995, 1h39m38s) tocou em ~8 s; provedor redireciona para edge `.xyz`.
- [x] Série real “A Lei da Atração” (1 temporada): T1 E01–E24 carregaram; E01 tocou em ~2 s (duração 478 s).
- [x] Busca real “duna”: resultados em ~2,5 s (filmes e séries).
- [x] Configurações: conta “Ativa · expira em 283 h 50 min”; troca para DNS 2 (`qualquerdnsok.shop`) validou e conectou em <500 ms; DNS alternativo `37274eyrw.shop` responde HTML “XUI.one - Debug Mode” → “Acesso bloqueado” com detalhes; voltou ao DNS 1.

### Listas M3U reais (emulador Android TV) e correção de memória

- **Defeito:** a lista HLS `m3u_plus` tem 134 MB e ~464 mil entradas. Com o teto antigo de 40 MB (~165 mil entradas), o WebView estourou a memória e o renderer caiu (SIGTRAP); o cache da lista parcial (79.407 itens, 44 MB) também derrubava a Home ao renderizar.
- **Correção:** `MAX_M3U_BYTES = 12 MB` (~51 mil entradas, mesma ordem do Xtream), `MAX_M3U_ENTRIES = 60_000`; `parseM3U` sem `split` (linha a linha, com limite de entradas); `addEpisode` com `Set` (sem O(n²)); `Catalog.truncated` e aviso na Home (`home.m3uTruncated` pt/en/es). Novo teste de limite/CRLF em `m3u.test.ts`.
- **Evidência:** typecheck 0; vitest **127/127**; lint 0 erros; build OK; APK debug (6.696.206 bytes), `.ipk` 572.420 bytes e `build/tizen/app` regenerados. Recarga da lista real com o build novo: 12 MB em ~12–18 s, Home ok com aviso de lista parcial, catálogo 44.957 canais + 6.348 filmes + 271 séries = 51.576 itens, `truncated: true`, 13,5 MB, PSS ~120 MB estável, sem crash; canal M3U real “TV Brasil HD *” tocou.
- **Listas com problema (no provedor):** TS do DNS 1 (`output=mpegts`) responde HTTP 200 com 0 bytes; no DNS 2 retorna 137 MB; a lista SSIPTV do usuário veio malformada (`http://e.http://…`) e retorna 404.

### Simulador webOS 26 (build atual)

- [x] O app abre e renderiza a UI completa; com perfil real carregou a Home real (via proxy de teste), TV ao Vivo com 2.805 canais, categorias e EPG real, e o player HTML5/HLS tocou um stream real (redirect 302 para edge `.xyz`; o canal testado, 201027, envia aviso de “falha momentânea” do provedor).
- **Achado do simulador:** o Chromium do simulador 26 eleva `http://` para `https://` (`HttpsUpgrades`) e o provedor não fala TLS na 443 (handshake failure), então sem o contorno a Home mostra “O servidor demorou para responder”. O provedor responde `Access-Control-Allow-Origin: null` para origem `null` (file:// das TVs), então o CORS em TV webOS/Tizen não bloqueia. O contorno (proxy local TLS→HTTP:80 + flags `--ignore-certificate-errors`/`--disable-web-security`) foi só do teste e não foi incorporado ao app.
- [ ] Filmes, Séries e Busca no simulador webOS (o foco do Windows foi retomado pelo Chrome do usuário durante o teste); esses fluxos foram verificados no Android TV com a mesma conta.

**Evidência dos comandos:** `npm run typecheck` 0; `npx vitest run` → **127/127** (22 arquivos); `npm run lint` 0 erros (9 avisos); `npm run build` OK (175,28 kB / 57,23 kB gzip; hls 610 kB separado); `package:webos` → `.ipk` 572.420 bytes; `package:tizen` → `build/tizen/app` com assets novos.

**Pendente:** TV física (AVPlay Tizen, Widevine/DRM, desempenho, 60 fps, soak 1–2 h), `.aab/.wgt` assinados, Tizen CLI não instalada, Roku (fase 2).

---

## BLOCO 14 — Ao vivo sem cair, CSS em `file://`, lista vazia do provedor e títulos nulos (25/12/2026)

**Defeito (reproduzido com conta e listas reais):**

1. **TV ao vivo no Android TV parava ou reconectava aos ~9–12 s.** O logcat mostrou `androidx.media3.exoplayer.source.BehindLiveWindowException` em `HlsChunkSource.getNextChunk`. O provedor declara `TARGETDURATION:8` com segmentos de 5,83 s e janela de 35 s (ou target 5/janela 36 s; AMC FHD target 2/janela 12 s); o Media3 segura 3× o target por padrão (24–30 s) e o player sai da janela.
2. **App web em `file://` (webOS/Tizen) sem estilo.** O Vite gera `<link crossorigin>`; em `file://` o Chromium bloqueia o CSS (origem `null`).
3. **`get.php` (M3U) e `xmltv.php` devolvem HTTP 200 com 0 bytes em cache na 1ª tentativa**; o app mostrava “lista vazia”.
4. **Títulos nulos no catálogo Xtream.** Sete filmes (ex.: `stream_id` 151613/152114) e quatro séries vêm com `name`/`title` nulos; apareciam como “?” no destaque da Home e no topo do A–Z.
5. **`servers.json` era buscado em `file://`** (falha inútil no console).

**Correção (arquivos):** `apps/androidtv/app/src/main/java/br/com/leveiptv/app/MainActivity.java` — HLS ao vivo com `MediaItem.LiveConfiguration.targetOffsetMs = 4000`, `HlsMediaSource.Factory` com `DefaultHttpDataSource` (redirects entre protocolos, timeouts de 15 s) e `onPlayerError` que detecta `ERROR_CODE_BEHIND_LIVE_WINDOW`/`BehindLiveWindowException` e recria a fonte na borda ao vivo (máx. 5 em 60 s), sem propagar erro ao JS; `apps/web/vite.config.ts` — plugin `stripCrossorigin` remove `crossorigin` do HTML gerado; `apps/web/src/data/repository.ts` — `fetchListText` repete até 3 vezes com `_=` anti-cache e mensagem própria para lista vazia (M3U e EPG), e canais/filmes/séries sem nome são descartados no catálogo Xtream; `apps/web/src/data/catalogStore.ts` — chave de cache `v2:` invalida uma vez o catálogo salvo por versões anteriores; `apps/web/src/config/servers.ts` — não busca `servers.json` em `file:`; testes novos em `repository.test.ts` e `idb.test.ts`.

**Evidência (comandos):**

| Comando | Resultado |
|---|---|
| `npm run typecheck` | 0 erros |
| `npx vitest run` | **131/131** (22 arquivos) |
| `npm run lint` | 0 erros (9 avisos de hooks) |
| `npm run format:check` | OK |
| `npm run build` | OK; JS inicial 57,48 kB gzip + hls separado; `crossorigin` no `dist/index.html` = 0 |
| `npm run package:webos` / `package:tizen` | `.ipk` 573.050 bytes; `build/tizen/app` regenerado (também sem `crossorigin`) |
| Gradle `assembleDebug` (JDK 17, Gradle 8.7) | APK debug 6.697.259 bytes |

**Android TV (emulador API 33 / Android 13, APK debug, conta real via proxy local de teste):**

- Catálogo recarregado em 47 s (cache v2): destaque e 5 primeiros filmes A–Z com nomes reais (`...E Frankenstein Criou a Mulher`, `...E o Vento Levou` etc.); antes vinham vazios.
- TV ao vivo: **DICAS DA SEMANA bx** 70 s contínuos (quadros diferentes em 20 s, 50 s e 68 s), 0 avisos e 0 erros; **TCM 10 HD** 25 s (quadros diferentes em 10 s e 23 s); **AMC FHD** (janela de 12 s) teve 1 `BehindLiveWindowException`, reiniciado na borda pelo app (1/5) e seguiu tocando; **Canal Brasil SD** 30 s. Zapping numérico 170/141/145 trocou de canal. No período: 1 linha “reiniciando na borda” no logcat, nenhum “Reconectando…” na tela.
- **Observação do emulador:** sem decoder de hardware, o relógio de mídia às vezes fica atrás do tempo real e gera o evento de janela; o app recupera sozinho, sem parar. Em TV física com decodificação por hardware isso não é esperado (não verificado).
- Filme “...E Frankenstein Criou a Mulher”: detalhe `▶ Assistir` e reprodução; série “A Lei da Atração” (24 episódios): episódio tocou de 0,3 s a 12,9 s; busca “duna”: `Duna | Duna | Duna | Duna: Parte Dois | Duna: Parte Três | Duna: A Profecia`.
- **M3U HLS real:** retry anti-cache visível nos logs (`get.php` sem `_` e depois com `_`), lista parcial (12 MB) com aviso na Home, 80 canais na tela, canal “DICAS DA SEMANA bx” tocou 24 s sem erro.
- **M3U TS real:** carregou, 80 canais, “DICAS DA SEMANA bx” tocou 24 s (0,7 s → 11,9 s) sem erro.
- **SSIPTV** (link malformado `http://e.http://…`): tela “Não foi possível carregar sua lista / Não foi possível conectar. Verifique a internet e a URL.” com “Tentar novamente”; sem travar. O provedor não tem rota SSIPTV (404).

**Web `file://` (Chrome, build webOS `build/webos/app`):** CSS aplicado (barra em flex, cards de 340 px); Home com 54 cards e destaque “...E Frankenstein Criou a Mulher”; TV ao Vivo 22 s via hls.js (1920×1080); Filmes 14 s (1800×1080); episódio de série 14 s; busca “duna” com 14 resultados. Erros de console só de imagens de CDN sem DNS.

**Pendente / não verificado:** TV física (AVPlay Tizen/webOS, Widevine/DRM, 60 fps, memória em 1 h, soak de 2 h), simulador webOS (Filmes/Séries/Busca/TV cobertos no Chrome `file://` com o mesmo build legado), `.wgt/.aab` assinados, Tizen CLI, Roku (fase 2).

---

## BLOCO 15 — Verificação do que faltava (25/12/2026, continuação do bloco 14)

**Ambiente:** simulador webOS 26 (1.5.0, Electron/Chromium 132, build `build/webos/app`, proxy local de teste TLS→HTTP:80 na porta 8110 e flags `--proxy-server`/`--ignore-certificate-errors`/`--disable-web-security`); emulador Android TV (Android 13 / API 33, x86, `LeveIPTV_TV`, APK debug, proxy local de teste 8098); Chrome headless (Playwright) para a referência de FPS. Credenciais, listas, proxy, simulador e keystore ficaram só em `Temp` e foram removidos ao final.

### Simulador webOS 26 com a conta real

- Home: destaque "...E Frankenstein Criou a Mulher" e 56 cards.
- Filmes: 44.469 títulos e 60 cards na grade; filme "...E Frankenstein Criou a Mulher" tocou 14,44 s (`readyState 4`, 1800×1080, `currentTime` avançando).
- Séries: 7.603 séries; "(AB) A Lei da Atração" (1 temporada, E01–E24); episódio T1E01 tocou 15,86 s (`readyState 4`, 1280×1707).
- Busca "duna": 14 resultados (Duna 2021/1984/2018, Duna: Parte Dois/Três, Duna: A Profecia, versões 4K/L, Planeta Duna) — igual ao Chrome `file://`.
- TV ao vivo "DICAS DA SEMANA bx": 23,58 s via hls.js (`readyState 4`, 1920×1080).
- Sem erro de player na tela. Ao final, localStorage, IndexedDB e CacheStorage do app foram apagados e o simulador/proxy encerrados.

### Soak Android TV — 2 h (14:40–16:40 UTC), monitor a cada 5 min

- **Ao vivo (14:40–15:41, 61 min):** canal 1 "DICAS DA SEMANA bx"; às 15:16, zapping numérico 170 → "TCM 10 HD *" (EPG "Intriga Internacional · 15:15–17:31") tocou. PSS entre 103,9 MB (106.394 kB) e 125,9 MB (128.876 kB); em 1 h (15:40) 122,8 MB (125.792 kB), máximo 125,9 MB (meta ≤ 150 MB atendida no emulador). Logcat: 14 linhas `Erro de reprodução (código 1002)` e 14 `Ao vivo atrás da janela; reiniciando na borda (1/5)`, todas entre 14:40:22 e 15:39:35, recuperadas pelo app; 0 erro na tela, 0 `FATAL EXCEPTION`, processo do app sempre vivo. Capturas às 15:06 com MD5 diferentes e imagem do vídeo ("INSIDIOUS O LONGÍNQUO") confirmam quadros mudando.
- **Motivo dos reinícios:** o emulador x86 não tem decoder de hardware (decodificação por software, carga do host ~81% em 4 CPUs); o relógio de mídia atrasa além da janela do HLS. Não é esperado em hardware (não verificado).
- **Filme (15:41–16:10, 29 min):** "...E Frankenstein Criou a Mulher" (duração 5.750,8 s) tocou de `currentTime` 1,2 s a 742,2 s; PSS 127,8 → 131,0 → 130,3 → 131,6 MB (~127–128,5 MB); 0 erro.
- **Série (16:10–16:40, 30 min):** "(AB) A Lei da Atração" S01E01 (478 s) tocou e avançou sozinha para S01E02, S01E03, S01E04, S01E06 e S01E07 (autoplay; E05 não caiu em medição de 5 min); PSS 106,6–109,2 MB, com pico transitório de 139,8 MB (143.152 kB) na troca de episódio; 0 erro.
- **Resumo:** 25 medições (14:40:11–16:40:11 UTC), PSS mínimo 98,8 MB (101.217 kB), máximo 139,8 MB (143.152 kB), 0 erro de player na tela, 0 falha fatal, 14 reinícios silenciosos só no ao vivo (fora do ao vivo, `restarts` não mudou). `MONITOR_DONE`, exit 0.
- **AMC FHD (canal 141), após o soak:** tocou 23,2 s (`currentTime` 23,245, `live: true`, EPG "Crepúsculo · 16:00–18:15"), sem erro na tela.

### AAB de teste assinado (keystore descartável, removido)

- `keytool` RSA 2048, alias `leve-test`, validade 2 dias, em `Temp` (fora do projeto).
- `gradle bundleRelease --no-daemon` (JDK 17, Gradle 8.7, `ANDROID_HOME` com SDK 36, `LEVEIPTV_KEYSTORE*`): **BUILD SUCCESSFUL em 3m10s** (42 tarefas); `app-release.aab` com **4.191.102 bytes** (~4,0 MB), sha256 `8b1aef42712955960e6e0161972d6f337b274c83322eb6ca0d01cab10df294e2`; contém `base/dex/classes.dex` (8.637.024 bytes), `base/manifest/AndroidManifest.xml` e os assets web atuais.
- `jarsigner -verify`: exit 0, "jar verified."; avisos esperados de certificado autoassinado, validade curta, ausência de timestamp e leitura por `JarInputStream` (formato AAB; o AGP assina em `signReleaseBundle`).
- Keystore e AAB apagados; `apps/androidtv/keystore.properties` não existe; nenhum `.jks/.keystore` no projeto.

### FPS de referência (Chrome headless, build webOS, 1920×1080, 54 cards)

- Rolagem de 150 passos de 20 px a cada 16 ms: 164 quadros em 3.692 ms = **44,4 fps**; 0 erro de página. É referência de software no host, não mede TV (60 fps em TV não verificado).

### AVPlay (revisão da API Samsung)

- Ordem `open` → `setListener`/`setDisplayRect` → `prepareAsync` → `play` confirmada; `<object type="application/avplayer">` criado dinamicamente é suportado; `webapis.avplay` não tem `setVolume` (o código já trata volume como opcional; no Tizen o volume é `tizen.tvaudiocontrol`); DRM via `setDrm('WIDEVINE_CDM', 'widevine_license_data', ...)`; `ADAPTIVE_INFO START_TIME` é retomada de live, não "seguir a borda". Nada alterado no código.

### Widevine/DRM

- O emulador expõe `android.hardware.drm.IDrmFactory/widevine`, mas o provedor entrega streams claros (sem DRM): não há licença DRM para exercitar. Widevine em TV física continua não verificado.

**Evidência dos comandos:** `npm run typecheck` 0; `npx vitest run` → **131/131**; `npm run lint` 0 erros (9 avisos); `npm run format:check` OK; `check:contrast`, `check:legibility`, `check:compat`, `check:store` OK; `npx playwright test --list` = 19 testes em 5 arquivos; `aapt` no APK debug: `br.com.leveiptv.app`, `minSdk 21`, `targetSdk 36`, `leanback`, `touchscreen` não obrigatório; sha256 do APK debug `59c899ad09339611bbe3632375a1b551d4fb18df3bf91235d9c739d2136d251e` e do `.ipk` `d18ab5565aa36d5fcdb15ea2f5984c2360017f14195f85f6fed313ba2fe6dee1`.

**Pendente / não verificado:** TV física (AVPlay Tizen/webOS, Widevine/DRM real, 60 fps, memória em 1 h em aparelho, boot a frio, zapping em hardware); `.wgt` de loja e `.aab` de loja com os certificados do usuário; Tizen CLI não instalada (só `sdb`); Roku (fase 2).

---

## BLOCO 16 — Emuladores Tizen TV e webOS 6 no PC e Widevine no Chrome (25/12/2026)

**Ambiente instalado no PC nesta entrega:** Tizen Studio 10.0 (Web CLI, extensão TV e imagem `tv-samsung-10.0-x86_64`) em `C:\tizen-studio`; JRE 8 Temurin em `Temp` só para PM/`em-cli` (o JRE 17 do sistema quebra com `JAXBException`); VM `LeveTV` (HD1080 TV, 1024 MB RAM); emulador webOS 6.0 (VirtualBox 6.1.50, VM `LG webOS TV Emulator 6.0.0` headless) e webOS CLI; Chrome 152 com WidevineCdm (L3).

### Correção webOS/Tizen: HTML clássico em `file://`

- `scripts/package.mjs`: `makeTvHtml()` remove `<script type="module">`/`nomodule` do `index.html` dos pacotes webOS/Tizen e troca `r.crossOrigin="anonymous"` por `0` no `polyfills-legacy-*.js`. Motivo: Chromium 69–79 bloqueia módulos em `file://` por CORS (tela branca) e o SystemJS marca CORS no `file://`.
- `npm run package:webos` + `ares-install`/`ares-launch` no emulador webOS 6.0: app abriu, onboarding e Home com a conta real.

### Emulador webOS 6.0 (VM VirtualBox, software) com a conta real

- Home renderizada pelo painel CDP (9998): destaque "...E Frankenstein Criou a Mulher" (1967), 54 cards, navegação completa (Início/Filmes/Séries/TV ao Vivo/Buscar/Configurações), perfil `real` ativo.
- TV ao vivo "DICAS DA SEMANA bx" via hls.js (MSE/blob): `readyState 4`, 1920×1080, `currentTime` 7,02 s, sem erro; zapping numérico `1` → `2`: "FILMES ADICIONADOS NA SEMANA bx" tocou (`readyState 4`, 1920×1080, `currentTime` 48,9 s). Heap JS 61 MB (`performance.memory`).
- Marcas de boot no documento: `boot` 197 ms, `home-ready` 212 ms, `boot-to-home` 15 ms (não inclui o carregamento dos scripts; não é boot a frio de TV). FPS de rolagem na VM: 12 quadros em 3,1 s ≈ **3,9 fps** (VM sem GPU/3D, software) — não representa TV.
- Limitações do emulador: `window.webOS.avplay` e `window.avplay` são `undefined` (webOSTV.js 1.2.13 só expõe deviceInfo/fetchApp*/keyboard/libVersion/platform/systemInfo/service), sem Widevine; shell/SSH não acessível, então memória do processo não foi medida (só heap JS).

### Emulador Tizen TV 10.0 (HAXM)

- `em-cli launch` falha com "Your system cannot support HW virtualization" mesmo com `hwVirtualization=false`; o QEMU 2.8 do Tizen precisa de HAXM/WHPX. Em TCG: boot de ~4–5 min, `launchpad` crasha (general protection) e o `sdb` não conecta.
- **Intel HAXM 7.6.5** instalado (serviço `intelhaxm` RUNNING; CPU i3-4010U Haswell). Lançando `emulator-x86_64.exe -c <vm_launch.conf> -q -enable-hax`: boot em ~30 s, `sdb devices` = `emulator-26101 device LeveTV`.
- `.wgt` de teste gerado: `tizen certificate` (autor `LeveDev`), perfil `LeveDev` com o distribuidor público do SDK, `tizen package -t wgt -s LeveDev` → `LeveIPTV.wgt` 572.914 bytes; `tizen install` → `install failed[118, -4], reason: Operation not allowed : Load archive info fail` (também sem o privilégio Samsung `avplay`). Causa: desde a Samsung TV Extension 7.0.1 o emulador TV só instala app assinado com **certificado Samsung** (online, exige conta Samsung e DUID) — não há como gerar sem a conta do usuário. `.wgt` de loja e a execução do app no emulador Tizen ficam pendentes desse certificado.

### Widevine/DRM (Chrome 152 no PC)

- Playwright lança o Chrome com `--disable-component-update`, e isso faz `navigator.requestMediaKeySystemAccess('com.widevine.alpha', …)` retornar `NotSupportedError` em todas as configurações. Com `ignoreDefaultArgs: ['--disable-component-update']`, `com.widevine.alpha` é aceito com `SW_SECURE_CRYPTO` (L3) para áudio AAC e vídeo AVC/VP9.
- Shaka Player 4.7.11 + `angel-one-widevine/dash.mpd` + licença `cwip-shaka-proxy.appspot.com/no_auth`: `loadOk: true`, `MediaKeys` criadas, VP9 768×576 tocando (`currentTime` 2,62 s, `readyState 4`), sem erro.
- `SW_SECURE_DECRYPT` não é aceito (o Chrome usa `SW_SECURE_CRYPTO`/`SW_SECURE_DECODE`); configuração só com `initDataTypes` sem capabilities também não.
- O app continua sem exercitar DRM: o provedor entrega streams claros; os emuladores Tizen/webOS não têm Widevine.

**Evidência dos comandos (após a mudança em `scripts/package.mjs`):** `npm run typecheck` 0; `npx vitest run` → **131/131** (22 arquivos); `npm run lint` 0 erros (9 avisos); `npm run format:check` OK; `check:contrast` 27/27; `check:legibility` 52/52; `check:compat` 0 ocorrências; `check:store` OK; `node scripts/package.mjs tizen` regenerou `build/tizen/app` (0 `type="module"`, `webapis.js` presente).

**Pendente / não verificado:** TV física (AVPlay Tizen/webOS, Widevine/DRM real, 60 fps, memória em 1 h em aparelho, boot a frio, zapping em hardware); instalar/rodar o app no emulador Tizen (exige certificado Samsung online); AVPlay e Widevine em emulador (não existem no emulador webOS 6.0; o emulador Tizen 10 não tem DRM); memória do processo no emulador webOS; `.wgt` de loja e `.aab` de loja.

---

## BLOCO 17 — Emulador Tizen TV 7.0 com certificado Tizen local: instala, loga e toca (25/12/2026)

**Causa raiz do emulador TV 10 recusar o `.wgt`:** (1) o `package` do Tizen tem de ter exatamente 10 caracteres (`0-9`, `a-z`, `A-Z`); `LeveIPTV0` (9) gerava `118, -4 Load archive info fail`; corrigido para `LeveIPTV00` (`id="LeveIPTV00.LeveIPTV"`). (2) Desde a TV Extension 7.0.1 o emulador TV exige certificado Samsung (`118, -12`; klog: `unrecognized root CA certificate`); a **TV Extension 7.0** (imagem pública `tv-samsung-public-emulator-image-x86_7.0.6`) aceita certificado Tizen local (autor Tizen + distribuidor público `tizen-distributor-signer.p12`).

- Emulador TV 7.0 instalado sobre o Tizen Studio 10 (`C:\tizen-studio\platforms\tizen-7.0\tv-samsung` + `platforms\common\tv`), VM `LeveTV7` (HD1080-TV, 1024 MB RAM, HAXM). Perfil `LeveDev` (`tizen certificate` + `tizen security-profiles add`): `tizen package -t wgt -s LeveDev` + `tizen install` → `install completed`, `LeveIPTV00.LeveIPTV`.
- **Tela branca no emulador:** o Tizen aplica CSP padrão `script-src 'self'` (sem `unsafe-inline`) quando o `config.xml` não declara CSP; o `System.import(...)` inline que o `@vitejs/plugin-legacy` gera era bloqueado. `scripts/package.mjs` (`makeTvHtml`) agora grava esse trecho em `assets/tv-boot.js` (script externo do pacote, com `data-src` no `#vite-legacy-entry`) — HTML final sem script inline.
- **Conta real no emulador (teclado virtual do app + teclado do host):** login → Home com destaque "...E Frankenstein Criou a Mulher" (1967), "TV ao vivo agora", "Filmes em destaque" e menu Início/Filmes/Séries/TV Ao Vivo/Buscar/Configurações. TV ao Vivo: **2.805 canais**, lista de grupos, EPG ("AGORA 14:00 JOGOS DO DIA").
- **Player (AVPlay):** canal "DICAS DA SEMANA bx" abriu o stream HLS H.264 1920×1080 (`v_decoder_type=HW`, `v_codec=video/x-h264`), tocou de 1027 s a 1122 s (~95 s); o provedor devolveu HTTP 404 num segmento (`x-canal-causa: seq_no_passado`) e o AVPlay emitiu `onErrorMsg`. Zapping pela lista: canal 5 "FUTEBOL - JOGOS DO DIA **" → novo stream (outro DNS), `Buffering Start` → `Buffering End` → `Prepare done` → `PLAYING`. Voltar do player retornou à Home.
- **Limitação do emulador (não do app):** o AVPlay não renderiza imagem no emulador Tizen TV: `load_so_lib failed: /usr/lib/libvideo-sink-impl.so` e `libvideo-dp-control-impl.so`, `ffdec_h264` com `GST_IS_CAPS` nulo, fila de aplicação crescendo (~15 s) e eventos de buffering/erro sem chegar ao JS (o spinner permanece). O áudio/engine tocam. Plugins mantidos pela Samsung e fóruns confirmam que o AVPlay tem dependência de hardware e não funciona no emulador (flutter-tizen/plugins#777 e #746; tópico "Problems with AVPlayer in the Tizen Emulator").
- `sdb shell` retorna vazio no emulador TV 7.0 e o Web Inspector/CDP não abre (porta 9222 sem servidor); a interação foi pelo teclado do host/controle remoto da janela do emulador e a verificação pelos logs (`emulator.klog`).

**Evidência dos comandos:** `npm run typecheck` 0; `npx vitest run` → **131/131** (22 arquivos); `npm run lint` 0 erros (9 avisos); `npm run format:check` OK; `check:contrast` 27/27; `check:legibility` 52/52; `check:compat` 0; `check:store` OK; `node scripts/package.mjs tizen` → `build/tizen/app/index.html` sem inline, com `assets/tv-boot.js` e `$WEBAPIS/webapis/webapis.js`; `tizen install` no emulador TV 7.0 → `install completed`.

**Pendente / não verificado:** imagem/áudio do AVPlay em TV física (o emulador não renderiza o plano de vídeo do AVPlay); zapping por CH+/CH−/números no player do emulador (testado pela lista); Widevine/DRM (provedor entrega streams claros); `.wgt` de loja e `.aab` de loja com certificados do usuário; Roku (fase 2).


---

## BLOCO 18 — Emulador Tizen TV 7.0: player HTML5 no emulador (imagem) e zapping numérico (25/12/2026)

**Problema:** no emulador TV 7.0 o AVPlay toca o stream mas a tela fica preta. O TDM/vigs do emulador commita a camada de vídeo com `dst: pos(0 0 1x1)` e `display_index(4294967295)` e o stdout do emulador loga `vigs_gl_backend_composite - compositing garbage (plane 0, sfc 1)`: o plano de vídeo do AVPlay não é composto no emulador. Ativar a transparência (`dataset.nativeVideo`) não resolve (o problema é o sink do emulador; a correção de transparência fica para a TV real, onde o AVPlay renderiza em camada nativa atrás da WebView).

**Solução:** no emulador, o app usa o `Html5Player` (`<video>` do WebView, Chromium 94, com HLS nativo — `canPlayType('application/vnd.apple.mpegurl') = "maybe"`), que renderiza imagem e toca HLS; na TV real continua o `AvPlayPlayer` com `data-native-video`.
- `apps/web/src/platform.ts`: `isTizenEmulator()` — no emulador TV 7.0, `webapis.productinfo.getModel()` lança `NotSupportedError` ("Please check dynamic library of this pepper plugin"); na TV real responde. Outros erros não contam como emulador.
- `apps/web/src/player/index.ts`: `createPlayerAdapter()` usa o `Html5Player` quando `isTizenEmulator()`.
- `apps/tizen/config.xml`: privilégio `http://developer.samsung.com/privilege/productinfo`.
- `apps/web/src/player/avplay.ts`: `dataset.nativeVideo='true'` no attach, `<object>` com fundo transparente e remoção no destroy (mantido para a TV real).

**Testes no emulador (conta real, `.wgt` reinstalado por cima — login preservado):**
- Canal 1 "Dicas da Semana bx" (stream 204059) mostrou imagem em movimento (ficha "Da Magia à Sedução" com clipe "ALCON ENTERTAINMENT"), overlay com título/grupo/AO VIVO e controles (Voltar, Pausar, Áudio, Legendas, Vol−, Vol+).
- Zapping por número no player: `2` → 204060 ("Filmes Adicionados na Semana bx", imagem "Filmes Atualizados na semana"), `3` → 201027 ("Futebol - Jogos do Dia *", tela preta), `1` → 204059; confirmado pelo `Curl .../<stream>.m3u8` no log do Streaming Engine. Números/CH+ só surtiram efeito com o overlay escondido; com o overlay visível (foco no botão "Pausar"), não.
- `PageUp` (CH+) mudou o canal na 1ª rodada (o log do Streaming Engine passou a baixar o 204060); nas rodadas seguintes `PageUp`/`PageDown` via SendInput não acenderam o overlay nem mudaram o canal (não consegui exercitar CH−; o controle remoto real envia keyCode 427/428, já tratado em `channelAction`).
- `sdb shell` continua vazio/"closed"; `sdb forward tcp:9222 localabstract:...` → `error: unsupported transmission protocol` (sdb 4.2.36) → sem CDP/Web Inspector na porta 9222.
- Widevine/DRM: sem mudança (provedor entrega streams claros; emulador Tizen sem Widevine). `.wgt`/`.aab` de loja: sem certificados Samsung.

**Evidência dos comandos:** `npm run typecheck` 0; `npx vitest run` → **131/131** (22 arquivos); `npm run lint` 0 erros (9 avisos); `npm run format:check` OK; `check:contrast` 27/27; `check:legibility` 52/52; `check:compat` 0; `check:store` OK; `node scripts/package.mjs tizen` + `tizen package -t wgt -s LeveDev` → `LeveIPTV.wgt` instalado (`Installed the package: Id(LeveIPTV00.LeveIPTV)`).

**Pendente / não verificado:** imagem/áudio do AVPlay em TV real (com `data-native-video` e transparência); CH+/CH− do controle remoto real (o emulador não reproduziu via teclado do host de forma confiável); Widevine/DRM; `.wgt`/`.aab` de loja (certificados Samsung); Roku (fase 2).

---

## BLOCO 19 — Certificado Samsung (online CA) e validação do `.wgt` assinado no emulador TV (26/12/2026)

**Problema:** o `.wgt` só era assinado com perfil Tizen local (autor Tizen + distribuidor público do SDK); não havia certificado Samsung (autor/distribuidor) para assinar como a loja Samsung exige.

**Solução:** gerado o perfil `LeveSamsung` com o Certificate Manager da Samsung (CLI `tizen-sdk-skills`, `certificate-manager`): login Samsung Account pelo navegador (conta `welitonsilvabarbosa7@gmail.com`), autor `CN=LeveIPTV` emitido por `Samsung VD Author CA` (válido 26/12/2026–26/12/2027) e distribuidor público emitido por `VD DEVELOPER Public CA Class` com DUID `XTCJYJZXZBZVK` do emulador TV 7.0 (`sdb -s emulator-26101 shell 0 getduid`).
- Certificados em `C:/tizen-studio-data/keystore/samsung/LeveSamsung/` (`author.p12`, `distributor.p12`, `author.crt`, `distributor.crt`, `vd_tizen_dev_public2.crt`; senhas cifradas pelo DPAPI em `author.pwd`/`distributor.pwd`). Perfil em `C:/tizen-studio-data/profile/profiles.xml` (ativo).
- `tizen package -t wgt -s LeveSamsung -- build/tizen/app -o dist` gerou `dist/LeveIPTV.wgt` assinado com autor e distribuidor Samsung; o CA do distribuidor foi copiado para a pasta do keystore (o perfil não depende mais de `Temp`).
- `dist/LeveIPTV-tizen-app.zip` é a compactação de `build/tizen/app` (para abrir/importar em IDE ou guardar como fonte do pacote).

**Validação no Tizen:** `tizen install -n dist/LeveIPTV.wgt -s emulator-26101` → `Installed the package: Id(LeveIPTV00.LeveIPTV)`; `tizen run -p LeveIPTV00.LeveIPTV -s emulator-26101` → `successfully launched pid = 3962`; janela do emulador mostrou a tela de login do LeveIPTV (app abriu com o `.wgt` assinado pelos certificados Samsung). `keytool -printcert` confirma emissor Samsung e `URIName: URN:tizen:deviceid=XTCJYJZXZBZVK` no distribuidor.

**Pendente / não verificado:** registrar o certificado de autor no Samsung Seller Office (upload do `.wgt` de loja); certificado de distribuidor para TVs reais exige o DUID de cada TV (o perfil atual só cobre o emulador).

## BLOCO 20 — Certificado Samsung e execução pelo VS Code (Tizen Extension) (26/12/2026)

**Problema:** o fluxo de certificado e build precisava funcionar pela IDE ("Visual Studio" da tela = VS Code com a Tizen Extension 10.4.15), não só por CLI.

**Solução:**
- A Tizen Extension foi configurada (`~/.tizen.path.config` → `{"url": "C:\\tizen-studio"}`), baixou o servidor 10.4.17 em `C:/tizen-studio/server` e instalou os pacotes TV-SAMSUNG/tv-web. O Certificate Manager oficial da extensão (`certificate-manager.exe` 10.1.8) lê os dados em `C:/tizen-studio/server/sdktools/sdk-data`; o perfil `LeveSamsung` e os certificados foram copiados para lá (`profile/profiles.xml`, `keystore/samsung/LeveSamsung/`).
- **Certificate Manager** (aberto pela extensão): lista `LeveSamsung` com autor `LeveIPTV` (emitido por `Samsung VD Author CA`, expira 26/12/2027) e `Distribution Key file1` (`TizenSDK`, emitido por `VD DEVELOPER Public CA Class`, expira 26/12/2027).
- Working project definido em `.vscode/settings.json`: `tizen.v2.working.project = C:\\Users\\Usuario\\Desktop\\IPTV\\build\\tizen\\app`. O painel Tizen > Actions habilita *Build Project* / *Run Project*.
- **Build Project**: gera `build/tizen/app/Debug/app.wgt` assinado com `author.p12`/`distributor.p12` do `LeveSamsung`.
- **Run Project** (emulador TV 7.0 `LeveTV7`, `emulator-26101`): instala `LeveIPTV00.LeveIPTV` e abre o app; a janela do emulador mostrou a tela de login do LeveIPTV. O deploy rápido (RDS) emite aviso ao tentar gravar `.rds_snapshot.json` no emulador, mas a instalação completa e o launch concluem ("App is launched successfully!").
- Teste limpo depois: app desinstalado do emulador, emulador parado, atalhos temporários do VS Code removidos.

**Observação:** a janela do VS Code aberta só em `build/tizen/app` não sobe o extension host nesta máquina (timeout de 60 s); use a janela com a pasta `IPTV` e o working project acima. Para usar a UI da extensão sem atalhos manuais: ícone **Tizen** na barra lateral > **Active Targets** (proje

## BLOCO 21 — Instalação do `.wgt` na TV real UN50AU7700GXZD (26/12/2026)

**Problema:** a TV não aceitava conexão `sdb` (`failed to connect`) porque o modo Desenvolvedor estava com Host PC IP `0.0.0.0`.

**Caminho até a instalação:**
- O painel Developer mode só abriu pelo **Config.** (ícone de engrenagem do painel Apps): `HOME → LEFT → DOWN×4 → ENTER` (Apps), depois `UP×5 → RIGHT×5 → ENTER` (Config.) e o código `12345`. Digitar `12345` direto na lista de Apps não abre o painel nesta TV.
- O painel guardou o IP errado (`0.0.192.168`) na primeira tentativa; depois de corrigido no controle pelo usuário e reinício, `sdb connect 192.168.18.10:26101` conectou. DUID da TV: `P7CJJ2SSUB3DW` (`sdb -s 192.168.18.10:26101 shell 0 getduid`).
- Novo distribuidor Samsung gerado com o DUID da TV pelo `certificate-manager` da Samsung (`tizen-sdk-skills`, `generate-samsung-distributor`; login Samsung Account reaproveitado no Chrome do usuário; token temporário removido). O certificado do emulador (`XTCJYJZXZBZVK`) foi substituído; `keytool` confirma `URN:tizen:deviceid=P7CJJ2SSUB3DW`. Perfil `LeveSamsung` continua ativo; cópia em `C:/tizen-studio/server/sdktools/sdk-data` atualizada.
- **Importante ao empacotar:** apague `build/tizen/app/Debug`, `.tizen-rds`, `author-signature.xml`, `signature1.xml` e `.manifest.tmp` antes do `tizen package` (o *Build Project* do VS Code deixava um `Debug/app.wgt` dentro da pasta e a TV recusava com `118, -12 Invalid file reference. An unsigned file was found`).
- `tizen install -n dist/LeveIPTV.wgt -s 192.168.18.10:26101` → `Installed the package: Id(LeveIPTV00.LeveIPTV)`; `tizen run -p LeveIPTV00.LeveIPTV -s 192.168.18.10:26101` → `successfully launched pid = 2181`.

**Pendente / não verificado:** a tela da TV não foi vista por foto depois do launch (o `sdb shell` da TV não permitiu `ps`, então não houve confirmação visual do app aberto nem do login/AVPlay na TV real).to ativo) e **Actions** (Build/Run).

---

## BLOCO 22 — Correções de layout, navegação travada e desempenho na TV real (26/12/2026)

**Problemas relatados na TV real UN50AU7700GXZD:** layout cortado (cabeçalho da TV ao Vivo atrás da barra), cards com "(2"/"(3" no lugar da capa e títulos com prefixo "(L)", rolagem travada sem conseguir voltar ao início, e funcionalidades lentas.

**Causas e correções:**
- A barra do topo sumia ao rolar (`topbar--hidden`); sem ela, as setas para cima não achavam mais o menu Início. A barra agora fica sempre visível (`App.tsx`, `TopBar.tsx`).
- `PosterGrid` usava janela deslizante (`windowForFocus`), que desmontava os cards acima do foco; ao subir, não havia card acima e o foco travava. Agora a grade só cresce em lotes de 24 (`GRID_PAGE`), sem desmontar nada.
- TV ao Vivo somava rolagem externa (`.screen`) e interna: `.live` passou a caber em `100vh - header - margem - safe-bottom`, `.screen--fixed` desliga a rolagem externa, e a lista de canais monta lotes de 24 (`CHANNEL_PAGE`).
- EPG: cada canal varria até 30 mil programas a cada render. `groupProgrammesByChannel` + `programmeAtInList`/`nextProgrammeInList` (busca binária) indexam uma vez (`packages/core/src/parse/xmltv.ts`); `Live.tsx` usa o índice.
- Busca: `normalize` memoizado (`packages/core/src/search.ts`), resultados limitados a 30 e logos com 4 downloads simultâneos (`imageLoader.ts`).
- Nomes/capas: `cleanTitle` remove prefixos de idioma `(L)/(D)/(LEG)/(DUB)/(SUB)` de filmes e séries (`sanitize.ts`, `repository.ts`); `initials` ignora pontuação/parênteses, então "(L) 23.5" deixa de virar "(2".
- Layout: grupos de canais com 14rem, itens sem corte, canal mais compacto, sombra de foco menor e padding na grade.

**Verificação:** `npm run typecheck` 0; `npx vitest run` 131/131; `npm run build` OK; `LeveIPTV.wgt` (576.194 bytes) empacotado com `LeveSamsung`, instalado (`install completed`) e aberto na TV (`successfully launched pid = 829`).

**Pendente / não verificado:** conferência visual na tela da TV (não houve foto após o launch); fluidez real e navegação com o controle na TV precisam ser confirmadas pela usuária.

---

## BLOCO 23 — Ativação Supabase no emulador Tizen TV 7.0 e pacote automático do emulador (27/12/2026)

**Problema:** o `.wgt` do repo (`dist/LeveIPTV.wgt`, perfil `LeveSamsung`) não instalava no emulador: `install failed[118, -12], reason: Check certificate error : :Invalid format of certificate in signature.:<-2>`. O distribuidor Samsung está preso ao DUID da TV real (`P7CJJ2SSUB3DW`); o emulador tem DUID `XTCJYJZXZBZVK`.

**Solução:**
- Perfil local `LeveDevEmu` (autor Tizen `CN=LeveDev` em `C:/tizen-studio-data/keystore/author/LeveDevEmu.author.p12` + distribuidor público do SDK `tizen-distributor-signer.p12`), separado do `LeveSamsung` (ativo). O `.wgt` do emulador sai do mesmo `build/tizen/app`; o conteúdo é idêntico ao da TV, só muda a assinatura.
- `scripts/package.mjs`: `listTizenProfiles`/`findEmulatorProfile` detectam um perfil local com "emu" no nome (`TIZEN_EMULATOR_PROFILE` sobrescreve); `npm run package:tizen` gera `dist/LeveIPTV-emulador.wgt` (perfil do emulador) e depois `dist/LeveIPTV.wgt` (perfil ativo), limpando assinaturas e `Debug` entre os pacotes.
- `scripts/tizen-emulator.mjs` + `npm run tizen:emulator`: refaz os pacotes, instala `dist/LeveIPTV-emulador.wgt` no alvo `emulator-26101` (ou argumento/`TIZEN_DEVICE`) e abre `LeveIPTV00.LeveIPTV`.
- Emulador TV 7.0 `LeveTV7` sobe com `emulator-x86_64.exe -c ...\LeveTV7\vm_launch.conf -q -enable-hax` (o `em-cli launch` não detecta o HAXM e falha com "cannot support HW virtualization"); boot e `sdb` em ~30 s. `sdb shell` segue indisponível; a interação foi pela janela do emulador (teclado/mouse do host).

**Fluxo validado no emulador (capturas da janela, 27/12/2026):**
1. App aberto: "Dispositivo não ativado" com o código `TV-GUPQ8IZ2` (o emulador não devolve MAC/DUID válido e usa o código local salvo).
2. TV cadastrada no painel online (`https://weliton7.github.io/IPTV/admin/`, Playwright) com `DNS 1 · http://whdhehshe.top` e credenciais de teste; Enter em "Atualizar / Tentar novamente" → interface principal (Início, Filmes, Séries, TV ao Vivo). A lista mostrou "Não foi possível carregar sua lista · O endereço respondeu, mas não encontrou a API Xtream" porque o provedor responde HTTP 404 em `player_api.php` (os quatro DNS estão fora da API em 27/12/2026; `37274eyrw.shop` devolve o HTML "XUI.one - Debug Mode").
3. TV excluída no painel ("TV excluída."); saída pelo diálogo "Sair do LeveIPTV?" (Voltar → Sair; o botão Início deixa o processo em segundo plano e `tizen run` retoma o estado antigo) e novo `tizen run` (`pid` 4628) → "Dispositivo não ativado" com o mesmo `TV-GUPQ8IZ2`.

**Pendente / não verificado:** catálogo/canais no emulador com a ativação (depende do provedor voltar); atualização do `.wgt` com ativação na TV real `UN50AU7700GXZD` (não respondeu em `192.168.18.10:26101` em 27/12/2026; o `dist/LeveIPTV.wgt` pronto é o assinado com o DUID dela e a TV precisa ser cadastrada no painel ao abrir o pacote novo).

---

## BLOCO 24 — APK Android TV assinado, troca de DNS pelo painel e catálogo real no emulador Tizen (27/12/2026)

**Problema 1 (troca de DNS pelo painel):** com a conta real e o provedor de volta, a TV de teste no emulador carregou o catálogo pelo `DNS 1` (Home com 44.562 filmes, 2.816 canais e 7.629 séries; TV ao Vivo com EPG). Ao trocar o servidor da TV no painel para um endereço inválido (`Alternativo`, `http://37274eyrw.shop`) e reabrir o app, a Home continuou mostrando o catálogo antigo: `loadCatalog` lê o cache por `profile.id` (TTL de 6 h) e `grantActivatedProfile` (em `store.ts`) atualizava o perfil sem descartar o cache nem forçar recarga. A TV ficaria até 6 h com streams do DNS antigo.

**Solução 1:** `grantActivatedProfile` compara servidor, usuário e senha com o perfil `ativado`; quando algo mudou, chama `clearCatalogCache('ativado')` e `ensureCatalog(true)` (recarga forçada, sem ler o cache). Teste novo em `store.test.ts`: "descarta o catálogo em cache quando o painel troca o servidor da TV ativada" (mocks de `activationConfig`, `fetch` e `repository`).

**Validado no emulador (capturas, 27/12/2026, conta real):**
- TV de teste `TV-GUPQ8IZ2` cadastrada no painel com a conta real no `DNS 1` → Enter em "Atualizar / Tentar novamente" → Home com catálogo real, TV ao Vivo com 2.816 canais, categorias e EPG ("AGORA 14:56 · DICAS DA SEMANA bx"); Filmes 44.562 títulos; Séries 7.629.
- Troca no painel para `Alternativo` (HTML "XUI.one - Debug Mode") + fechar/reabrir o app (com a correção instalada) → "Não foi possível carregar sua lista · O endereço respondeu, mas não encontrou a API Xtream" (o cache antigo foi descartado; o app seguiu o servidor novo).
- Troca no painel para `DNS 2` (`http://qualquerdnsok.shop`) → catálogo carrega; de volta para `DNS 1` → catálogo carrega. Tudo sem reinstalar o app, só fechando e abrindo.
- Player do canal: o app abre o canal e o spinner some, mas no emulador TV 7.0 a área de vídeo fica preta (inclusive em captura por DXGI/ddagrab), sem overlay visível; Esc volta para a lista. O emulador não mostra imagem nem pelos dois caminhos (AVPlay/`<video>`); a imagem do canal precisa ser confirmada na TV real. O stream foi conferido por fora: `.ts` responde 200 `video/mp2t` (7,9 MB) e `.m3u8` devolve playlist HLS com segmentos.
- Lista M3U TS real (`get.php?...&output=mpegts`): 0 bytes sem cache-buster; com `&_=` o parser do app (`parseM3U`, teto de 60 mil) devolveu 60.000 entradas, 2.817 canais TS e 106 grupos; o primeiro canal (`DICAS DA SEMANA bx`) respondeu 200 `video/mp2t` com sync byte `0x47`.

**Problema 2 (APK Android TV):** só existia APK de debug; não havia APK de release assinado nem keystore.

**Solução 2:** keystore local de release criado fora do Git (`C:/Users/Usuario/android-build-tools/keystore/leveiptv-release.jks`, alias `leveiptv`; senha em `leveiptv-release.txt` ao lado e em `apps/androidtv/keystore.properties`, ambos fora do repositório). `npm run package:android` (Gradle 8.7, JDK 17 e SDK 36 em `C:/Users/Usuario/android-build-tools`) gerou o `.aab` de release assinado; `gradle assembleRelease` gerou o APK de release assinado. Ambos copiados para `dist/LeveIPTV-android-tv.aab` (4.196.986 bytes) e `dist/LeveIPTV-android-tv.apk` (5.584.190 bytes). `apksigner verify` OK (v1+v2), `zipalign` OK, `aapt2`: `br.com.leveiptv.app`, `targetSdkVersion 36`, `leanback-launchable-activity`; certificado `CN=LeveIPTV` (SHA-256 `220a561a2af05f5d5686f9deabb731be66ab06d23193f12605316edd744bc98b`).

**Documentação:** README com a contagem de testes (142 em 23 arquivos), tamanho real do `.ipk` (572.600 bytes), revalidação do provedor em 27/12/2026 e linha do Android TV com os pacotes de release; `docs/BUILD.md` com o passo a passo do APK assinado e a configuração local; `docs/QA.md` atualizado (bloco 24).

**Checks:** `npm run typecheck` 0; `npx vitest run` 142/142 (23 arquivos); `npm run lint` 0 erros; `npm run format:check` OK; checks visuais (contrast 27/27, legibility 52/52, compat 0, store OK).

**Pendente / não verificado:** imagem do canal no emulador Tizen (tela preta; confirmar na TV real); TV real `UN50AU7700GXZD` (não respondeu em `192.168.18.10:26101`). Credenciais reais não foram gravadas no repositório.

---

## BLOCO 25 — Ponto claro no meio da tela na TV real (29/12/2026)

**Sintoma:** na TV `UN50AU7700GXZD`, um ponto claro/azulado arredondado (~40×70 px na tela) fica no meio da tela em Filmes, Séries e TV ao Vivo, inclusive por cima do vídeo (foto da usuária: forma de pílula vertical, bordas nítidas, preenchimento uniforme, sem animação visível).

**Diagnóstico:** nenhuma tela do app desenha esse elemento. Conferido no código: os únicos elementos fixos/centralizados são `.toast` (rodapé, `bottom: 6vh`), `.modal-backdrop`, `.topbar`, `.player__spinner` (anel de 3,2 rem) e `.offline-banner`; o `.caret` da busca tem 2 px de largura e só existe na tela de busca. Não há `<input>`/`contenteditable` (cursor de texto) e nenhum handler de mouse/ponteiro desenha cursor. O app é navegado só pelo controle.

**Causa provável:** ponteiro (cursor de mouse) desenhado pela própria TV. O `config.xml` não declarava `pointing-device-support`, e o valor padrão depende do modelo/firmware (2021+ passou a `disable` só depois de julho/2023). O ponteiro do Tizen fica parado no centro quando o controle não move ponteiro.

**Correção:** `apps/tizen/config.xml` agora declara explicitamente `pointing-device-support="disable"` no `<tizen:setting>` (documentação Samsung: `tizen:setting pointing-device-support='disable'` desliga ponteiro e mouse no app). Nada muda para o controle remoto.

**Verificação:** `npm run build` OK; `npm run package:tizen` OK; `.wgt` reempacotado e assinado com o perfil `LeveSamsung` (`dist/LeveIPTV.wgt`, 581.885 bytes, 29/12/2026 07:19). `config.xml` empacotado contém a linha nova (conferido por `grep`).

**Pendente / não verificado:** instalar e abrir na TV real. Em 29/12/2026, 07:22, a TV respondeu ao ping mas não aceitou `sdb connect 192.168.18.10:26101` e as portas 8001/26101 estavam fechadas (TV em espera/desligada). Se o ponto continuar depois da instalação, a causa é externa ao app (ponteiro do sistema preso ou defeito de painel): testar com a TV no sintonizador normal ou em outro app; desligar a TV na tomada por 1 minuto; remover receptor de mouse/teclado USB.

**Novo teste (29/12/2026, 07:33):** .wgt instalado na TV (novo endereço `192.168.18.12`; `install completed`, `pid 1376`) e o ponto continuou. A usuária enviou foto da tela de abertura do **Prime Video** (outro app, fora do LeveIPTV) com o mesmo ponto claro de ~40×70 px perto do centro, logo abaixo do logo "prime".

**Conclusão:** o ponto não é do app. O app tem só `player__spinner` central (anel), e ele aparece igual em app de terceiro. É o ponteiro (cursor) do sistema da TV parado no centro, ou defeito do painel. O `pointing-device-support="disable"` fica no `config.xml` (correto para app só de controle), mas não remove um ponteiro do sistema.

**Como resolver na TV (fora do app):** remover receptor de mouse/teclado USB e dispositivos Bluetooth pareados; em `Configurações > Geral > Gerenciador de Dispositivos Externos` conferir mouse/teclado; desligar a TV na tomada por 1 minuto; se o ponto aparecer no menu da própria TV, rodar `Suporte > Cuidados com o dispositivo > Autodiagnóstico > Teste de imagem` (aponta defeito de painel).

### BLOCO 26 — Consulta remota ao app na TV real (29/12/2026, 09:05)

Método: build temporário que enviava o DOM ao PC por `fetch`/imagem (webhook.site e depois ntfy.sh), instalado na TV (192.168.18.12).

**Medido na TV:** `window.innerWidth x innerHeight` = **1920x1080**, `devicePixelRatio` 1, navegador Tizen 6.0 (Chromium 76). No Início, `document.elementsFromPoint(960, 540)` devolve só elementos largos e transparentes (`div.section-title` 1728x46 "Continuar assistindo", `div.hero__shade` 1920x480, `span.card__poster` 428x248 com `background rgb(238, 244, 251)`). **Nenhum elemento pequeno e pintado perto do centro.**

**Limitação encontrada:** as versões com `import` de `navigation/router`/`store` no módulo de diagnóstico não enviaram nada da TV (tela provavelmente em branco); as versões anteriores (sem esses imports) enviavam. O `import` foi removido e o app voltou ao build limpo (581.885 bytes), instalado e aberto na TV.

**Cor da mancha nas fotos:** branco azulado, compatível com a cor de imagem `rgb(238, 244, 251)` do app e com o spinner `.player__spinner` (3,2 rem ≈ 51-58 px em 1920). Não confirmado: o diagnóstico não chegou com o player aberto (não foi possível navegar até ele pela rede; `sdb shell` bloqueia teclas/ps/captura).

---

## BLOCO 27 — Ponto claro no centro do player: marcador do objeto AVPlay (29/12/2026, 10:33)

**Problema:** depois de mover o `.player__spinner` para o canto, a usuária informou que o ponto continuou no meio da tela ao assistir filme/série/canal. A foto do vídeo em reprodução (com legenda) mostra o ponto durante a reprodução estável, quando o spinner já não é renderizado (`snapshot.buffering` falso) — logo não era o spinner.

**Causa:** o ponto é o marcador cinza ("grey dot") que o plugin nativo do `<object type="application/avplayer">` desenha no centro da caixa do objeto. O app cria esse objeto em tela cheia (`avplay.ts`) e deixa a página transparente para o vídeo do plano nativo aparecer; o marcador do plugin fica visível no centro (960x540). É o mesmo defeito relatado em `github.com/screentinker/screentinker/issues/1253` e corrigido em `pull/1254`: o Tizen não aplica o atributo `style` nesse `<object>`, então o layout precisa vir da folha de estilo.

**Correção:**
- `apps/web/src/player/avplay.ts`: o objeto criado no Tizen recebe a classe `avplay-surface` em vez de `style.cssText` inline (`type="application/avplayer"` e `aria-hidden` mantidos).
- `apps/web/src/theme/global.css`: nova regra `object.avplay-surface` com `position: fixed; top: 0; left: 0; width: 100%; height: 100%; z-index: 0; opacity: 0; background: transparent; border: 0; pointer-events: none;`. O vídeo continua no plano nativo do AVPlay (`setDisplayRect` em tela cheia); a opacidade 0 esconde só o desenho do plugin.
- `.player__spinner` permanece no canto (2,5vw / 3vh), fora do centro.

**Verificação:** `npm run typecheck` 0; `npm run build` OK (CSS gerado com `object.avplay-surface{...opacity:0...}`); `npm run package:tizen` OK; `dist/LeveIPTV.wgt` (581.798 bytes, 29/12/2026 10:33) instalado na TV (`install completed`) e aberto (`successfully launched pid = 2393`, DUID `P7CJJ2SSUB3DW`).

**Pendente / não verificado:** conferência visual na tela da TV (não houve captura/tela); confirmar que o ponto sumiu ao abrir filme/série/canal e que a imagem continua aparecendo normalmente.

---

## BLOCO 28 — Categorias de Filmes e Séries na lateral (29/12/2026, 10:45)

**Pedido:** na aba Filmes e Séries, as categorias ficavam em chips na parte de cima; a usuária quis a lista do lado, igual ao TV ao Vivo.

**Correção:**
- `apps/web/src/theme/global.css`: novas regras `.browse`, `.browse__groups` (coluna de 14rem com borda à direita, rolagem própria, mesma largura da lista do TV ao Vivo) e `.browse__content` (grade à direita com rolagem própria). Reaproveita `.group-item` na lista lateral.
- `apps/web/src/App.tsx`: `screen--fixed` também nas abas `movies` e `series`, para a rolagem externa ficar desligada (como em `live`) e o cabeçalho não sair da tela.
- `apps/web/src/screens/Movies.tsx` e `Series.tsx`: categorias passam para `.browse__groups` à esquerda (item "Todos" + categorias), com `.browse__content` à direita para título, ordenação (só em Filmes) e a grade. A rolagem da grade volta ao topo ao trocar de categoria.

**Verificação:** `npm run typecheck` 0; `npm run build` OK (CSS gerado com `.browse__groups{flex:0 0 14rem;...}`); `npm run package:tizen` OK; `dist/LeveIPTV.wgt` (581.975 bytes, 29/12/2026 10:45) instalado na TV (`install completed`) e aberto (`successfully launched pid = 2616`).

**Pendente / não verificado:** conferência visual na tela da TV (não houve captura/tela); confirmar lista lateral e rolagem em Filmes e Séries.

---

## BLOCO 29 — Capas de filmes e séries em letras (Tizen: imagem em blob) (29/12/2026, 11:18)

**Problema:** na TV real, os cards de Filmes e Séries mostravam as iniciais do título no lugar do pôster.

**Diagnóstico medido na TV (Tizen 6.0, 1920x1080):** o catálogo tem 44.630 filmes (43.016 com logo) e 7.644 séries (7.628 com logo). As URLs das capas carregam normalmente por `<img>` direto e por `fetch` CORS 200 (testados um filme em `image.tmdb.org`, uma série em `m.media-amazon.com` e um canal em `i.ibb.co`). O mesmo pedido convertido em `URL.createObjectURL(blob)` dá `img-error` nos três testes, embora o blob tenha conteúdo e o CacheStorage guarde a resposta.

**Causa:** o `AppImage` sempre usava o blob devolvido por `loadCatalogImage` (fetch + CacheStorage). No widget Tizen em `file://`, `<img src="blob:...">` não carrega; o `onError` caía no fallback de iniciais.

**Correção:** `apps/web/src/components/AppImage.tsx`: no Tizen (`platform === 'tizen'`), a imagem usa direto a URL original, sem blob. Em qualquer plataforma, se o blob falhar, o `onError` tenta a URL original antes de desistir. Capas, logos de canal, hero e pôster de detalhe usam o mesmo componente, então todos foram corrigidos juntos. Itens sem URL de imagem no provedor (cerca de 3,6% dos filmes e 16 séries) continuam com as iniciais.

**Verificação:** `npm run typecheck` 0; ESLint sem erros nos arquivos alterados; `npm run package:tizen` OK; `dist/LeveIPTV.wgt` (582.038 bytes, 29/12/2026 11:18) instalado (`install completed`) e aberto na TV (`successfully launched pid = 2054`). Build temporário de diagnóstico removido (`diag.ts`, servidor local e log).

**Pendente / não verificado:** conferência visual na tela da TV (não houve captura/tela); confirmar as capas em Filmes e Séries e ao rolar novas linhas.

## BLOCO 30 — Desempenho: navegação, rolagem, capas e busca (29/12/2026)

**Problema:** a interface ficava lenta ao andar com o controle, rolar Filmes/Séries, trocar de categoria e digitar na busca.

**Causas encontradas:**
- `navigation/spatial.ts`: a cada tecla, `focusables()` chamava `getComputedStyle` e `getBoundingClientRect` em todos os itens da tela (cards já montados podem passar de centenas), forçando recálculo de estilo em cada passo.
- `AppImage`: no Tizen (Chromium 76) o atributo `loading="lazy"` não existe; todas as capas montadas na grade baixavam de uma vez.
- `Movies`/`Series`: ordenar e filtrar até 44 mil filmes com `localeCompare` a cada troca de categoria/ordenação.
- `packages/core/src/search.ts`: a cada letra digitada normalizava os ~55 mil nomes de novo (o cache global guardava só 8 mil) e usava `split(' ')` por item.
- Cards com `contain: layout style` para isolar layout/pintura na rolagem.

**Correção:**
- `spatial.ts`: `isVisible` sem `getComputedStyle` (checa só containers ocultos conhecidos + tamanho do retângulo); `moveFocus` lê cada retângulo uma vez e considera primeiro os itens a até uma tela de distância, usando os distantes só se necessário.
- `AppImage.tsx`: no Tizen a `<img>` só é criada quando o card chega a 600 px da tela (IntersectionObserver), com o mesmo fallback de iniciais.
- `data/sort.ts` (novo): listas ordenadas e filtradas por categoria guardadas em cache por catálogo; `Movies.tsx` e `Series.tsx` usam o cache e `Intl.Collator`.
- `search.ts`: índice normalizado criado uma vez por catálogo; pontuação sem `split`.
- `global.css`: `contain: layout style` em `.card` e `.channel`.

**Verificação:** ESLint 0 nos arquivos alterados; `npm run typecheck` 0; `npm run package:tizen` OK; `dist/LeveIPTV.wgt` instalado e aberto na TV. Tempo real na TV não foi medido (sem captura de tela).

## BLOCO 31 — Lentidão real na TV: causas medidas e correção (29/12/2026, ~15h)

**Relato:** depois do BLOCO 30 o app ficou ainda mais lento para acessar as telas, navegar e rolar.

**Método (medido na TV `UN50AU7700GXZD`, Tizen 6.0, 1920x1080, 4 núcleos):** build temporário de diagnóstico dentro do app, que dirigia a própria interface (cliques e teclas `ArrowDown`/`ArrowRight` sintéticos), cronometrava cada ação (tempo síncrono + 2 quadros até pintar) e enviava os números por POST em `http://ntfy.sh/<tópico>`; o PC lia os resultados. `performance.now` + `PerformanceObserver('longtask')` identificaram as tarefas longas. Vários testes A/B na mesma sessão, alterando regras CSS já carregadas (o Tizen bloqueia `<style>` inline por CSP — tentativas com `<style>` inline não valiam como teste). Build de diagnóstico removido ao final.

**Medido antes (BLOCO 30):**
- abrir Filmes: 3,1 s na 1ª vez (0,9 s depois) — `moviesForGroup` reordenava 44.630 filmes com `Intl.Collator`;
- seta na grade de Filmes: mediana 479 ms (até 1,3 s);
- seta na lateral de categorias: 62–489 ms; abrir Séries 724 ms; TV ao Vivo 628 ms; Buscar 601 ms; voltar ao Início 1,4 s;
- abrir TV ao Vivo: tarefa de 378 ms (`groupProgrammesByChannel` em 30 mil programas);
- Busca: 1,26 s na 2ª letra (índice normalizado dos ~55 mil nomes) e 194–396 ms por letra;
- trocar categoria em Filmes: 936 ms.

**Causas encontradas (A/B na TV):**
1. **Animação de foco:** a transição de 150 ms de `transform: scale(1.04)` + `box-shadow` em `:focus` custava 300–700 ms por quadro (o `focus()` sozinho levava 423–606 ms até pintar). Com o CSS desligado, o mesmo foco levava ~17 ms. Tirar a transição ou o transform deixava rápido; só tirar a sombra deixava 148 ms.
2. **Sombra + canto arredondado/recorte nos cards:** cada repintura da grade custava 250–600 ms; sem `box-shadow` nos cards caiu para 113 ms; sem `border-radius`/`overflow` também 113 ms. Com os dois, o pico voltava.
3. **Reordenação de 44 mil filmes** (`Intl.Collator`) na 1ª abertura de Filmes: ~2 s.
4. **Índice de busca** dos 55 mil nomes: ~1,26 s.
5. **Custo de montar cards:** ~15–20 ms por card na TV (Home com 69 cards, grade com 24, TV ao Vivo com 24 canais).
6. **EPG:** agrupar 30 mil programas por canal na abertura do TV ao Vivo: ~0,4 s.
7. **Capas do TMDB em 600x900** (`w600_and_h900_bestv2`) para cards de 280x420: cada capa nova custava ~100–250 ms de decodificação na TV.

**Correção:**
- `theme/global.css`: foco estático (`outline: 4px solid var(--brand-focus); outline-offset: -3px;`) sem `transform`/`box-shadow`/transição em `:focus` (nav, botões, chips, itens de grupo, canais, episódios, ajustes, opções, teclas, botões do player, linha "ver tudo"); `outline-color` branco em itens de fundo azul (`nav__item`, `btn--primary`, `group-item`, `key`, `row__more`, `player__btn`, chip marcado). `.card` sem `box-shadow` e sem `overflow: hidden` (o pôster mantém os cantos de cima arredondados por `border-radius`); `.key` sem sombra; `.hero__art` sem `filter: saturate()`.
- `data/sort.ts`: "A–Z" usa a ordem do catálogo (já ordenado em `sortCatalog`); só "Ano"/"Adicionados" ordenam (comparação numérica).
- `packages/core/src/search.ts`: índice normalizado em segundo plano (`warmSearchIndex`, pedaços de 700 nomes em `requestIdleCallback`, chamado em `store.ts` ao carregar o catálogo); `searchCatalog` pontua em `Uint8Array`, escolhe por faixa de pontuação e guarda só os 15 melhores empates (sem ordenar milhares com `localeCompare`, sem alocar objeto por resultado).
- `packages/core/src/parse/xmltv.ts`: `groupProgrammesByChannel` memorizado por lista (WeakMap) e aquecido em tempo ocioso em `store.ts`.
- `components/AppImage.tsx`: um único `IntersectionObserver` compartilhado (antes um por card), margem de 900 px.
- `components/Card.tsx`: `thumbUrl` troca a capa do TMDB para `w342` (342x513 cobre o card 280x420).
- `components/PosterGrid.tsx`: `GRID_PAGE` 24 → 15; `screens/Live.tsx`: `CHANNEL_PAGE` 24 → 12; `screens/Home.tsx`: 6 filmes/séries, 5 canais, 5–6 nas demais linhas (Home ~38 cards em vez de 69); `screens/Search.tsx`: 15 resultados.

**Medido depois (mesma sequência, na TV):**
- abrir Filmes 300 ms (era 3,1 s); lateral 30–37 ms (era 62–489); 1º card 35 ms; seta na grade: mediana 115 ms, 27–261 ms (era mediana 479, até 1,3 s); trocar categoria 680 ms (era 936);
- abrir Séries 130 ms (era 724); seta na grade de séries 99 ms; categoria de séries 221 ms; abrir TV ao Vivo 417 ms (era 628); lateral 24–34 ms; canais 59 ms (era 44–254);
- abrir Buscar 200 ms (era 601); digitar: 133–277 ms por letra (era 1,26 s + 194–396); setas nos resultados 25 ms;
- voltar ao Início 230 ms (era 1,4 s); setas na Home 23–116 ms (picos de 364–834 ms quando capas novas chegam/decodificam).

**Restante / limitações:** a Home fica pronta ~8,6–10,3 s após abrir o app (leitura do catálogo de 44 mil itens do IndexedDB — não mudou); ainda há picos de 200–400 ms quando uma linha nova de capas é decodificada na TV e a troca de categoria na grade leva ~680 ms (monta 15 cards + capas). Nada disso foi conferido visualmente na tela (sem captura).

**Verificação:** `npm run typecheck` 0; ESLint 0 erros nos arquivos alterados; `npx vitest run` OK (core, 42 testes); `npm run package:tizen` OK; build limpo (sem diagnóstico) instalado e aberto na TV; `sdb kill-server` ao final; temporários removidos.

## BLOCO 32 — Voltar do detalhe/player mantém a categoria e o item selecionados (29/12/2026, ~15h40)

**Relato:** na lateral esquerda (categorias de Filmes/Séries/TV ao Vivo) a navegação estava boa, mas ao ir para os conteúdos, abrir um filme/série/canal e voltar, a tela recomeçava em "Todos" (início de tudo) e o foco ia para o primeiro item da lateral — a aba anterior não ficava selecionada.

**Causa:** a categoria selecionada (`group`), a ordenação, o termo da Busca, o lote montado (quantos cards/canais existem no DOM) e a rolagem eram `useState`/estado local das telas. Ao abrir o detalhe ou o player a tela é desmontada; ao voltar, era remontada do zero e o `focusFirst` do app focava o primeiro item com `data-autofocus` ("Todos"). O roteador também não guardava qual item estava focado.

**Correção:**
- `navigation/viewState.ts` (novo): guarda a categoria/ordenação de Filmes, a categoria de Séries e de TV ao Vivo, o termo da Busca (sinais fora dos componentes) e, por tela, o item focado (`data-focus-key` estável ou, sem ele, a posição entre os focáveis), a rolagem de `#screen`, `.browse__content`, `.browse__groups`, `.live__channels`, `.live__groups` e o lote montado (grade/canais). `resetViews()` limpa tudo quando o perfil/lista muda.
- `navigation/router.ts`: `navigate`, `replace`, `back` e `resetTo` chamam `captureView` antes de trocar de rota.
- `App.tsx`: ao trocar de tela, `restoreView` repõe rolagem e devolve o foco ao item anterior; só sem memória usa `focusFirst`. Efeito em `activeProfileId` chama `resetViews`.
- `components/Focusable.tsx` (+ `Button`, `Card`, `MediaCard`, `ChannelCard`, `Row`): novo `focusKey` → `data-focus-key`. Chaves: `group:<categoria>`, `sort:<modo>`, `card:<id>`, `card:continue|live|movies|series|fav|recent:<id>`, `channel:<id>`, `guide:<id>`, `hero:watch|fav`, `more:<título>`, `live:more`.
- `screens/Movies.tsx`, `Series.tsx`, `Live.tsx`: categoria/ordenação vêm de `viewState` (validada contra o catálogo; categoria que sumiu volta para "Todos"); a rolagem só zera quando a categoria muda de verdade (ref do grupo anterior), não ao montar; `PosterGrid` e canais guardam o lote por chave (`movies:<grupo>:<ordem>`, `series:<grupo>`, `live:<grupo>`).
- `screens/Search.tsx`: termo guardado em `searchView` (voltar do detalhe/player mantém a busca e os resultados).

**Medido na TV (build temporário que dirigia o app e enviava JSON por ntfy; removido depois):**
- Filmes: escolhida a categoria "(L) Apple", foco no card "A Dama de Vermelho" (`card:movie:400621`), rolagem 150 → detalhe → player → Voltar (detalhe) → Voltar: tela Filmes com "(L) Apple" ainda selecionada, mesmo card focado e rolagem 150. Ir ao Início e voltar a Filmes pelo TopBar: mesma categoria e mesmo card.
- TV ao Vivo: categoria "+18 Adultos", foco no canal "Playboy TV FHD" (`channel:channel:57497`) → player → Voltar: tela TV ao Vivo com "+18 Adultos" selecionada e o mesmo canal focado.
- Início: foco no card "¡Ay, mi madre!" → detalhe → Voltar: mesmo card focado.

**Verificação:** `npm run typecheck` 0; ESLint 0 erros; `vitest run` 142 testes OK; `.wgt` limpo (sem diagnóstico) gerado, instalado e aberto na TV; `sdb kill-server`; temporários removidos.

## BLOCO 33 — Pacote assinado com certificado Samsung para a loja (29/12/2026, 16:38)

**Pedido:** gerar o arquivo com certificado Samsung para subir no Samsung Seller Office, sem trabalho manual.

**Gerado:** `npm run package:tizen` (perfil ativo `LeveSamsung`) refez o build web e assinou `dist/LeveIPTV.wgt` (587.833 bytes, SHA-256 `4087737e89d848d57fe2128131bd46e6e01d89e69472c687359e9719dc21eb61`). O pacote tem `author-signature.xml` com o certificado de autor `CN=LeveIPTV`, emitido por `Samsung VD Author CA` (válido até 26/12/2027, SHA-256 `B8:37:83:AA:55:69:33:26:D1:9C:F0:D1:0B:AF:BC:A7:52:5F:DD:3E:E0:F6:32:3D:AB:40:38:2E:A9:52:57:86`), e `signature1.xml` com o distribuidor `CN=TizenSDK`, emitido por `VD DEVELOPER Public CA Class` (DUID `P7CJJ2SSUB3DW`). Conferido por script: os certificados dentro do `.wgt` são idênticos a `author.crt`/`distributor.crt`; `config.xml` com `id="LeveIPTV00.LeveIPTV"` e `version="1.0.0"`.

**Para a loja:** o DUID do distribuidor só limita o sideload na TV; no publish o Seller Office reassina o pacote com o distribuidor oficial (fonte: guia Samsung/OTTEngine consultado em 29/12/2026). O upload é o próprio `dist/LeveIPTV.wgt`. Documentado em `docs/PUBLISHING.md`.

**Pendente / não verificado:** o upload e a revisão no Samsung Seller Office dependem da conta Samsung `welitonsilvabarbosa7@gmail.com` no site (não automatizável aqui); também não foi instalado nesta rodada na TV real.

## BLOCO 34 — Lista M3U gigante travando a TV Tizen na Home (31/12/2026)

**Relato:** ao abrir o app com a lista M3U do provedor (VIP), carregou só a linha "Canais ao vivo" (cartões "SÉRIES ATUALIZADAS…", "FUTEBOL - JOGOS DO…", grupo "Área do Cliente"), demorou e a interface ficou sem resposta ao controle.

**Causas medidas:** a lista VIP tem **135,6 MB e 542.792 entradas** (2.813 canais `.ts` no início, depois ~540 mil filmes `.mp4`). O app baixava 12 MB e montava **51.592 itens** numa única tarefa síncrona (`parseM3U` 0,85 s + `loadCatalog` 1,3 s num PC; na TV multiplica), gravava 13,5 MB no IndexedDB antes de mostrar a Home e, pior, classificava `.mp4` de grupos sem "Filme" no nome ("Exclusivo", "Drama", "Lançamentos 2025") como **canais ao vivo** (44.893 "canais", 6.431 filmes).

**Correção:**
- `packages/core/src/parse/m3u.ts`: `M3uStreamParser` incremental (lê pedaços do download, sem `split`); `parseM3U` usa o mesmo parser.
- `apps/web/src/data/repository.ts`: `fetchM3uEntries` baixa e lê ao mesmo tempo, parando em 15 mil entradas ou 12 MB (sem baixar o resto da lista), cede o thread a cada 40 ms e mantém as 3 tentativas anti-cache; `catalogFromM3U` assíncrono (lote de 1.500 entradas); cache do catálogo gravado depois de devolver a Home (não bloqueia a tela); `validateProfile` usa o mesmo leitor.
- `MAX_M3U_ENTRIES = 15_000` (era 60.000); arquivos `.mp4/.mkv/.avi/.mov/.webm/...` viram filmes mesmo em grupo sem "Filme".
- `apps/web/src/i18n/index.ts`: aviso de lista parcial agora diz que o app mostra os primeiros itens para a TV continuar rápida (pt/en/es).
- Versão 1.0.3 (`apps/tizen/config.xml`, `Settings.tsx`).

**Verificado:** cópia real dos primeiros 12 MB processada com o código novo: **2.557 canais + 12.204 filmes + 239 séries, `truncated: true`, catálogo 3,65 MB** (era 13,5 MB), 0,96 s no PC; download real para no teto de 15 mil entradas (~3,5 MB). Typecheck 0; testes de `m3u.test.ts` e `repository.test.ts` OK (inclui classificação `.mp4`/`.ts`, teto de entradas e anti-cache). **Não verificado na TV Tizen real** (sem acesso ao aparelho).
