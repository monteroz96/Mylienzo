'use strict';
// Stickers y emojis animados. Todo es original: los emojis usan la fuente de emojis del sistema
// y los stickers son dibujos vectoriales propios animados por código.

const EMOJI_FONT = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';

const EMOJI_MOTIONS = [
  ['none', 'Quieto'], ['bounce', 'Saltar'], ['float', 'Flotar'], ['wiggle', 'Menear'], ['pulse', 'Latir'],
  ['spin', 'Girar'], ['shake', 'Temblar'], ['jelly', 'Gelatina'], ['swing', 'Columpiar'], ['flicker', 'Llama'], ['point', 'Señalar'],
];

const EMOJIS = [
  ['😀', 'Sonrisa', 'bounce'], ['😂', 'Risa', 'shake'], ['😍', 'Enamorado', 'pulse'], ['😎', 'Genial', 'swing'],
  ['🤔', 'Pensando', 'float'], ['😮', 'Sorpresa', 'jelly'], ['😢', 'Triste', 'float'], ['😡', 'Enfado', 'shake'],
  ['🥳', 'Fiesta', 'wiggle'], ['😱', 'Grito', 'shake'], ['🤯', 'Mente', 'jelly'], ['😴', 'Dormido', 'float'],
  ['🤩', 'Asombro', 'pulse'], ['🙏', 'Gracias', 'pulse'], ['👍', 'Me gusta', 'bounce'], ['👎', 'No me gusta', 'shake'],
  ['👏', 'Aplausos', 'jelly'], ['🙌', 'Celebrar', 'bounce'], ['💪', 'Fuerza', 'pulse'], ['👀', 'Mirar', 'wiggle'],
  ['❤️', 'Corazón', 'pulse'], ['💔', 'Corazón roto', 'shake'], ['🔥', 'Fuego', 'flicker'], ['⭐', 'Estrella', 'spin'],
  ['✨', 'Brillos', 'pulse'], ['💯', 'Cien', 'pulse'], ['✅', 'Hecho', 'bounce'], ['❌', 'No', 'shake'],
  ['❓', 'Pregunta', 'wiggle'], ['❗', 'Atención', 'bounce'], ['🎉', 'Celebración', 'wiggle'], ['🎁', 'Regalo', 'jelly'],
  ['🏆', 'Trofeo', 'float'], ['💰', 'Dinero', 'bounce'], ['🚀', 'Cohete', 'shake'], ['💡', 'Idea', 'pulse'],
  ['🎵', 'Música', 'swing'], ['📌', 'Chincheta', 'bounce'], ['👉', 'Señalar', 'point'], ['👇', 'Abajo', 'bounce'],
  ['🐶', 'Perro', 'jelly'], ['🐱', 'Gato', 'wiggle'], ['🌈', 'Arcoíris', 'float'], ['☀️', 'Sol', 'spin'],
  ['🍕', 'Pizza', 'swing'], ['☕', 'Café', 'float'], ['⚽', 'Balón', 'bounce'], ['🎬', 'Cine', 'wiggle'],
];

const STICKERS = {
  arrow: { name: 'Flecha', aspect: 1.6, color: '#ffeb3b', color2: '#212121' },
  circle: { name: 'Círculo a mano', aspect: 1.5, color: '#ff1744' },
  underline: { name: 'Subrayado', aspect: 3, color: '#ffeb3b' },
  check: { name: 'Correcto', aspect: 1, color: '#00e676', color2: '#1b5e20' },
  cross: { name: 'Incorrecto', aspect: 1, color: '#ff1744', color2: '#7f0000' },
  star: { name: 'Estrella', aspect: 1, color: '#ffd600', color2: '#ff8f00' },
  heart: { name: 'Corazón', aspect: 1, color: '#ff1744', color2: '#b71c1c' },
  sparkles: { name: 'Destellos', aspect: 1.2, color: '#fff59d' },
  boom: { name: 'Explosión cómic', aspect: 1.3, color: '#ffeb3b', color2: '#d50000', text: '¡BOOM!' },
  bubble: { name: 'Bocadillo', aspect: 1.6, color: '#ffffff', color2: '#111111', text: '¡Hola!' },
  subscribe: { name: 'Botón Suscríbete', aspect: 2.8, color: '#e62117', text: 'SUSCRÍBETE' },
  badge: { name: 'Etiqueta', aspect: 1, color: '#ff3d00', color2: '#ffffff', text: 'NUEVO' },
  lightning: { name: 'Rayo', aspect: 0.7, color: '#ffea00', color2: '#ff6f00' },
  cursor: { name: 'Clic de ratón', aspect: 1, color: '#ffffff' },
  pin: { name: 'Ubicación', aspect: 0.75, color: '#e53935' },
};

