# Publicação nas lojas

Checklist e textos comuns estão em [STORE.md](STORE.md). Nunca embuta credenciais ou listas: o usuário cadastra a própria fonte.

## LG webOS — LG Content Store

- App webOS 4.0+ (recomendado 6.0+), `.ipk` assinado, `appinfo.json` com `id` reverso (`br.com.leveiptv.app`).
- Player: HTML5/HLS (o `webOSTV.js` 1.2.13 empacotado não expõe AVPlay); MPEG-TS progressivo não toca nesse caminho e recebe aviso claro.
- Ícones gerados por `npm run assets`: `icon` 80×80, `largeIcon` 130×130, `bgImage`/`splashBackground` 1920×1080.
- `disableBackHistoryAPI: true` — o app trata Voltar sem fechar abruptamente.
- Publicação no **LG Seller Lounge**: perfil de vendedor, descrição pt-BR, mínimo de 3 screenshots 1920×1080, política de privacidade pública.
- Testar antes em TV real via Developer Mode (`ares-launch` / `ares-inspect`).
- Placeholders: `SEU_VENDOR_LG`, `SEU_CERTIFICADO_LG`.

## Samsung Tizen — Samsung Seller Office

- Tizen 5.5+, `.wgt` assinado com certificado de autor/distribuidor.
- `config.xml` em `apps/tizen/config.xml` (widget id `http://leveiptv.app/leveiptv`, aplicação `LeveIPTV00.LeveIPTV`, package `LeveIPTV00` (10 caracteres), `required_version="5.5"`). Privilégios: `avplay` e `productinfo` (usado por `isTizenEmulator()` para escolher o player HTML5 no emulador).
- Teclas de mídia são registradas via `tizen.tvinputdevice.registerKey` (`MediaPlay`, `MediaPause`, `MediaPlayPause`, `MediaFastForward`, `MediaRewind`, `MediaStop`); números, CH+/CH− e setas são tratadas pelo app web. Player AVPlay com fallback HTML5.
- Ícones: 512×512 (loja), 232×232 e 150×150; screenshots 1920×1080.
- Envio no **Samsung Seller Office** (Smart Hub) com revisão de conformidade e checklist de UX de TV.
- Perfil Samsung `LeveSamsung` criado pelo Certificate Manager (Samsung online CA, conta Samsung): autor `CN=LeveIPTV` (emitido por `Samsung VD Author CA`, validade 26/12/2026–26/12/2027) + distribuidor público com DUID da TV real UN50AU7700GXZD (`P7CJJ2SSUB3DW`). Certificados em `C:/tizen-studio-data/keystore/samsung/LeveSamsung/` (cópia também em `C:/tizen-studio/server/sdktools/sdk-data/keystore/samsung/LeveSamsung/`, usada pela Tizen Extension do VS Code); assinatura: `tizen package -t wgt -s LeveSamsung -- build/tizen/app -o dist` (ou *Build Project* no painel Tizen do VS Code, que gera `build/tizen/app/Debug/app.wgt`). O certificado de autor é permanente para atualizações do app — guarde `author.p12` e a senha fora do repositório. Para instalar em TV real, gere um distribuidor com o DUID da TV; para a loja, envie o `.wgt` no Seller Office com esse autor.
- `keytool` (JBR do webOS) valida os `.p12`: `author.p12` e `distributor.p12` abrem com a senha do perfil; `distributor.crt` traz `URN:tizen:deviceid=<DUID>`.
- **Arquivo para a loja:** `dist/LeveIPTV.wgt` (gerado por `npm run package:tizen`, perfil `LeveSamsung`) já sai assinado com o certificado de autor Samsung (`CN=LeveIPTV`, emitido por `Samsung VD Author CA`) e o distribuidor `Public` (`VD DEVELOPER Public CA Class`). O DUID no distribuidor só libera a instalação direta (sideload) naquela TV; não limita a loja — no publish o Samsung Seller Office reassina o pacote com o distribuidor oficial. O upload é o `.wgt` como está, com o mesmo autor em todas as atualizações.
- Emulador TV: a **TV Extension 7.0** aceita `.wgt` assinado com certificado Tizen local (autor Tizen + distribuidor público do SDK) e `package` de exatamente 10 caracteres (`LeveIPTV00`, app `LeveIPTV00.LeveIPTV`) — validado em 25/12/2026 (instala, loga, Home, TV ao vivo, AVPlay inicia o HLS; imagem pelo player HTML5 no emulador, bloco 18 do CORRECOES). Desde a TV Extension 7.0.1 o emulador só instala `.wgt` assinado com certificado **Samsung** (Certificate Manager com conta Samsung e DUID do alvo); `package` com 9 caracteres gera `118, -4 Load archive info fail`. O HTML dos pacotes de TV usa só o bundle clássico (sem `type="module"`) por causa do CORS em `file://` no Chromium 69–79, e o `System.import` inline vai para `assets/tv-boot.js` porque o Tizen aplica CSP padrão `script-src 'self'` (sem `unsafe-inline`).

