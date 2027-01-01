# Diagnóstico de conexão — LeveIPTV

Este guia explica o que cada mensagem de erro significa, como o app decide a causa e como confirmar o problema sem expor a senha.

## Como o app tenta conectar (Xtream)

1. **Endereço candidato**: se o servidor não tem porta explícita, tenta primeiro `http://host` (porta 80) e só depois as portas usuais (8080, 25461, 2095, 2082, 2086, 8000, 8880). Com porta explícita, testa apenas ela.
2. **Vantagem da porta padrão**: as alternativas só são sondadas após ~1,5 s, ou assim que a porta padrão falha por rede/timeout.
3. **Resposta já é diagnóstico**: se a porta padrão **responde** com HTTP 404/526, página HTML (não JSON), credenciais recusadas, conta expirada ou bloqueada, o app **não sonda outras portas** — mostra a causa real. Antes, qualquer falha disparava 8 conexões e a causa real se perdia.
4. **Login (`player_api.php`)**: exige JSON com `user_info` e `auth: 1`. Validade (`exp_date`) e `status` são classificados nesta ordem: expirada → desativada → credenciais (`auth ≠ 1`) → ativa.
5. **Troca de servidor em Configurações → Conta** tem orçamento total de 6 s e grava a **base que respondeu**, não a URL digitada. A conta só é marcada como salva quando a validação passa.

## Mensagens e causas

| Causa real | O que o app mostra | O que fazer |
|---|---|---|
| Aparelho sem internet / DNS não resolve | **Servidor fora do ar** (não sugere trocar DNS) — detalhe: `sem resposta de rede` | Conferir Wi-Fi/rede; testar outro aparelho na mesma rede |
| Navegador bloqueia a requisição por CORS (o provedor não envia `Access-Control-Allow-Origin`) | Endereço responde, mas bloqueia o acesso do app (o teste E2E fixa esta frase) | No navegador não há contorno confiável: use o app na TV (WebView/Media3 não sofre CORS). Confirmar com o provedor se há suporte a CORS |
| Resposta HTTP 404 | O endereço respondeu, mas não encontrou a API Xtream — confirme porta/endereço | Verificar com o provedor o endereço e a porta corretos; testar “Outro servidor” com a porta explícita (ex.: `http://host:8080`) |
| HTTP 525/526 (certificado Cloudflare inválido) | Certificado de segurança do servidor está inválido. Só o provedor pode corrigir | Avisar o provedor; tentar outro DNS quando houver |
| HTTP 401/403 | O servidor recusou o acesso | Conferir usuário/senha; falar com o provedor |
| Página HTML no lugar do JSON | O endereço respondeu, mas não é uma API Xtream | É a página do painel; usar a URL/porta da API |
| `auth: 0` ou senha errada | Usuário ou senha recusados pelo servidor | Conferir as credenciais criadas no painel |
| `exp_date` passado ou status “Expir*” | A conta expirou. Renove com o provedor | Renovar plano; estado da conta fica “Expirada” |
| Conta desativada/bloqueada | Conta bloqueada ou desativada pelo provedor | Falar com o provedor; estado da conta fica “Bloqueada” |
| Timeout (6 s na troca; 25 s nas chamadas normais) | O servidor não respondeu em X segundos | Testar a rede e outro servidor |
| Stream MPEG-TS progressivo (`.ts`) no player web | Aviso de formato não suportado no player web | Usar canal HLS (`.m3u8`) no navegador/webOS; no Tizen o AVPlay e no Android o Media3 reproduzem TS |
| Stream bloqueado por conteúdo misto (app HTTPS + stream HTTP) | Aviso de conteúdo misto com orientação | Usar stream HTTPS ou o app empacotado da TV |

## Botão “Detalhes”

Depois de uma falha no seletor de servidor, toque em **Detalhes** para ver cada tentativa:

```
O endereço respondeu, mas não encontrou a API Xtream…
Ocultar detalhes
resposta HTTP · HTTP 404 · 142 ms · http://host/player_api.php?username=…&password=***
sem resposta de rede · 4001 ms · http://host:8080/player_api.php?username=…&password=***
```

- **Senha**: sempre mascarada (`password=***`); o parâmetro anti-cache `_` é removido da exibição.
- **Tempo**: em milissegundos, útil para diferenciar timeout de recusa imediata.
- **Tipo**: `sem resposta de rede`, `falha de TLS/certificado`, `tempo esgotado`, `resposta HTTP`, `resposta não é JSON`, `credenciais recusadas`, `conta expirada` ou `conta bloqueada`.

Se o erro não trouxer lista de tentativas (ex.: exceção lançada antes de qualquer requisição), os detalhes mostram o tipo inferido pelo erro e sem URL.

## Lista de servidores (`servers.json`)

- O app lê `./servers.json` na abertura (`loadProviderServers`) com `cache: 'no-store'`.
- Formato: `{ "updatedAt": "AAAA-MM-DD", "servers": [ { "id": "dns1", "label": "DNS 1", "url": "http://..." } ] }`.
- Só entram URLs `http(s)`; ids/labels vazios, duplicados e URLs inválidas são ignorados. Lista vazia, JSON inválido ou falha de rede mantêm a lista embutida de `config/servers.ts`.
- A data de atualização aparece em **Configurações → Suporte**.
- Sempre que possível, use HTTPS nos servidores listados: o app aceita HTTP, mas avisa que os dados trafegam sem criptografia.

## Onde olhar no aparelho

- **LG webOS**: `ares-inspect --device tv --app br.com.leveiptv.app` (console) e `ares-launch`.
- **Android TV**: `adb logcat | grep -i leveiptv` (eventos nativos e Java) e o console do WebView; as respostas de conexão usam `console.debug('[leveiptv:conn]', …)` e nunca incluem a senha.
- **Samsung Tizen**: Tizen Web Inspector (`Debug` do Tizen Studio) ou o log do `sdb`.

## Limitações conhecidas

- No navegador, o CORS do provedor não tem contorno: o mesmo servidor que funciona no app da TV pode falhar no navegador.
- Em webOS o player é HTML5/HLS (o `webOSTV.js` empacotado não traz AVPlay), então MPEG-TS progressivo não toca nesse caminho.
- A API `get_short_epg` não é usada como fonte do guia; o guia depende do XMLTV (`xmltv.php` ou URL de EPG informada).