const PARTICLES = {
  confetti: { name: 'Confeti', icon: '🎊' },
  rain: { name: 'Lluvia de emojis', icon: '🌧', char: '🎉' },
  float: { name: 'Corazones en vivo', icon: '💗', char: '❤️' },
  burst: { name: 'Explosión de emojis', icon: '💥', char: '⭐' },
};

const stickerName = (st) => (st.type === 'emoji' ? st.char : st.type === 'particles' ? PARTICLES[st.id]?.name : STICKERS[st.id]?.name) || 'Sticker';

function stickerDims(c) {
  const st = c.sticker;
  if (st.type === 'particles') return { w: Video.project.width, h: Video.project.height };
  const a = st.type === 'shape' ? STICKERS[st.id]?.aspect || 1 : 1;
  return { w: st.size * a, h: st.size };
}

function strHash(s) { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; }
const prand = (seed, i, k) => { const x = Math.sin(seed * 9301 + i * 78.233 + k * 37.719) * 43758.5453; return x - Math.floor(x); };

// ---------- Dibujo ----------

function strokeReveal(ctx, build, len, p, width, color, outline) {
  if (p <= 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([len, len + 10]);
  ctx.lineDashOffset = len * (1 - p);
  if (outline) { ctx.strokeStyle = outline; ctx.lineWidth = width + 7; ctx.beginPath(); build(ctx); ctx.stroke(); }
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); build(ctx); ctx.stroke();
  ctx.restore();
}

function fitText(ctx, text, maxW, maxSize, weight = '900', font = '"Arial Black", Arial') {
  ctx.font = `${weight} ${maxSize}px ${font}`;
  const w = ctx.measureText(text).width || 1;
  const fs = Math.min(maxSize, (maxSize * maxW) / w);
  ctx.font = `${weight} ${fs}px ${font}`;
  return fs;
}

function emojiMotion(motion, lt, size) {
  const m = { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, alpha: 1, pivotY: 0 };
  const P = Math.PI;
  switch (motion) {
    case 'bounce': { const ph = Math.abs(Math.sin(lt * P * 1.6)); m.dy = -ph * size * 0.25; const sq = Math.max(0, 1 - ph * 6); m.sy = 1 - 0.12 * sq; m.sx = 1 + 0.1 * sq; break; }
    case 'float': m.dy = Math.sin(lt * 2) * size * 0.08; m.rot = Math.sin(lt * 1.3) * 5; break;
    case 'wiggle': { const on = (lt % 1.6) < 0.6 ? Math.sin(((lt % 1.6) / 0.6) * P) : 0; m.rot = Math.sin(lt * 18) * 14 * on; break; }
    case 'pulse': { const x = lt % 1; const b = (u) => (u >= 0 && u < 0.15 ? Math.sin((u / 0.15) * P) : 0); const s = 1 + 0.16 * Math.max(b(x), 0.6 * b(x - 0.25)); m.sx = m.sy = s; break; }
    case 'spin': m.rot = lt * 120; break;
    case 'shake': m.dx = Math.sin(lt * 40) * size * 0.03; m.rot = Math.sin(lt * 33) * 5; break;
    case 'jelly': m.sx = 1 + 0.12 * Math.sin(lt * 6); m.sy = 1 - 0.12 * Math.sin(lt * 6); break;
    case 'swing': m.rot = Math.sin(lt * 2.5) * 15; m.pivotY = -size * 0.45; break;
    case 'flicker': m.sy = 1 + 0.06 * Math.sin(lt * 13) + 0.04 * Math.sin(lt * 21); m.sx = 1 - 0.03 * Math.sin(lt * 17); m.alpha = 0.92 + 0.08 * Math.sin(lt * 29); m.pivotY = size * 0.45; break;
    case 'point': m.dx = Math.abs(Math.sin(lt * 4)) * size * 0.12; break;
    default: break;
  }
  return m;
}

