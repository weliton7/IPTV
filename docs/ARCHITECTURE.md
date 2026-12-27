# Arquitetura

## Visão geral

```
┌──────────────────────────── apps/web (Preact + TS + Vite) ───────────────────────────┐
│ screens ──► store (signals) ──► data/repository ──► @leveiptv/core (parsers/API)      │
│    │              │                    │                                              │
│    │              └─ localStorage      └─ IndexedDB (catálogo/EPG) + servidores.json    │
│    └─ player ──► Media3 (Android) | AVPlay (Tizen) | HTML5 + hls.js (webOS/navegador) │
└───────────────────────────────────────────────────────────────────────────────────────┘
```

- **Preact 10** (≈4 KB gzip) em vez de React reduz o JS inicial e o custo de hidratação em TVs de 2019.
- **@preact/signals** concentra o estado reativo (catálogo, preferências, histórico, EPG) sem Redux.
- **hls.js** é importado dinamicamente apenas quando o `video` não reproduz HLS nativamente — assim o bundle inicial não carrega o player.
- **Sem kit de UI**: CSS puro com design tokens; nenhuma lib de animação.

## Navegação por controle remoto

`src/navigation/spatial.ts` implementa navegação espacial geométrica:

1. Todos os elementos interativos são `div[data-focusable="true"][tabindex="0"]` (componente `Focusable`).
2. Setas calculam o candidato na direção pedida com pontuação `distância primária + 2,4 × distância secundária + penalidade de centralização`, ignorando elementos fora da viewport.
3. Ao mover, o elemento recebe foco real (`element.focus`) e `scrollIntoView({ block: 'nearest', inline: 'nearest' })`, o que também rola carrosséis horizontais.
4. Enter dispara `click()` no elemento focado; Voltar usa uma pilha própria de handlers (modais → roteador → confirmação de saída).
5. Com um modal aberto (`.modal-backdrop`), a busca de focáveis é restrita a ele.
6. Teclas de mídia (play/pause, ±10 s) e CH+/CH− viram eventos `leveiptv:media` / `leveiptv:channel`; números montam o canal.

O mesmo componente funciona com mouse e teclado físico no navegador, útil para desenvolvimento.

## Dados

| Etapa | Implementação |
|---|---|
| M3U | `parseM3U`: atributos `tvg-id`, `tvg-logo`, `group-title`, `#EXTGRP`, vírgulas dentro de aspas, descarte de URLs não http(s) |
| Classificação | grupo `Séries/Novelas/Anime`, nomes `S01E02` / `1x02` ou grupo `Filmes/VOD`; o restante vira canal ao vivo |
| Xtream | `XtreamClient` com `player_api.php` (categorias, canais, VOD, séries, `get_series_info`) e URLs `live/movie/series` |
| EPG | `parseXmltvAsync` em blocos (sem DOM), datas com offset, teto de 30 MB / 30 mil programas, cache de 1 h |
| Cache | catálogo e EPG em IndexedDB por perfil (6 h / 1 h), com fallback em memória; em cota cheia descarta primeiro o EPG, depois o catálogo |
| Servidores | `public/servers.json` (atualizável, validado) com fallback embutido em `config/servers.ts` |
| Persistência | um único registro `leveiptv.state` com perfis (senha ofuscada), preferências, favoritos e histórico por perfil e hash do PIN |

Séries Xtream carregam episódios sob demanda (`get_series_info`) ao abrir o detalhe; listas M3U já chegam com temporadas montadas por heurística de nome.

## Player

`PlayerAdapter` define `attach/play/pause/seek/setVolume/getSnapshot/getCapabilities` e seleção de áudio/legenda/qualidade.

- **Media3/ExoPlayer** (`apps/androidtv/.../MainActivity.java` atrás de `window.LeveIPTVNative`): MPEG-TS, HLS e MP4 nativos; expõe estado, faixas de áudio/legenda, teclas de mídia/canal, pausa ao ir para segundo plano e `exit()`.
- **AVPlay** (`player/avplay.ts`): pipeline nativa do Tizen, necessária para DRM e menor consumo. Requer validação em aparelho real. O webOS usa HTML5/HLS (o `webOSTV.js` 1.2.13 empacotado não expõe AVPlay).
- **HTML5** (`player/html5.ts`): usa HLS nativo quando existe; caso contrário importa `hls.js` com buffer curto (`maxBufferLength: 24`), prefere qualidade conforme Configurações e avisa quando o stream é MPEG-TS progressivo (`.ts`).
- O player salva progresso a cada 5 s e ao sair, oferece reconexão automática (até 3 tentativas, zeradas quando o vídeo estabiliza) e próximo episódio com contagem de 10 s.

## Privacidade e segurança

- Nenhum servidor próprio: as requisições vão da TV direto ao provedor.
- Credenciais são ofuscadas (XOR + Base64) no armazenamento local — não é criptografia forte, mas evita texto puro; ver risco R7.
- PIN parental guardado como SHA-256 (`crypto.subtle`) com fallback em JavaScript puro (`sha256Hex`) para WebViews sem WebCrypto; `verifyPin` sem hash nunca libera.
- Textos de playlist/EPG passam por `cleanText` (remove caracteres de controle) e o Preact escapa HTML; URLs passam por `safeHttpUrl` (apenas http/https).
- Logs de produção desativados (`TELEMETRY = false`), sem credenciais.

## Decisões de leveza

- Virtualização por crescimento incremental: grades renderizam 24 itens e ampliam ao aproximar o foco (DOM limitado sem custo de foco Virtual).
- `loading="lazy"` + `decoding="async"` nas imagens, com fallback de iniciais quando o logo falha.
- Transições apenas em `transform`/`box-shadow`; skeleton por shimmer CSS.
- Cancelamento de requisições via `AbortController` em todas as chamadas de rede, com timeout.
