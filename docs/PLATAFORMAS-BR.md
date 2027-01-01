# Plataformas de TV no Brasil

Mapa de desenvolvimento por sistema de TV. A base web (`apps/web` +
`packages/core`) é compartilhada; muda só o pacote e o player de cada sistema.

| Sistema | Pasta | Base | Estado |
|---|---|---|---|
| LG webOS 4.0+ | `apps/webos` | web | Build + teste no emulador webOS 6.0.0 |
| Samsung Tizen 5.5+ | `apps/tizen` | web | Build; emulador não sobe nesta máquina (em-cli exige JAXB/Java 8) |
| Android TV / Google TV | `apps/androidtv` | web + casco Android | Build + teste no emulador Android TV (player Media3) |
| Amazon Fire TV (Fire OS) | `apps/firetv` | web + casco Android (compartilhado) | Build + teste no emulador Android TV (player Media3) |
| TCL (Google TV / Android TV) | `apps/tcl` | web + casco Android (compartilhado) | Build + teste no emulador Android TV (player Media3) |
| Hisense VIDAA U4+ | `apps/vidaa` | web (HTML5) | Build + teste do pacote em Chromium com UA Hisense VIDAA |
| Roku OS | `apps/roku` | nativo SceneGraph/BrightScript | Sintaxe validada com `bsc` e lógica com interpretador `brs`; sem aparelho Roku |

Cada pasta tem um `README.md` com o próprio mapa (o que já está feito, o que
falta e como testar/publicar). Comandos:

```bash
npm run package:webos
npm run package:tizen
npm run package:android
npm run package:firetv
npm run package:tcl
npm run package:vidaa
npm run package:roku
```

## O que muda por sistema

- **Fire TV**: mesmo WebView + Media3; muda o `applicationId`, o manifesto
  (`amazon.hardware.fire_tv`) e a loja (Amazon Appstore).
- **TCL**: TVs TCL no Brasil usam Google TV (Android TV). Mesmo casco do
  Android TV, com `applicationId br.com.leveiptv.tcl` e `.aab` na Google Play.
  As TVs TCL com Roku OS (EUA) usam o canal de `apps/roku`.
- **VIDAA**: app HTML5; muda o `manifest.json`, ícones e o envio pelo processo
  de parceiro (não há portal público).
- **Roku**: não roda web; UI e dados em BrightScript/SceneGraph, com os mesmos
  contratos de servidores, M3U, Xtream e HLS.

## Testes reais executados (01/01/2027)

Sem TV/aparelho físico de nenhuma marca neste ambiente; os testes abaixo são
os mais próximos possíveis de cada sistema e o que ficou pendente fica dito.

| O que | Como | Resultado |
|---|---|---|
| Base web (`apps/web` + `packages/core`) | `npm test` (Vitest) | 47 arquivos, 306 testes OK |
| Base web — fluxos de TV | Playwright (19 casos, build sem ativação) | 19/19 OK |
| Checks estáticos | `eslint`, `tsc --noEmit`, `check:compat`, `check:contrast`, `check:legibility`, `check:store` | OK (só warnings de hooks existentes) |
| Android TV | APK debug instalado no emulador Android TV (API 36, `-no-window`), M3U local + HLS local servido pelo PC (`10.0.2.2:8899`) | App abre, login → demo, Home, Filmes, Séries; canais M3U carregam; canal HLS reproduz no Media3/ExoPlayer nativo (8 segmentos `.ts`, foco de áudio, fim do vídeo sem erros) |
| Fire TV (`br.com.leveiptv.firetv`) | Mesmo APK de debug no emulador Android TV | App abre, demo, Home, M3U e HLS no Media3 nativo (8 segmentos, sem erros) |
| TCL (`br.com.leveiptv.tcl`) | Mesmo teste no emulador Android TV | App abre, demo, Home, M3U e HLS no Media3 nativo (8 segmentos, sem erros) |
| webOS 6.0.0 | `.ipk` instalado no emulador LG webOS TV 6.0.0 (VirtualBox headless) via `ares-install`/`ares-launch` | App abriu na tela de ativação (emulador sem internet: “Não foi possível verificar a ativação”); “Ver demonstração” abriu a Home demo (Big Buck Bunny, TV ao vivo, filmes, banner de sem internet) |
| VIDAA | `dist/LeveIPTV-vidaa.zip` extraído, servido localmente e aberto no Chromium com UA `VIDAA Hisense` | Tela de ativação apareceu; “Ver demonstração” levou à Home demo com estado persistido; sem erros de console |
| Roku | `brighterscript` (`bsc` 0.73.10) + interpretador `brs` 0.45.0 | 0 erros de sintaxe reais (só o falso positivo BS1140 do `bsc` com funções nativas); lógica real rodou no `brs`: `parseM3u` (canal/filme/série, `#EXTGRP`), séries `S01E02`/`3x07`, catálogo demo, `normalizeServer`, `toNumber`, busca sem acento |
| Tizen 7.0 | `dist/LeveIPTV-emulador.wgt` + `scripts/tizen-emulator.mjs` | **Não executado**: o `em-cli` do Tizen Studio falha nesta máquina (`NoClassDefFoundError: javax/xml/bind/JAXBException`; Tizen Studio sem JDK embutido e sem Java 8). O app usa a mesma base web testada acima |

Bugs reais encontrados e corrigidos nos testes:

- Roku: `pos`, `stop`, `exp` e `tab` são funções/words reservadas do BrightScript
  e eram usadas como variáveis (erro BS1045/BS1147); renomeadas. `if ... then ... else if`
  em linha única no ciclo de qualidade (erro BS1081) virou bloco; `registrySection`
  global virou `registrySectionName()`; `#EXTGRP:` lia 9 caracteres em vez de 8.
- Servidor HLS de teste (fora do projeto): caminho com barra invertida devolvia 404
  nos segmentos; o app estava certo.

## Pendências comuns

- Testar em aparelho/TV real de cada sistema (não disponível neste ambiente).
- Validar o `.zip` do VIDAA e do Roku nos fluxos de parceiro/desenvolvedor.
- Validar o Tizen no emulador/TV (subir um Tizen Studio com JDK 8/11 + JAXB).
- O canal Roku já tem o mapa completo (login, Home, Filmes, Séries, TV ao vivo
  com EPG, Busca, Detalhe, Player, Favoritos, Continuar assistindo, Controle
  parental, Configurações). Ainda falta compilar/testar em aparelho Roku real.
