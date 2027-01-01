import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/* ---------- encoder PNG mínimo (RGBA, sem dependências) ---------- */

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let index = 0; index < buffer.length; index += 1) {
    crc = CRC_TABLE[(crc ^ buffer[index]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])));
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bits por canal
  header[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

/* ---------- desenho ---------- */

const BRAND_A = [0x4c, 0x8d, 0xff];
const BRAND_B = [0x6f, 0xd3, 0xc7];

function mix(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t)
  ];
}

function insideRoundedRect(x, y, left, top, width, height, radius) {
  if (x < left || y < top || x >= left + width || y >= top + height) return false;
  const r = Math.min(radius, width / 2, height / 2);
  const dx = x < left + r ? left + r - x : x > left + width - r ? x - (left + width - r) : 0;
  const dy = y < top + r ? top + r - y : y > top + height - r ? y - (top + height - r) : 0;
  return dx * dx + dy * dy <= r * r;
}

function insideTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

function drawTile(buffer, width, height, left, top, size, radius) {
  for (let y = Math.floor(top); y < top + size; y += 1) {
    for (let x = Math.floor(left); x < left + size; x += 1) {
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      if (!insideRoundedRect(x + 0.5, y + 0.5, left, top, size, size, radius)) continue;
      const t = ((x - left) / size + (y - top) / size) / 2;
      const [r, g, b] = mix(BRAND_A, BRAND_B, t);
      const offset = (y * width + x) * 4;
      buffer[offset] = r;
      buffer[offset + 1] = g;
      buffer[offset + 2] = b;
      buffer[offset + 3] = 255;
    }
  }
  const ax = left + size * 0.4;
  const ay = top + size * 0.29;
  const bx = left + size * 0.4;
  const by = top + size * 0.71;
  const cx = left + size * 0.73;
  const cy = top + size * 0.5;
  const margin = size * 0.04;
  for (let y = Math.floor(ay - margin); y < by + margin; y += 1) {
    for (let x = Math.floor(ax - margin); x < cx + margin; x += 1) {
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      if (!insideTriangle(x + 0.5, y + 0.5, ax, ay, bx, by, cx, cy)) continue;
      const offset = (y * width + x) * 4;
      buffer[offset] = 255;
      buffer[offset + 1] = 255;
      buffer[offset + 2] = 255;
      buffer[offset + 3] = 255;
    }
  }
}

function icon(size) {
  const buffer = Buffer.alloc(size * size * 4);
  drawTile(buffer, size, size, 0, 0, size, size * 0.22);
  return encodePng(size, size, buffer);
}

function backdrop(width, height) {
  const buffer = Buffer.alloc(width * height * 4);
  const light = [0xea, 0xf2, 0xff];
  const lightB = [0xe8, 0xf7, 0xf4];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const t = Math.min(1, (x / width) * 0.6 + (y / height) * 0.4);
      const [r, g, b] = mix(light, lightB, t);
      const offset = (y * width + x) * 4;
      buffer[offset] = r;
      buffer[offset + 1] = g;
      buffer[offset + 2] = b;
      buffer[offset + 3] = 255;
    }
  }
  const size = Math.round(Math.min(width, height) * 0.34);
  const left = Math.round((width - size) / 2);
  const top = Math.round(height * 0.3);
  drawTile(buffer, width, height, left, top, size, size * 0.22);

  // Barra abstrata abaixo do símbolo (marca textual, sem depender de fontes).
  const barWidth = Math.round(size * 1.9);
  const barLeft = Math.round((width - barWidth) / 2);
  const barTop = top + size + Math.round(size * 0.22);
  for (let y = barTop; y < barTop + Math.round(size * 0.12); y += 1) {
    for (let x = barLeft; x < barLeft + barWidth; x += 1) {
      if (!insideRoundedRect(x + 0.5, y + 0.5, barLeft, barTop, barWidth, size * 0.12, size * 0.06)) continue;
      const offset = (y * width + x) * 4;
      buffer[offset] = 0x4c;
      buffer[offset + 1] = 0x5a;
      buffer[offset + 2] = 0x70;
      buffer[offset + 3] = 255;
    }
  }
  return encodePng(width, height, buffer);
}

/* ---------- banner Android TV com o nome do app (TV-BN) ---------- */

