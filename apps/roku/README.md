# LeveIPTV — Roku OS (SceneGraph / BrightScript)

Canal nativo para TVs e aparelhos Roku (Roku TV OS), vendidos no Brasil em
TCL, Philco, AOC e Hisense. O Roku não roda a base web: este canal tem UI e
dados próprios em BrightScript/SceneGraph, seguindo o mesmo mapa de
desenvolvimento e os mesmos contratos (servidores do provedor, M3U, Xtream,
EPG XMLTV, player HLS, dados só no aparelho).

## Estrutura

```
apps/roku/
  manifest                  título, versão, ícones e splash (pkg:/)
  source/
    main.brs                cria a cena principal
    config.brs              servidores do provedor (mesma lista de servers.json)
                            e URL/chave pública do painel (Supabase)
    activation.brs          ativação pelo painel (ativar_dispositivo), código do aparelho
    util.brs                texto/número/data, classificação M3U, SxxExx
    http.brs                HTTP GET/POST com timeout, URL encode e parser M3U
    api.brs                 catálogo M3U/Xtream, EPG XMLTV e demonstração
    storage.brs             perfil, prefs, favoritos, histórico e hash do PIN
  components/
    MainScene.xml/.brs      todas as telas do mapa
    CatalogTask.xml/.brs    carrega catálogo e EPG fora da thread da UI
    ActivationTask.xml/.brs consulta o painel de gerenciamento fora da thread da UI
  images/                   ícones 290×218 (HD), 246×140 (SD) e splash 1920×1080
```

## Mapa de desenvolvimento (mesmo da base web)

- [x] Manifest (`rsg_version=1.3`), ícones, splash e cena `MainScene`.
- [x] Login por controle remoto: conta Xtream (servidor, usuário, senha), link
      M3U e modo demonstração, com teclado nativo (`TextEditBox`).
- [x] Ativação pelo painel de gerenciamento (Supabase), como no app web: o
      aparelho envia `RKU-<ID do Roku>` (`roDeviceInfo.GetDeviceID()`; sem ele,
      `TV-XXXXXXXX` guardado no registro) para `ativar_dispositivo` e recebe a
      conexão cadastrada (Xtream ou lista M3U). Aparelho fora do painel mostra
      "Dispositivo não ativado" com o código, "Atualizar / Tentar novamente" e
      "Ver demonstração"; falha de rede mostra o erro e o botão de tentar de novo.
- [x] Leitura de perfil salvo no registro do aparelho (`roRegistrySection`).
- [x] Lista M3U com teto de 15 mil entradas e classificação canal/filme/série.
- [x] Catálogo Xtream (login, categorias, canais, VOD e séries).
- [x] Home com Continuar assistindo, TV ao vivo (com EPG Agora), amostras de
      filmes/séries e favoritos.
- [x] Filmes e Séries por categoria; séries com episódios (Xtream sob demanda e
      M3U por SxxExx/1x02).
- [x] TV ao vivo por grupo, com EPG XMLTV (programa atual e a seguir).
- [x] Busca por canais, filmes e séries.
- [x] Detalhe de filme/série com assistir/continuar, episódios e favorito.
- [x] Player `Video` (HLS/MP4): retoma posição (−2 s; ignora início e fim),
      salva progresso a cada 5 s, legenda preferida aplicada automaticamente
      (`globalCaptionMode` + `subtitleTrack`), menu de Áudio, Legendas e
      Qualidade (tecla ↑/↓/Info), −10 s na tecla de replay, contagem
      "A seguir" de 10 s com OK/Voltar, reconexão em erro (3 tentativas) e tela
      de erro com "Tentar novamente"/"Voltar", aviso para MPEG-TS.
      Qualidade do vídeo usa `MaxVideoDecodeResolution` (vale ao reabrir).
- [x] Favoritos e Continuar assistindo persistidos no aparelho.
- [x] Controle parental: PIN de 4 dígitos com hash HMAC-SHA256, categorias
      bloqueadas e troca de PIN.
- [x] Configurações: trocar/remover lista, qualidade padrão, legendas,
      autoplay, controle parental, PIN, categorias bloqueadas e Sobre.
- [x] Sintaxe validada com `bsc` (brighterscript 0.73.10): 0 erros reais
      (só o falso positivo BS1140 do `bsc` com funções nativas). Lógica de
      `parseM3u`, séries SxxExx/3x07, catálogo demo e utilitários executada no
      interpretador `brs` 0.45.0.
- [ ] Teste em aparelho/TV Roku real (sem aparelho neste ambiente).

## Desenvolvimento e empacotamento

```bash
npm run assets        # gera apps/roku/images (ícones e splash)
npm run package:roku  # gera dist/LeveIPTV-roku.zip
```

Para testar no aparelho:

1. Ative o **Developer mode** no Roku (Home três vezes, Home + Back duas vezes).
2. Abra `http://<IP-do-Roku>` no PC e envie o `.zip` em *Development Application Installer*.
3. Ou envie o `.zip` no **Roku Developer Dashboard** (Streaming Store). A
   assinatura do `.pkg` é feita no próprio dashboard com a `genkey` do Roku.

## Publicação

Roku Streaming Store (Developers → Dashboard): textos em `docs/STORE.md`,
política de privacidade pública e ao menos 3 screenshots 1280×720. Revisar o
risco de política R11 (`docs/RISKS.md`) antes do envio.
