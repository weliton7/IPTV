# LeveIPTV — TCL (Google TV / Android TV)

App para TVs TCL vendidas no Brasil (séries P, C, Q e S com Google TV). No
Brasil a TCL usa Google TV, que é Android TV com a interface do Google. A pasta
reaproveita o casco Android TV (`apps/androidtv`: WebView + Media3/ExoPlayer +
ponte `LeveIPTVNative`) e muda só o empacotamento:

- `applicationId` `br.com.leveiptv.tcl`
- manifesto Android TV/Google TV (`android.software.leanback`, banner e
  `LEANBACK_LAUNCHER`)
- distribuição pela **Google Play** (formato `.aab`), na mesma conta do
  Android TV. Como o pacote é diferente, o app aparece como um segundo app da
  mesma conta.

As TVs TCL vendidas nos EUA com Roku OS não usam este pacote: o Roku já tem o
canal nativo em `apps/roku`.

## Estrutura

```
apps/tcl/
  app/src/main/AndroidManifest.xml   manifesto TCL (Google TV)
  app/build.gradle                   Gradle reutilizando apps/androidtv (Java e res)
  store/                             banner 320×180 e ícone 512×512
```

## Desenvolvimento e build

```bash
npm run assets      # gera apps/tcl/store
npm run build
npm run package:tcl # copia dist para assets/www e roda bundleRelease (AAB)
```

O release exige assinatura, como no Android TV:
`apps/tcl/keystore.properties` com `storeFile`, `storePassword`, `keyAlias` e
`keyPassword` (ou as variáveis `LEVEIPTV_KEYSTORE*`). Saída do `.aab`:
`apps/tcl/app/build/outputs/bundle/release/`.

Para testar: `adb connect <IP-da-TV-TCL>` e `adb install app-release.apk`.
Ative *Configurações → Sistema → Sobre → Definir como desenvolvedor* e a
depuração USB/ADB no aparelho.

## Publicação

Google Play Console (app Android TV): `.aab` assinado, banner 320×180, ícone
512×512, screenshots 1920×1080, classificação de conteúdo, política de
privacidade e o formulário de declaração de apps de mídia. Textos em
`docs/STORE.md`; requisitos comuns em `docs/PUBLISHING.md`.

## Pendências

- Compilar o `.aab`/`.apk` neste ambiente (exige Android SDK e keystore).
- Testar em TV TCL real.
