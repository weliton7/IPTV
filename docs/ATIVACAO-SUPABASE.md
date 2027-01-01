# Ativação por MAC e painel de TVs (Supabase)

Fluxo opcional para gerenciar as TVs:

1. A TV abre o app e lê o código do aparelho: no Tizen, o MAC (`webapis.network.getMac()`) e, se não houver, `tizen.network.wifi.getMacAddress()`; depois o DUID; no Android TV, o `ANDROID_ID` (`ATV-...`) pela ponte nativa; sem identificador nativo, um código local `TV-XXXXXXXX`. O MAC pode vir com `:`, `-`, espaço ou os 12 dígitos seguidos; o app e o painel gravam sempre `AA:BB:CC:DD:EE:FF`.
2. O app chama a função `ativar_dispositivo` no Supabase com esse código.
3. Se a TV estiver cadastrada e ativa no painel, o app entra direto com usuário, senha e servidor do cadastro (sem onboarding).
4. Se não estiver cadastrada, aparece a tela **Dispositivo não ativado** com o código para enviar ao suporte. Se o Supabase não responder, a mesma tela mostra o erro e o botão **Atualizar / Tentar novamente**.

Sem `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` o app continua abrindo no fluxo normal (login manual, link M3U e demonstração).

## 1. Criar o projeto no Supabase

Crie um projeto em <https://supabase.com/dashboard> (plano gratuito serve para começar).

## 2. Criar as tabelas e regras

No **SQL Editor** do projeto, cole e rode todo o arquivo [`supabase/schema.sql`](../supabase/schema.sql). Ele cria:

- `servidores` — `nome`, `url_base`, `ativo`.
- `clientes` — `nome`, `mac_address` (único), `usuario_iptv`, `senha_iptv`, `servidor_id`, `ativo`.
- Regras RLS: só usuários autenticados leem/gravam as tabelas; a chave `anon` não acessa nenhuma delas diretamente.
- Função `ativar_dispositivo(p_mac text)`: liberada para `anon`, devolve **uma linha** (`usuario_iptv`, `senha_iptv`, `servidor_url`) só do MAC cadastrado com TV ativa e servidor ativo.

O código é normalizado igual no app, no painel e no banco: maiúsculas e sem espaços. Um MAC (`AA:BB:CC:DD:EE:FF` ou `AA-BB-...`) vira `AA:BB:CC:DD:EE:FF`; DUID, `TV-XXXXXXXX` e `ATV-XXXXXXXX` mantêm o hífen. Se você já rodou uma versão anterior deste arquivo, rode-o de novo: funções e gatilho são atualizados sem apagar dados.

## 3. Criar a conta de administrador

Em **Authentication → Users → Add user**, crie o e-mail e a senha do administrador (marque *Auto Confirm User*).

Em **Authentication → Sign In / Providers**, desligue **Allow new users to sign up** para que ninguém crie conta sozinho.

## 4. Configurar o app da TV

Em **Project Settings → API**, copie **Project URL** e a chave **anon public**.

Crie `apps/web/.env.local` (modelo em [`apps/web/.env.example`](../apps/web/.env.example)):

```env
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=SUA_CHAVE_ANON
```

Depois gere o pacote (o script refaz o build web para gravar as chaves):

```bash
npm run package:tizen     # ou npm run package:android
```

O `config.xml` do Tizen já inclui o privilégio `http://developer.samsung.com/privilege/network.public`, necessário para `webapis.network.getMac()`. O empacotador já injeta `$WEBAPIS/webapis/webapis.js`.

> O `build` grava as variáveis `VITE_*` dentro do pacote. Gere o pacote de novo depois de mudar a URL ou a chave.

## 5. Abrir o painel

```bash
npm run admin        # http://127.0.0.1:5174
```

O painel é a pasta [`apps/admin`](../apps/admin) (HTML/CSS/JS puro, sem build) e pode ser publicado em qualquer hospedagem estática.

1. Informe a URL do Supabase, a chave `anon` e o e-mail/senha do administrador. Para não repetir, preencha [`apps/admin/config.js`](../apps/admin/config.js) (nesta máquina já está preenchido com a URL e a chave `anon` de `apps/web/.env.local`; só falta o login).
2. Na aba **Servidores**, cadastre o endereço base do provedor (ex.: `http://provedor.top`).
3. Na aba **TVs**, clique em **Nova TV**, cole o MAC/código mostrado na TV, escolha o servidor e informe usuário e senha IPTV.
4. Na TV, use **Atualizar / Tentar novamente**. O app entra direto.

