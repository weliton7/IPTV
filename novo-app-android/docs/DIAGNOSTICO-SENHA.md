# Diagnóstico e resolução — login digitável só com o controle

Data: 08/11/2026 · Base: `PROMPT-RESOLUCAO-SENHA-LeveIPTV.md` · Build de produção medido no Chromium em `http://127.0.0.1:4173`.

## 1. Sintoma reproduzido

**Relato (simulador webOS, janela 1368×760):** onboarding em “Entrar com login e senha”, DNS 2 selecionado, SERVIDOR preenchido, USUÁRIO focado com `—`; SENHA cortada pela borda inferior; nenhum teclado virtual visível; números do controle não escrevem nada.

**Reprodução medida no navegador (bundle anterior):**

- 1280×720 e 1920×1080: com USUÁRIO focado e teclado fechado, pressionar `2`, `6`, `9` deixou os campos em `["—", "http://whdhehshe.top", "—", "—"]` e `keyboard: false`. Os dígitos foram para `leveiptv:channel`, um no-op no onboarding (RC2).
- O teclado só era montado depois de um OK no campo; aí o painel já estava maior que a janela e o `body` cortava SENHA/CONECTAR (RC1).
- 1920×1080: `.onboarding` media **1714 px** de altura, `clientHeight == scrollHeight == 1714`, `scrollTop: 0`; o “enquadramento” que parecia funcionar vinha de `bodyScrollTop: 343` (rolagem programática do body, que tem `overflow: hidden`). Em 1280×720: 1671 px e `bodyScrollTop: 682`.
- O teclado tinha 45 teclas, só minúsculas, `. - _ / :`, e exibia `key.toUpperCase()` inserindo o caractere minúsculo (RC4).

O simulador não é automatizável aqui; a reprodução foi feita no mesmo motor (Chromium/webOS 26) e nas mesmas resoluções, incluindo 1368×760.

## 2. Medições

### Antes

| Viewport | `.onboarding` clientHeight / scrollHeight | scrollTop | bodyScrollTop | Teclado | Dígitos diretos |
|---|---|---|---|---|---|
| 1920×1080 | 1714 / 1714 | 0 | 343 | 45 teclas, só via OK | não escrevem |
| 1280×720 | 1671 / 1671 | 0 | 682 | 45 teclas, só via OK | não escrevem |
| 1368×760 | (mesmo padrão) | 0 | — | fora da janela | não escrevem |

### Depois

| Viewport | clientHeight / scrollHeight | scrollTop | Teclado (top→bottom) | Teclas | Dígitos diretos |
|---|---|---|---|---|---|
| 1920×1080 | 1080 / 1854 | 573 | 510 → **990** | **64** | `269` |
| 1280×720 | 720 / 1811 | 912 | 150 → **630** | **64** | `269` |
| 1368×760 | 760 / 1816 | 874 | 190 → **670** | **64** | `269` |

Foco sempre em `.key` (`activeElement: focusable key`), teclado inteiro dentro de `innerHeight` e Shift/`A`/`@` produzindo `269A@`.

## 3. Causas

| # | Status | Evidência |
|---|---|---|
| RC1 — onboarding sem área rolável real | **confirmada** | `min-height: 100%` deixava a caixa crescer; `clientHeight == scrollHeight` e `scrollTop 0`; só o body rolava, escondido por `overflow: hidden` |
| RC2 — teclado só abre no OK; dígitos viram canal | **confirmada** | com o teclado fechado, `2 6 9` não alterou nenhum campo e `keyboard: false` |
| RC3 — teclado/CONECTAR fora da tela após abrir | **confirmada** | painel de 1714 px em viewport de 1080; SENHA cortada na captura do simulador |
| RC4 — teclado mostra maiúscula e insere minúscula; sem símbolos | **confirmada** | 45 teclas, `toUpperCase()` no rótulo e `value + key` no insert; nenhum símbolo de senha |
| Extra — perda de caractere em digitação rápida | **confirmada** | `2 6 9` rápidos viravam `29` porque o efeito do render reescrevia o ref com o valor antigo |
| Extra — timer de foco roubava o campo escolhido | **confirmada** | `focusFirst` após 70 ms focava NOME depois de o usuário já estar em USUÁRIO |

## 4. Causa raiz

O onboarding não tinha rolagem própria (a caixa crescia em vez de rolar) e o teclado só existia depois do OK do campo; com ele fechado os dígitos viravam troca de canal e, ao abrir, o teclado exibia maiúsculas inserindo minúsculas e ficava fora da área visível — por isso a senha nunca era digitável apenas com o controle.

## 5. Cadeia causal

