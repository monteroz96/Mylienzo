'use strict';
// Animador: capas avanzadas y efectos.
//  - Máscaras (capa «máscara» que recorta las capas vinculadas debajo, con borde suave e inversión).
//  - Relacionar capas: una capa sigue a otra (o al hueso de un personaje) como «padre».
//  - Modos de fusión y opacidad de capa.
//  - Luces (puntual, foco, direccional y ambiental) que iluminan las capas.
//  - Sombras proyectadas según las luces (hacia el suelo o desplazadas) y resplandor / emisión de luz.
// Todo se calcula en el espacio de píxeles del lienzo de destino, así que funciona igual en el editor y al exportar.

const AN_OBJ_LAYERS = new Set(['normal', 'light', 'particles', 'mask']);
const anIsObjLayer = (L) => AN_OBJ_LAYERS.has(L.type);

const AN_BLENDS = [
  ['normal', 'Normal'], ['multiply', 'Multiplicar'], ['screen', 'Trama'], ['overlay', 'Superponer'], ['lighter', 'Sumar (luz)'],
  ['darken', 'Oscurecer'], ['lighten', 'Aclarar'], ['color-dodge', 'Sobreexponer color'], ['color-burn', 'Subexponer color'],
  ['hard-light', 'Luz fuerte'], ['soft-light', 'Luz suave'], ['difference', 'Diferencia'], ['exclusion', 'Exclusión'],
  ['hue', 'Tono'], ['saturation', 'Saturación'], ['color', 'Color'], ['luminosity', 'Luminosidad'],
];
const AN_LIGHT_TYPES = [['point', 'Puntual (bombilla)'], ['spot', 'Foco (cono)'], ['directional', 'Direccional (sol)'], ['ambient', 'Ambiental']];
const AN_LIGHT_DEF = { type: 'point', color: '#ffe2b0', intensity: 1.2, radius: 700, angle: 90, cone: 50 };
const AN_SHADOW_DEF = { on: false, mode: 'ground', opacity: 0.55, blur: 10, length: 1, color: '#000000' };
const AN_GLOW_DEF = { on: false, color: '#ffd45c', size: 24, strength: 1, emit: 0, emitRadius: 400 };

// Lugares en el «pool» de lienzos auxiliares para cada profundidad de símbolo (no chocan con onion=0 ni tinte=20+)
const anFxSlot = (depth, k) => 100 + depth * 12 + k;

// ---------- Relacionar capas (padre) ----------
// L.parent = { layer: id, el: id|null, bone: id|null, base: matriz del padre al vincular }

function anParentWorld(tl, pl, ref, f, guard) {
  const st = anLayerState(pl, f, tl);
  if (!st || !st.elements.length) return null;
  const e = (ref.el && st.elements.find((x) => x.id === ref.el)) || st.elements[0];
  let w = AM.mul(anLayerMatrix(tl, pl, f, guard + 1), anElMatrix(e));
  if (ref.bone && e.kind === 'rig') {
    const rig = anFindRig(e.ref);
    if (rig && rig.bones.some((b) => b.id === ref.bone)) {
      const pose = typeof anDynPose === 'function' ? anDynPose(tl, pl, e, f) : e.pose;
      w = AM.mul(w, anRigPose(rig, pose || {}).posed.get(ref.bone));
    }
  }
  return w;
}

// Matriz que hay que aplicar a los elementos de la capa (identidad si no tiene padre)
function anLayerMatrix(tl, L, f, guard = 0) {
  const p = L && L.parent;
  if (!p || !tl || guard > 12) return AM.id();
  const pl = tl.layers.find((x) => x.id === p.layer);
  if (!pl || pl === L) return AM.id();
  const w = anParentWorld(tl, pl, p, f, guard);
  return w ? AM.mul(w, AM.inv(p.base || AM.id())) : AM.id();
}

function anLayerAncestors(tl, L) {
  const out = [];
  let x = L, g = 0;
  while (x && x.parent && g++ < 20) { x = tl.layers.find((l) => l.id === x.parent.layer); if (x) out.push(x); }
  return out;
}

