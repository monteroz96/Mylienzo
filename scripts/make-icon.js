'use strict';
// Dibuja el icono de Lienzo (original) y lo guarda como build/icon.png (512 px) y build/icon.ico (16–256 px).
// Sin dependencias: rasteriza formas con suavizado (supermuestreo) y codifica PNG con zlib.
// Uso: node scripts/make-icon.js

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const OUT = path.join(__dirname, '..', 'build');

// ---------- Formas (distancias con signo, en unidades de 0 a 1) ----------
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
function sdRoundRect(x, y, cx, cy, hw, hh, r) {
  const qx = Math.abs(x - cx) - hw + r, qy = Math.abs(y - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}
function sdSegment(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
  return { d: Math.hypot(x - (ax + dx * t), y - (ay + dy * t)), t };
}
// Trazo de pincel: curva cúbica muestreada, grosor que se afina en las puntas
const bez = (p0, p1, p2, p3, t) => { const u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]; };
const STROKE = [];
{
  const P = [[0.2, 0.68], [0.34, 0.3], [0.52, 0.86], [0.8, 0.36]];
  const N = 80;
  for (let i = 0; i <= N; i++) STROKE.push(bez(P[0], P[1], P[2], P[3], i / N));
}
function strokeDist(x, y) {
  let best = 1e9;
  for (let i = 1; i < STROKE.length; i++) {
    const a = STROKE[i - 1], b = STROKE[i];
    const s = sdSegment(x, y, a[0], a[1], b[0], b[1]);
    const t = (i - 1 + s.t) / (STROKE.length - 1);
    const w = 0.085 * Math.pow(Math.sin(Math.PI * clamp(t * 0.92 + 0.06, 0, 1)), 0.55);
    best = Math.min(best, s.d - w);
  }
  return best;
}

// Color de un punto (premultiplicado no; RGBA 0–1)
function shade(x, y) {
  let r = 0, g = 0, b = 0, a = 0;
  const over = (cr, cg, cb, ca) => { r = cr * ca + r * (1 - ca); g = cg * ca + g * (1 - ca); b = cb * ca + b * (1 - ca); a = ca + a * (1 - ca); };
  // Sombra suave
  const sh = sdRoundRect(x, y, 0.5, 0.53, 0.43, 0.43, 0.2);
  if (sh < 0.04) over(0, 0, 0, 0.28 * clamp(1 - (sh + 0.0) / 0.04, 0, 1) * (sh > 0 ? 1 : 1));
  // Fondo: cuadrado redondeado con degradado azul → violeta
  const bg = sdRoundRect(x, y, 0.5, 0.5, 0.43, 0.43, 0.2);
  if (bg < 0) {
    const t = clamp((x + y) / 2, 0, 1);
    over(mix(0.22, 0.52, t), mix(0.52, 0.33, t), mix(0.99, 0.98, t), 1);
    // Brillo arriba
    if (y < 0.5) { const k = 0.14 * (1 - y / 0.5); over(1, 1, 1, k); }
    // Lienzo blanco ligeramente inclinado
    const cs = Math.cos(-0.1), sn = Math.sin(-0.1), lx = (x - 0.5) * cs - (y - 0.52) * sn + 0.5, ly = (x - 0.5) * sn + (y - 0.52) * cs + 0.52;
    const cv = sdRoundRect(lx, ly, 0.5, 0.52, 0.28, 0.25, 0.04);
    if (cv < 0.012) over(0.1, 0.12, 0.35, 0.22 * clamp(1 - cv / 0.012, 0, 1));
    if (cv < 0) over(1, 1, 1, 1);
    // Trazo de pincel de colores (rosa → naranja) sobre el lienzo
    const sd = strokeDist(x, y);
    if (sd < 0) { const t2 = clamp((x - 0.2) / 0.6, 0, 1); over(mix(1, 1, t2), mix(0.3, 0.72, t2), mix(0.43, 0.2, t2), 1); }
    // Gota de pintura amarilla
    const dd = Math.hypot(x - 0.76, y - 0.66) - 0.055;
    if (dd < 0) over(1, 0.82, 0.25, 1);
  }
  return [r, g, b, a];
}

function render(size) {
  const SS = size <= 32 ? 6 : 4;
  const px = Buffer.alloc(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const c = shade((i + (sx + 0.5) / SS) / size, (j + (sy + 0.5) / SS) / size);
      r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; a += c[3];
    }
    const n = SS * SS, o = (j * size + i) * 4;
    px[o] = a ? Math.round((r / a) * 255) : 0; px[o + 1] = a ? Math.round((g / a) * 255) : 0; px[o + 2] = a ? Math.round((b / a) * 255) : 0;
    px[o + 3] = Math.round((a / n) * 255);
  }
  return px;
}

// ---------- PNG ----------
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (buf) => { let c = -1; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, px) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// ---------- ICO (imágenes PNG dentro, válido desde Windows Vista) ----------
function ico(images) {
  const head = Buffer.alloc(6); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
  const dir = Buffer.alloc(16 * images.length);
  let off = 6 + dir.length;
  images.forEach(({ size, data }, i) => {
    const o = i * 16;
    dir[o] = size >= 256 ? 0 : size; dir[o + 1] = size >= 256 ? 0 : size; dir[o + 2] = 0; dir[o + 3] = 0;
    dir.writeUInt16LE(1, o + 4); dir.writeUInt16LE(32, o + 6); dir.writeUInt32LE(data.length, o + 8); dir.writeUInt32LE(off, o + 12);
    off += data.length;
  });
  return Buffer.concat([head, dir, ...images.map((im) => im.data)]);
}

fs.mkdirSync(OUT, { recursive: true });
const big = png(512, render(512));
fs.writeFileSync(path.join(OUT, 'icon.png'), big);
const sizes = [256, 128, 64, 48, 32, 24, 16];
fs.writeFileSync(path.join(OUT, 'icon.ico'), ico(sizes.map((s) => ({ size: s, data: png(s, render(s)) }))));
console.log('Icono creado: build/icon.png (512 px) y build/icon.ico (' + sizes.join(', ') + ' px)');