const FONT_5X7 = {
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  e: ['00000', '00000', '01110', '10001', '11111', '10000', '01110'],
  v: ['00000', '00000', '10001', '10001', '10001', '01010', '00100'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100']
};

function drawText(buffer, width, height, text, left, top, scale, color) {
  let cursor = left;
  for (const char of text) {
    const glyph = FONT_5X7[char];
    if (!glyph) {
      cursor += 6 * scale;
      continue;
    }
    for (let row = 0; row < glyph.length; row += 1) {
      for (let col = 0; col < glyph[row].length; col += 1) {
        if (glyph[row][col] !== '1') continue;
        for (let dy = 0; dy < scale; dy += 1) {
          for (let dx = 0; dx < scale; dx += 1) {
            const x = cursor + col * scale + dx;
            const y = top + row * scale + dy;
            if (x < 0 || y < 0 || x >= width || y >= height) continue;
            const offset = (y * width + x) * 4;
            buffer[offset] = color[0];
            buffer[offset + 1] = color[1];
            buffer[offset + 2] = color[2];
            buffer[offset + 3] = 255;
          }
        }
      }
    }
    cursor += 6 * scale;
  }
}

function brandCard(width, height) {
  const buffer = Buffer.alloc(width * height * 4);
  const light = [0xea, 0xf2, 0xff];
  const lightB = [0xe8, 0xf7, 0xf4];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const t = Math.min(1, (x / width) * 0.6 + (y / height) * 0.4);
      const [r, g, b] = mix(light, lightB, t);
      const offset = (y * width + x) * 4;
      buffer[offset] = r;
      buffer[offset + 1] = g;
      buffer[offset + 2] = b;
      buffer[offset + 3] = 255;
    }
  }
  const size = Math.round(height * 0.4);
  const left = Math.round(width * 0.08);
  const top = Math.round((height - size) / 2);
  drawTile(buffer, width, height, left, top, size, size * 0.22);
  const scale = Math.max(2, Math.round(height / 70));
  const textLeft = left + size + Math.round(size * 0.2);
  const textTop = Math.round(height / 2 - (7 * scale) / 2);
  drawText(buffer, width, height, 'LeveIPTV', textLeft, textTop, scale, [0x1e, 0x29, 0x3b]);
  return encodePng(width, height, buffer);
}

function tvBanner() {
  const width = 320;
  const height = 180;
  const buffer = Buffer.alloc(width * height * 4);
  const light = [0xea, 0xf2, 0xff];
  const lightB = [0xe8, 0xf7, 0xf4];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const t = Math.min(1, (x / width) * 0.6 + (y / height) * 0.4);
      const [r, g, b] = mix(light, lightB, t);
      const offset = (y * width + x) * 4;
      buffer[offset] = r;
      buffer[offset + 1] = g;
      buffer[offset + 2] = b;
      buffer[offset + 3] = 255;
    }
  }
  drawTile(buffer, width, height, 26, 54, 72, 72 * 0.22);
  drawText(buffer, width, height, 'LeveIPTV', 112, 76, 4, [0x1e, 0x29, 0x3b]);
  return encodePng(width, height, buffer);
}

function write(path, data) {
  const target = join(root, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, data);
  console.log(`gerado ${path}`);
}

write('apps/web/public/icon.png', icon(192));
write('apps/webos/icons/icon.png', icon(80));
write('apps/webos/icons/largeIcon.png', icon(130));
write('apps/webos/icons/bgImage.png', backdrop(1920, 1080));
write('apps/webos/icons/splashBackground.png', backdrop(1920, 1080));
write('apps/tizen/icons/icon.png', icon(232));
write('apps/tizen/icons/icon-150.png', icon(150));
write('apps/tizen/icons/icon-232.png', icon(232));
write('apps/tizen/icons/store-512x512.png', backdrop(512, 512));
write('apps/tizen/icons/splash-1920x1080.png', backdrop(1920, 1080));
write('apps/androidtv/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png', icon(192));
write('apps/androidtv/app/src/main/res/mipmap-xxhdpi/ic_launcher.png', icon(144));
write('apps/androidtv/app/src/main/res/mipmap-xhdpi/ic_launcher.png', icon(96));
write('apps/androidtv/app/src/main/res/drawable-xhdpi/tv_banner.png', tvBanner());
write('apps/androidtv/store/icon-512.png', icon(512));
write('apps/androidtv/store/banner-320x180.png', tvBanner());
// Hisense VIDAA (app HTML5): ícones e splash. India.
write('apps/vidaa/icons/icon-512.png', icon(512));
write('apps/vidaa/icons/icon-192.png', icon(192));
write('apps/vidaa/icons/splash-1920x1080.png', backdrop(1920, 1080));
// Roku (canal SceneGraph): pôsteres de foco e splash.
write('apps/roku/images/icon-hd-290x218.png', brandCard(290, 218));
write('apps/roku/images/icon-sd-246x140.png', brandCard(246, 140));
write('apps/roku/images/icon-side-hd-246x140.png', brandCard(246, 140));
write('apps/roku/images/splash-1920x1080.png', backdrop(1920, 1080));
// Amazon Fire TV: mesmo formato Android (banner 320x180 e ícone 512).
write('apps/firetv/store/icon-512.png', icon(512));
write('apps/firetv/store/banner-320x180.png', tvBanner());
// TCL (Google TV / Android TV): mesmo formato Android (banner 320x180 e ícone 512).
write('apps/tcl/store/icon-512.png', icon(512));
write('apps/tcl/store/banner-320x180.png', tvBanner());
console.log('Assets prontos.');