// Vincula la capa L a target {layer, el?, bone?} en el fotograma f sin que nada salte de sitio.
// target = null desvincula y «hornea» la posición actual en todos sus fotogramas clave.
function anLinkLayer(tl, L, target, f) {
  if (L.parent) {
    for (const k of L.keys) {
      const pm = anLayerMatrix(tl, L, k.f);
      for (const e of k.elements || []) anSetElFromMatrix(e, AM.mul(pm, anElMatrix(e)));
    }
    L.parent = null;
  }
  if (!target) return;
  const pl = tl.layers.find((l) => l.id === target.layer);
  if (!pl || pl === L) throw new Error('Elige otra capa como padre');
  if (anLayerAncestors(tl, pl).includes(L)) throw new Error('Esa capa ya depende de esta: se formaría un círculo');
  const ref = { layer: pl.id, el: target.el || null, bone: target.bone || null };
  const w = anParentWorld(tl, pl, ref, f, 0);
  // Como en After Effects: se guarda cómo estaba el padre al vincular; desde ahí, la capa sigue sus
  // movimientos, giros y escalas (en el fotograma f no cambia nada).
  ref.base = w || AM.id();
  L.parent = ref;
}

// ---------- Interpolación de propiedades de luz ----------

function anLerpLight(a, b, t) {
  if (!a && !b) return undefined;
  const A = { ...AN_LIGHT_DEF, ...(a || b) }, B = { ...AN_LIGHT_DEF, ...(b || a) };
  return {
    ...A,
    intensity: anLerp(A.intensity, B.intensity, t), radius: anLerp(A.radius, B.radius, t),
    angle: anLerp(A.angle, B.angle, t), cone: anLerp(A.cone, B.cone, t), color: anLerpColor(A.color, B.color, t),
  };
}

// ---------- Entorno de luz de una línea de tiempo en un fotograma ----------

function anLightEnv(tl, f, m) {
  const lights = [];
  let real = false;
  for (const L of tl.layers) {
    if (L.type !== 'light' || !L.visible) continue;
    const st = anLayerState(L, f, tl);
    if (!st) continue;
    const lm = AM.mul(m, anLayerMatrix(tl, L, f));
    for (const e of st.elements) {
      if (e.kind !== 'light') continue;
      const li = { ...AN_LIGHT_DEF, ...(e.li || {}) };
      const em = AM.mul(lm, anElMatrix(e));
      const p = AM.apply(em, e.px || 0, e.py || 0);
      lights.push({ ...li, sx: p.x, sy: p.y, sr: Math.max(4, li.radius * AM.scaleOf(em)), dir: li.angle * AN_DEG + Math.atan2(em[1], em[0]) });
      real = true;
    }
  }
  // Objetos que emiten luz (resplandor con emisión)
  for (const L of tl.layers) {
    const g = L.fx?.glow;
    if (L.type !== 'normal' || !L.visible || !g?.on || !(g.emit > 0)) continue;
    const st = anLayerState(L, f, tl);
    if (!st) continue;
    const lm = AM.mul(m, anLayerMatrix(tl, L, f));
    let b = null;
    for (const e of st.elements) b = anBoundsThrough(anContentBounds(e, st.local), AM.mul(lm, anElMatrix(e)), b);
    if (!b) continue;
    lights.push({ type: 'point', color: g.color, intensity: g.emit, sx: (b.x1 + b.x2) / 2, sy: (b.y1 + b.y2) / 2, sr: (g.emitRadius || 400) * AM.scaleOf(lm), emissive: true, layerId: L.id });
  }
  return { on: real, lights, map: null };
}

const anRgbStr = (hex, k, a = 1) => {
  const c = hexToRgb(hex || '#ffffff');
  return `rgba(${clamp(Math.round(c.r * k), 0, 255)},${clamp(Math.round(c.g * k), 0, 255)},${clamp(Math.round(c.b * k), 0, 255)},${a})`;
};

