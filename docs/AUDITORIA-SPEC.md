# Auditoria — LeveIPTV × `PROMPT-LeveIPTV.md`

Data: 07/11/2026 · Versão auditada: 1.0.0 (working tree) · Ambiente: Windows, Chromium do preview local, Node 20.

> **Status:** as correções dos achados LV-001 a LV-013 foram aplicadas e verificadas por comando em [`docs/CORRECOES.md`](CORRECOES.md) (gates G0–G6 verdes). Este documento permanece como registro da auditoria original.
Método: inspeção de código com `arquivo:linha`, execução de build/testes, medição de contraste e de tamanho de pacote, e reprodução real de vídeo no navegador. Sem TV física.

## 1. Veredito

**APROVADO COM RESSALVAS.** O núcleo funcional existe e funciona (login real, catálogo, HLS ao vivo, MP4, D-pad, PIN), mas quatro grupos impedem o envio às lojas: legibilidade/contraste fora da §5, CSS incompatível com o webOS 4.0 declarado, `id` do widget Tizen ainda placeholder e pacotes sem assinatura.

Contagem: **P0 0 · P1 5 · P2 7 · P3 3**.

## 2. Resumo executivo

1. **Contraste e tipografia reprovam a §5.** Branco sobre `#4C8DFF` dá **3,20:1** (meta 4,5:1); o texto base é **17 px** e **36 das 46** declarações numéricas ficam entre **11,2 px e 16,7 px** (mínimo exigido: 18 px).
2. **CSS moderno demais para o alvo declarado.** `gap:` aparece **40×**, `inset:` **10×**, `aspect-ratio` **2×**, `clamp()` **2×**, além de `scroll-behavior: smooth` e `backdrop-filter` — todos indisponíveis no Chromium 53 (webOS 4.0), que o README diz suportar desde a 3.0.
3. **Pacotes não publicáveis como estão.** `.ipk`/`.wgt`/`.aab` não são gerados assinados; `config.xml` do Tizen usa `id="http://yourdomain/leveiptv"`.
4. **Dados grandes no lugar errado.** Catálogo e EPG vão para `localStorage` (sem IndexedDB), o EPG é baixado inteiro sem teto de tamanho/dias e as listas não são virtualizadas.
5. **Lacunas de player e processo.** Sem conversão SRT→WebVTT/ISO-8859-1, sem aviso de conteúdo misto HTTP→HTTPS, sem ESLint/Prettier e sem E2E.

## 3. Tabela de achados

| ID | Sev. | Plataforma | Título | Status |
|---|---|---|---|---|
| LV-001 | P1 | todas | Contraste de texto e de botões abaixo de 4,5:1 | aberto |
| LV-002 | P1 | todas | Tipografia abaixo do mínimo de 18 px | aberto |
| LV-003 | P1 | webOS 4.0 | CSS incompatível com Chromium 53 (`gap`, `inset`, `aspect-ratio`, `clamp`) | aberto |
| LV-004 | P1 | Tizen | `id` do widget placeholder no `config.xml` | aberto |
| LV-005 | P1 | todas | `.ipk`/`.wgt`/`.aab` não assinados (e sem script de `.aab`) | bloqueado por ambiente |
| LV-006 | P2 | todas | Listas sem virtualização | aberto |
| LV-007 | P2 | todas | Catálogo/EPG em `localStorage` com queda para memória | aberto |
| LV-008 | P2 | todas | EPG sem streaming nem teto de tamanho/dias | aberto |
| LV-009 | P2 | todas | Legendas: sem SRT→VTT e sem ISO-8859-1 | aberto |
| LV-010 | P2 | web | Sem detecção de conteúdo misto HTTP em app HTTPS | aberto |
| LV-011 | P2 | dev | Sem ESLint/Prettier e CI sem lint | aberto |
| LV-012 | P2 | dev | Sem testes E2E (Playwright) | aberto |
| LV-013 | P2 | todas | Sem catch-up/timeshift e sem bloqueio parental por categoria | corrigido (08/11/2026) |
| LV-014 | P3 | doc | QA afirmava instrumentação `performance.mark` inexistente | corrigido |
| LV-015 | P3 | Tizen | Ícone de loja em 512×423 | corrigido (512×512) |
| LV-016 | P3 | todas | Sem limite de concorrência de imagens/cache em disco | corrigido (08/11/2026) |
| LV-017 | P3 | webOS | README promete 3.0+; spec pede 4.0+ | corrigido (README/PUBLISHING em 4.0+) |

