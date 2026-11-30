'use strict';
// Animador: partículas y simulaciones (fuego, humo, chispas, lluvia, nieve, agua, burbujas, confeti, magia…).
// Cada partícula se calcula de forma cerrada a partir de su instante de nacimiento y de una semilla:
// el resultado es determinista (adelantar o retroceder en la línea de tiempo da siempre el mismo fotograma,
// y la exportación coincide con la vista previa).
// L.ps = ajustes de la capa · el elemento «emitter» marca dónde nacen (se puede mover y animar).

const AN_PS_DEF = {
  rate: 40, life: 1.6, lifeVar: 0.3, speed: 120, speedVar: 0.35, angle: -90, spread: 25,
  gravity: 0, wind: 0, drag: 0.4, turb: 0, turbFreq: 1.2,
  size: 24, sizeEnd: 1, sizeVar: 0.3, colors: ['#ffffff', '#ffffff'], alpha: 1, fadeIn: 0.08, fadeOut: 1,
  shape: 'soft', blend: 'source-over', spin: 0, stretch: 0, flatten: 1, seed: 1, burst: 0, prewarm: true, max: 2500,
};

const AN_PARTICLE_PRESETS = {
  fuego: { name: '🔥 Fuego', ps: { rate: 70, life: 0.9, lifeVar: 0.35, speed: 110, speedVar: 0.4, angle: -90, spread: 16, gravity: -140, drag: 1.2, turb: 14, turbFreq: 2.2, size: 46, sizeEnd: 0.25, sizeVar: 0.35, colors: ['#fff6c8', '#ffc23d', '#ff6a1a', '#c8200e'], alpha: 0.9, fadeIn: 0.12, shape: 'flame', blend: 'lighter' } },
  humo: { name: '💨 Humo', ps: { rate: 14, life: 3.6, lifeVar: 0.3, speed: 55, speedVar: 0.4, angle: -90, spread: 20, gravity: -25, wind: 18, drag: 0.6, turb: 22, turbFreq: 0.6, size: 50, sizeEnd: 4.2, sizeVar: 0.35, colors: ['#7a7a7a', '#a5a5a5', '#c9c9c9'], alpha: 0.32, fadeIn: 0.25, shape: 'smoke', spin: 18 } },
  chispas: { name: '✨ Chispas', ps: { rate: 45, life: 1.1, lifeVar: 0.5, speed: 320, speedVar: 0.5, angle: -90, spread: 70, gravity: 520, drag: 0.8, size: 7, sizeEnd: 0.3, sizeVar: 0.4, colors: ['#ffffff', '#ffe27a', '#ff8a1f'], alpha: 1, fadeIn: 0.01, shape: 'spark', blend: 'lighter', stretch: 0.04 } },
  lluvia: { name: '🌧 Lluvia', full: 'top', ps: { rate: 260, life: 1.2, lifeVar: 0.15, speed: 1350, speedVar: 0.15, angle: 100, spread: 2, gravity: 400, drag: 0, size: 3, sizeEnd: 1, sizeVar: 0.4, colors: ['#bcd3ec', '#e6f1ff'], alpha: 0.55, fadeIn: 0.02, shape: 'drop', stretch: 0.022, max: 3000 } },
  nieve: { name: '❄ Nieve', full: 'top', ps: { rate: 45, life: 9, lifeVar: 0.2, speed: 70, speedVar: 0.5, angle: 90, spread: 30, gravity: 18, wind: 14, drag: 0.5, turb: 28, turbFreq: 0.35, size: 10, sizeEnd: 1, sizeVar: 0.6, colors: ['#ffffff', '#eaf4ff'], alpha: 0.9, fadeIn: 0.05, shape: 'snow', spin: 40 } },
  chorro: { name: '⛲ Chorro de agua', ps: { rate: 110, life: 1.5, lifeVar: 0.2, speed: 640, speedVar: 0.12, angle: -90, spread: 9, gravity: 900, drag: 0.15, size: 9, sizeEnd: 0.8, sizeVar: 0.4, colors: ['#e8f7ff', '#7cc7f2', '#2f8fd1'], alpha: 0.85, fadeIn: 0.02, shape: 'drop', stretch: 0.03 } },
  salpicadura: { name: '💦 Salpicadura', ps: { burst: 70, rate: 0, life: 0.9, lifeVar: 0.4, speed: 420, speedVar: 0.6, angle: -90, spread: 75, gravity: 1100, drag: 0.5, size: 10, sizeEnd: 0.5, sizeVar: 0.5, colors: ['#ffffff', '#8fd3ff', '#3a9be0'], alpha: 0.9, fadeIn: 0.01, shape: 'drop', stretch: 0.03, prewarm: false } },
  cascada: { name: '🏞 Cascada', ps: { rate: 180, life: 1.6, lifeVar: 0.25, speed: 90, speedVar: 0.5, angle: 90, spread: 6, gravity: 700, drag: 0.2, turb: 6, turbFreq: 3, size: 26, sizeEnd: 1.8, sizeVar: 0.5, colors: ['#ffffff', '#cfeeff', '#86c8ee'], alpha: 0.5, fadeIn: 0.05, shape: 'soft', max: 3000 } },
  ondas: { name: '🌊 Ondas en el agua', ps: { rate: 1.6, life: 2.4, lifeVar: 0.1, speed: 0, speedVar: 0, spread: 0, size: 18, sizeEnd: 14, sizeVar: 0.1, colors: ['#ffffff', '#bfe6ff'], alpha: 0.75, fadeIn: 0.02, shape: 'ring', flatten: 0.32 } },
  burbujas: { name: '🫧 Burbujas', ps: { rate: 9, life: 3.5, lifeVar: 0.35, speed: 80, speedVar: 0.4, angle: -90, spread: 18, gravity: -60, drag: 0.8, turb: 24, turbFreq: 0.9, size: 22, sizeEnd: 1.3, sizeVar: 0.6, colors: ['#ffffff', '#cdeffd'], alpha: 0.85, fadeIn: 0.1, shape: 'bubble' } },
  confeti: { name: '🎉 Confeti', ps: { burst: 160, rate: 0, life: 3.2, lifeVar: 0.4, speed: 760, speedVar: 0.45, angle: -90, spread: 55, gravity: 520, drag: 1.4, turb: 30, turbFreq: 1.4, size: 16, sizeEnd: 1, sizeVar: 0.4, colors: ['#ff4d6d', '#ffd166', '#06d6a0', '#118ab2', '#9b5de5'], colorMode: 'pick', alpha: 1, fadeIn: 0.01, fadeOut: 0.25, shape: 'confetti', spin: 540, prewarm: false } },
  magia: { name: '🪄 Polvo mágico', ps: { rate: 55, life: 1.4, lifeVar: 0.4, speed: 60, speedVar: 0.8, angle: -90, spread: 180, gravity: -20, drag: 1, turb: 18, turbFreq: 1.6, size: 16, sizeEnd: 0.2, sizeVar: 0.5, colors: ['#ffffff', '#ffe9a8', '#c59bff', '#7fd8ff'], alpha: 1, fadeIn: 0.05, shape: 'star', blend: 'lighter', spin: 90 } },
  explosion: { name: '💥 Explosión', ps: { burst: 120, rate: 0, life: 0.85, lifeVar: 0.4, speed: 900, speedVar: 0.6, angle: 0, spread: 180, gravity: 120, drag: 3.2, size: 60, sizeEnd: 2.2, sizeVar: 0.5, colors: ['#fff7d6', '#ffbe3b', '#ff5a1f', '#3b2a22'], alpha: 0.95, fadeIn: 0.01, shape: 'flame', blend: 'lighter', prewarm: false } },
  hojas: { name: '🍂 Hojas al viento', full: 'side', ps: { rate: 4, life: 7, lifeVar: 0.3, speed: 160, speedVar: 0.4, angle: 10, spread: 25, gravity: 40, wind: 25, drag: 0.4, turb: 60, turbFreq: 0.45, size: 26, sizeEnd: 1, sizeVar: 0.4, colors: ['#e07a2f', '#c94a1d', '#e8b33c', '#7a9a2f'], colorMode: 'pick', alpha: 1, fadeIn: 0.05, fadeOut: 0.2, shape: 'leaf', spin: 140 } },
  polvo: { name: '🌫 Polvo / tierra', ps: { burst: 40, rate: 0, life: 1.8, lifeVar: 0.4, speed: 160, speedVar: 0.6, angle: -90, spread: 80, gravity: 60, drag: 2, turb: 10, size: 40, sizeEnd: 3, sizeVar: 0.5, colors: ['#b59b7c', '#cbb79c'], alpha: 0.45, fadeIn: 0.05, shape: 'smoke', prewarm: false } },
  vapor: { name: '♨ Vapor', ps: { rate: 10, life: 2.4, lifeVar: 0.3, speed: 40, speedVar: 0.4, angle: -90, spread: 10, gravity: -30, drag: 0.6, turb: 14, turbFreq: 0.8, size: 22, sizeEnd: 3, sizeVar: 0.4, colors: ['#ffffff', '#f2f2f2'], alpha: 0.35, fadeIn: 0.25, shape: 'smoke', spin: 20 } },
};