function drawEmojiChar(ctx, ch, size) {
  ctx.font = `${size}px ${EMOJI_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ch, 0, size * 0.06);
}

const SHAPE_DRAW = {
  arrow(ctx, lt, st) {
    const p = clamp(lt / 0.5, 0, 1);
    const a = Math.atan2(20, 72);
    const bob = p >= 1 ? Math.sin((lt - 0.5) * 6) * 4 : 0;
    ctx.translate(Math.cos(a) * bob, Math.sin(a) * bob);
    strokeReveal(ctx, (c) => { c.moveTo(-62, 32); c.quadraticCurveTo(-20, -42, 52, -22); }, 150, p, 11, st.color, st.color2);
    if (p >= 0.95) {
      const hp = clamp((lt - 0.45) / 0.15, 0, 1);
      const L = 26 * hp;
      strokeReveal(ctx, (c) => {
        c.moveTo(52 - Math.cos(a - 0.6) * L, -22 - Math.sin(a - 0.6) * L); c.lineTo(52, -22);
        c.lineTo(52 - Math.cos(a + 0.6) * L, -22 - Math.sin(a + 0.6) * L);
      }, 200, 1, 11, st.color, st.color2);
    }
  },
  circle(ctx, lt, st) {
    const p = clamp(lt / 0.6, 0, 1);
    strokeReveal(ctx, (c) => {
      const N = 60;
      for (let k = 0; k <= N; k++) {
        const ang = -0.3 + (k / N) * Math.PI * 2 * 1.08;
        const x = Math.cos(ang) * (68 + Math.sin(k * 0.7) * 2), y = Math.sin(ang) * (40 + Math.cos(k * 0.5) * 2);
        if (k === 0) c.moveTo(x, y); else c.lineTo(x, y);
      }
    }, 380, p, 6, st.color);
  },
  underline(ctx, lt, st) {
    const p = clamp(lt / 0.5, 0, 1);
    strokeReveal(ctx, (c) => {
      c.moveTo(-140, 10);
      c.quadraticCurveTo(-105, -2, -70, 10); c.quadraticCurveTo(-35, 22, 0, 10);
      c.quadraticCurveTo(35, -2, 70, 10); c.quadraticCurveTo(105, 22, 140, 10);
    }, 300, p, 10, st.color);
  },
  check(ctx, lt, st) {
    const p = clamp(lt / 0.45, 0, 1);
    if (p >= 1) { const s = 1 + 0.05 * Math.sin((lt - 0.45) * 5); ctx.scale(s, s); }
    strokeReveal(ctx, (c) => { c.moveTo(-36, 2); c.lineTo(-10, 28); c.lineTo(40, -30); }, 120, p, 15, st.color, st.color2);
  },
  cross(ctx, lt, st) {
    const p = clamp(lt / 0.5, 0, 1);
    strokeReveal(ctx, (c) => { c.moveTo(-30, -30); c.lineTo(30, 30); }, 85, clamp(p * 2, 0, 1), 15, st.color, st.color2);
    strokeReveal(ctx, (c) => { c.moveTo(30, -30); c.lineTo(-30, 30); }, 85, clamp(p * 2 - 1, 0, 1), 15, st.color, st.color2);
  },
  star(ctx, lt, st) {
    ctx.rotate((lt * 35 * Math.PI) / 180);
    const s = 1 + 0.06 * Math.sin(lt * 5);
    ctx.scale(s, s);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 19 : 46, a = -Math.PI / 2 + (i * Math.PI) / 5; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath();
    ctx.fillStyle = st.color; ctx.fill();
    ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeStyle = st.color2; ctx.stroke();
  },
  heart(ctx, lt, st) {
    const x = lt % 1;
    const b = (u) => (u >= 0 && u < 0.15 ? Math.sin((u / 0.15) * Math.PI) : 0);
    const s = 1 + 0.18 * Math.max(b(x), 0.6 * b(x - 0.25));
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(0, 35); ctx.bezierCurveTo(-55, 5, -45, -45, 0, -18); ctx.bezierCurveTo(45, -45, 55, 5, 0, 35);
    ctx.fillStyle = st.color; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = st.color2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath(); ctx.ellipse(-18, -14, 7, 4, -0.6, 0, Math.PI * 2); ctx.fill();
  },
  sparkles(ctx, lt, st) {
    ctx.shadowColor = st.color; ctx.shadowBlur = 12; ctx.fillStyle = st.color;
    for (const [x, y, s, ph] of [[-30, -18, 26, 0], [28, -8, 18, 2], [0, 26, 14, 4]]) {
      const k = 0.25 + 0.75 * Math.abs(Math.sin(lt * 3 + ph));
      const r = s * k;
      ctx.beginPath();
      ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
      ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r);
      ctx.fill();
    }
  },
  boom(ctx, lt, st) {
    ctx.rotate((-5 * Math.PI) / 180);
    const s = 1 + 0.04 * Math.sin(lt * 9);
    ctx.scale(s, s);
    ctx.beginPath();
    const jit = [1, 0.92, 1.05, 0.95, 1, 0.9, 1.04, 0.97];
    for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2, r = i % 2 ? 34 : 50 * jit[(i / 2) % 8 | 0]; ctx.lineTo(Math.cos(a) * r * 1.3, Math.sin(a) * r); }
    ctx.closePath();
    ctx.fillStyle = st.color; ctx.fill();
    ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeStyle = st.color2; ctx.stroke();
    fitText(ctx, st.text || '', 95, 30);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 6; ctx.strokeStyle = '#fff'; ctx.strokeText(st.text || '', 0, 2);
    ctx.fillStyle = st.color2; ctx.fillText(st.text || '', 0, 2);
  },
  bubble(ctx, lt, st) {
    ctx.rotate((Math.sin(lt * 3) * 2.5 * Math.PI) / 180);
    const body = new Path2D(); body.roundRect(-75, -44, 150, 70, 22);
    const tail = new Path2D(); tail.moveTo(-32, 24); tail.lineTo(-50, 48); tail.lineTo(-8, 24); tail.closePath();
    ctx.fillStyle = st.color; ctx.strokeStyle = st.color2; ctx.lineWidth = 4; ctx.lineJoin = 'round';
    ctx.fill(body); ctx.fill(tail); ctx.stroke(body);
    ctx.fill(tail);
    ctx.beginPath(); ctx.moveTo(-32, 26); ctx.lineTo(-50, 48); ctx.lineTo(-8, 26); ctx.stroke();
    fitText(ctx, st.text || '', 130, 30, 'bold', 'Arial');
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = st.color2; ctx.fillText(st.text || '', 0, -9);
  },
  subscribe(ctx, lt, st) {
    const clicked = lt > 1.1;
    const press = lt > 1.0 && lt < 1.15 ? 0.93 : 1;
    ctx.save();
    ctx.scale(press, press);
    ctx.beginPath(); ctx.roundRect(-110, -32, 220, 64, 14);
    ctx.fillStyle = clicked ? '#5f6368' : st.color; ctx.fill();
    const label = clicked ? 'SUSCRITO' : st.text || 'SUSCRÍBETE';
    fitText(ctx, label, 180, 30, 'bold', 'Arial');
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText(label, 0, 2);
    if (clicked && lt < 1.7) {
      const k = (lt - 1.1) / 0.6;
      ctx.beginPath(); ctx.arc(40, 10, k * 110, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${0.45 * (1 - k)})`; ctx.fill();
    }
    ctx.restore();
    // Campana
    ctx.save();
    ctx.translate(132, -2);
    if (clicked) ctx.rotate(Math.sin((lt - 1.1) * 30) * 0.35 * Math.exp(-(lt - 1.1) * 3));
    ctx.fillStyle = clicked ? '#fff' : 'rgba(255,255,255,.7)';
    ctx.beginPath(); ctx.moveTo(-14, 12); ctx.quadraticCurveTo(-12, -18, 0, -18); ctx.quadraticCurveTo(12, -18, 14, 12); ctx.closePath(); ctx.fill();
    ctx.fillRect(-17, 10, 34, 5);
    ctx.beginPath(); ctx.arc(0, 19, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // Puntero
    if (lt > 0.15 && lt < 2.7) {
      const e = (u) => u * u * (3 - 2 * u);
      let x, y;
      if (lt < 0.9) { const k = e(clamp((lt - 0.15) / 0.75, 0, 1)); x = 150 + (40 - 150) * k; y = 90 + (10 - 90) * k; }
      else if (lt < 2.0) { x = 40; y = 10; }
      else { const k = e(clamp((lt - 2.0) / 0.7, 0, 1)); x = 40 + 120 * k; y = 10 + 90 * k; }
      drawPointer(ctx, x, y, lt > 1.0 && lt < 1.15 ? 0.85 : 1);
    }
  },
  badge(ctx, lt, st) {
    ctx.rotate((Math.sin(lt * 7) * 6 * Math.PI) / 180);
    ctx.beginPath();
    for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2, r = i % 2 ? 42 : 48; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath();
    ctx.fillStyle = st.color; ctx.fill();
    ctx.setLineDash([4, 4]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.8)';
    ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    fitText(ctx, st.text || '', 62, 22);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = st.color2; ctx.fillText(st.text || '', 0, 1);
  },
  lightning(ctx, lt, st) {
    const h = prand(7, Math.floor(lt * 12), 1);
    ctx.globalAlpha *= h > 0.25 ? 1 : 0.45;
    ctx.shadowColor = st.color; ctx.shadowBlur = 18;
    ctx.beginPath();
    for (const [x, y] of [[8, -50], [-22, 4], [-2, 4], [-12, 50], [24, -8], [4, -8], [18, -50]]) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = st.color; ctx.fill();
    ctx.shadowBlur = 0; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = st.color2; ctx.stroke();
  },
  cursor(ctx, lt, st) {
    const ph = lt % 1.4;
    if (ph > 0.5 && ph < 1.1) {
      const k = (ph - 0.5) / 0.6;
      ctx.beginPath(); ctx.arc(-14, -24, 6 + k * 34, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,255,255,${1 - k})`; ctx.lineWidth = 4; ctx.stroke();
      ctx.strokeStyle = `rgba(61,139,253,${0.8 * (1 - k)})`; ctx.lineWidth = 2; ctx.stroke();
    }
    drawPointer(ctx, -14, -24, ph > 0.5 && ph < 0.65 ? 0.85 : 1, 2, st.color);
  },
  pin(ctx, lt, st) {
    const b = Math.abs(Math.sin(lt * 3));
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.beginPath(); ctx.ellipse(0, 46, 18 * (1 - b * 0.4), 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.translate(0, -b * 14);
    ctx.beginPath(); ctx.arc(0, -12, 26, Math.PI * 0.8, Math.PI * 2.2); ctx.lineTo(0, 44); ctx.closePath();
    ctx.fillStyle = st.color; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -12, 10, 0, Math.PI * 2); ctx.fill();
  },
};

function drawPointer(ctx, x, y, s = 1, k = 1.2, color = '#ffffff') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s * k, s * k);
  ctx.beginPath();
  for (const [px, py] of [[0, 0], [0, 26], [7, 20], [12, 31], [17, 29], [12, 18], [21, 18]]) ctx.lineTo(px, py);
  ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
  ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.strokeStyle = '#000'; ctx.stroke();
  ctx.restore();
}

function drawParticles(ctx, c, lt) {
  const st = c.sticker, P = Video.project, W = P.width, H = P.height;
  const seed = strHash(c.id) * 1000;
  const sz = st.size / 100;
  const dens = st.density ?? 1;
  const base = Math.min(W, H) * 0.08 * sz;
  if (st.id === 'confetti') {
    const cols = ['#ff1744', '#ffd600', '#00e676', '#2979ff', '#ff4081', '#00e5ff', '#ff9100'];
    const N = Math.round(70 * dens);
    for (let i = 0; i < N; i++) {
      const r = (k) => prand(seed, i, k);
      const v = H * (0.22 + 0.25 * r(1));
      const y = ((lt * v + r(2) * H * 1.3) % (H * 1.3)) - H * 0.65;
      const x = (r(0) - 0.5) * W + Math.sin(lt * 2 + r(3) * 6) * 30;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(lt * (2 + r(4) * 4) + r(5) * 6);
      ctx.scale(Math.cos(lt * (3 + r(6) * 5)), 1);
      ctx.fillStyle = cols[Math.floor(r(7) * cols.length)];
      ctx.fillRect(-9 * sz * 1.5, -5 * sz * 1.5, 18 * sz * 1.5, 10 * sz * 1.5);
      ctx.restore();
    }
    return;
  }
  const ch = st.char || PARTICLES[st.id].char;
  ctx.font = `${base}px ${EMOJI_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (st.id === 'rain') {
    const N = Math.round(26 * dens);
    for (let i = 0; i < N; i++) {
      const r = (k) => prand(seed, i, k);
      const v = H * (0.25 + 0.3 * r(1));
      const y = ((lt * v + r(2) * H * 1.3) % (H * 1.3)) - H * 0.65;
      const x = (r(0) - 0.5) * W;
      const s = 0.6 + 0.6 * r(3);
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(lt * 2 + r(4) * 6) * 0.5); ctx.scale(s, s); ctx.fillText(ch, 0, 0); ctx.restore();
    }
  } else if (st.id === 'float') {
    const N = Math.round(18 * dens);
    for (let i = 0; i < N; i++) {
      const r = (k) => prand(seed, i, k);
      const v = H * (0.18 + 0.2 * r(1));
      const travel = (lt * v + r(2) * H * 1.2) % (H * 1.2);
      const y = H * 0.55 - travel;
      const x = (0.15 + 0.32 * r(0)) * W + Math.sin(lt * 2 + r(3) * 6) * 40;
      const a = clamp((y + H / 2) / (H * 0.45), 0, 1);
      const s = (0.5 + 0.5 * clamp(travel / (H * 0.15), 0, 1)) * (0.7 + 0.5 * r(4));
      ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y); ctx.scale(s, s); ctx.fillText(ch, 0, 0); ctx.restore();
    }
  } else if (st.id === 'burst') {
    const N = Math.round(28 * dens);
    const g = H * 1.2;
    for (let i = 0; i < N; i++) {
      const r = (k) => prand(seed, i, k);
      const ang = r(0) * Math.PI * 2, sp = (0.4 + 0.6 * r(1)) * Math.min(W, H) * 1.1;
      const x = Math.cos(ang) * sp * lt, y = Math.sin(ang) * sp * lt - Math.min(W, H) * 0.3 * lt + 0.5 * g * lt * lt;
      const a = clamp(1 - lt / 2, 0, 1);
      const s = Math.min(1, lt * 6) * (0.6 + 0.6 * r(2));
      ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y); ctx.rotate(lt * (r(3) - 0.5) * 8); ctx.scale(s, s); ctx.fillText(ch, 0, 0); ctx.restore();
    }
  }
}