// Mapa de luz (lo que multiplica a cada capa iluminada)
function anLightMap(env, W, H, depth) {
  if (env.map && env.map.width === W && env.map.height === H) return env.map;
  const c = anPoolCanvas(anFxSlot(depth, 9), W, H), x = c.getContext('2d');
  let ar = 0, ag = 0, ab = 0, amb = false;
  for (const l of env.lights) {
    if (l.type !== 'ambient') continue;
    const k = hexToRgb(l.color);
    ar += k.r * l.intensity; ag += k.g * l.intensity; ab += k.b * l.intensity; amb = true;
  }
  if (!amb) ar = ag = ab = 255 * 0.22;
  x.fillStyle = `rgb(${clamp(Math.round(ar), 0, 255)},${clamp(Math.round(ag), 0, 255)},${clamp(Math.round(ab), 0, 255)})`;
  x.fillRect(0, 0, W, H);
  x.globalCompositeOperation = 'lighter';
  for (const l of env.lights) {
    if (l.type === 'ambient') continue;
    if (l.type === 'directional') { x.fillStyle = anRgbStr(l.color, l.intensity * 0.75); x.fillRect(0, 0, W, H); continue; }
    const g = x.createRadialGradient(l.sx, l.sy, 0, l.sx, l.sy, l.sr);
    g.addColorStop(0, anRgbStr(l.color, l.intensity));
    g.addColorStop(0.3, anRgbStr(l.color, l.intensity * 0.62));
    g.addColorStop(0.65, anRgbStr(l.color, l.intensity * 0.22));
    g.addColorStop(1, anRgbStr(l.color, 0, 0));
    x.fillStyle = g;
    if (l.type === 'spot') {
      const half = clamp(l.cone || 40, 2, 170) * AN_DEG / 2;
      x.save();
      x.beginPath(); x.moveTo(l.sx, l.sy); x.arc(l.sx, l.sy, l.sr, l.dir - half, l.dir + half); x.closePath();
      x.clip();
      x.fillRect(0, 0, W, H);
      x.restore();
    } else x.fillRect(0, 0, W, H);
  }
  x.globalCompositeOperation = 'source-over';
  env.map = c;
  return c;
}

// Ilumina el contenido de A (devuelve otro lienzo con el resultado)
function anApplyLight(A, env, depth) {
  const W = A.width, H = A.height;
  const Lm = anLightMap(env, W, H, depth);
  const C = anPoolCanvas(anFxSlot(depth, 1), W, H), cx = C.getContext('2d');
  cx.drawImage(A, 0, 0);
  cx.globalCompositeOperation = 'multiply';
  cx.drawImage(Lm, 0, 0);
  cx.globalCompositeOperation = 'destination-in';
  cx.drawImage(A, 0, 0);
  cx.globalCompositeOperation = 'source-over';
  return C;
}

