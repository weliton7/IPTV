# LeveIPTV — entrega organizada por aplicativo

Cada aplicativo tem a sua pasta, com o pacote final pronto para instalar.

| Pasta | Aplicativo | Pacote | Teste |
| --- | --- | --- | --- |
| `webos/` | LG webOS | `LeveIPTV-webos.ipk` | Conectado ao painel; reprodução validada no player web (BLOCOS 38) |
| `firetv/` | Amazon Fire TV | `LeveIPTV-firetv.apk` (release assinado) | Conectado ao painel; reprodução validada em APK debug no emulador Android TV (BLOCOS 39) |
| `tcl/` | TCL (Android TV / Google TV) | `LeveIPTV-tcl.apk` (release assinado) | Conectado ao painel; ativação testada ao vivo no emulador com o APK release (BLOCO 46); reprodução validada em APK debug (BLOCO 40) |
| `vidaa/` | Hisense VIDAA | `LeveIPTV-vidaa.zip` | Conectado ao painel; reprodução validada em Chromium com agente VIDAA (BLOCO 41) |
| `roku/` | Roku OS | `LeveIPTV-roku.zip` | Ativação pelo painel implementada e validada em sintaxe/lógica (BLOCO 45); player revisado (BLOCO 42). Sem teste em aparelho Roku |
| `android-tv/` | Android TV (caixa) | `LeveIPTV-android-tv.apk` / `.aab` | Fora do escopo pedido; pacote mantido para referência |
| `tizen/` | Samsung Tizen | `LeveIPTV-tizen.wgt` e pacote do emulador | Fora do escopo pedido; pacote mantido para referência |
| `web/` | App web (build estático) | `index.html`, `assets/`, `servers.json` | Base dos apps webOS, VIDAA, Fire TV, TCL e Android TV |
| `painel-admin/` | Painel de gerenciamento de usuários | `index.html`, `app.js`, `config.js`, `styles.css` | Login do administrador e leitura/gravação no Supabase verificados |
| `supabase/` | Banco e função de ativação | `schema.sql` | Rode no SQL Editor do projeto Supabase |
| `documentacao/` | Documentos do projeto | `CORRECOES.md`, `ATIVACAO-SUPABASE.md`, `DIAGNOSTICO-CONEXAO.md`, `BUILD.md` | Histórico completo dos blocos 1 a 46 |

## O que foi verificado no painel
- Projeto Supabase: `https://xwrledebxjidcncybqwh.supabase.co`.
- A função de ativação responde e devolve o cadastro da TV ativa.
- A chave pública do app não lê as tabelas (bloqueada, correto).
- O painel lista as TVs, servidores e listas M3U.

## O que falta
- Testar em TV física: webOS, Fire TV, TCL e VIDAA.
- Testar em aparelho Roku real: a ativação e o player.
- Para cada TV: instalar o pacote, cadastrar o código do aparelho no painel e repetir o roteiro de reprodução.

## Observações
- Os apps web (webOS, VIDAA, Fire TV, TCL, Android TV) já levam a URL e a chave pública do painel no pacote.
- O app Roku leva a mesma URL e chave em `apps/roku/source/config.brs`.
- O `painel-admin/config.js` tem só a URL e a chave pública; a senha do administrador não fica salva aqui.
- Os projetos-fonte continuam em `apps/` (cada aplicativo na sua pasta) e o código de cada pacote está no repositório.
