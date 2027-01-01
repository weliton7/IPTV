# LeveIPTV — Hisense VIDAA

App HTML5 da LeveIPTV para TVs Hisense (VIDAA U4 e later), vendidas no Brasil.

## Estratégia

O VIDAA é um sistema Linux com motor Chromium e roda o mesmo build web de
`apps/web` (Preact + TypeScript + Vite), igual a webOS e Tizen. Só o pacote muda:
`manifest.json`, ícones e o envio pelo processo de parceiro da VIDAA.

| Item | Valor |
|---|---|
| Base | `apps/web` (mesmo código das outras TVs) |
| Player | HTML5 + `hls.js` (Chromium do VIDAA; sem player nativo público) |
| Embalagem | `.zip` com o build + `manifest.json` (gerado por `npm run package:vidaa`) |
| Loja | VIDAA Partner Engagement (não há portal público; o envio é via parceiro) |

## Desenvolvimento

```bash
npm install
npm run dev            # testa a UI no navegador em 127.0.0.1:5173
npm run typecheck
npm test
npm run build          # gera apps/web/dist
npm run assets         # gera ícones e splash em apps/vidaa/icons
npm run package:vidaa  # gera dist/LeveIPTV-vidaa.zip
```

## Instalação para teste

O VIDAA não tem SDK público. As rotas de teste são:

1. **TV em modo desenvolvedor/parceiro**: enviar o `.zip` ou carregar a URL HTTPS
   do build pelo fluxo de parceiro (TV de amostra ou dev box fornecidos pela VIDAA).
2. **Navegador da TV**: abrir o `apps/web/dist` servido por HTTPS para validar a UI e
   a navegação por controle (não é prova de performance em hardware).
3. **Sideload antigo**: o endereço `hisense://debug` existia em firmwares antigos e
   foi removido por volta de 2024; não contar com ele.

## Publicação

O envio é feito pelo processo de parceiro VIDAA (contato em `vidaa.com/partners`):
contrato de parceria, conta de desenvolvedor e revisão técnica. Os textos de loja
estão em `docs/STORE.md` e os requisitos comuns em `docs/PUBLISHING.md`.

## Pendências

- Validar o `.zip` e o player HTML5/HLS em TV Hisense VIDAA real.
- Mapear o bridge `Hisense_*` quando o material de parceiro (sob NDA) for recebido;
  o app já detecta `VIDAA`/`Hisense` em `apps/web/src/platform.ts`.
