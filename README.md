# LeveIPTV

Aplicativo de IPTV para Smart TV — **LG webOS, Samsung Tizen, Android TV, Amazon Fire TV, TCL (Google TV), Hisense VIDAA, Roku** e navegador — com TV ao vivo, filmes e séries a partir da **sua** lista M3U ou conta Xtream Codes.

- Interface clara (`#F5F8FC`), 100% navegável só com o controle remoto
- Base web única em **Preact + TypeScript + Vite**; no **Tizen** o vídeo vai para o AVPlay e no **Android TV** para o Media3/ExoPlayer (atrás da WebView); no webOS e no navegador, player HTML5 com `hls.js` carregado sob demanda
- Compilado para **Chromium 53** (webOS 4.0 / Tizen 5.5): `gap`, `grid`, `inset`, `aspect-ratio`, `color-mix` e `clamp` não são usados no CSS final
- Catálogo e EPG em **IndexedDB**; M3U com teto de 12 MB / 60 mil entradas, EPG com teto de 30 MB / 30 mil programas e parse do XMLTV em blocos (sem travar a TV)
- Guia de programação por canal e **catch-up** dos programas anteriores em contas Xtream com arquivo
- Imagens com fila de 6 downloads simultâneos, cache em disco e fallback para CDNs sem CORS
- Lista de servidores atualizável por [`apps/web/public/servers.json`](apps/web/public/servers.json), com lista embutida de fallback; login e troca de servidor classificam a falha e mostram **Detalhes** por tentativa (URL sem senha, status HTTP, tempo)
- Ativação opcional por MAC (Tizen), ANDROID_ID (Android TV) ou código da TV via Supabase: a TV mostra o código quando não está cadastrada e só abre o app quando o aparelho está ativo no painel — veja [Ativação por MAC e painel de TVs](docs/ATIVACAO-SUPABASE.md)
- Conta e estado visíveis (`Ativa`, `Teste`, `Expirada`, `Bloqueada`); conta expirada/bloqueada/certificado inválido têm mensagem própria
- Parsers próprios de M3U e XMLTV, cache local com TTL, EPG, favoritos e histórico **por perfil**, continuar assistindo, controle parental por PIN (exige o PIN atual para desligar ou alterar) e por categoria

> O LeveIPTV não hospeda conteúdo. A fonte (lista/credenciais) é do usuário e fica apenas no aparelho.

## Começar

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm test           # 142 testes (parsers, Xtream, cache/IDB, EPG, legendas, player, categorias, catch-up, imagens, conexão, servidores, ativação e conta)
npm run typecheck  # TypeScript estrito nos dois pacotes
npm run lint       # ESLint (0 erros)
npm run build      # build de produção em apps/web/dist
npm run check:contrast && npm run check:legibility && npm run check:compat
npm run test:e2e   # 19 fluxos Playwright (requer npx playwright install chromium)
npm run check:store
```

Na primeira execução, o onboarding abre direto no **login do painel** (usuário e senha) com os DNS do provedor; logo abaixo ficam **Entrar com link M3U** e **Ver demonstração** (streams públicos de teste) para quem não usa conta Xtream. Um aviso lembra que provedores HTTP trafegam dados sem criptografia.

## Versão online (GitHub Pages)

Cada push na branch `main` publica o site pelo workflow [`.github/workflows/pages.yml`](.github/workflows/pages.yml):

- App web: <https://weliton7.github.io/IPTV/>
- Painel de TVs: <https://weliton7.github.io/IPTV/admin/>

Para preencher o app e o painel com o Supabase, cadastre os secrets `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` em **Settings → Secrets and variables → Actions** do repositório. Sem eles, o app web abre no fluxo normal (login manual, M3U e demonstração) e o painel pede URL e chave na tela de login.

> O site fica em HTTPS. O navegador bloqueia chamadas e streams HTTP do provedor (conteúdo misto); use um provedor HTTPS no navegador ou o pacote instalado na TV.

## Testar na TV LG

O pacote já sai pronto em `dist/br.com.leveiptv.app_1.0.0_all.ipk` — **≈ 574 KB** (587.504 bytes), sem assinatura, para Developer Mode (no webOS o vídeo usa o player HTML5/HLS):

```bash
npm run package:webos      # build + ares-package
npx ares-setup-device      # IP da TV, porta 9922 e passphrase do Developer Mode
npx ares-install --device tv dist/br.com.leveiptv.app_1.0.0_all.ipk
npx ares-launch --device tv br.com.leveiptv.app
npx ares-inspect --device tv --app br.com.leveiptv.app   # logs e memória
```

Na TV, ative o app **Developer Mode** (LG Content Store) com o mesmo IP da rede e a passphrase exibida. Para publicar na loja, o `.ipk` precisa ser assinado no **LG Seller Lounge** — o pacote local não serve para distribuição.

## Conexão padrão do provedor

A lista efetiva vem de [`apps/web/public/servers.json`](apps/web/public/servers.json) (mesma origem, com `updatedAt` e validada por `loadProviderServers`); se o arquivo faltar ou for inválido, vale a lista embutida em [`apps/web/src/config/servers.ts`](apps/web/src/config/servers.ts). O cliente escolhe o servidor e informa apenas o **usuário e a senha criados no painel**:

| Opção | Endereço |
|---|---|
| DNS 1 (padrão) | `http://whdhehshe.top` |
| DNS 2 | `http://qualquerdnsok.shop` |
| DNS 3 | `http://28xbwo37x.top` |
| Alternativo | `http://37274eyrw.shop` |

