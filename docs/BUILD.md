# Build e assinatura

## Requisitos

- Node.js 20+ e npm 10+
- LG webOS TV CLI (`@webos-tools/cli`) para `.ipk` (o script usa `ares-package` do PATH ou `npx --no-install ares-package`)
- Tizen Studio 5.5+ e certificado de autor para `.wgt`
- Android Studio (Giraffe+) / Android SDK 36 (`platforms;android-36`, `build-tools;36.0.0`) para `.aab`

## Base web

```bash
npm install
npm run dev        # desenvolvimento em http://127.0.0.1:5173
npm run typecheck
npm test
npm run lint
npm run check:contrast && npm run check:legibility && npm run check:compat
npm run build      # gera apps/web/dist (JS ES2017, CSS compilado para Chromium 53)
npm run test:e2e   # requer npx playwright install chromium
npm run check:store
```

Para testar em TV sem loja, sirva `apps/web/dist` por HTTPS (as TVs bloqueiam HTTP para alguns recursos) ou use o preview do fabricante.

## LG webOS (.ipk)

1. Instale o [webOS TV CLI](https://webostv.developer.lge.com/develop/tools/cli-installation) e ative o **Developer Mode** na TV (app Developer Mode, 999 h).
2. Gere os pacotes:

```bash
npm run build
npm run package:webos     # copia dist + appinfo.json + icons e roda ares-package
```

Saída: `dist/br.com.leveiptv.app_1.0.0_all.ipk`. O CLI webOS (`@webos-tools/cli`) é devDependency, então os comandos `ares-*` rodam via `npx`; `scripts/package.mjs` usa `ares-package` do PATH ou, se não estiver instalado globalmente, `npx --no-install ares-package` (sem baixar nada da rede). O pacote `webOSTV.js` 1.2.13 não traz AVPlay: neste caminho o player é HTML5/HLS. O build inclui um bundle legado (`nomodule`/SystemJS) porque o Chromium 53 do webOS 4.x não executa `<script type="module">`, e usa caminhos relativos (`base: './'`) para funcionar em `file://` dentro do pacote. O `.ipk` gerado localmente **não é assinado** e só instala em Developer Mode.

3. Instale/inspecione:

```bash
ares-setup-device            # crie o device com IP, porta 9922 e passphrase do Developer Mode
ares-install --device tv dist/br.com.leveiptv.app_1.0.0_all.ipk
ares-launch --device tv br.com.leveiptv.app
ares-inspect --device tv --app br.com.leveiptv.app
```

4. Para publicar, envie o `.ipk` no **LG Seller Lounge**. O app precisa estar assinado pelo fluxo do Seller Lounge; não invente credenciais — use os dados da sua conta de vendedor.

## Samsung Tizen (.wgt)

1. Instale o Tizen Studio com o **TV Extension** e crie um certificado em *Certificate Manager* (autor + distribuidor).
2. Gere a pasta do app e o `.wgt` assinado (o script acha o Tizen CLI em `C:\tizen-studio` e usa o perfil ativo do Tizen Studio):

```bash
npm run package:tizen     # build web + build/tizen/app + dist/LeveIPTV.wgt assinado
```

O Tizen CLI precisa de `JAVA_HOME` (nesta máquina: `export JAVA_HOME='C:\Users\Usuario\webOS_TV_SDK\Resources\jre'`). Para usar outro perfil: `TIZEN_PROFILE=MeuPerfil npm run package:tizen`; para outro Tizen CLI: `TIZEN_CLI=caminho/tizen.bat`.

3. Alternativa pelo Tizen Studio: *File > Open Project* apontando para `build/tizen/app` (ou crie um projeto Web e copie os arquivos), depois *Project > Build* e *Package > Tizen Package* com o perfil ativo. Pelo CLI:

```bash
tizen package -t wgt -s LeveSamsung -- build/tizen/app -o dist
tizen install -n dist/LeveIPTV.wgt -t SEU_DEVICE
```

4. Envie o `.wgt` no **Samsung Seller Office** (Smart Hub). Requer revisão de conformidade e checklist de UX de TV.

Perfil Samsung já pronto nesta máquina: `LeveSamsung` (autor Samsung `CN=LeveIPTV` + distribuidor público com o DUID da TV real, `P7CJJ2SSUB3DW`), em `C:/tizen-studio-data/profile/profiles.xml`; certificados em `C:/tizen-studio-data/keystore/samsung/LeveSamsung/`. Empacote com `tizen package -t wgt -s LeveSamsung -- build/tizen/app -o dist` (o `tizen` precisa de `JAVA_HOME` e do `tools/ide/bin` no PATH; use `JAVA_HOME=/c/Users/Usuario/webOS_TV_SDK/Resources/jre`). Para gerar outro perfil/DUID, use o Certificate Manager da Samsung (Tizen Studio ou CLI `tizen-sdk certificate-manager` com a conta Samsung; o login abre no navegador).

### Emulador TV 7.0 (`LeveTV7`)

O emulador TV 7.0 recusa o `.wgt` com o distribuidor Samsung (`118, -12`): esse certificado está preso ao DUID da TV real. Para o emulador existe o perfil local `LeveDevEmu` (autor Tizen `CN=LeveDev` em `C:/tizen-studio-data/keystore/author/LeveDevEmu.author.p12` + distribuidor público `tools/certificate-generator/certificates/distributor/tizen-distributor-signer.p12`), separado do `LeveSamsung`, que continua ativo.

```bash
npm run package:tizen     # gera dist/LeveIPTV.wgt (TV) e dist/LeveIPTV-emulador.wgt (emulador)
npm run tizen:emulator    # refaz os pacotes, instala o do emulador em emulator-26101 e abre
```

`npm run package:tizen` inclui o pacote do emulador quando existe um perfil local com "emu" no nome (`TIZEN_EMULATOR_PROFILE=MeuPerfilEmu` escolhe outro); sem esse perfil, gera só o pacote da TV. `npm run tizen:emulator` usa o alvo `emulator-26101` (ou `node scripts/tizen-emulator.mjs <alvo>` / `TIZEN_DEVICE`). O emulador precisa estar ligado (`sdb devices` mostra `emulator-26101`); nesta máquina ele sobe com `platforms/tizen-7.0/tv-samsung/emulator/bin/emulator-x86_64.exe -c C:\tizen-studio-data\emulator\vms\LeveTV7\vm_launch.conf -q -enable-hax` (o `em-cli launch` falha com "cannot support HW virtualization").

### Pelo VS Code (Tizen Extension)

1. Abra a pasta do projeto no VS Code e ative a **Tizen Extension** (ícone Tizen na barra lateral). O caminho do SDK fica em `~/.tizen.path.config` (`{"url": "C:\\tizen-studio"}`) e o servidor da extensão em `C:/tizen-studio/server`.
2. A extensão usa os dados do SDK em `C:/tizen-studio/server/sdktools/sdk-data`. O perfil `LeveSamsung` e os certificados Samsung estão copiados para lá (`profile/profiles.xml`, `keystore/samsung/LeveSamsung/`). Se recriar o perfil, copie de novo `profiles.xml` e a pasta `keystore/samsung/LeveSamsung` (ajustando os caminhos do XML), ou crie o perfil pelo botão *Create a new Certificate* do Certificate Manager aberto pela própria extensão.
3. Defina o projeto Tizen no workspace: `tizen.v2.working.project` em `.vscode/settings.json` = `C:\\Users\\Usuario\\Desktop\\IPTV\\build\\tizen\\app` (pasta de staging com `config.xml`).
4. Painel **Tizen > Actions**: *Build Project* gera `build/tizen/app/Debug/app.wgt` assinado com o perfil ativo `LeveSamsung`; *Run Project* instala e abre no alvo (emulador TV 7.0 `LeveTV7` ligado).

## Android TV (.aab)

```bash
npm run build
npm run package:android   # copia dist para app/src/main/assets/www; chama bundleRelease se houver gradlew/Gradle
```

O script usa o wrapper (`gradlew`) quando existe; senão procura `gradle`/`gradle.bat` no PATH ou em `LEVEIPTV_GRADLE`. Exemplo de APK debug (não assinado para loja) com o Gradle do sistema:

```bash
LEVEIPTV_GRADLE='C:\caminho\gradle-8.7\bin\gradle.bat' npm run package:android
cd apps/androidtv && gradle assembleDebug
# saída: app/build/outputs/apk/debug/app-debug.apk
```

O manifesto usa `android:allowBackup="false"` (credenciais e PIN não saem por backup do Android) e `targetSdk 36` (exigência da Play para novos apps desde 31/08/2026), com `compileSdk 36` e `android.suppressUnsupportedCompileSdk=36` em `gradle.properties` (AGP 8.5.2). O vídeo usa Media3/ExoPlayer atrás da WebView (`window.LeveIPTVNative`), com estado, faixas, teclas de mídia/canal, segundo plano e `exit()`.

O build de release **não** usa a chave de debug. Crie `apps/androidtv/keystore.properties` (fora do controle de versão) com `storeFile`, `storePassword`, `keyAlias` e `keyPassword`, ou defina `LEVEIPTV_KEYSTORE`, `LEVEIPTV_KEYSTORE_PASSWORD`, `LEVEIPTV_KEY_ALIAS` e `LEVEIPTV_KEY_PASSWORD`. Sem isso, `bundleRelease` falha com `GradleException` explicando o que falta.

**APK de release assinado (instalar fora da loja).** Com o keystore configurado, `npm run package:android` gera o `.aab` assinado e basta rodar o `assembleRelease` para o APK:

```bash
cd apps/androidtv
./gradlew assembleRelease     # ou: gradle assembleRelease
# saída: app/build/outputs/apk/release/app-release.apk
```

Nesta máquina (sem `JAVA_HOME`/`ANDROID_HOME` no ambiente), o build completo foi:

```bash
export JAVA_HOME='C:\\Users\\Usuario\\android-build-tools\\jdk\\jdk-17.0.20.1+1'
export ANDROID_HOME='C:\\Users\\Usuario\\android-build-tools\\android-sdk'
export LEVEIPTV_GRADLE='C:\\Users\\Usuario\\android-build-tools\\gradle-8.7\\bin\\gradle.bat'
npm run package:android                        # gera o .aab de release assinado
cd apps/androidtv && "$LEVEIPTV_GRADLE" assembleRelease   # gera o APK de release assinado
```

Keystore local (fora do Git): `C:/Users/Usuario/android-build-tools/keystore/leveiptv-release.jks`, alias `leveiptv`, com a senha no `leveiptv-release.txt` ao lado e em `apps/androidtv/keystore.properties`. Sem `ANDROID_HOME` no ambiente, o Gradle também aceita `apps/androidtv/local.properties` com `sdk.dir=...` (esse arquivo não está no `.gitignore`; prefira a variável). Resultado de 01/01/2027 (pacotes refeitos após o BLOCO 35/36): `app-release.apk` 5.613.584 bytes, `app-release.aab` 4.206.585 bytes, `apksigner verify` OK (esquemas v1 e v2), `zipalign` OK, `package br.com.leveiptv.app`, `targetSdkVersion 36`, `leanback-launchable-activity` presente, certificado `CN=LeveIPTV` (SHA-256 `220a561a2af05f5d5686f9deabb731be66ab06d23193f12605316edd744bc98b`). Os dois arquivos foram copiados para `dist/LeveIPTV-android-tv.apk` e `dist/LeveIPTV-android-tv.aab`.

Depois, no Android Studio, abra `apps/androidtv` e:

1. Crie o keystore de upload (`Build > Generate Signed Bundle`), guarde `SEU_KEYSTORE.jks` fora do repositório.
2. `Build > Generate Signed Bundle / APK > Android App Bundle` (release).
3. Saída: `apps/androidtv/app/build/outputs/bundle/release/app-release.aab`.

Via CLI (com Gradle 8.7 e `local.properties` apontando `sdk.dir`):

```bash
cd apps/androidtv
gradle bundleRelease
```

Antes de publicar, valide com `bundletool`/Play Console o requisito de **Leanback** e o banner 320×180 (`apps/androidtv/store/banner-320x180.png`).

> `android:usesCleartextTraffic="true"` está habilitado porque muitos provedores IPTV usam HTTP. Se sua política exigir apenas HTTPS, remova essa linha do manifesto e valide a lista.

## Amazon Fire TV (.apk)

```bash
npm run build
npm run package:firetv   # copia dist para apps/firetv/app/src/main/assets/www e roda assembleRelease
```

A pasta `apps/firetv` reutiliza o código Java e os recursos de `apps/androidtv`
(WebView + Media3/ExoPlayer) e muda só o `applicationId`
(`br.com.leveiptv.firetv`) e o manifesto (`amazon.hardware.fire_tv`). A
assinatura usa `apps/firetv/keystore.properties` ou as variáveis
`LEVEIPTV_KEYSTORE*`, igual ao Android TV. Saída:
`apps/firetv/app/build/outputs/apk/release/`. Teste com
`adb connect <IP-do-Fire-TV>` e `adb install app-release.apk`.

## Hisense VIDAA (.zip HTML5)

```bash
npm run build
npm run package:vidaa   # gera dist/LeveIPTV-vidaa.zip (build web + manifest.json + ícones)
```

O VIDAA não tem SDK público nem emulador: o pacote é um `.zip` HTML5 com
`manifest.json` e o app é carregado pela TV/parceiro (a VIDAA também aceita app
hospedado em HTTPS). Player: HTML5 + `hls.js`. Envio pelo VIDAA Partner
Engagement (`vidaa.com/partners`). Detalhes em `apps/vidaa/README.md`.

## Roku (.zip / .pkg)

```bash
npm run assets         # gera apps/roku/images (ícones e splash)
npm run package:roku   # gera dist/LeveIPTV-roku.zip
```

O canal é nativo em BrightScript/SceneGraph (`apps/roku`). Para testar, ative o
*Developer mode* no Roku e envie o `.zip` em `http://<IP-do-Roku>`
(*Development Application Installer*). Para a loja, envie o `.zip` no Roku
Developer Dashboard; o `.pkg` assinado é gerado pelo próprio dashboard.

## CSP

A CSP estrita ficou adiada: o `@vitejs/plugin-legacy` injeta um script inline no `index.html` para carregar o bundle legado. Aplicar com hash/nonce e validar no Chromium 53 antes de ativar.

## Roku (fase 2)

Não incluído nesta entrega. O plano é um canal SceneGraph enxuto consumindo a mesma camada de dados (M3U/Xtream) e empacotado em `.pkg` assinado, conforme `docs/PUBLISHING.md`.

## CI

`.github/workflows/ci.yml` roda, em cada push/PR: `npm ci`, typecheck, lint, `format:check`, testes, build, `check:contrast`, `check:legibility`, `check:compat`, Playwright (19 fluxos) e `check:store`. A geração dos pacotes de loja exige credenciais das fabricantes e por isso não roda no CI público.