// Dibuja el contenido del sticker centrado en el origen (aplica la escala del clip).
function drawStickerContent(ctx, c, t) {
  const st = c.sticker;
  const lt = clamp(t - c.start, 0, c.duration) * (st.speed || 1);
  ctx.save();
  ctx.scale(c.scale, c.scale);
  if (st.type === 'particles') {
    drawParticles(ctx, c, lt);
  } else if (st.type === 'emoji') {
    const motion = st.motion === 'auto' ? (EMOJIS.find((e) => e[0] === st.char)?.[2] || 'bounce') : st.motion;
    const m = emojiMotion(motion, lt, st.size);
    ctx.globalAlpha *= m.alpha;
    ctx.translate(m.dx, m.dy + m.pivotY);
    ctx.rotate((m.rot * Math.PI) / 180);
    ctx.scale(m.sx, m.sy);
    ctx.translate(0, -m.pivotY);
    drawEmojiChar(ctx, st.char, st.size * 0.86);
  } else {
    const draw = SHAPE_DRAW[st.id];
    if (draw) {
      ctx.scale(st.size / 100, st.size / 100);
      draw(ctx, lt, st);
    }
  }
  ctx.restore();
}

// Sticker con filtros/efectos de GPU (igual que el texto)
let stickerFxCanvas = null;
function drawStickerWithFx(ctx, c, t) {
  stickerFxCanvas ||= document.createElement('canvas');
  const off = stickerFxCanvas, octx = off.getContext('2d');
  const d = stickerDims(c);
  const margin = c.sticker.type === 'particles' ? 0 : d.h * 0.5;
  const W = (d.w + margin * 2) * c.scale, H = (d.h + margin * 2) * c.scale;
  const res = Math.min(1, 4096 / Math.max(W, H));
  const ow = Math.max(1, Math.ceil(W * res)), oh = Math.max(1, Math.ceil(H * res));
  if (off.width !== ow || off.height !== oh) { off.width = ow; off.height = oh; }
  octx.setTransform(1, 0, 0, 1, 0, 0);
  octx.clearRect(0, 0, ow, oh);
  octx.setTransform(res, 0, 0, res, ow / 2, oh / 2);
  octx.globalAlpha = 1;
  drawStickerContent(octx, c, t);
  const out = FX.process(off, off.width, off.height, fxParams(c), t) || off;
  ctx.drawImage(out, -W / 2, -H / 2, W, H);
}