Se o endereço não tiver porta, o app tenta primeiro a porta padrão e só sonda as portas usuais de painéis Xtream (8080, 25461, 2095, 2082, 2086, 8000, 8880) se ela falhar por rede/timeout — uma resposta HTTP (404, 526), página HTML ou credenciais já encerram a descoberta com a causa real. A base que responder fica salva no perfil. Para trocar ou acrescentar DNS sem nova versão, edite `public/servers.json`; o comportamento de cada mensagem está em [Diagnóstico de conexão](docs/DIAGNOSTICO-CONEXAO.md).

> **Verificado em 07/11/2026 com uma conta real:** DNS 1, 2 e 3 autenticam na porta 80 (`auth: 1`, `Active`) e devolvem 2.966 canais, 33.738 filmes e 11.292 séries. Na prática use o **DNS 1**: os DNS 2 e 3 redirecionam para HTTPS e o navegador rejeita o TLS deles (`ERR_SSL_VERSION_OR_CIPHER_MISMATCH`). O alternativo (`37274eyrw.shop`) devolve a página do painel XUI em vez da API.
>
> **Revalidado em 27/12/2026 com outra conta real:** DNS 1, 2 e 3 respondem `auth: 1`, `Active`; o catálogo traz 2.816 canais, 44.562 filmes e 7.629 séries, e a lista M3U TS em `get.php` do DNS 1 só responde quando vai com cache-buster (`&_=`) — o app já repete com `_=` (2.817 canais TS, 106 grupos; o stream `.ts` responde 200 `video/mp2t`). O alternativo segue devolvendo o HTML do painel XUI.

## Ativação por MAC e painel de TVs (opcional)

Para quem vende o acesso e precisa liberar cada TV:

```bash
npm run admin        # painel de TVs e servidores em http://127.0.0.1:5174
```

1. Rode [`supabase/schema.sql`](supabase/schema.sql) no SQL Editor do Supabase.
2. Crie o administrador no Supabase Auth e desligue o cadastro público.
3. Copie `apps/web/.env.example` para `apps/web/.env.local` com `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
4. Cadastre o servidor e a TV no painel e gere o pacote com `npm run package:tizen` (ou `npm run package:android`); o empacotador refaz o build web para gravar as chaves.

O código do aparelho é o MAC no Tizen (ou o DUID), o `ANDROID_ID` no formato `ATV-...` no Android TV e um `TV-XXXXXXXX` guardado no aparelho nas demais plataformas. Para conferir o Supabase real, rode `node scripts/test-supabase.mjs` com o administrador no ambiente. Sem as variáveis o app abre no fluxo normal (login manual, link M3U e demonstração). Passo a passo, teste e notas de segurança em [docs/ATIVACAO-SUPABASE.md](docs/ATIVACAO-SUPABASE.md).

## Estrutura

```
apps/
  web/          UI compartilhada (Preact + TS + Vite)
    src/
      components/   Card, Row, Focusable, Skeleton, Modal, teclado virtual…
      screens/      Home, Filmes, Séries, TV ao Vivo, Busca, Detalhe, Configurações, Player
      navigation/   navegação espacial por D-pad + roteador com pilha de Voltar
      player/       adaptadores AVPlay (Tizen), Media3 nativo (Android TV) e HTML5/HLS
      data/         repositório (M3U, Xtream, EPG), cache, persistência, demonstração
      theme/        tokens de design e estilos
      i18n/         pt-BR (padrão), en, es
  webos/        appinfo.json, ícones e splash para .ipk
  tizen/        config.xml, ícones e splash para .wgt
  admin/        painel de TVs e servidores (HTML/CSS/JS puro, Supabase)
  androidtv/    projeto Android TV (WebView + Media3/ExoPlayer + leanback)
  firetv/       casco Android para Amazon Fire TV (reutiliza androidtv)
  tcl/          casco Android para TV TCL Google TV (reutiliza androidtv)
  vidaa/        app HTML5 Hisense VIDAA (manifest.json, ícones)
  roku/         canal nativo Roku (SceneGraph/BrightScript)