Para bloquear uma TV, desative-a (ou desative o servidor dela). A TV perde o acesso na próxima abertura. Para liberar de novo, reative.

## 6. Testar com o Supabase real

Com o projeto criado, o administrador cadastrado e `apps/web/.env.local` preenchido, acrescente também o e-mail e a senha do administrador no mesmo arquivo (nomes sem `VITE_` não entram no pacote do app):

```env
LEVEIPTV_ADMIN_EMAIL=voce@exemplo.com
LEVEIPTV_ADMIN_PASSWORD=sua-senha
```

E rode:

```bash
node scripts/test-supabase.mjs
```

Também é possível passar as duas variáveis só no ambiente. O script confere: login no Auth, leitura/gravação bloqueadas para a chave `anon`, cadastro/edição/exclusão de servidor e TV, normalização do MAC/código, RPC de ativação, bloqueio por TV/servidor inativo, duplicidade de MAC e servidor em uso. Ele cria dados com nomes `Teste ...` e apaga tudo no final. Sem as variáveis do administrador, ele roda só a parte pública (chave `anon` e RPC).

O teste de ponta a ponta na TV precisa do pacote instalado (`npm run package:tizen` / `npm run package:android`): cadastre o código mostrado na tela de ativação no painel e toque em **Atualizar / Tentar novamente**.

## Segurança

- A chave `anon` fica no pacote do app e é pública. A proteção das tabelas está nas regras RLS: só a conta autenticada do administrador lê `clientes` e `servidores`.
- A TV usa só a função `ativar_dispositivo`, que devolve as credenciais de **um** cadastro por chamada.
- O estado de conectividade de cada projeto fica em `public.projetos` (só a conta autenticada acessa). Grave de novo com `node scripts/save-project-status.mjs`.
- O MAC não é um segredo: quem tiver a chave `anon` e souber um MAC cadastrado consegue chamar a função. Use a ativação para controle comercial simples, não como autenticação forte.
- Se quiser revogação automática de credenciais expostas, troque a senha IPTV da TV no painel do provedor.

## Onde está no código

| Arquivo | Papel |
| --- | --- |
| `apps/tizen/config.xml` | Privilégio `network.public` para ler o MAC |
| `apps/androidtv/app/src/main/java/br/com/leveiptv/app/MainActivity.java` | Ponte nativa `LeveIPTVNative.deviceId()` com o `ANDROID_ID` |
| `apps/web/src/config/activation.ts` | Lê `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` |
| `apps/web/src/data/deviceId.ts` | MAC → DUID → `ATV-...` (Android TV) → código local `TV-XXXXXXXX` |
| `apps/web/src/data/activation.ts` | Chamada à RPC e separação entre bloqueado e erro |
| `apps/web/src/store.ts` | Estado da ativação e criação do perfil Xtream da TV |
| `apps/web/src/screens/Activation.tsx` | Tela de carregando / bloqueado / erro |
| `apps/web/src/App.tsx` | Mostra a tela de ativação antes do onboarding |
| `supabase/schema.sql` | Tabelas, RLS e RPC |
| `apps/admin/` | Painel de TVs e servidores |
| `scripts/package.mjs` | Refaz o build web (chaves `VITE_*`) antes de empacotar |
| `scripts/test-supabase.mjs` | Teste de fumaça contra o Supabase real |
| `apps/roku/source/config.brs` | URL e chave pública do painel no app Roku |
| `apps/roku/source/activation.brs` | Código `RKU-...` do aparelho, chamada POST e leitura da resposta |
| `apps/roku/components/ActivationTask.brs` | Consulta ao painel fora da thread da interface |
| `apps/roku/components/MainScene.brs` | Tela de ativação: carregando, bloqueado, erro, tentar de novo e demonstração |

## Outras plataformas

Em TV Samsung/Tizen o código é o MAC (ou DUID). No Android TV é o `ANDROID_ID` no formato `ATV-...`, lido pela ponte nativa. No Android 8+, o `ANDROID_ID` muda se o app for reinstalado com outra chave de assinatura (por exemplo, build de debug e build de release); cadastre o código do pacote que vai ficar na TV. No Roku o código é `RKU-<ID do Roku>` (`roDeviceInfo.GetDeviceID()`); sem ID, usa o `TV-XXXXXXXX` guardado no registro do aparelho. No navegador, emulador ou webOS o código é o `TV-XXXXXXXX` gerado e guardado no aparelho. Para webOS com MAC real seria preciso ler o identificador da plataforma nativa.