## 4. Detalhamento

### LV-001 — Contraste abaixo de AA (P1, todas, sempre)
Evidência medida (WCAG 2.1, luminância relativa):

| Par | Razão | Meta |
|---|---|---|
| `#FFFFFF` sobre `#4C8DFF` (botão primário) | **3,20:1** | 4,5:1 |
| `#FFFFFF` sobre `#FF5C7A` (`state-live`) | **2,97:1** | 4,5:1 |
| `#3ECF8E` sobre `#F5F8FC` (`state-success`) | **1,87:1** | 4,5:1 |
| `#66788C` sobre `#F5F8FC` (`text-secondary`) | **4,26:1** | 4,5:1 |
| `#FFFFFF` sobre `#2F6FE0` (token da spec) | 4,70:1 | ok |

Origem: `apps/web/src/theme/tokens.css:7,9,11,13` divergem da tabela da §5.2. O botão primário usa `--brand-primary` como fundo com texto branco (`global.css`), então a falha atinge a ação principal de todas as telas.

Esperado: texto ≥ 4,5:1. Obtido: 3,20:1 no botão principal.

### LV-002 — Texto abaixo de 18 px (P1, todas, sempre)
`global.css:14` define `font-size: 17px` na raiz e o restante usa `rem`: 0,66 rem = **11,2 px**, 0,7 = 11,9, 0,72 = 12,2, 0,82 = 13,9, 0,85 = 14,5, 0,95 = 16,2, 1 rem = 17 px. Medição automática das 48 declarações `font-size` do arquivo: 46 numéricas, **36 abaixo de 18 px**, menor valor **11,22 px** (linhas 14, 75, 125, 284, 314, 458, 667, 675, 688, 792, 969, 1184, 1201, 1319, entre outras). A §5.2 exige mínimo absoluto de 18 px inclusive em metadados.

### LV-003 — CSS incompatível com webOS 4.0 / Chromium 53 (P1, uma plataforma, sempre)
Contagem em `apps/web/src/theme/global.css`: `gap:` **40**, `inset:` **10**, `aspect-ratio` **2**, `clamp()` **2** (linhas 465 e 721, com `vw` — proibido pela §5.2), `scroll-behavior: smooth` **2**, `backdrop-filter` **1**. A §7.3 lista exatamente esses recursos como indisponíveis no alvo; `aspect-ratio` e `clamp()` só existem a partir do Chromium 79/88. O JS está protegido (`target: es2017` em `vite.config.ts`, verificado: sem `?.`, `??=`, `AbortSignal.timeout` no bundle), mas o CSS não tem fallback.

Risco: em webOS 4.0 o layout perde espaçamento entre itens e `clamp()` cai para o tamanho herdado; em telas de 32" o texto fica ainda menor (agrava LV-002).

### LV-004 — `id` Tizen placeholder (P1, Tizen, sempre)
`apps/tizen/config.xml:4` → `id="http://yourdomain/leveiptv"`. A §9.2 exige `tizen:application id` válido; o placeholder impede a instalação/publicação. `tizen:application id="LeveIPTV0.LeveIPTV"` está consistente, mas o `id` do widget não.

### LV-005 — Pacotes sem assinatura (P1, lojas, sempre; bloqueado por ambiente)
`build/webos` (817 KB) e `build/tizen` (800 KB) são staging, não artefatos assinados; não há `.ipk`, `.wgt` nem `.aab`. `package.json` não tem `package:android` e o Android SDK não está instalado. Critério de aceite #9 não atendido — depende de certificados e SDK, não de código.

### LV-006 — Listas sem virtualização (P2)
`components/Row.tsx` renderiza `props.children` integralmente e `Movies/Séries` usam grade incremental por página, não janela virtual. Com 2.966 canais / 33.738 filmes, uma seção longa cria centenas de nós. A §8 exige virtualização com reciclagem.

### LV-007 — Catálogo/EPG em `localStorage` (P2)
`data/storage.ts` usa apenas `localStorage`; `TtlCache` corta entradas acima de 2,5 MB e cai para memória (documentado em R6). Não há IndexedDB em `apps/web/src` (varredura sem ocorrências), contrariando §7.3 e §8.

### LV-008 — EPG sem teto (P2)
`repository.ts:452` faz `fetchText(url, 60_000)` e entrega o XML inteiro a `parseXmltv`, sem limite de bytes nem de dias; `packages/core/src/parse/xmltv.ts` não tem corte de programas. O `RISKS.md` (R4) afirma teto de 60k programas que não existe no código.