// Silueta de un lienzo en un color
function anSilhouette(A, color, slot) {
  const S = anPoolCanvas(slot, A.width, A.height), x = S.getContext('2d');
  x.drawImage(A, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = color;
  x.fillRect(0, 0, S.width, S.height);
  x.globalCompositeOperation = 'source-over';
  return S;
}

// Sombras de una capa según las luces: hasta 3 luces, cada una con su sombra (más fuerte cuanto más intensa)
function anDrawShadows(ctx, A, b, env, sh, depth, scale) {
  if (!b) return;
  const o = { ...AN_SHADOW_DEF, ...sh };
  const ax = (b.x1 + b.x2) / 2, ay = b.y2, h = Math.max(1, b.y2 - b.y1);
  let casters = env.lights.filter((l) => l.type !== 'ambient' && !l.emissive);
  if (!casters.length) casters = [{ type: 'directional', dir: Math.atan2(1, 1), intensity: 1 }];
  const weight = (l) => (l.type === 'directional' ? l.intensity : l.intensity * clamp(1.4 - Math.hypot(l.sx - ax, l.sy - (b.y1 + b.y2) / 2) / (l.sr || 1), 0.05, 1.4));
  casters = casters.map((l) => ({ l, w: weight(l) })).sort((p, q) => q.w - p.w).slice(0, 3);
  const total = casters.reduce((s, c) => s + c.w, 0) || 1;
  const S = anSilhouette(A, o.color, anFxSlot(depth, 2));
  ctx.save();
  for (const { l, w } of casters) {
    let dx, dy;
    if (l.type === 'directional') { dx = Math.cos(l.dir); dy = Math.sin(l.dir); }
    else { dx = ax - l.sx; dy = (b.y1 + b.y2) / 2 - l.sy; const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n; }
    const alpha = clamp(o.opacity * (w / total) * Math.min(1, w + 0.3), 0, 1);
    if (alpha < 0.01) continue;
    let M;
    if (o.mode === 'ground') {
      // Proyectada en el suelo: cada punto se desplaza en contra de la luz según su altura sobre los pies
      // (luz alta → sombra corta; luz baja o lejana → sombra larga) y se aplana sobre el suelo.
      let s;
      if (l.type === 'directional') s = Math.cos(l.dir) / Math.max(0.18, Math.sin(l.dir));
      else s = (ax - l.sx) / Math.max(h * 0.6, ay - l.sy);
      s = clamp(s * o.length, -3.5, 3.5);
      const q = 0.2 * o.length;
      M = [1, 0, -s, q, s * ay, ay * (1 - q)];
    } else {
      const len = 0.06 * h * o.length + 6 * scale;
      M = [1, 0, 0, 1, dx * len, dy * len];
    }
    ctx.setTransform(M[0], M[1], M[2], M[3], M[4], M[5]);
    ctx.globalAlpha = alpha;
    ctx.filter = o.blur > 0 ? `blur(${(o.blur * scale).toFixed(1)}px)` : 'none';
    ctx.drawImage(S, 0, 0);
  }
  ctx.restore();
}

function anDrawGlow(ctx, A, g, depth, scale) {
  const o = { ...AN_GLOW_DEF, ...g };
  const S = anSilhouette(A, o.color, anFxSlot(depth, 3));
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'lighter';
  let st = Math.max(0, o.strength);
  ctx.filter = `blur(${Math.max(0.5, o.size * scale).toFixed(1)}px)`;
  while (st > 0.001) {
    ctx.globalAlpha = Math.min(1, st);
    ctx.drawImage(S, 0, 0);
    st -= 1;
  }
  // Núcleo brillante más pequeño
  ctx.filter = `blur(${Math.max(0.5, o.size * scale * 0.3).toFixed(1)}px)`;
  ctx.globalAlpha = clamp(o.strength * 0.5, 0, 1);
  ctx.drawImage(S, 0, 0);
  ctx.restore();
}

// ---------- Dibujo de la línea de tiempo con capas avanzadas ----------

function anFxDrawTimeline(ctx, tl, f, o, m, alpha, depth) {
  const env = anLightEnv(tl, f, m);
  const layers = tl.layers;
  const done = new Set();
  for (let i = layers.length - 1; i >= 0; i--) {
    const L = layers[i];
    if (!L.visible || done.has(L)) continue;
    if (L.type === 'mask') {
      // En el editor, la forma de la máscara se ve tenue cuando es la capa activa
      if (o.editor && !Anim.playing && depth === 0 && Anim.layerId === L.id) anDrawLayerPlain(ctx, tl, L, f, o, m, alpha * 0.3, depth);
      continue;
    }
    if (L.mask) {
      const M = layers.find((x) => x.id === L.mask && x.type === 'mask');
      if (M && M.visible) {
        const group = layers.filter((x) => x.mask === M.id && x.visible && x.type !== 'mask');
        group.forEach((x) => done.add(x));
        anDrawMaskedGroup(ctx, tl, M, group.reverse(), f, o, m, alpha, depth, env);
        continue;
      }
    }
    anDrawLayer(ctx, tl, L, f, o, m, alpha, depth, env);
  }
}

function anDrawLayerPlain(ctx, tl, L, f, o, m, alpha, depth) {
  const st = anLayerState(L, f, tl);
  if (!st) return;
  const lm = AM.mul(m, anLayerMatrix(tl, L, f));
  const outline = o.editor && L.outline ? L.color : null;
  for (const e of st.elements) anDrawElement(ctx, e, st.local, o, lm, alpha, depth, outline);
}

function anDrawMaskedGroup(ctx, tl, M, group, f, o, m, alpha, depth, env) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const G = anPoolCanvas(anFxSlot(depth, 5), W, H), gx = G.getContext('2d');
  for (const L of group) anDrawLayer(gx, tl, L, f, o, m, 1, depth, env);
  const K = anPoolCanvas(anFxSlot(depth, 6), W, H), kx = K.getContext('2d');
  anDrawLayerPlain(kx, tl, M, f, {}, m, 1, depth);
  kx.setTransform(1, 0, 0, 1, 0, 0);
  let mask = K;
  const feather = (M.maskFeather || 0) * AM.scaleOf(m);
  if (feather > 0.3) {
    const F = anPoolCanvas(anFxSlot(depth, 7), W, H), fx = F.getContext('2d');
    fx.filter = `blur(${feather.toFixed(1)}px)`;
    fx.drawImage(K, 0, 0);
    fx.filter = 'none';
    mask = F;
  }
  gx.setTransform(1, 0, 0, 1, 0, 0);
  gx.globalAlpha = 1;
  gx.globalCompositeOperation = M.maskInvert ? 'destination-out' : 'destination-in';
  gx.drawImage(mask, 0, 0);
  gx.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = alpha;
  ctx.drawImage(G, 0, 0);
  ctx.restore();
  if (o.editor && !Anim.playing && depth === 0 && Anim.layerId === M.id) anDrawLayerPlain(ctx, tl, M, f, o, m, alpha * 0.3, depth);
}