// ---------- Añadir ----------

function stickerTrack() {
  const P = Video.project;
  let tr = P.tracks.find((t) => t.type === 'video' && t.name === 'Stickers');
  if (!tr) {
    tr = { id: vid('t'), type: 'video', name: 'Stickers', hidden: false, muted: false };
    let idx = 0;
    while (idx < P.tracks.length && /^(Subtítulos|Ajuste)/.test(P.tracks[idx].name)) idx++;
    P.tracks.splice(idx, 0, tr);
  }
  return tr;
}

function addStickerClip(payload, start = Video.time, trackId = null, pos = null) {
  const [type, ...rest] = payload.split(':');
  const id = rest.join(':');
  const P = Video.project;
  let tr = findTrack(trackId);
  if (!tr || tr.type !== 'video') tr = stickerTrack();
  const def = type === 'shape' ? STICKERS[id] : null;
  const st = {
    type, id: type === 'emoji' ? 'emoji' : id, char: type === 'emoji' ? id : type === 'particles' ? PARTICLES[id].char || null : null,
    size: type === 'particles' ? 100 : Math.round(Math.min(P.width, P.height) * (type === 'emoji' ? 0.24 : 0.3)),
    motion: 'auto', speed: 1, density: 1,
    color: def?.color, color2: def?.color2, text: def?.text,
  };
  const c = {
    id: vid('c'), trackId: tr.id, mediaId: null, kind: 'sticker', start, duration: type === 'particles' ? 4 : 3, in: 0, ...CLIP_DEFAULTS,
    sticker: st,
    anim: type === 'particles' ? undefined : { ...ANIM_NONE, in: 'pop', inDur: 0.35, out: 'zoom', outDur: 0.3 },
  };
  if (pos) { c.x = Math.round(pos.x); c.y = Math.round(pos.y); }
  P.clips.push(c);
  Video.selected = c.id;
  vCommit(`Sticker: ${stickerName(st)}`);
  VideoUI.refreshAll();
  // Lleva el cursor a cuando ya terminó la animación de entrada, para ver el sticker al soltarlo
  if (!Video.playing) VEngine.seek(start + (c.anim ? c.anim.inDur + 0.05 : 0.6));
  VideoUI.followPlayhead();
  VEngine.requestRender();
  return c;
}