packages/core/  modelos, parsers M3U/XMLTV, cliente Xtream, cache, busca e progresso
scripts/        geração de ícones e empacotamento por plataforma
supabase/       schema.sql (tabelas, RLS e RPC de ativação)
docs/           arquitetura, build, publicação, QA, riscos e textos de loja
```

## Documentação

- [Arquitetura](docs/ARCHITECTURE.md)
- [Build e assinatura](docs/BUILD.md)
- [Publicação nas lojas](docs/PUBLISHING.md)
- [Checklist de QA](docs/QA.md)
- [Riscos técnicos](docs/RISKS.md)
- [Auditoria contra a especificação](docs/AUDITORIA-SPEC.md)
- [Correções aplicadas](docs/CORRECOES.md)
- [Diagnóstico de conexão](docs/DIAGNOSTICO-CONEXAO.md)
- [Ativação por MAC e painel de TVs](docs/ATIVACAO-SUPABASE.md)
- [Plataformas de TV no Brasil](docs/PLATAFORMAS-BR.md)
- [Textos de loja (pt-BR)](docs/STORE.md)
- [Política de privacidade](docs/legal/privacidade.md) · [Termos de uso](docs/legal/termos.md)

## Plataformas

| Plataforma | Artefato | Estado |
|---|---|---|
| LG webOS 4.0+ | `.ipk` | Gerado em `dist/br.com.leveiptv.app_1.0.0_all.ipk` (≈ 574 KB); instalar em Developer Mode com `ares-install`. Build legado garante execução no Chromium 53. Player HTML5 + hls.js (o pacote `webOSTV.js` não traz AVPlay) |
| Samsung Tizen 5.5+ | `.wgt` assinado | `npm run package:tizen` gera `dist/LeveIPTV.wgt` (≈ 577 KB, perfil Samsung `LeveSamsung` para a TV real) e, quando o perfil local `LeveDevEmu` existe, `dist/LeveIPTV-emulador.wgt` (emulador TV 7.0). `npm run tizen:emulator` refaz os pacotes, instala o do emulador em `emulator-26101` e abre o app. Player AVPlay com fallback HTML5 |
| Android TV | `.aab` / `.apk` | Casca WebView + Media3/ExoPlayer + leanback. `npm run package:android` gera `dist/LeveIPTV-android-tv.aab` (release assinado, 4.206.585 bytes) e o APK de release assinado fica em `apps/androidtv/app/build/outputs/apk/release/app-release.apk` (5.613.584 bytes, copiado para `dist/LeveIPTV-android-tv.apk`); a assinatura exige o keystore local (veja [Build e assinatura](docs/BUILD.md)) |
| Amazon Fire TV (Fire OS) | `.apk` | Novo em `apps/firetv`: reutiliza o casco Android TV, manifesto `amazon.hardware.fire_tv` e `applicationId br.com.leveiptv.firetv`; `npm run package:firetv` gera o APK de release assinado. Veja [Plataformas de TV no Brasil](docs/PLATAFORMAS-BR.md) |
| TCL (Google TV / Android TV) | `.aab` | Novo em `apps/tcl`: reutiliza o casco Android TV, manifesto Google TV e `applicationId br.com.leveiptv.tcl`; `npm run package:tcl` gera o AAB de release assinado. Veja [Plataformas de TV no Brasil](docs/PLATAFORMAS-BR.md) |
| Hisense VIDAA U4+ | `.zip` HTML5 | Novo em `apps/vidaa`: app HTML5 com o mesmo build web, `manifest.json` e ícones; `npm run package:vidaa` gera `dist/LeveIPTV-vidaa.zip` para o processo de parceiro VIDAA |
| Roku OS | `.zip` / `.pkg` | Novo em `apps/roku`: canal nativo SceneGraph/BrightScript com o mapa completo (login, Home, Filmes, Séries, TV ao vivo com EPG, Busca, Detalhe, Player, Favoritos, Continuar assistindo, Controle parental e Configurações); `npm run package:roku` gera `dist/LeveIPTV-roku.zip` para o Roku Developer Dashboard. Falta testar em aparelho Roku real |
