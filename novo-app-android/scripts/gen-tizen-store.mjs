import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

/*
 * Gera as imagens do Samsung Seller Office (TV) em apps/tizen/store.
 * As pecas sao criadas do zero em HTML/CSS/SVG (design proprio) e renderizadas
 * em 1920x1080 pelo Chromium; os JPG sao convertidos com ffmpeg.
 *
 * Limites do Seller Office:
 * - logo-1920x1080.png      RGBA 32 bits, 1920x1080, <300 KB (fundo transparente)
 * - icon-bg-1920x1080.png   RGB, 1920x1080, <300 KB (fundo para o logo)
 * - icon-512x423.png        PNG 512x423, <300 KB
 * - background-1920x1080.jpg JPG 1920x1080, <2 MB
 * - screenshot-1..3.jpg     JPG 1920x1080, <500 KB cada (pecas promocionais)
 */

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'apps/tizen/store');
const tmpDir = join(root, 'build/tizen/store-tmp');

/* ---------- marca (SVG inline) ---------- */

function tile(size) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="bg-${size}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4c8dff"/><stop offset="1" stop-color="#6fd3c7"/></linearGradient></defs><rect width="100" height="100" rx="22" fill="url(#bg-${size})"/><path d="M40 29 L40 71 L73 50 Z" fill="#ffffff"/></svg>`;
}

/* ---------- CSS comum das pecas escuras ---------- */

const DARK_CSS = `
*{box-sizing:border-box}
html,body{margin:0;width:1920px;height:1080px;overflow:hidden}
body{font-family:'Segoe UI',Arial,sans-serif;color:#fff;background:#081120;position:relative}
.bg{position:absolute;inset:0;background:
 radial-gradient(900px 640px at 78% 14%, rgba(76,141,255,.36), transparent 64%),
 radial-gradient(760px 560px at 94% 92%, rgba(111,211,199,.24), transparent 62%),
 linear-gradient(135deg,#0a1426 0%,#0b1220 52%,#0a1622 100%)}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px);background-size:96px 96px;mask-image:radial-gradient(1200px 800px at 70% 45%,#000 20%,transparent 85%)}
.brand{position:absolute;left:96px;top:70px;display:flex;align-items:center;gap:16px;z-index:5}
.brand span{font-size:38px;font-weight:700;letter-spacing:-.5px}
.copy{position:absolute;left:96px;top:236px;width:840px;z-index:5}
.eyebrow{display:inline-flex;align-items:center;gap:12px;font-size:23px;font-weight:700;letter-spacing:5px;color:#6fd3c7;padding:12px 26px;border:2px solid rgba(111,211,199,.36);border-radius:999px;background:rgba(111,211,199,.09)}
h1{margin:34px 0 0;font-size:92px;line-height:1.03;font-weight:800;letter-spacing:-2.5px}
h1 em{font-style:normal;background:linear-gradient(90deg,#4c8dff,#6fd3c7);-webkit-background-clip:text;background-clip:text;color:transparent}
.sub{margin-top:30px;font-size:33px;line-height:1.36;color:#b9c8de;width:740px}
.chips{position:absolute;left:96px;bottom:92px;display:flex;gap:16px;flex-wrap:wrap;width:860px;z-index:5}
.chip{font-size:26px;font-weight:600;color:#dbe7f7;padding:14px 26px;border-radius:14px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.13)}
.chip b{color:#6fd3c7;margin-right:10px}
.art{position:absolute;right:56px;top:0;width:980px;height:1080px;display:flex;align-items:center;justify-content:center;z-index:3}
`;

/* ---------- peca 1: TV ao vivo ---------- */

function tvRows() {
  const rows = [
    ['1', 'LH', 'Leve Hits', 'AGORA', '14:30 · Clássicos do pop', 62, true],
    ['2', 'NH', 'Natureza HD', 'AGORA', '14:30 · Vida selvagem', 48, false],
    ['3', 'CC', 'Cinema em Casa', 'AGORA', '14:30 · Sessão da tarde', 55, false],
    ['4', 'N2', 'Notícias 24h', 'AGORA', '14:30 · Boletim das 18h', 70, false]
  ];
  return rows
    .map(
      ([num, logo, name, agora, meta, bar, active]) => `
      <div class="row${active ? ' active' : ''}">
        <div class="num">${num}</div>
        <div class="logo">${logo}</div>
        <div class="info">
          <div class="name">${name}</div>
          <div class="meta"><b>● ${agora}</b>&nbsp; ${meta}</div>
          <div class="bar"><i style="width:${bar}%"></i></div>
        </div>
      </div>`
    )
    .join('');
}

function promoLive() {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
  ${DARK_CSS}
  .tv-wrap{position:relative;width:880px}
  .tv{position:relative;width:880px;background:linear-gradient(160deg,#1c2a44,#0c1526 60%);border-radius:26px;padding:15px;border:2px solid rgba(255,255,255,.15);box-shadow:0 60px 130px rgba(0,0,0,.65),0 0 130px rgba(76,141,255,.30)}
  .screen{background:linear-gradient(160deg,#0f1b31,#0a1322);border-radius:16px;padding:26px 28px;height:520px;overflow:hidden;position:relative}
  .head{display:flex;justify-content:space-between;align-items:center;margin-bottom:20px}
  .head h3{font-size:31px;font-weight:700;margin:0;letter-spacing:-.4px}
  .head span{font-size:20px;color:#8ea4c2}
  .row{display:flex;align-items:center;gap:18px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.07);border-radius:16px;padding:10px 18px;margin-bottom:10px}
  .row.active{background:rgba(76,141,255,.14);border-color:rgba(111,211,199,.5);box-shadow:0 0 0 2px rgba(111,211,199,.12),0 14px 34px rgba(0,0,0,.35)}
  .num{font-size:20px;color:#8ea4c2;width:22px;text-align:center}
  .logo{width:50px;height:50px;border-radius:12px;background:linear-gradient(135deg,rgba(76,141,255,.55),rgba(111,211,199,.45));display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:800;letter-spacing:-.5px}
  .info{flex:1;min-width:0}
  .name{font-size:25px;font-weight:700;letter-spacing:-.3px}
  .meta{font-size:18px;color:#9fb3d0;margin-top:3px}
  .meta b{color:#ff8794;font-weight:700;letter-spacing:.6px}
  .bar{height:5px;background:rgba(255,255,255,.10);border-radius:5px;margin-top:9px;overflow:hidden}
  .bar i{display:block;height:100%;border-radius:5px;background:linear-gradient(90deg,#4c8dff,#6fd3c7)}
  .glow{position:absolute;left:50%;bottom:-70px;width:760px;height:170px;transform:translateX(-50%);background:radial-gradient(ellipse at center,rgba(76,141,255,.45),rgba(76,141,255,0) 70%);filter:blur(10px)}
  .foot{width:240px;height:16px;margin:0 auto;background:linear-gradient(180deg,#1c2a44,#0b1322);border-radius:0 0 14px 14px}
  </style></head><body>
  <div class="bg"></div><div class="grid"></div>
  <div class="brand">${tile(58)}<span>LeveIPTV</span></div>
  <div class="copy">
    <div class="eyebrow">TV AO VIVO</div>
    <h1>Canais ao vivo, com <em>guia de programação</em>.</h1>
    <div class="sub">Zapping por CH+ / CH−, teclas numéricas e catch-up quando o provedor oferece.</div>
  </div>
  <div class="chips">
    <div class="chip"><b>✓</b>Guia de programação</div>
    <div class="chip"><b>✓</b>CH+ / CH−</div>
    <div class="chip"><b>✓</b>Catch-up</div>
    <div class="chip"><b>✓</b>Teclas numéricas</div>
  </div>
  <div class="art">
    <div class="tv-wrap">
      <div class="tv"><div class="screen">
        <div class="head"><h3>TV ao Vivo</h3><span>8 canais</span></div>
        ${tvRows()}
      </div></div>
      <div class="foot"></div>
      <div class="glow"></div>
    </div>
  </div>
  </body></html>`;
}

/* ---------- peca 2: Filmes e series ---------- */

function promoVod() {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
  ${DARK_CSS}
  .stage{position:relative;width:860px;height:780px}
  .poster{position:absolute;border-radius:22px;overflow:hidden;box-shadow:0 40px 90px rgba(0,0,0,.6);border:1px solid rgba(255,255,255,.16)}
  .poster svg{display:block;width:100%;height:100%}
  .poster .cap{position:absolute;left:0;right:0;bottom:0;padding:22px 22px 20px;background:linear-gradient(180deg,transparent,rgba(5,10,20,.88) 55%)}
  .poster .cap strong{display:block;font-size:26px;font-weight:700;letter-spacing:-.3px}
  .poster .cap span{font-size:17px;color:#a9bcd6}
  .p-left{width:286px;height:430px;left:0;top:120px;transform:rotate(-9deg)}
  .p-right{width:286px;height:430px;right:0;top:92px;transform:rotate(8deg)}
  .p-left .cap,.p-right .cap{display:none}
  .p-hero{width:404px;height:606px;left:228px;top:56px;z-index:3;box-shadow:0 60px 130px rgba(0,0,0,.7),0 0 100px rgba(76,141,255,.28)}
  .p-hero .cap strong{font-size:34px}
  .continue{position:absolute;left:92px;bottom:12px;width:640px;z-index:5;display:flex;gap:18px;align-items:center;padding:20px 24px;border-radius:20px;background:rgba(11,21,38,.86);border:1px solid rgba(255,255,255,.16);box-shadow:0 30px 70px rgba(0,0,0,.55);backdrop-filter:blur(14px)}
  .thumb{width:104px;height:64px;border-radius:12px;background:linear-gradient(135deg,#123a5c,#0e6c7a);flex:none;overflow:hidden}
  .thumb svg{display:block;width:100%;height:100%}
  .continue .txt{flex:1}
  .continue .txt strong{display:block;font-size:25px;font-weight:700}
  .continue .txt span{font-size:18px;color:#a9bcd6}
  .continue .bar{height:6px;border-radius:6px;background:rgba(255,255,255,.12);margin-top:10px;overflow:hidden}
  .continue .bar i{display:block;height:100%;width:64%;border-radius:6px;background:linear-gradient(90deg,#4c8dff,#6fd3c7)}
  .play{width:56px;height:56px;border-radius:50%;background:linear-gradient(135deg,#4c8dff,#6fd3c7);display:flex;align-items:center;justify-content:center;flex:none;box-shadow:0 10px 24px rgba(76,141,255,.4)}
  .play svg{width:22px;height:22px}
  </style></head><body>
  <div class="bg"></div><div class="grid"></div>
  <div class="brand">${tile(58)}<span>LeveIPTV</span></div>
  <div class="copy">
    <div class="eyebrow">FILMES E SÉRIES</div>
    <h1>Seus filmes e séries, <em>do seu jeito</em>.</h1>
    <div class="sub">Por categoria, com temporadas, episódios, legendas e áudio. Continue de onde parou.</div>
  </div>
  <div class="chips">
    <div class="chip"><b>✓</b>Retomar</div>
    <div class="chip"><b>✓</b>Temporadas</div>
    <div class="chip"><b>✓</b>Legendas</div>
    <div class="chip"><b>✓</b>Favoritos</div>
  </div>
  <div class="art"><div class="stage">
    <div class="poster p-left">
      <svg viewBox="0 0 286 430" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="pl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a1446"/><stop offset=".55" stop-color="#3a2a7a"/><stop offset="1" stop-color="#0d1026"/></linearGradient></defs><rect width="286" height="430" fill="url(#pl)"/><circle cx="205" cy="120" r="62" fill="#c9b8ff" opacity=".85"/><circle cx="230" cy="100" r="62" fill="#2a1e5c"/><g fill="#fff" opacity=".8"><circle cx="40" cy="60" r="2"/><circle cx="90" cy="110" r="1.6"/><circle cx="150" cy="44" r="2"/><circle cx="60" cy="180" r="1.6"/><circle cx="120" cy="200" r="1.4"/><circle cx="250" cy="210" r="1.6"/><circle cx="30" cy="260" r="1.4"/></g><path d="M0 360 L70 300 L130 340 L190 280 L286 350 L286 430 L0 430 Z" fill="#0a0d1f"/></svg>
      <div class="cap"><strong>Noite Estelar</strong><span>2025 · Drama</span></div>
    </div>
    <div class="poster p-right">
      <svg viewBox="0 0 286 430" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="pr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#062437"/><stop offset=".6" stop-color="#0e5f78"/><stop offset="1" stop-color="#07131f"/></linearGradient></defs><rect width="286" height="430" fill="url(#pr)"/><circle cx="143" cy="186" r="88" fill="#4c8dff" opacity=".85"/><ellipse cx="143" cy="186" rx="128" ry="30" fill="none" stroke="#9fe6dc" stroke-width="7" opacity=".7" transform="rotate(-18 143 186)"/><circle cx="100" cy="150" r="22" fill="#eaf2ff" opacity=".35"/><g fill="#fff" opacity=".75"><circle cx="34" cy="50" r="2"/><circle cx="240" cy="70" r="1.6"/><circle cx="210" cy="40" r="1.6"/><circle cx="50" cy="300" r="1.4"/></g></svg>
      <div class="cap"><strong>Missão Órbita</strong><span>2026 · Ficção</span></div>
    </div>
    <div class="poster p-hero">
      <svg viewBox="0 0 404 606" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="ph" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#071b3a"/><stop offset=".5" stop-color="#124a70"/><stop offset=".78" stop-color="#0e7c86"/><stop offset="1" stop-color="#06202c"/></linearGradient><radialGradient id="sun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#eaf2ff"/><stop offset=".45" stop-color="#8fe3d6"/><stop offset="1" stop-color="#6fd3c7" stop-opacity="0"/></radialGradient></defs><rect width="404" height="606" fill="url(#ph)"/><circle cx="250" cy="250" r="150" fill="url(#sun)"/><circle cx="250" cy="250" r="66" fill="#dff8f3"/><g fill="#fff" opacity=".8"><circle cx="50" cy="70" r="2.2"/><circle cx="120" cy="40" r="1.8"/><circle cx="330" cy="60" r="2"/><circle cx="360" cy="130" r="1.6"/><circle cx="70" cy="150" r="1.6"/></g><path d="M0 470 L90 380 L160 430 L230 360 L310 420 L404 350 L404 606 L0 606 Z" fill="#082536" opacity=".9"/><path d="M0 520 L110 440 L200 490 L280 430 L404 500 L404 606 L0 606 Z" fill="#051824"/><path d="M0 606 L0 556 L404 528 L404 606 Z" fill="#04121c"/></svg>
      <div class="cap"><strong>Horizonte Azul</strong><span>2026 · Aventura</span></div>
    </div>
    <div class="continue">
      <div class="thumb"><svg viewBox="0 0 104 64" preserveAspectRatio="xMidYMid slice"><rect width="104" height="64" fill="#0e3a57"/><circle cx="72" cy="24" r="16" fill="#8fe3d6"/><path d="M0 52 L30 36 L52 48 L78 34 L104 46 L104 64 L0 64 Z" fill="#06202c"/></svg></div>
      <div class="txt"><strong>Horizonte Azul</strong><span>T1 · E4 · 42 min restantes</span><div class="bar"><i></i></div></div>
      <div class="play"><svg viewBox="0 0 24 24"><path d="M7 4 L20 12 L7 20 Z" fill="#fff"/></svg></div>
    </div>
  </div></div>
  </body></html>`;
}

/* ---------- peca 3: leve e facil ---------- */

function promoEasy() {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
  ${DARK_CSS}
  .stage{position:relative;width:900px;height:800px}
  .halo{position:absolute;left:50%;top:50%;width:700px;height:700px;transform:translate(-50%,-50%);background:radial-gradient(circle,rgba(76,141,255,.34),rgba(111,211,199,.12) 45%,transparent 68%);filter:blur(6px)}
  .remote{position:absolute;left:50%;top:50%;width:262px;height:660px;transform:translate(-50%,-50%) rotate(15deg);border-radius:46px;background:linear-gradient(160deg,#2b3d59,#121d31 52%,#0a1220);border:2px solid rgba(255,255,255,.16);box-shadow:0 60px 130px rgba(0,0,0,.7),inset 0 2px 0 rgba(255,255,255,.16),0 0 90px rgba(76,141,255,.25);padding:28px 24px;display:flex;flex-direction:column;align-items:center;gap:20px}
  .r-top{width:100%;display:flex;justify-content:space-between;align-items:center}
  .pill{width:56px;height:30px;border-radius:15px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.12)}
  .power{width:44px;height:44px;border-radius:50%;background:linear-gradient(160deg,#ff7b8a,#e04b5f);display:flex;align-items:center;justify-content:center;box-shadow:0 8px 18px rgba(224,75,95,.35)}
  .power svg{width:22px;height:22px}
  .dpad{position:relative;width:188px;height:188px;border-radius:50%;background:radial-gradient(circle at 35% 28%,#253651,#0e1829 70%);border:1px solid rgba(255,255,255,.12);box-shadow:inset 0 4px 12px rgba(0,0,0,.55),0 16px 30px rgba(0,0,0,.4);flex:none}
  .arrow{position:absolute;color:#9fb3d0;font-size:22px;font-weight:700;line-height:1}
  .arrow.up{top:14px;left:50%;transform:translateX(-50%)}
  .arrow.down{bottom:14px;left:50%;transform:translateX(-50%)}
  .arrow.left{left:14px;top:50%;transform:translateY(-50%)}
  .arrow.right{right:14px;top:50%;transform:translateY(-50%)}
  .ok{position:absolute;left:50%;top:50%;width:78px;height:78px;transform:translate(-50%,-50%);border-radius:50%;background:linear-gradient(135deg,#4c8dff,#6fd3c7);display:flex;align-items:center;justify-content:center;font-size:23px;font-weight:800;letter-spacing:.5px;box-shadow:0 10px 24px rgba(76,141,255,.45),inset 0 2px 0 rgba(255,255,255,.35)}
  .home-row{display:flex;gap:22px}
  .rbtn{width:62px;height:62px;border-radius:50%;background:linear-gradient(160deg,#22324b,#0f1929);border:1px solid rgba(255,255,255,.12);display:flex;align-items:center;justify-content:center;color:#c7d5ea;font-size:24px;box-shadow:0 10px 22px rgba(0,0,0,.4)}
  .colors{display:flex;gap:16px}
  .colors i{width:44px;height:18px;border-radius:9px;display:block}
  .rockers{display:flex;gap:26px}
  .rocker{width:74px;height:150px;border-radius:37px;background:linear-gradient(160deg,#22324b,#0f1929);border:1px solid rgba(255,255,255,.12);display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:18px 0;color:#c7d5ea;font-size:26px;font-weight:700;box-shadow:0 12px 26px rgba(0,0,0,.4)}
  .float{position:absolute;display:flex;align-items:center;gap:14px;padding:18px 24px;border-radius:18px;background:rgba(13,24,42,.86);border:1px solid rgba(255,255,255,.17);box-shadow:0 26px 60px rgba(0,0,0,.5);backdrop-filter:blur(12px);font-size:26px;font-weight:600;white-space:nowrap;z-index:4}
  .float .dot{width:42px;height:42px;border-radius:12px;display:flex;align-items:center;justify-content:center;flex:none}
  .float .dot svg{width:22px;height:22px}
  .f1{left:6px;top:96px}.f2{right:0;top:210px}.f3{left:0;bottom:150px}.f4{right:16px;bottom:64px}
  </style></head><body>
  <div class="bg"></div><div class="grid"></div>
  <div class="brand">${tile(58)}<span>LeveIPTV</span></div>
  <div class="copy">
    <div class="eyebrow">LEVE E FÁCIL</div>
    <h1>Feito para o <em>controle remoto</em>.</h1>
    <div class="sub">Navegação rápida, busca única e interface em português. Sem anúncios e sem rastreadores.</div>
  </div>
  <div class="chips">
    <div class="chip"><b>✓</b>100% em português</div>
    <div class="chip"><b>✓</b>Modo escuro</div>
    <div class="chip"><b>✓</b>Controle parental</div>
    <div class="chip"><b>✓</b>Sem anúncios</div>
  </div>
  <div class="art"><div class="stage">
    <div class="halo"></div>
    <div class="float f1"><span class="dot" style="background:rgba(76,141,255,.22)"><svg viewBox="0 0 24 24" fill="none" stroke="#8fb8ff" stroke-width="2.6"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5 L21 21"/></svg></span>Busca única</div>
    <div class="float f2"><span class="dot" style="background:rgba(111,211,199,.2)"><svg viewBox="0 0 24 24" fill="#6fd3c7"><path d="M13 2 L4 14 L11 14 L10 22 L20 10 L13 10 Z"/></svg></span>Leve e rápido</div>
    <div class="float f3"><span class="dot" style="background:rgba(160,150,255,.22)"><svg viewBox="0 0 24 24" fill="#b9b1ff"><path d="M20 14.5 A8.5 8.5 0 0 1 9.5 4 A8.5 8.5 0 1 0 20 14.5 Z"/></svg></span>Modo escuro</div>
    <div class="float f4"><span class="dot" style="background:rgba(255,209,102,.2)"><svg viewBox="0 0 24 24" fill="none" stroke="#ffd166" stroke-width="2.4"><rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11 V8 A4 4 0 0 1 16 8 V11"/></svg></span>Controle parental</div>
    <div class="remote">
      <div class="r-top"><div class="pill"></div><div class="power"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6"><path d="M12 3 V11"/><path d="M7.5 6.5 A7 7 0 1 0 16.5 6.5"/></svg></div><div class="pill"></div></div>
      <div class="dpad"><div class="arrow up">▲</div><div class="arrow down">▼</div><div class="arrow left">◀</div><div class="arrow right">▶</div><div class="ok">OK</div></div>
      <div class="home-row"><div class="rbtn">⌂</div><div class="rbtn">↩</div><div class="rbtn">▶</div></div>
      <div class="colors"><i style="background:#ff6b7a"></i><i style="background:#55d6a6"></i><i style="background:#ffd166"></i><i style="background:#5aa2ff"></i></div>
      <div class="rockers"><div class="rocker"><span>+</span><span>CH</span><span>−</span></div><div class="rocker"><span>+</span><span>VOL</span><span>−</span></div></div>
    </div>
  </div></div>
  </body></html>`;
}

/* ---------- peca 4: sua lista ---------- */

function promoList() {
  const rows = [
    ['M3U', 'Minha lista M3U', '18.420 canais · 44.630 filmes · 7.644 séries', 'ATIVA'],
    ['XC', 'Conta Xtream Codes', 'Login, catálogo e EPG em uma só conexão', 'ATIVA'],
    ['EP', 'Guia de programação', 'EPG carregado e atualizado automaticamente', 'PRONTO']
  ];
  const listRows = rows
    .map(
      ([logo, name, meta, badge]) => `
      <div class="lrow">
        <div class="logo">${logo}</div>
        <div class="info"><div class="name">${name}</div><div class="meta">${meta}</div></div>
        <div class="badge">${badge}</div>
      </div>`
    )
    .join('');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
  ${DARK_CSS}
  .card{position:relative;width:820px;padding:34px 36px 30px;border-radius:30px;background:linear-gradient(160deg,rgba(22,36,58,.92),rgba(10,19,33,.92));border:2px solid rgba(255,255,255,.14);box-shadow:0 60px 130px rgba(0,0,0,.65),0 0 120px rgba(76,141,255,.22)}
  .card-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:22px}
  .card-head h3{margin:0;font-size:34px;font-weight:700;letter-spacing:-.5px}
  .add{width:52px;height:52px;border-radius:16px;background:linear-gradient(135deg,#4c8dff,#6fd3c7);display:flex;align-items:center;justify-content:center;font-size:34px;font-weight:600;line-height:1;color:#fff;box-shadow:0 12px 26px rgba(76,141,255,.4)}
  .lrow{display:flex;align-items:center;gap:20px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08);border-radius:18px;padding:20px 22px;margin-bottom:14px}
  .lrow:last-child{margin-bottom:0}
  .logo{width:58px;height:58px;border-radius:15px;background:linear-gradient(135deg,rgba(76,141,255,.55),rgba(111,211,199,.45));display:flex;align-items:center;justify-content:center;font-size:21px;font-weight:800;letter-spacing:-.5px;flex:none}
  .info{flex:1;min-width:0}
  .name{font-size:27px;font-weight:700;letter-spacing:-.3px}
  .meta{font-size:19px;color:#9fb3d0;margin-top:3px}
  .badge{font-size:17px;font-weight:700;letter-spacing:1.6px;color:#6fd3c7;padding:8px 14px;border-radius:999px;border:1px solid rgba(111,211,199,.4);background:rgba(111,211,199,.1);flex:none}
  .glow{position:absolute;left:50%;bottom:-60px;width:640px;height:150px;transform:translateX(-50%);background:radial-gradient(ellipse at center,rgba(76,141,255,.4),rgba(76,141,255,0) 70%);filter:blur(10px)}
  </style></head><body>
  <div class="bg"></div><div class="grid"></div>
  <div class="brand">${tile(58)}<span>LeveIPTV</span></div>
  <div class="copy">
    <div class="eyebrow">SUA LISTA</div>
    <h1>Use a sua lista M3U ou <em>Xtream Codes</em>.</h1>
    <div class="sub">O app não vem com conteúdo: você cadastra a sua fonte e mantém o controle.</div>
  </div>
  <div class="chips">
    <div class="chip"><b>✓</b>M3U</div>
    <div class="chip"><b>✓</b>Xtream Codes</div>
    <div class="chip"><b>✓</b>EPG</div>
    <div class="chip"><b>✓</b>Favoritos</div>
  </div>
  <div class="art"><div style="position:relative">
    <div class="card">
      <div class="card-head"><h3>Minhas listas</h3><div class="add">+</div></div>
      ${listRows}
    </div>
    <div class="glow"></div>
  </div></div>
  </body></html>`;
}

/* ---------- fundo da loja (sem texto) ---------- */

function storeBackground() {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
  *{box-sizing:border-box}
  html,body{margin:0;width:1920px;height:1080px;overflow:hidden}
  body{font-family:'Segoe UI',Arial,sans-serif;position:relative;background:#070f1c}
  .bg{position:absolute;inset:0;background:
   radial-gradient(820px 600px at 82% 40%, rgba(76,141,255,.34), transparent 64%),
   radial-gradient(700px 520px at 96% 86%, rgba(111,211,199,.22), transparent 60%),
   linear-gradient(120deg,#060c17 0%,#0a1426 45%,#0b1a2c 100%)}
  .shade{position:absolute;inset:0;background:linear-gradient(90deg,rgba(5,10,19,.94) 0%,rgba(6,12,23,.86) 38%,rgba(7,15,28,.35) 62%,rgba(7,15,28,0) 78%)}
  .grid{position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.03) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.03) 1px,transparent 1px);background-size:96px 96px;mask-image:radial-gradient(1100px 780px at 80% 45%,#000 15%,transparent 82%)}
  .tv{position:absolute;right:-70px;top:270px;width:880px;height:530px;border-radius:30px;padding:16px;background:linear-gradient(160deg,#1d2c47,#0b1526 60%);border:2px solid rgba(255,255,255,.15);transform:rotate(-5deg);box-shadow:0 70px 150px rgba(0,0,0,.7),0 0 150px rgba(76,141,255,.32)}
  .screen{position:relative;width:100%;height:100%;border-radius:18px;overflow:hidden;background:linear-gradient(150deg,#0b1c35,#0d3348 55%,#0a1f2d)}
  .screen svg{position:absolute;inset:0;width:100%;height:100%}
  .tile-box{position:absolute;right:150px;top:50%;width:140px;height:140px;transform:translateY(-50%);filter:drop-shadow(0 20px 40px rgba(0,0,0,.45))}
  .tile-box svg{position:static;inset:auto;width:140px;height:140px}
  .glass{position:absolute;border-radius:22px;background:rgba(14,26,46,.72);border:1px solid rgba(255,255,255,.15);box-shadow:0 40px 90px rgba(0,0,0,.55);backdrop-filter:blur(14px)}
  .g1{right:640px;top:180px;width:250px;height:150px;transform:rotate(-6deg)}
  .g2{right:70px;bottom:120px;width:300px;height:120px;transform:rotate(4deg)}
  .g3{right:760px;bottom:170px;width:170px;height:170px;transform:rotate(8deg);border-radius:50%}
  .g1::before,.g2::before{content:"";position:absolute;left:24px;top:24px;width:84px;height:14px;border-radius:7px;background:linear-gradient(90deg,#4c8dff,#6fd3c7);opacity:.9}
  .g1::after,.g2::after{content:"";position:absolute;left:24px;top:56px;width:150px;height:10px;border-radius:5px;background:rgba(255,255,255,.22);box-shadow:0 24px 0 rgba(255,255,255,.12),0 48px 0 rgba(255,255,255,.08)}
  .g3::before{content:"";position:absolute;left:50%;top:50%;width:74px;height:74px;transform:translate(-50%,-50%);border-radius:50%;background:linear-gradient(135deg,#4c8dff,#6fd3c7);opacity:.85}
  .dots{position:absolute;inset:0;background-image:radial-gradient(rgba(255,255,255,.5) 1.2px,transparent 1.3px);background-size:210px 170px;opacity:.35;mask-image:radial-gradient(820px 620px at 78% 45%,#000,transparent 78%)}
  </style></head><body>
  <div class="bg"></div><div class="grid"></div><div class="shade"></div><div class="dots"></div>
  <div class="glass g3"></div>
  <div class="tv"><div class="screen">
    <svg viewBox="0 0 900 540" preserveAspectRatio="none"><defs><linearGradient id="w1" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4c8dff" stop-opacity="0"/><stop offset=".5" stop-color="#4c8dff" stop-opacity=".9"/><stop offset="1" stop-color="#6fd3c7" stop-opacity=".2"/></linearGradient><linearGradient id="w2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6fd3c7" stop-opacity="0"/><stop offset=".6" stop-color="#6fd3c7" stop-opacity=".8"/><stop offset="1" stop-color="#4c8dff" stop-opacity=".1"/></linearGradient></defs><path d="M-40 360 C 160 180, 360 500, 560 300 S 860 160, 980 300" fill="none" stroke="url(#w1)" stroke-width="70" stroke-linecap="round" opacity=".6"/><path d="M-40 430 C 200 260, 380 560, 600 370 S 900 250, 980 380" fill="none" stroke="url(#w2)" stroke-width="34" stroke-linecap="round" opacity=".6"/><path d="M-40 250 C 180 90, 380 380, 580 190 S 880 90, 980 210" fill="none" stroke="url(#w1)" stroke-width="10" stroke-linecap="round" opacity=".8"/></svg>
    <div class="tile-box">${tile(140)}</div>
  </div></div>
  <div class="glass g1"></div>
  <div class="glass g2"></div>
  </body></html>`;
}

/* ---------- logo transparente e icones ---------- */

function logoSvgMarkup(tileSize) {
  return tile(tileSize);
}

function logoTransparent() {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
  *{box-sizing:border-box}
  html,body{margin:0;width:1920px;height:1080px;overflow:hidden;background:transparent}
  body{font-family:'Segoe UI',Arial,sans-serif;display:flex;align-items:center;justify-content:center;gap:44px}
  span{font-size:160px;font-weight:700;letter-spacing:-4px;color:#16233a;line-height:1}
  </style></head><body>${logoSvgMarkup(310)}<span>LeveIPTV</span></body></html>`;
}

function lightBg() {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
  html,body{margin:0;width:1920px;height:1080px;overflow:hidden}
  body{background:linear-gradient(120deg,#eaf2ff 0%,#eef4ff 45%,#e8f7f4 100%)}
  </style></head><body></body></html>`;
}

function iconFull() {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
  *{box-sizing:border-box}
  html,body{margin:0;width:512px;height:423px;overflow:hidden}
  body{font-family:'Segoe UI',Arial,sans-serif;background:linear-gradient(120deg,#eaf2ff 0%,#eef4ff 45%,#e8f7f4 100%);display:flex;align-items:center;justify-content:center;gap:22px}
  span{font-size:62px;font-weight:700;letter-spacing:-1.6px;color:#16233a;line-height:1}
  </style></head><body>${logoSvgMarkup(112)}<span>LeveIPTV</span></body></html>`;
}

/* ---------- render ---------- */

function ffmpeg(args) {
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
}

function jpgFromPng(png, jpg, quality, maxBytes) {
  let q = quality;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    ffmpeg(['-i', png, '-frames:v', '1', '-q:v', String(q), jpg]);
    if (statSync(jpg).size <= maxBytes) return q;
    q += 2;
  }
  return q;
}

mkdirSync(outDir, { recursive: true });
mkdirSync(tmpDir, { recursive: true });

const pages = [
  ['promo-1', promoLive(), 1920, 1080],
  ['promo-2', promoVod(), 1920, 1080],
  ['promo-3', promoEasy(), 1920, 1080],
  ['promo-4', promoList(), 1920, 1080],
  ['background', storeBackground(), 1920, 1080],
  ['logo', logoTransparent(), 1920, 1080],
  ['icon-bg', lightBg(), 1920, 1080],
  ['icon-512', iconFull(), 512, 423]
];

const browser = await chromium.launch();
try {
  for (const [name, html, width, height] of pages) {
    const file = join(tmpDir, `${name}.html`);
    writeFileSync(file, html);
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    await page.goto(`file:///${file.replace(/\\/g, '/')}`);
    await page.evaluate(() => document.fonts.ready);
    const png = join(tmpDir, `${name}.png`);
    await page.screenshot({ path: png, omitBackground: name === 'logo' });
    await context.close();
    console.log(`render ${name}.png ${statSync(png).size} bytes`);
  }
} finally {
  await browser.close();
}

const shots = [
  ['promo-1', 'screenshot-1.jpg', 500 * 1024],
  ['promo-2', 'screenshot-2.jpg', 500 * 1024],
  ['promo-3', 'screenshot-3.jpg', 500 * 1024],
  ['promo-4', 'screenshot-4.jpg', 500 * 1024],
  ['background', 'background-1920x1080.jpg', 2 * 1024 * 1024],
  ['icon-bg', 'icon-bg-1920x1080.jpg', 300 * 1024]
];
for (const [name, out, maxBytes] of shots) {
  const q = jpgFromPng(join(tmpDir, `${name}.png`), join(outDir, out), 2, maxBytes);
  console.log(`${out}: ${statSync(join(outDir, out)).size} bytes (q=${q})`);
}
for (const [name, out] of [
  ['logo', 'logo-1920x1080.png'],
  ['icon-512', 'icon-512x423.png']
]) {
  const data = statSync(join(tmpDir, `${name}.png`));
  execFileSync('cp', [join(tmpDir, `${name}.png`), join(outDir, out)]);
  console.log(`${out}: ${data.size} bytes`);
}

rmSync(tmpDir, { recursive: true, force: true });
