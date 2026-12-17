// Генерация иконок приложения без внешних зависимостей: node tools/make-icons.mjs
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const outDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function encodePNG(w, h, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8 бит, RGBA
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

function icon(size) {
  const S = size;
  const px = new Uint8Array(S * S * 4);
  const cov = (d, rad, soft) => clamp(0.5 + (rad - d) / Math.max(1, soft), 0, 1);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    const comp = (cr, cg, cb, ca) => {
      const na = ca + a * (1 - ca);
      if (na <= 0) { r = g = b = 0; a = 0; return; }
      r = (cr * ca + r * a * (1 - ca)) / na;
      g = (cg * ca + g * a * (1 - ca)) / na;
      b = (cb * ca + b * a * (1 - ca)) / na;
      a = na;
    };
    const X = x + 0.5, Y = y + 0.5;
    const d = (ox, oy) => Math.hypot(X - ox * S, Y - oy * S);
    // фон: тёплый градиент
    const t = Y / S;
    comp(lerp(255, 236, t), lerp(146, 86, t), lerp(72, 20, t), 1);
    // мягкая тень под тарелкой
    { const c = cov(d(0.5, 0.545), 0.30 * S, S * 0.06); comp(110, 34, 0, 0.28 * c); }
    // тарелка
    { const c = cov(d(0.5, 0.5), 0.30 * S, S * 0.014); comp(255, 252, 247, c); }
    // «еда» — оранжевый круг с лёгким градиентом
    {
      const c = cov(d(0.5, 0.5), 0.19 * S, S * 0.014);
      const tt = clamp((Y - 0.31 * S) / (0.38 * S), 0, 1);
      comp(lerp(255, 240, tt), lerp(176, 92, tt), lerp(70, 24, tt), c);
    }
    const o = (y * S + x) * 4;
    px[o] = Math.round(clamp(r, 0, 255));
    px[o + 1] = Math.round(clamp(g, 0, 255));
    px[o + 2] = Math.round(clamp(b, 0, 255));
    px[o + 3] = Math.round(clamp(a, 0, 1) * 255);
  }
  return encodePNG(S, S, px);
}

for (const s of [192, 512]) {
  fs.writeFileSync(path.join(outDir, `icon-${s}.png`), icon(s));
  console.log(`icon-${s}.png`);
}
