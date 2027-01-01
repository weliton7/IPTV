# LeveIPTV — Amazon Fire TV (Fire OS)

App para Fire TV Stick e Fire TV Cube vendidos no Brasil. O Fire OS é uma
variante do Android, então a pasta reutiliza o casco Android TV
(`apps/androidtv`: WebView + Media3/ExoPlayer + ponte `LeveIPTVNative`) e muda
só o empacotamento e os metadados da Amazon:

- `applicationId` `br.com.leveiptv.firetv`
- manifesto com `amazon.hardware.fire_tv` e `LEANBACK_LAUNCHER`
- APK de release assinado para a **Amazon Appstore** (a Play não aceita apps
  com o mesmo pacote de outra loja)

## Estrutura

```
apps/firetv/
  app/src/main/AndroidManifest.xml   manifesto Fire TV
  app/build.gradle                   Gradle reutilizando apps/androidtv (Java e res)
  store/                             banner 320×180 e ícone 512×512
```

## Desenvolvimento e build

```bash
npm run assets         # gera apps/firetv/store
npm run build
npm run package:firetv # copia dist para assets/www e roda assembleRelease
```

O build de release exige assinatura, como no Android TV:
`apps/firetv/keystore.properties` com `storeFile`, `storePassword`,
`keyAlias` e `keyPassword` (ou as variáveis `LEVEIPTV_KEYSTORE*`).
Saída do APK: `apps/firetv/app/build/outputs/apk/release/`.

Para testar: `adb connect <IP-do-Fire-TV>` e `adb install app-release.apk`.
Ativar *Apps → Opções do desenvolvedor → Depuração ADB* no aparelho.

## Publicação

Amazon Appstore (Developer Console): APK assinado, banner 320×180, ícone
512×512, screenshots 1920×1080, classificação de conteúdo e política de
privacidade. Textos em `docs/STORE.md`; requisitos comuns em
`docs/PUBLISHING.md`.