### LV-009 — Legendas (P2)
`player/html5.ts:144` apenas alterna faixas já expostas pelo HLS/video. Não há download de `.srt`, conversão para WebVTT nem decodificação ISO-8859-1, exigidos pela §4.6.

### LV-010 — Conteúdo misto (P2)
Nenhuma referência a `https`/mixed content em `player/` ou `screens/Player.tsx`: app em HTTPS com stream HTTP resulta em erro genérico do navegador, não no aviso claro pedido pela §4.6.

### LV-011 — Lint ausente (P2)
Não existem `eslint`/`prettier` no repositório (`ls` sem configs, sem dependências) e `.github/workflows/ci.yml` roda apenas `typecheck`, `test` e `build`. §7.5 pede ESLint + Prettier e CI com lint.

### LV-012 — Sem E2E (P2)
Não há Playwright nem testes de fluxo; a §7.5 pede Home, navegação e player automatizados. Já registrado como pendência no QA.

### LV-013 — Catch-up e bloqueio por categoria (P2)
Sem `timeshift.php` e sem UI para `blockedGroups` (campo existe em preferências). Documentado no QA.

**Correção (08/11/2026):** canais Xtream passam a carregar `tv_archive`/`tv_archive_duration`; o guia (agora acessível pelo botão “Guia” de cada canal) abre programas passados dentro da janela em `streaming/timeshift.php`. `blockedGroups` ganhou seleção em Configurações e a mesma regra de PIN usada por classificação, aplicada em Home, TV ao Vivo, Busca, Detalhe e zapping. Evidência em [`CORRECOES.md`](CORRECOES.md) (BLOCO 9).

### LV-014 — Documentação incorreta (P3, corrigido)
`docs/QA.md` dizia que existia “marcação de tempo no boot via `performance`”; a varredura não encontra `performance.mark`/`measure`. Texto corrigido nesta auditoria.

### LV-015 — Ícone Tizen (P3)
`apps/tizen/icons/store-512x423.png` media 512×423; a §9.2 cita 512×512. **Corrigido:** o asset passou a `store-512x512.png` (512×512) e o `check:store` valida a dimensão.

### LV-016 — Imagens (P3)
Há `loading="lazy"` (`Card.tsx:41`, `Live.tsx:145`), mas nenhum limite de 6 requisições simultâneas nem cache em disco, pedidos pela §8.

**Correção (08/11/2026):** novo `AppImage`/`imageLoader` usado em pôsteres, logos de canal e hero: fila global de **6** downloads, cache `CacheStorage` com 120 itens e fallback para a URL direta quando o CDN não permite CORS. O limite da fila tem teste unitário (`imageLoader.test.ts`).

### LV-017 — Versão mínima webOS (P3)
`README.md` declara webOS 3.0+; a §7.1/§9.1 definem 4.0+ como mínimo. `appinfo.json` não declara versão mínima.

## 5. Rastreabilidade dos 12 critérios de aceite

| # | Critério | Evidência | Resultado |
|---|---|---|---|
| 1 | Cadastro e Home em < 1 min | Onboarding login-first + DNS chips; login real validado em 07/11/2026 (`auth: 1`, `Active`) | **atendido** (com conta real) |
| 2 | 8 telas navegáveis só com D-pad | `navigation/spatial.ts` (setas, Enter, Back 461/10009/8), telas em `src/screens`; QA registra navegação | **atendido** (verificação manual) |
| 3 | HLS 60 min + troca VOD/ao vivo | Canal ao vivo HLS (`readyState 4`, buffer 0–46,7 s) e MP4 (`readyState 4`, 58:25) reproduzidos; 60 min contínuos não medidos | **parcial** |
| 4 | Zapping ≤ 1,5 s / VOD ≤ 2,5 s | Não medido (exige TV e rede de 20 Mbps) | **não executado** |
| 5 | Metas da §8 em TV 2019 e 2023 | Nenhuma medição em TV; bundle inicial 38,7 KB gzip e pacotes 817/800 KB medidos | **parcial** |
| 6 | 0 crashes em 2 h | Não executado (sem aparelho) | **não executado** |
| 7 | Favoritos/progresso/prefs persistem | `leveiptv.state` restaura perfil e preferências no reload; favoritos/histórico não exercitados ponta a ponta | **parcial** |
| 8 | Controle parental bloqueia e pede PIN | `ui/parental.ts` + `hashPin` SHA-256 + `PinPrompt`; por classificação, não por categoria | **parcial** |
| 9 | Pacotes assinados | Staging gerado, sem `.ipk/.wgt/.aab` assinados | **não atendido** |
| 10 | README de build/assinatura + textos de loja | `README.md`, `docs/BUILD.md`, `docs/PUBLISHING.md`, `docs/STORE.md`, `docs/legal/*` | **atendido** (screenshots pendentes) |
| 11 | Testes e build sem erro de tipo | `npm run typecheck` 0; `npm test` 38/38; `npm run build` OK | **atendido** |
| 12 | Revisão visual contra a §5 | Tokens divergem; contraste 3,20:1 e texto < 18 px (LV-001/002) | **não atendido** |