function anLayerNeedsFx(L, env) {
  const fx = L.fx || {};
  return (env.on && !fx.unlit) || fx.shadow?.on || fx.glow?.on || (fx.blend && fx.blend !== 'normal') || (fx.opacity != null && fx.opacity < 1);
}

function anDrawLayer(ctx, tl, L, f, o, m, alpha, depth, env) {
  if (L.type === 'light') { if (o.editor && !Anim.playing && depth === 0) anDrawLightGizmos(ctx, tl, L, f, m); return; }
  if (L.type === 'particles') {
    if (typeof anDrawParticleLayer === 'function') anDrawParticleLayer(ctx, tl, L, f, o, m, alpha, depth, env);
    return;
  }
  if (L.type !== 'normal') return;
  const st = anLayerState(L, f, tl);
  if (!st) return;
  const lm = AM.mul(m, anLayerMatrix(tl, L, f));
  const outline = o.editor && L.outline ? L.color : null;
  const els = typeof anDynElements === 'function' ? anDynElements(tl, L, st.elements, f) : st.elements;
  if (outline || !anLayerNeedsFx(L, env)) {
    for (const e of els) anDrawElement(ctx, e, st.local, o, lm, alpha, depth, outline);
    return;
  }
  let b = null;
  if (L.fx?.shadow?.on) for (const e of els) b = anBoundsThrough(anContentBounds(e, st.local), AM.mul(lm, anElMatrix(e)), b);
  anDrawLayerFx(ctx, tl, L, f, o, m, alpha, depth, env, (c) => { for (const e of els) anDrawElement(c, e, st.local, o, lm, 1, depth, null); }, b);
}