## Android TV — Google Play

- `minSdkVersion 21`, `compileSdk 36` e `targetSdkVersion 36` no projeto, `uses-feature android.software.leanback` required=true, `touchscreen` required=false e `android:allowBackup="false"` (já no manifesto). A Play exige `targetSdk 36` para novos apps desde 31/08/2026; o `aapt` confirma `targetSdkVersion:'36'` no APK debug.
- Player: Media3/ExoPlayer atrás da WebView (MPEG-TS, HLS, MP4), com teclas de mídia/canal, pausa ao ir para segundo plano e faixas embutidas de áudio/legenda.
- Banner 320×180 obrigatório (`apps/androidtv/store/banner-320x180.png`), ícone 512×512 (`apps/androidtv/store/icon-512.png`), screenshots de TV 1920×1080.
- D-pad: o app web recebe os eventos do WebView; Voltar é mapeado para Escape, teclas de mídia e CH+/CH− são injetadas como eventos de teclado e tratadas pela pilha de navegação. O botão Sair chama `LeveIPTVNative.exit()`.
- Play Console: classificação de conteúdo, política de privacidade e `Pre-launch report` para TV.
- Placeholders: `SEU_KEYSTORE.jks`, `SEU_ALIAS`, senhas do keystore (nunca no repositório).

## Amazon Fire TV — Amazon Appstore

- APK de release assinado (`npm run package:firetv`), `applicationId br.com.leveiptv.firetv`, manifesto com `amazon.hardware.fire_tv` e `LEANBACK_LAUNCHER`.
- Banner 320×180 (`apps/firetv/store/banner-320x180.png`), ícone 512×512 e screenshots 1920×1080.
- Player Media3/ExoPlayer herdado do casco Android TV (HLS, MPEG-TS e MP4).
- Envio no Amazon Appstore Developer Console; descrever que o app não hospeda conteúdo.

## Hisense VIDAA — Partner Engagement

- App HTML5 no `.zip` gerado por `npm run package:vidaa` (`dist/LeveIPTV-vidaa.zip`, com `manifest.json` e ícones) ou build hospedado em HTTPS.
- Não existe portal público de desenvolvedor: o envio é feito pelo processo de parceiro VIDAA (`vidaa.com/partners`), com contrato e revisão técnica.
- Ícones 512×512 e 192×192, splash 1920×1080 (`apps/vidaa/icons`). Player HTML5 + `hls.js`.

## Roku — Roku Streaming Store

- Canal SceneGraph/BrightScript, firmware 9.4+, `.pkg` assinado.
- Ícones 290×218 (HD) e 246×140 (SD), splash 1920×1080, screenshots 1280×720.
- Respeitar limites de memória de textura e número de nós; validar com *Channel Performance* e *Static Analysis*.
- Descrição, categorias, política de privacidade e e-mail de suporte no Roku Developer Dashboard.

## Requisitos comuns

- Política de privacidade pública em português ([docs/legal/privacidade.md](legal/privacidade.md)) deixando claro que o app não hospeda conteúdo.
- Termos de uso responsabilizando o usuário pela fonte cadastrada ([docs/legal/termos.md](legal/termos.md)).
- Nenhuma credencial padrão embutida; nenhuma coleta além do necessário.
- Aviso de segurança: provedores HTTP trafegam login, lista e vídeo sem criptografia. O app avisa no login e nas configurações; prefira provedores HTTPS na lista `servers.json`.
- Descrições e screenshots em pt-BR (com en/es se a loja exigir).
- Acessibilidade: contraste, fontes ≥ 18 px, foco visível em 100% das telas, nenhuma informação apenas por áudio.

## Screenshots

Capture em 1920×1080 a partir da TV real (ou do preview em 1920×1080) das telas: Home, Filmes, Detalhe de série, TV ao Vivo, Player e Configurações. Não inclua dados pessoais, URL de lista ou credenciais na imagem.