function stickerPreview(cv, payload, t) {
  const x = cv.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalAlpha = 1;
  x.clearRect(0, 0, cv.width, cv.height);
  const [type, id] = payload.split(/:(.*)/);
  if (type === 'particles') {
    // vista previa reducida del efecto de partículas
    const P = Video.project;
    const k = cv.width / P.width;
    x.save();
    x.translate(cv.width / 2, cv.height / 2);
    x.scale(k, k);
    const fake = { id: 'preview-' + id, start: 0, duration: 4, scale: 1, sticker: { type, id, char: PARTICLES[id].char, size: 160, density: 0.6, speed: 1 } };
    drawStickerContent(x, fake, id === 'burst' ? (t % 1.8) : t);
    x.restore();
    return;
  }
  const def = type === 'shape' ? STICKERS[id] : null;
  const size = cv.height * 0.62;
  const fake = { start: 0, duration: 99, scale: 1, sticker: { type, id, char: type === 'emoji' ? id : null, size: def ? size / Math.max(1, def.aspect * 0.75) : size, motion: 'auto', speed: 1, color: def?.color, color2: def?.color2, text: def?.text } };
  x.save();
  x.translate(cv.width / 2, cv.height / 2);
  drawStickerContent(x, fake, t);
  x.restore();
}
