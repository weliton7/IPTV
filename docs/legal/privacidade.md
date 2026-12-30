# Política de Privacidade — LeveIPTV

Última atualização: 30 de dezembro de 2026.

Versão publicada: <https://weliton7.github.io/IPTV/privacidade.html> · English: <https://weliton7.github.io/IPTV/privacy.html> · 한국어: <https://weliton7.github.io/IPTV/privacy-ko.html>. O HTML de origem fica em `docs/legal/site/` e é copiado para o site pelo workflow do GitHub Pages.

O LeveIPTV é um aplicativo reprodutor de listas de IPTV para Smart TVs (Samsung Tizen, LG webOS, Android TV e navegador). Esta política explica quais dados o aplicativo trata, para que serve cada um e como exercer os seus direitos.

## 1. Responsável

Weliton Silva Barbosa (LeveIPTV), Brasil. Contato para assuntos de privacidade e suporte: <welitonsilvabarbosa7@gmail.com>.

## 2. Dados tratados

- **Código do aparelho e ativação.** Quando o aplicativo é distribuído com ativação, ele lê o código do aparelho (endereço MAC ou DUID em TVs Samsung, ANDROID_ID no Android TV e um código local `TV-XXXXXXXX` nas demais plataformas) e o envia ao nosso servidor (Supabase) para verificar se o aparelho está liberado. O servidor guarda o código do aparelho, a situação da ativação e os dados de acesso ao provedor (endereço do servidor, usuário e senha) vinculados à assinatura do cliente.
- **Dados da sua lista.** Endereço da lista M3U, servidor, usuário, senha e EPG ficam no aparelho, ofuscados, e são enviados apenas ao provedor escolhido por você para carregar a lista e o guia de programação. O vídeo é transmitido do provedor direto ao seu aparelho; não passa pelos nossos servidores.
- **Uso no aparelho.** Favoritos, histórico de reprodução, progresso, buscas recentes, preferências e PIN parental (guardado como hash) ficam somente no armazenamento local do aparelho.
- **Login no provedor.** O usuário e a senha digitados no aplicativo são enviados diretamente ao provedor escolhido, sem passar pelos nossos servidores.

## 3. Dados que não coletamos

Não pedimos nome, e-mail, telefone, contatos, localização precisa nem ID de publicidade. Não acessamos microfone nem câmera. Não usamos anúncios, rastreadores, ferramentas de analytics ou SDKs de redes sociais.

## 4. Compartilhamento

- **Supabase** — banco de dados e hospedagem usados para verificar a ativação do aparelho; atua como operador em nosso nome.
- **Provedor de IPTV contratado por você** — recebe o código do aparelho apenas se a ativação automática do provedor estiver configurada, além das credenciais da sua lista.
- **Autoridades** — somente quando houver exigência legal ou ordem judicial.

Não vendemos, alugamos nem compartilhamos dados pessoais para publicidade.

## 5. Segurança e prazo de guarda

O código do aparelho e os dados de ativação ficam guardados enquanto o aparelho estiver cadastrado; ao excluir o cadastro, eles são removidos. As credenciais são ofuscadas no aparelho e a comunicação com o Supabase usa HTTPS. Se o provedor escolhido usar HTTP, o tráfego da lista e do vídeo ocorre sem criptografia na sua rede; o aplicativo avisa sobre isso no login e nas configurações.

## 6. Seus direitos (LGPD, Lei nº 13.709/2018)

Você pode solicitar confirmação do tratamento, acesso, correção, anonimização, bloqueio ou eliminação dos dados, portabilidade, informação sobre compartilhamento e revogação do consentimento. Para exercer esses direitos, envie o código do aparelho ao e-mail de contato; a exclusão do cadastro remove o código e os dados de acesso vinculados em até 15 dias. No próprio aplicativo, você pode remover listas em **Configurações → Minhas listas → Remover** e desinstalar o app para apagar os dados locais.

## 7. Crianças e adolescentes

O aplicativo não é direcionado a menores de 18 anos. O controle parental permite bloquear conteúdos por classificação indicativa e por categoria usando um PIN.

## 8. Conteúdo de terceiros

O LeveIPTV não hospeda, distribui nem vende conteúdo. Canais, filmes e séries são fornecidos pelo provedor contratado por você.

## 9. Alterações desta política

Mudanças serão publicadas nesta página com a data de atualização. Alterações relevantes também podem ser informadas na descrição do aplicativo na loja.

## 10. Contato

Dúvidas ou pedidos: <welitonsilvabarbosa7@gmail.com>.