// ---------- Azar determinista ----------
function anHash(a, b) {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
function anRng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- Sprites ----------
const anSpriteCache = new Map();
function anSprite(shape, color) {
  const key = shape + '|' + color;
  let c = anSpriteCache.get(key);
  if (c) return c;
  const S = 64;
  c = createCanvas(S, S);
  const x = c.getContext('2d'), h = S / 2;
  const k = hexToRgb(color);
  const rgba = (a) => `rgba(${k.r},${k.g},${k.b},${a})`;
  const radial = (r0, stops) => { const g = x.createRadialGradient(h, h, r0, h, h, h); for (const [o, a] of stops) g.addColorStop(o, rgba(a)); return g; };
  switch (shape) {
    case 'dot': x.fillStyle = rgba(1); x.beginPath(); x.arc(h, h, h * 0.9, 0, 7); x.fill(); break;
    case 'spark': x.fillStyle = radial(0, [[0, 1], [0.25, 0.9], [0.55, 0.25], [1, 0]]); x.fillRect(0, 0, S, S); break;
    case 'flame': {
      x.fillStyle = radial(0, [[0, 0.95], [0.4, 0.55], [0.75, 0.12], [1, 0]]);
      x.save(); x.translate(h, h); x.scale(0.72, 1); x.translate(-h, -h); x.fillRect(0, 0, S, S); x.restore();
      break;
    }
    case 'smoke': {
      const rnd = anRng(7);
      for (let i = 0; i < 7; i++) {
        const px = h + (rnd() - 0.5) * S * 0.35, py = h + (rnd() - 0.5) * S * 0.35, r = S * (0.18 + rnd() * 0.16);
        const g = x.createRadialGradient(px, py, 0, px, py, r);
        g.addColorStop(0, rgba(0.45)); g.addColorStop(1, rgba(0));
        x.fillStyle = g; x.fillRect(0, 0, S, S);
      }
      break;
    }
    case 'drop': {
      const g = x.createLinearGradient(0, 0, S, 0);
      g.addColorStop(0, rgba(0)); g.addColorStop(0.5, rgba(1)); g.addColorStop(1, rgba(0));
      x.fillStyle = g; x.beginPath(); x.ellipse(h, h, h * 0.9, h * 0.42, 0, 0, 7); x.fill();
      break;
    }
    case 'snow': x.fillStyle = radial(0, [[0, 1], [0.45, 0.85], [1, 0]]); x.fillRect(0, 0, S, S); break;
    case 'confetti': x.fillStyle = rgba(1); x.fillRect(h - h * 0.8, h - h * 0.42, h * 1.6, h * 0.84); break;
    case 'bubble': {
      x.strokeStyle = rgba(0.85); x.lineWidth = S * 0.06; x.beginPath(); x.arc(h, h, h * 0.86, 0, 7); x.stroke();
      x.fillStyle = rgba(0.12); x.fill();
      x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.ellipse(h * 0.68, h * 0.62, h * 0.18, h * 0.1, -0.7, 0, 7); x.fill();
      break;
    }
    case 'star': {
      x.fillStyle = radial(0, [[0, 1], [0.2, 0.55], [0.5, 0], [1, 0]]); x.fillRect(0, 0, S, S);
      x.fillStyle = rgba(1); x.beginPath();
      x.moveTo(h, 2); x.quadraticCurveTo(h + 3, h - 3, S - 2, h); x.quadraticCurveTo(h + 3, h + 3, h, S - 2); x.quadraticCurveTo(h - 3, h + 3, 2, h); x.quadraticCurveTo(h - 3, h - 3, h, 2); x.fill();
      break;
    }
    case 'leaf': {
      x.fillStyle = rgba(1); x.beginPath(); x.moveTo(4, h); x.quadraticCurveTo(h, 4, S - 4, h); x.quadraticCurveTo(h, S - 4, 4, h); x.fill();
      x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 2; x.beginPath(); x.moveTo(6, h); x.lineTo(S - 8, h); x.stroke();
      break;
    }
    case 'ring': x.strokeStyle = rgba(1); x.lineWidth = S * 0.05; x.beginPath(); x.arc(h, h, h * 0.9, 0, 7); x.stroke(); break;
    default: x.fillStyle = radial(0, [[0, 1], [0.35, 0.6], [1, 0]]); x.fillRect(0, 0, S, S);
  }
  anSpriteCache.set(key, c);
  return c;
}

function anColorAt(colors, t) {
  if (colors.length === 1) return colors[0];
  const p = clamp(t, 0, 1) * (colors.length - 1), i = Math.min(colors.length - 2, Math.floor(p));
  return anLerpColor(colors[i], colors[i + 1], p - i);
}
// Para no crear un sprite por cada tono intermedio: se cuantiza el color a 12 pasos
const anQuantColor = (colors, t) => anColorAt(colors, Math.round(clamp(t, 0, 1) * 12) / 12);

// ---------- Simulación (forma cerrada) ----------

function anEmitterAt(tl, L, fr, cache) {
  if (cache.has(fr)) return cache.get(fr);
  const st = anLayerState(L, fr, tl);
  const e = st?.elements.find((x) => x.kind === 'emitter') || null;
  const r = e ? { e, m: AM.mul(anLayerMatrix(tl, L, fr), anElMatrix(e)) } : null;
  cache.set(fr, r);
  return r;
}

function anParticleState(ps, n, age, life, rnd) {
  const sp = ps.speed * (1 + (rnd.sv - 0.5) * 2 * ps.speedVar);
  const ang = (ps.angle + (rnd.a - 0.5) * 2 * ps.spread) * AN_DEG + rnd.rot0;
  const vx = Math.cos(ang) * sp, vy = Math.sin(ang) * sp;
  const ax = ps.wind || 0, ay = ps.gravity || 0, k = ps.drag || 0, t = age;
  let x, y, ux, uy;
  if (k > 1e-4) {
    const e = Math.exp(-k * t), f1 = (1 - e) / k;
    x = (vx - ax / k) * f1 + (ax / k) * t; y = (vy - ay / k) * f1 + (ay / k) * t;
    ux = (vx - ax / k) * e + ax / k; uy = (vy - ay / k) * e + ay / k;
  } else {
    x = vx * t + 0.5 * ax * t * t; y = vy * t + 0.5 * ay * t * t;
    ux = vx + ax * t; uy = vy + ay * t;
  }
  if (ps.turb) {
    const w = 2 * Math.PI * (ps.turbFreq || 1), ramp = Math.min(1, t * 2);
    x += ps.turb * ramp * (Math.sin(w * t + rnd.p1) + 0.5 * Math.sin(w * 2.3 * t + rnd.p2));
    y += ps.turb * 0.6 * ramp * Math.cos(w * 0.8 * t + rnd.p2);
  }
  return { x, y, ux, uy };
}

// Dibuja las partículas de la capa L en el fotograma f (m: espacio de la línea de tiempo → lienzo)
function anRenderParticles(ctx, tl, L, f, m, alpha) {
  const ps = { ...AN_PS_DEF, ...(L.ps || {}) };
  const fps = anP().fps, tNow = f / fps;
  const lifeMax = ps.life * (1 + ps.lifeVar);
  const first = L.keys.find((k) => k.elements?.some((x) => x.kind === 'emitter'));
  if (!first) return;
  const t0 = first.f / fps, tEnd = L.end / fps;
  const cache = new Map();
  const ms = AM.scaleOf(m);
  // Índices de nacimiento a considerar
  let nFrom, nTo, birth;
  if (ps.burst > 0) { nFrom = 0; nTo = ps.burst - 1; birth = () => t0; }
  else {
    const r = Math.max(0.01, ps.rate);
    const tStart = ps.prewarm ? t0 - lifeMax : t0;
    nFrom = Math.max(Math.ceil(tStart * r), Math.floor((tNow - lifeMax) * r));
    nTo = Math.floor(Math.min(tNow, tEnd) * r);
    if (nTo - nFrom > ps.max) nFrom = nTo - ps.max;
    birth = (n) => n / r;
  }
  ctx.save();
  ctx.globalCompositeOperation = ps.blend || 'source-over';
  for (let n = nFrom; n <= nTo; n++) {
    const R = anRng(anHash(ps.seed * 7919 + 13, n + 1000003));
    const rnd = { j: R(), life: R(), sv: R(), a: R(), sz: R(), p1: R() * 6.283, p2: R() * 6.283, ax: R(), ay: R(), spin: R(), c: R(), rot0: 0 };
    const tb = birth(n) + (ps.burst > 0 ? rnd.j * 0.06 : rnd.j / Math.max(0.01, ps.rate));
    const life = ps.life * (1 + (rnd.life - 0.5) * 2 * ps.lifeVar);
    const age = tNow - tb;
    if (age < 0 || age > life) continue;
    const fb = clamp(Math.floor(Math.max(tb, t0) * fps), first.f, Math.max(first.f, L.end - 1));
    const em = anEmitterAt(tl, L, fb, cache);
    if (!em) continue;
    const area = em.e.area || { w: 0, h: 0 };
    const local = AM.apply(em.m, (rnd.ax - 0.5) * area.w, (rnd.ay - 0.5) * area.h);
    rnd.rot0 = Math.atan2(em.m[1], em.m[0]);
    const s = anParticleState(ps, n, age, life, rnd);
    const u = age / life;
    const P = AM.apply(m, local.x + s.x, local.y + s.y);
    const fade = Math.min(1, ps.fadeIn > 0 ? u / ps.fadeIn : 1) * (ps.fadeOut > 0 ? Math.min(1, (1 - u) / ps.fadeOut) : 1);
    const a = alpha * ps.alpha * clamp(fade, 0, 1);
    if (a < 0.004) continue;
    const size = ps.size * (1 + (rnd.sz - 0.5) * 2 * ps.sizeVar) * anLerp(1, ps.sizeEnd, u) * ms * AM.scaleOf(em.m);
    if (size < 0.3) continue;
    const col = ps.colorMode === 'pick' ? ps.colors[Math.floor(rnd.c * ps.colors.length) % ps.colors.length] : anQuantColor(ps.colors, u);
    const spr = anSprite(ps.shape, col);
    let rot = (ps.spin || 0) * AN_DEG * age * (rnd.spin < 0.5 ? -1 : 1) + rnd.spin * 6.283;
    let sx = size, sy = size * (ps.flatten ?? 1);
    if (ps.stretch > 0) {
      const sp = Math.hypot(s.ux, s.uy) * ms;
      rot = Math.atan2(s.uy, s.ux);
      sx = Math.max(size, size + sp * ps.stretch * 3);
      sy = size * 0.7;
    }
    if (ps.shape === 'confetti' || ps.shape === 'leaf') sy *= 0.4 + 0.6 * Math.abs(Math.cos(age * 6 + rnd.p1)); // gira en 3D
    const c = Math.cos(rot), sn = Math.sin(rot);
    ctx.globalAlpha = a;
    ctx.setTransform(c * sx / 64, sn * sx / 64, -sn * sy / 64, c * sy / 64, P.x, P.y);
    ctx.drawImage(spr, -32, -32);
  }
  ctx.restore();
}

// Dibujo de la capa (en el editor, además, el área del emisor)
function anDrawParticleLayer(ctx, tl, L, f, o, m, alpha, depth, env) {
  if (anLayerNeedsFx(L, env)) anDrawLayerFx(ctx, tl, L, f, o, m, alpha, depth, env, (c) => anRenderParticles(c, tl, L, f, m, 1));
  else anRenderParticles(ctx, tl, L, f, m, alpha);
  if (!o.editor || Anim.playing || depth !== 0) return;
  const st = anLayerState(L, f, tl);
  const lm = AM.mul(m, anLayerMatrix(tl, L, f));
  for (const e of st?.elements || []) {
    if (e.kind !== 'emitter') continue;
    const b = anSpecialBounds(e), em = AM.mul(lm, anElMatrix(e));
    const pts = [[b.x1, b.y1], [b.x2, b.y1], [b.x2, b.y2], [b.x1, b.y2]].map(([x, y]) => AM.apply(em, x, y));
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.strokeStyle = 'rgba(255,138,61,.9)'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.2;
    ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.stroke();
    const c = AM.apply(em, 0, 0);
    ctx.setLineDash([]); ctx.fillStyle = 'rgba(255,138,61,.95)'; ctx.font = '13px Segoe UI Emoji, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('✨', c.x, c.y);
    ctx.restore();
  }
}

// ---------- Interfaz (se incorpora a AnimUI en anim-fx-ui.js, que se carga después) ----------

const AN_PARTICLE_UI = {
  async particlesDialog() {
    if (anInRig()) return;
    const v = await Dialog.prompt({
      title: '✨ Partículas y simulaciones',
      width: 460,
      fields: [
        { type: 'select', key: 'preset', label: 'Efecto', value: 'fuego', options: [...Object.entries(AN_PARTICLE_PRESETS).map(([k, p]) => [k, p.name]), ['fogata', '🏕 Fogata (fuego + humo + luz)']] },
        { type: 'info', html: '<span class="muted">Se crea una capa de partículas con su emisor en el centro (o en todo el ancho para lluvia, nieve y hojas). Luego puedes moverlo, animarlo y ajustar todo en Propiedades.</span>' },
      ],
    });
    if (!v) return;
    const tl = anTimeline();
    const make = (key, name) => {
      const pr = AN_PARTICLE_PRESETS[key];
      const L = anNewLayer(name || pr.name.replace(/^\S+\s/, ''), 'particles', anTlLength(tl));
      L.color = '#ff8a3d';
      L.ps = { ...AN_PS_DEF, ...pr.ps, seed: 1 + Math.floor(Math.random() * 9999) };
      const P = anP(), c = this.stageCenter();
      let e;
      if (pr.full === 'top') e = anNewElement('emitter', null, { x: c.x, y: c.y - P.height * 0.55, area: { w: P.width * 1.3, h: 10 } });
      else if (pr.full === 'side') e = anNewElement('emitter', null, { x: c.x - P.width * 0.55, y: c.y - P.height * 0.1, area: { w: 10, h: P.height * 0.9 } });
      else e = anNewElement('emitter', null, { x: c.x, y: c.y + P.height * 0.2, area: { w: key === 'cascada' ? 260 : key === 'ondas' ? 30 : 90, h: key === 'ondas' ? 10 : 20 } });
      L.keys[0].elements = [e];
      const cur = anLayer(tl);
      tl.layers.splice(Math.max(0, tl.layers.indexOf(cur)), 0, L);
      return L;
    };
    let L;
    if (v.preset === 'fogata') {
      const smoke = make('humo', 'Humo de la fogata');
      L = make('fuego', 'Fuego de la fogata');
      smoke.keys[0].elements[0].y -= 50;
      L.fx = { glow: { ...AN_GLOW_DEF, on: true, color: '#ff9a3c', size: 30, strength: 0.9, emit: 1.3, emitRadius: 650 } };
    } else L = make(v.preset);
    Anim.layerId = L.id;
    Anim.sel = [L.keys[0].elements[0].id];
    anCommit('Partículas');
    this.refreshAll();
    toast('Pulsa ▶ (Intro) para verlas en movimiento. El recuadro naranja es el emisor: muévelo o anímalo.', 5000);
  },

  emitterProps(it) {
    const L = it.layer, tl = anTimeline();
    const ps = { ...AN_PS_DEF, ...(L.ps || {}) };
    const set = (label, fn) => { L.ps = { ...ps }; fn(L.ps); anCommit(label); this.refreshAll(); };
    const num = (label, key, o = {}) => anField(label, ...anNumInput(o.k ? ps[key] * o.k : ps[key], o, (v) => set(label, (p) => { p[key] = o.k ? v / o.k : v; })));
    const sec = anSec('✨ Emisor de partículas · «' + L.name + '»');
    sec.append(anField('Efecto', anSelect([['', '(personalizado)'], ...Object.entries(AN_PARTICLE_PRESETS).map(([k, p]) => [k, p.name])], '', (v) => {
      if (!v) return;
      set('Efecto de partículas', (p) => { Object.assign(p, AN_PS_DEF, AN_PARTICLE_PRESETS[v].ps, { seed: ps.seed }); });
    })));
    sec.append(ps.burst > 0
      ? num('Cantidad (ráfaga)', 'burst', { min: 1, max: 2000 })
      : num('Por segundo', 'rate', { min: 0.1, max: 2000, step: 1 }));
    sec.append(anCheck('Ráfaga (todas a la vez al empezar)', ps.burst > 0, (v) => set('Ráfaga', (p) => { p.burst = v ? Math.max(30, Math.round(ps.rate)) : 0; if (!v) p.rate = p.rate || 40; })));
    sec.append(num('Vida', 'life', { min: 0.05, max: 60, step: 0.1, unit: 's' }), num('Velocidad', 'speed', { min: 0, max: 5000, unit: 'px/s' }),
      num('Dirección', 'angle', { unit: '°' }), num('Apertura', 'spread', { min: 0, max: 180, unit: '°' }),
      num('Gravedad', 'gravity', { min: -5000, max: 5000, unit: 'px/s²' }), num('Viento', 'wind', { min: -5000, max: 5000, unit: 'px/s²' }),
      num('Frenado del aire', 'drag', { min: 0, max: 20, step: 0.1 }), num('Turbulencia', 'turb', { min: 0, max: 500, unit: 'px' }),
      num('Tamaño', 'size', { min: 0.5, max: 600, unit: 'px' }), num('Tamaño al final', 'sizeEnd', { k: 100, min: 0, max: 2000, unit: '%' }),
      num('Opacidad', 'alpha', { k: 100, min: 0, max: 100, unit: '%' }), num('Giro', 'spin', { min: -3600, max: 3600, unit: '°/s' }));
    sec.append(anField('Forma', anSelect([['soft', 'Bola suave'], ['dot', 'Punto'], ['spark', 'Chispa'], ['flame', 'Llama'], ['smoke', 'Humo'], ['drop', 'Gota / lluvia'], ['snow', 'Copo'], ['bubble', 'Burbuja'], ['confetti', 'Confeti'], ['star', 'Destello'], ['leaf', 'Hoja'], ['ring', 'Onda']], ps.shape, (v) => set('Forma de partícula', (p) => { p.shape = v; }))),
      anField('Mezcla', anSelect([['source-over', 'Normal'], ['lighter', 'Luz (suma)'], ['screen', 'Trama'], ['multiply', 'Multiplicar']], ps.blend, (v) => set('Mezcla de partículas', (p) => { p.blend = v; }))));
    const cols = el('div', { class: 'a-btnrow' });
    ps.colors.forEach((c, i) => cols.append(anColorInput(c, (v) => set('Color de partículas', (p) => { p.colors = [...ps.colors]; p.colors[i] = v; }))));
    if (ps.colors.length < 5) cols.append(anBtn('+', () => set('Color de partículas', (p) => { p.colors = [...ps.colors, ps.colors[ps.colors.length - 1]]; }), 'btn a-mini'));
    if (ps.colors.length > 1) cols.append(anBtn('−', () => set('Color de partículas', (p) => { p.colors = ps.colors.slice(0, -1); }), 'btn a-mini'));
    sec.append(anField(ps.colorMode === 'pick' ? 'Colores (al azar)' : 'Colores (durante la vida)', cols));
    sec.append(anField('Área ancho', ...anNumInput(it.el.area?.w ?? 60, { min: 0, max: 20000, unit: 'px' }, (v) => this.editSel('Área del emisor', (x) => { x.area = { ...(x.area || { w: 60, h: 60 }), w: v }; }))),
      anField('Área alto', ...anNumInput(it.el.area?.h ?? 60, { min: 0, max: 20000, unit: 'px' }, (v) => this.editSel('Área del emisor', (x) => { x.area = { ...(x.area || { w: 60, h: 60 }), h: v }; }))));
    sec.append(anCheck('Ya en marcha al empezar', ps.prewarm, (v) => set('Precalentar', (p) => { p.prewarm = v; })));
    sec.append(el('div', { class: 'a-btnrow' }, anBtn('🎲 Variar', () => set('Variar partículas', (p) => { p.seed = 1 + Math.floor(Math.random() * 99999); })), anBtn('🗑 Eliminar', () => this.deleteSel())));
    sec.append(el('div', { class: 'v-info' }, 'Mueve o anima el emisor como cualquier objeto: las partículas nacen donde esté en cada momento. Para que el fuego ilumine, activa «Resplandor › Emite luz» en la capa.'));
    void tl;
    return sec;
  },
};