1. `global.css:1275` — `.onboarding` com `min-height: 100%` + `overflow-y: auto`: a caixa cresce com o conteúdo, `overflow` nunca age e `body { overflow: hidden }` corta o excedente.
2. `SourceForm.tsx:106` (`handleFieldFocus`) não existia; só `onClick` em `SourceForm.tsx:219` alternava `active`.
3. `spatial.ts:174-206` — texto só é encaminhado quando `keyboardOpen`; fechado, dígitos caem em `leveiptv:channel` (`:199`), no-op no onboarding.
4. `SourceForm.tsx:308` monta o teclado abaixo dos quatro campos, maior que a janela; `scrollIntoView` não tinha ancestral rolável (`spatial.ts:62`).
5. `VirtualKeyboard.tsx:5-17` — `ROWS` sem maiúsculas/símbolos; rótulo em caixa alta e inserção minúscula.
6. `VirtualKeyboard.tsx` — refs internos de valor eram reescritos pelo efeito do render, perdendo a tecla anterior em digitação rápida.

## 6. Correção aplicada

- **RC1:** `.onboarding` com `height: 100vh`, `min-height: 0`, `overflow-y: auto`, `scroll-padding-bottom: 3rem` e `scroll-margin-block` no grupo do teclado (`global.css:1275`, `:1295`). Usei `100vh` em vez de `height: 100%` porque o pai é o `body`; `100%` resolveria para `auto` e manteria o defeito.
- **RC2:** teclado abre no foco do campo (`SourceForm.tsx:57` `openField`, `:106` `handleFieldFocus`), com supressão de 500 ms ao fechar para Pronto/Escape não reabrirem, e sem roubar o foco de quem já navegou. Fora do onboarding nada mudou: `keyboardOpen` falso mantém o zapping.
- **RC3:** rolagem do grupo do teclado após o layout (`SourceForm.tsx:96-101`), com `block: 'nearest'`; `focusElement` continua com `preventScroll` + `scrollIntoView`, agora com efeito real.
- **RC4:** Shift alternando `abc`/`ABC` e duas linhas de símbolos (`@ # $ % & * ( ) + = ~ ^`, `! ? , ; : ' " - _ . /`); a tecla insere exatamente o que mostra (`VirtualKeyboard.tsx:63`), 64 teclas no total.
- **Extras:** inserção/⌫/Limpar por atualização funcional no formulário (`SourceForm.tsx:68` `insertIntoActive`), sem buffer no teclado; busca (`Search.tsx:58`) migrada para a mesma API; guarda de `event.repeat` preservada (`spatial.ts:156`); Escape/Voltar fecha o teclado sem sair.

**Não tocado:** campos continuam `div` focáveis (sem `<input>`), teclado do sistema, provedor/DNS/credenciais, paleta e tipografia, navegação de outras telas.

## 7. Prova

`npx playwright test apps/web/e2e/password-keyboard.spec.ts` → **3/3** (1920×1080, 1280×720, 1368×760) e suíte completa **8/8**; 66/66 unitários; `typecheck` 0; `lint` 0 erros; `format:check` limpo; `check:contrast` 27/27; `check:legibility` 51/51; `check:compat` 0; `check:store` OK.

Critérios de aceitação:

| # | Critério | Resultado |
|---|---|---|
| 1 | Teclado inteiro ao focar USUÁRIO, sem OK | **OK** — abre no foco; `keyboard.bottom ≤ innerHeight` |
| 2 | `2 6 9` escrevem `269` direto | **OK** — medido nos três viewports |
| 3 | Mesmo em SENHA, com `●` por caractere | **OK** — `●●●` |
| 4 | Maiúscula e símbolos (`@ _ !`) | **OK** — `269A@_!` no teste |
| 5 | Setas, OK, ⌫/Backspace, Pronto devolve foco | **OK** — setas mudam a tecla; OK insere; ambos apagam; `data-field="username"` após Pronto |
| 6 | Segurar OK não pisca | **OK** — Enter com `repeat: true` não altera o campo |
| 7 | Escape/Voltar fecha sem sair | **OK** — teclado desmonta, heading permanece |
| 8 | Campo, teclado e CONECTAR alcançáveis; `keyboard.bottom ≤ innerHeight` | **OK** — 3 viewports; ArrowDown → ações → ArrowLeft chega em CONECTAR |
| 9 | `player_api.php` recebe a senha | **NÃO VERIFICADO** — exige conta real; nenhum valor de senha foi registrado |
| 10 | Zapping preservado fora do onboarding | **OK** — teste escuta `leveiptv:channel` com `5` |

Pacote webOS regerado: `dist/br.com.leveiptv.app_1.0.0_all.ipk` (534.156 bytes) apontando para `index-C_FlKAZY.js` em `build/webos/app` (hash novo em relação ao `index-D5PiJ0Rb.js` anterior).

## 8. Não verificado

- Login real no provedor e a presença/comprimento de `password` na aba Network do `player_api.php` (critério 9): precisa da conta e da senha reais, que não estão neste ambiente.
- Simulador webOS TV 26 e TV LG: o pacote foi reempacotado, mas a instalação e o teste com o controle virtual são manuais.
- Desempenho/AVPlay e assinatura do `.ipk` continuam fora deste escopo.