## 6. Cobertura executada

- Build: `npm run build` OK, chunk inicial **39.613 bytes gzip**, hls.js em chunk separado (187 KB gzip, sob demanda).
- Pacotes: `build/webos` 817 KB, `build/tizen` 800 KB; ícones webOS exatos (80×80, 130×130, 1920×1080, 1920×1080) e Tizen 150/232/splash 1920×1080.
- Android: `minSdk 21`, `targetSdk 34`, `LEANBACK_LAUNCHER`, banner 320×180, ícone 512×512.
- Segurança estática: sem `innerHTML`, `dangerouslySetInnerHTML`, `eval`, `new Function`, `any` ou `@ts-ignore` em `apps/web/src` e `packages/core/src`; único `console.log` é o logger de `platform.ts`.
- Busca: histórico limitado a 10 (`store.ts:329`), resultados limitados a 60.
- Persistência: senha ofuscada com XOR+Base64 (`storage.ts`), PIN com SHA-256 e comparação em tempo constante.
- Reprodução: canal ao vivo e filme MP4 verificados no navegador; AVPlay coberto por teste unitário com API falsa.

## 7. Não foi possível testar

- AVPlay real, boot a frio, 60 fps, memória, zapping e soak test de 2 h: exigem TV webOS/Tizen e Android TV.
- Assinatura `.ipk`/`.wgt`/`.aab`: exigem certificados das fabricantes e Android SDK.
- DRM Widevine: exige provedor com conteúdo protegido.
- DNS 2/3 no aparelho: o Chromium do desktop rejeita o TLS (`ERR_SSL_VERSION_OR_CIPHER_MISMATCH`).

## 8. Inconsistências da especificação

1. **§7.3 × §5.2**: a spec proíbe `gap`, `inset`, `aspect-ratio` e `clamp()` no alvo webOS 4.0, mas o próprio layout descrito (cards lado a lado, hero com proporção fixa) é mais simples de implementar com eles — a restrição é correta, a §5.2 deveria repeti-la.
2. **Critério #9 × §4.10**: exige `.pkg` do Roku na definição de pronto, mas a §7.1 coloca Roku na fase 2. O critério deveria excluir `.pkg`.
3. **“Continuar assistindo por perfil” (§4.6)**: a arquitetura tem um único `activeProfileId` e um único histórico; perfis simultâneos (família) não estão previstos.
4. **Controle parental por classificação (§4.9)**: listas IPTV raramente trazem classificação indicativa; o bloqueio efetivo depende de categoria, que a spec deixa como opção e o app não implementa.
5. **Meta de boot ≤ 3 s** sem orçamento de Rede/CPU por etapa: sem TV de referência e sem instrumentação no código, a meta não é verificável como está escrita.
6. **Ícone Tizen “usualmente 512×512”**: o checklist do Seller Office muda; a spec deveria apontar a fonte oficial em vez de fixar dimensões.

## 9. Próximos passos sugeridos (ordem)

1. Corrigir tokens para os valores da §5.2 (`#2F6FE0`, `#D92D4B`, `#157A52`, `#55677C`) e subir a base tipográfica para 20 px, com piso de 18 px.
2. Substituir `gap`/`inset`/`aspect-ratio`/`clamp()` por margens, `top/left/right/bottom`, `padding-top` e tamanhos fixos — ou declarar webOS 6.0+ como mínimo real.
3. Preencher o `id` do Tizen e gerar `.aab` com o SDK antes de tratar assinatura.
4. Migrar catálogo/EPG para IndexedDB, impor teto de EPG e virtualizar as listas.
5. Fechar lacunas de player (SRT, conteúdo misto) e de processo (ESLint, E2E, lint no CI).