// Dibuja una capa con efectos: draw(c) pinta su contenido en un lienzo auxiliar; b = límites (para la sombra)
function anDrawLayerFx(ctx, tl, L, f, o, m, alpha, depth, env, draw, b = null) {
  const fx = L.fx || {};
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const A = anPoolCanvas(anFxSlot(depth, 0), W, H), ax = A.getContext('2d');
  ax.imageSmoothingQuality = 'high';
  draw(ax);
  ax.setTransform(1, 0, 0, 1, 0, 0);
  ax.globalAlpha = 1;
  ax.globalCompositeOperation = 'source-over';
  const scale = AM.scaleOf(m);
  if (fx.shadow?.on && b) { ctx.save(); ctx.globalAlpha = alpha; anDrawShadows(ctx, A, b, env, fx.shadow, depth, scale); ctx.restore(); }
  const out = env.on && !fx.unlit ? anApplyLight(A, env, depth) : A;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = alpha * (fx.opacity ?? 1);
  ctx.globalCompositeOperation = fx.blend && fx.blend !== 'normal' ? fx.blend : 'source-over';
  ctx.drawImage(out, 0, 0);
  ctx.restore();
  if (fx.glow?.on) { ctx.save(); ctx.globalAlpha = alpha; anDrawGlow(ctx, A, fx.glow, depth, scale); ctx.restore(); }
}

// ---------- Gizmos de luz (solo en el editor) ----------

function anDrawLightGizmos(ctx, tl, L, f, m) {
  const st = anLayerState(L, f, tl);
  if (!st) return;
  const lm = AM.mul(m, anLayerMatrix(tl, L, f));
  const dpr = window.devicePixelRatio || 1;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (const e of st.elements) {
    if (e.kind !== 'light') continue;
    const li = { ...AN_LIGHT_DEF, ...(e.li || {}) };
    const em = AM.mul(lm, anElMatrix(e));
    const p = AM.apply(em, e.px || 0, e.py || 0);
    const r = li.radius * AM.scaleOf(em);
    const dir = li.angle * AN_DEG + Math.atan2(em[1], em[0]);
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 1.2 * dpr;
    ctx.strokeStyle = li.color;
    ctx.setLineDash([5 * dpr, 4 * dpr]);
    if (li.type === 'point') { ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.stroke(); }
    if (li.type === 'spot') {
      const half = clamp(li.cone, 2, 170) * AN_DEG / 2;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.arc(p.x, p.y, r, dir - half, dir + half); ctx.closePath(); ctx.stroke();
    }
    ctx.setLineDash([]);
    if (li.type === 'directional') {
      const len = 60 * dpr;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + Math.cos(dir) * len, p.y + Math.sin(dir) * len); ctx.stroke();
      ctx.beginPath(); ctx.arc(p.x + Math.cos(dir) * len, p.y + Math.sin(dir) * len, 4 * dpr, 0, 7); ctx.fillStyle = li.color; ctx.fill();
    }
    // icono
    ctx.fillStyle = 'rgba(20,20,24,.75)';
    ctx.beginPath(); ctx.arc(p.x, p.y, 13 * dpr, 0, 7); ctx.fill();
    ctx.fillStyle = li.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, 7 * dpr, 0, 7); ctx.fill();
    ctx.font = `${10 * dpr}px Segoe UI, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1b1b1b';
    ctx.fillText({ point: '•', spot: '▲', directional: '☀', ambient: 'A' }[li.type] || '•', p.x, p.y + 0.5);
  }
  ctx.restore();
}

// ---------- Elementos nuevos: luz y emisor ----------

function anNewLight(type, x, y) {
  const li = { ...AN_LIGHT_DEF, type };
  if (type === 'ambient') Object.assign(li, { color: '#9fb2d9', intensity: 0.45 });
  if (type === 'directional') Object.assign(li, { color: '#fff1d6', intensity: 0.7, angle: 60 });
  if (type === 'spot') Object.assign(li, { color: '#fff4dc', intensity: 1.6, radius: 900, cone: 45 });
  return anNewElement('light', null, { x, y, li });
}

// Caja de selección de los elementos que no son imagen (en su espacio local)
function anSpecialBounds(e) {
  if (e.kind === 'light') return { x1: -26, y1: -26, x2: 26, y2: 26 };
  if (e.kind === 'emitter') { const w = (e.area?.w ?? 60) / 2, h = (e.area?.h ?? 60) / 2; return { x1: -w, y1: -h, x2: w, y2: h }; }
  return null;
}
