'use strict';
// Animador estilo Flash: proyecto (escenas, capas, fotogramas clave, símbolos y personajes con huesos),
// interpolación clásica, guías de movimiento, cámara, cinemática inversa y deformación con malla.

let anSeq = 1;
const anId = (p) => p + Date.now().toString(36) + '_' + (anSeq++).toString(36);
const anDeep = (o) => JSON.parse(JSON.stringify(o));

const AN_LAYER_COLORS = ['#ff4d4d', '#4dd0ff', '#7dff6b', '#ffcf3d', '#c77dff', '#ff8a3d', '#3dffc5', '#ff6bd5'];

const Anim = {
  inited: false,
  project: null,
  file: { path: null, name: 'Sin título' },
  dirty: false,
  rt: new Map(),       // assetId -> {canvas, data, alpha, buffer, peaks, url}
  ctx: [],             // pila de edición: [{type:'symbol'|'rig', id, frame, layerId}]
  sceneId: null,
  frame: 0,
  layerId: null,
  sel: [],             // ids de elementos seleccionados en el fotograma actual
  hist: [], hIndex: -1,
  playing: false,
  onion: { on: false, before: 2, after: 2 },
  camView: false,
  loop: true,
  clipboard: null,
  paint: null,         // {kind:'el'|'part', id, canvas, ox, oy} mientras se pinta
  testPose: {},        // pose de prueba en el editor de personajes
  rigSel: { part: null, bone: null },
};

// ---------- Creación ----------

function anNewKey(f, extra = {}) {
  return { f, tween: false, ease: 'linear', bez: [0.25, 0.1, 0.25, 1], rotate: 'auto', spin: 0, orient: false, elements: [], ...extra };
}

function anNewLayer(name, type = 'normal', end = 1) {
  const n = (anNewLayer.n = (anNewLayer.n || 0) + 1);
  return {
    id: anId('l'), name, type, visible: true, locked: false, outline: false,
    color: AN_LAYER_COLORS[n % AN_LAYER_COLORS.length], guide: null, end: Math.max(1, end), keys: [anNewKey(0)],
  };
}

function anNewScene(name) {
  return { id: anId('s'), name, timeline: { layers: [anNewLayer('Capa 1')] } };
}

function anNewProject(w = 1920, h = 1080, fps = 30) {
  Anim.project = {
    app: 'Lienzo', type: 'anim', version: 1, width: w, height: h, fps, bg: '#ffffff',
    scenes: [anNewScene('Escena 1')], symbols: [], rigs: [], assets: [], poses: [], actions: [],
  };
  Anim.sceneId = Anim.project.scenes[0].id;
  Anim.ctx = [];
  Anim.frame = 0;
  Anim.layerId = Anim.project.scenes[0].timeline.layers[0].id;
  Anim.sel = [];
  Anim.file = { path: null, name: 'Sin título' };
  anHistReset();
  setAnimDirty(false);
}

function anNewElement(kind, ref, extra = {}) {
  return { id: anId('e'), kind, ref, x: 0, y: 0, rot: 0, sx: 1, sy: 1, px: 0, py: 0, alpha: 1, tint: null, ...extra };
}

// ---------- Búsquedas ----------

const anP = () => Anim.project;
const anScene = () => anP().scenes.find((s) => s.id === Anim.sceneId) || anP().scenes[0];
const anTop = () => Anim.ctx[Anim.ctx.length - 1] || null;
const anFindSymbol = (id) => anP().symbols.find((s) => s.id === id) || null;
const anFindRig = (id) => anP().rigs.find((r) => r.id === id) || null;
const anFindAsset = (id) => anP().assets.find((a) => a.id === id) || null;
const anInRig = () => anTop()?.type === 'rig';
const anCurRig = () => (anInRig() ? anFindRig(anTop().id) : null);

function anTimeline() {
  const t = anTop();
  if (t && t.type === 'symbol') { const s = anFindSymbol(t.id); if (s) return s.timeline; }
  return anScene().timeline;
}

function anLayer(tl = anTimeline()) {
  return tl.layers.find((l) => l.id === Anim.layerId) || tl.layers[0] || null;
}

function anFindLayer(id, tl = anTimeline()) { return tl.layers.find((l) => l.id === id) || null; }

function anTlLength(tl) {
  let n = 1;
  for (const l of tl.layers) n = Math.max(n, l.end);
  return n;
}

function anKeyIndexAt(layer, f) {
  if (f < 0 || f >= layer.end) return -1;
  let i = -1;
  for (let k = 0; k < layer.keys.length; k++) { if (layer.keys[k].f <= f) i = k; else break; }
  return i;
}
const anKeyAt = (layer, f) => layer.keys.find((k) => k.f === f) || null;
const anSortKeys = (layer) => layer.keys.sort((a, b) => a.f - b.f);

function anSpanOf(layer, f) {
  const i = anKeyIndexAt(layer, f);
  if (i < 0) return null;
  const k = layer.keys[i], n = layer.keys[i + 1];
  return { key: k, index: i, start: k.f, end: n ? n.f : layer.end, next: n || null };
}

// ---------- Evaluación (interpolación) ----------

function anRotDelta(a, b, k) {
  const raw = b - a;
  if (k.rotate === 'cw') return ((raw % 360) + 360) % 360 + 360 * (k.spin || 0);
  if (k.rotate === 'ccw') return -(((-raw % 360) + 360) % 360) - 360 * (k.spin || 0);
  if (k.rotate === 'none') return raw;
  return anNormDeg(raw);
}

function anLerpColor(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(anLerp(A.r, B.r, t), anLerp(A.g, B.g, t), anLerp(A.b, B.b, t));
}

function anLerpEl(a, b, t, k) {
  const r = { ...a };
  for (const p of ['x', 'y', 'sx', 'sy', 'px', 'py', 'alpha', 'ady']) r[p] = anLerp(a[p] ?? (p[0] === 's' ? 1 : p === 'alpha' ? 1 : 0), b[p] ?? (p[0] === 's' ? 1 : p === 'alpha' ? 1 : 0), t);
  r.rot = (a.rot || 0) + anRotDelta(a.rot || 0, b.rot || 0, k) * t;
  if (a.tint || b.tint) {
    const ta = a.tint || { c: b.tint.c, a: 0 }, tb = b.tint || { c: a.tint.c, a: 0 };
    r.tint = { c: anLerpColor(ta.c, tb.c, t), a: anLerp(ta.a, tb.a, t) };
  }
  if (a.li || b.li) r.li = anLerpLight(a.li, b.li, t);
  if (a.pose || b.pose) {
    const pa = a.pose || {}, pb = b.pose || {};
    r.pose = {};
    for (const id of new Set([...Object.keys(pa), ...Object.keys(pb)])) r.pose[id] = anLerp(pa[id] || 0, pb[id] || 0, t);
  }
  return r;
}

function anLerpCam(a, b, t) {
  if (!a || !b) return a || b;
  return { x: anLerp(a.x, b.x, t), y: anLerp(a.y, b.y, t), zoom: anLerp(a.zoom, b.zoom, t), rot: anLerp(a.rot, b.rot, t) };
}

// Estado de una capa en el fotograma f: elementos ya interpolados.
function anLayerState(layer, f, tl) {
  const i = anKeyIndexAt(layer, f);
  if (i < 0) return null;
  const k = layer.keys[i], n = layer.keys[i + 1];
  const st = { key: k, ki: i, local: f - k.f, elements: k.elements, cam: k.cam, tweening: false, layer };
  if (!(k.tween && n)) return st;
  const e = anEase(k.ease, (f - k.f) / (n.f - k.f), k.bez);
  st.tweening = true;
  if (layer.type === 'camera') { st.cam = anLerpCam(k.cam, n.cam, e); return st; }
  let path = null;
  if (layer.guide && tl) {
    const g = tl.layers.find((l) => l.id === layer.guide);
    const gs = g && anLayerState(g, k.f, null);
    if (gs && gs.key.path && gs.key.path.length > 1) path = gs.key.path;
  }
  st.elements = k.elements.map((a) => {
    const b = n.elements.find((x) => x.id === a.id);
    if (!b) return a;
    const r = anLerpEl(a, b, e, k);
    if (path) {
      const S = anPathSampler(path);
      const pt = S.at(e);
      r.x = pt.x; r.y = pt.y;
      if (k.orient) r.rot += (pt.ang - S.at(0).ang) / AN_DEG;
    }
    return r;
  });
  return st;
}

function anSymFrame(e, local, sym) {
  const len = anTlLength(sym.timeline);
  const f0 = e.first || 0;
  if (e.loop === 'single') return clamp(f0, 0, len - 1);
  if (e.loop === 'once') return clamp(f0 + local, 0, len - 1);
  return ((f0 + local) % len + len) % len;
}

// ---------- Personajes (huesos) ----------

function anRigRest(rig) {
  const map = new Map();
  for (const b of rig.bones) {
    const ang = Math.atan2(b.ty - b.hy, b.tx - b.hx);
    const w = AM.mul(AM.tr(b.hx, b.hy), AM.rot(ang));
    map.set(b.id, { b, w, inv: AM.inv(w), len: Math.hypot(b.tx - b.hx, b.ty - b.hy) });
  }
  return map;
}

// Matrices de cada hueso en la pose (ángulos en grados, relativos al reposo).
function anRigPose(rig, pose = {}) {
  const rest = anRigRest(rig);
  const posed = new Map();
  const get = (id, guard = 0) => {
    if (posed.has(id)) return posed.get(id);
    const R = rest.get(id);
    const r = (pose[id] || 0) * AN_DEG;
    let w;
    const par = R.b.parent && rest.get(R.b.parent);
    if (par && guard < 64) {
      const local = AM.mul(par.inv, R.w);
      w = AM.mul(get(R.b.parent, guard + 1), AM.mul(local, AM.rot(r)));
    } else {
      w = AM.mul(R.w, AM.rot(r));
    }
    posed.set(id, w);
    return w;
  };
  for (const b of rig.bones) get(b.id);
  const skin = new Map();
  for (const b of rig.bones) skin.set(b.id, AM.mul(posed.get(b.id), rest.get(b.id).inv));
  return { rest, posed, skin };
}

function anBoneEnds(R, P, id) {
  const r = R.get(id), w = P.posed.get(id);
  return { h: AM.apply(w, 0, 0), t: AM.apply(w, r.len, 0) };
}

const anBoneChildren = (rig, id) => rig.bones.filter((b) => b.parent === id);

// Cadena de cinemática inversa: el hueso y sus padres hasta un punto de ramificación o un hueso anclado.
function anIkChain(rig, boneId, maxLen = 4) {
  const chain = [boneId];
  let b = rig.bones.find((x) => x.id === boneId);
  while (b && b.parent && chain.length < maxLen) {
    const p = rig.bones.find((x) => x.id === b.parent);
    if (!p || p.pin || anBoneChildren(rig, p.id).length > 1) break;
    chain.push(p.id);
    b = p;
  }
  return chain;
}

function anClampBone(b, v) {
  if (b.min != null && v < b.min) v = b.min;
  if (b.max != null && v > b.max) v = b.max;
  return v;
}

// CCD: gira los huesos de la cadena para que la punta del primero llegue al objetivo (espacio del personaje).
function anSolveIK(rig, pose, boneId, target, chain = anIkChain(rig, boneId)) {
  const bones = new Map(rig.bones.map((b) => [b.id, b]));
  for (let it = 0; it < 24; it++) {
    for (const id of chain) {
      const P = anRigPose(rig, pose);
      const end = anBoneEnds(P.rest, P, boneId).t;
      const head = AM.apply(P.posed.get(id), 0, 0);
      const a1 = Math.atan2(end.y - head.y, end.x - head.x), a2 = Math.atan2(target.y - head.y, target.x - head.x);
      const d = anNormRad(a2 - a1) / AN_DEG;
      pose[id] = anClampBone(bones.get(id), anNormDeg((pose[id] || 0) + d));
    }
    const P = anRigPose(rig, pose);
    const end = anBoneEnds(P.rest, P, boneId).t;
    if (Math.hypot(end.x - target.x, end.y - target.y) < 0.3) break;
  }
  return pose;
}

// Posiciones deformadas de la malla de una pieza (espacio del personaje).
function anMeshPositions(part, P) {
  const out = new Array(part.mesh.verts.length);
  for (let i = 0; i < part.mesh.verts.length; i++) {
    const v = part.mesh.verts[i];
    const rp = AM.apply(part.m, v[0], v[1]);
    const ws = part.mesh.w[i];
    if (!ws || !ws.length) { out[i] = rp; continue; }
    let x = 0, y = 0, tw = 0;
    for (const [bid, w] of ws) {
      const S = P.skin.get(bid);
      const q = S ? AM.apply(S, rp.x, rp.y) : rp;
      x += q.x * w; y += q.y * w; tw += w;
    }
    out[i] = tw > 0 ? { x: x / tw, y: y / tw } : rp;
  }
  return out;
}

// Malla en cuadrícula sobre los píxeles visibles de la pieza.
function anBuildMesh(part, cells = 14) {
  const r = Anim.rt.get(part.asset);
  if (!r?.canvas) return null;
  const c = r.canvas, w = c.width, h = c.height;
  const step = Math.max(4, Math.ceil(Math.max(w, h) / cells));
  const cols = Math.ceil(w / step), rows = Math.ceil(h / step);
  const alpha = anAssetAlpha(part.asset);
  const cellUsed = (cx, cy) => {
    const x0 = cx * step, y0 = cy * step;
    for (let y = y0; y < Math.min(h, y0 + step); y += 2) {
      for (let x = x0; x < Math.min(w, x0 + step); x += 2) if (alpha.data[(y * w + x) * 4 + 3] > 8) return true;
    }
    return false;
  };
  const verts = [], index = new Map(), tris = [];
  const vtx = (gx, gy) => {
    const key = gy * (cols + 1) + gx;
    if (!index.has(key)) { index.set(key, verts.length); verts.push([Math.min(w, gx * step), Math.min(h, gy * step)]); }
    return index.get(key);
  };
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      if (!cellUsed(cx, cy)) continue;
      const a = vtx(cx, cy), b = vtx(cx + 1, cy), cc = vtx(cx + 1, cy + 1), d = vtx(cx, cy + 1);
      tris.push([a, b, cc], [a, cc, d]);
    }
  }
  return { verts, tris, w: [] };
}

// Pesos automáticos: cada vértice depende de los huesos más cercanos (hasta 3).
function anAutoWeights(rig, part) {
  if (!part.mesh) return;
  const R = anRigRest(rig);
  part.mesh.w = part.mesh.verts.map((v) => {
    const p = AM.apply(part.m, v[0], v[1]);
    const ds = rig.bones.map((b) => [b.id, anDistToSeg(p.x, p.y, b.hx, b.hy, b.tx, b.ty)]).sort((a, b) => a[1] - b[1]).slice(0, 3);
    if (!ds.length) return [];
    const near = ds[0][1];
    const ws = ds.filter(([, d]) => d <= near * 1.8 + 12).map(([id, d]) => [id, 1 / Math.pow(d + 6, 4)]);
    const sum = ws.reduce((s, [, w]) => s + w, 0) || 1;
    return ws.map(([id, w]) => [id, Math.round((w / sum) * 1000) / 1000]);
  });
  void R;
}

// Vincula cada pieza al hueso más cercano a su centro.
function anAutoBind(rig) {
  if (!rig.bones.length) return 0;
  let n = 0;
  for (const part of rig.parts) {
    const b = anPartLocalBounds(part);
    const c = AM.apply(part.m, (b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2);
    let best = null, bd = Infinity;
    for (const bone of rig.bones) {
      const d = anDistToSeg(c.x, c.y, bone.hx, bone.hy, bone.tx, bone.ty);
      if (d < bd) { bd = d; best = bone; }
    }
    if (best) { part.bone = best.id; n++; }
    if (part.mesh) anAutoWeights(rig, part);
  }
  return n;
}

function anPartLocalBounds(part) {
  if (part.sym) {
    const s = anFindSymbol(part.sym);
    const b = s && anTimelineBounds(s.timeline, 0, 0);
    return b || { x1: -10, y1: -10, x2: 10, y2: 10 };
  }
  const a = anFindAsset(part.asset);
  return { x1: 0, y1: 0, x2: a?.w || 1, y2: a?.h || 1 };
}

function anPartMatrix(part, P) {
  const S = part.bone && P.skin.get(part.bone);
  return S ? AM.mul(S, part.m) : part.m;
}

// ---------- Recursos (imágenes y sonidos) ----------

function anAddCanvasAsset(canvas, name, opts = {}) {
  const a = { id: anId('a'), type: 'image', name, w: canvas.width, h: canvas.height, ox: opts.ox || 0, oy: opts.oy || 0, internal: !!opts.internal };
  anP().assets.push(a);
  Anim.rt.set(a.id, { canvas, data: opts.data || null });
  return a;
}

function anLoadImg(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!url.startsWith('data:') && !url.startsWith('blob:')) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo cargar la imagen'));
    img.src = url;
  });
}

async function anCanvasFromURL(url) {
  const img = await anLoadImg(url);
  const c = createCanvas(img.naturalWidth || img.width, img.naturalHeight || img.height);
  c.getContext('2d').drawImage(img, 0, 0);
  return c;
}

function anAssetAlpha(id) {
  const r = Anim.rt.get(id);
  if (!r?.canvas) return null;
  if (!r.alpha) r.alpha = r.canvas.getContext('2d').getImageData(0, 0, r.canvas.width, r.canvas.height);
  return r.alpha;
}

function anAlphaAt(id, x, y) {
  const a = anAssetAlpha(id);
  if (!a) return 0;
  x = Math.floor(x); y = Math.floor(y);
  if (x < 0 || y < 0 || x >= a.width || y >= a.height) return 0;
  return a.data[(y * a.width + x) * 4 + 3];
}

// ---------- Dibujo ----------

const anPool = [];
function anPoolCanvas(i, w, h) {
  let c = anPool[i];
  if (!c) c = anPool[i] = createCanvas(w, h);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const x = c.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalAlpha = 1;
  x.globalCompositeOperation = 'source-over';
  x.clearRect(0, 0, w, h);
  return c;
}

// o: {editor:bool} ; m: matriz del espacio de la línea de tiempo a píxeles del lienzo
function anDrawTimeline(ctx, tl, f, o, m, alpha = 1, depth = 0) {
  if (depth > 10) return;
  // Máscaras, capas relacionadas, fusión, luces, sombras, resplandor y partículas: ver anim-fx.js
  anFxDrawTimeline(ctx, tl, f, o, m, alpha, depth);
}

function anDrawElement(ctx, e, local, o, m0, alpha, depth, outline) {
  const m = AM.mul(m0, anElMatrix(e));
  const a = alpha * clamp(e.alpha ?? 1, 0, 1);
  if (a <= 0.002) return;
  if (outline) {
    const b = anContentBounds(e, local, depth);
    if (!b) return;
    const pts = [[b.x1, b.y1], [b.x2, b.y1], [b.x2, b.y2], [b.x1, b.y2]].map(([x, y]) => AM.apply(m, x, y));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = outline; ctx.lineWidth = 1.5;
    ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.stroke();
    return;
  }
  if (e.tint && e.tint.a > 0.004) {
    const off = anPoolCanvas(20 + depth, ctx.canvas.width, ctx.canvas.height);
    const ox = off.getContext('2d');
    anDrawContent(ox, e, local, o, m, 1, depth);
    ox.setTransform(1, 0, 0, 1, 0, 0);
    ox.globalCompositeOperation = 'source-atop';
    ox.globalAlpha = clamp(e.tint.a, 0, 1);
    ox.fillStyle = e.tint.c;
    ox.fillRect(0, 0, off.width, off.height);
    ox.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = a;
    ctx.drawImage(off, 0, 0);
    return;
  }
  anDrawContent(ctx, e, local, o, m, a, depth);
}

function anDrawContent(ctx, e, local, o, m, a, depth) {
  if (e.kind === 'image' || e.kind === 'drawing') {
    const pt = Anim.paint;
    if (pt && pt.kind === 'el' && pt.id === e.id) {
      AM.set(ctx, m); ctx.globalAlpha = a; ctx.drawImage(pt.canvas, pt.ox, pt.oy);
      return;
    }
    const r = Anim.rt.get(e.ref), as = anFindAsset(e.ref);
    if (!r?.canvas || !as) return;
    if (e._cloth) { anDrawWarped(ctx, r.canvas, e._cloth.R.uv, e._cloth.local, e._cloth.R.tris, m, a); return; } // tela (anim-sim.js)
    AM.set(ctx, m);
    ctx.globalAlpha = a;
    ctx.drawImage(r.canvas, as.ox || 0, as.oy || 0);
  } else if (e.kind === 'symbol') {
    const s = anFindSymbol(e.ref);
    if (s) anDrawTimeline(ctx, s.timeline, anSymFrame(e, local, s), o, m, a, depth + 1);
  } else if (e.kind === 'rig') {
    const rg = anFindRig(e.ref);
    if (rg) anDrawRig(ctx, rg, e.pose || {}, m, a, o, depth, e.sw || {}, local);
  }
  // 'light' y 'emitter' los dibuja su capa (anim-fx.js / anim-particles.js)
}

function anDrawRig(ctx, rig, pose, m, a, o, depth = 0, sw = {}, local = 0) {
  const P = anRigPose(rig, pose);
  for (const part of rig.parts) {
    if (part.hidden) continue;
    if (part.sym) {
      const s = anFindSymbol(part.sym);
      if (!s) continue;
      const len = anTlLength(s.timeline);
      const fr = sw[part.id] != null ? clamp(Math.round(sw[part.id]), 0, len - 1) : (part.play ? local % len : 0);
      anDrawTimeline(ctx, s.timeline, fr, o, AM.mul(m, anPartMatrix(part, P)), a, depth + 1);
      continue;
    }
    const pt = Anim.paint;
    const painting = pt && pt.kind === 'part' && pt.id === part.id;
    const r = Anim.rt.get(part.asset);
    const img = painting ? pt.canvas : r?.canvas;
    if (!img) continue;
    if (part.mesh && part.mesh.tris.length && !painting) anDrawMesh(ctx, part, img, P, m, a);
    else {
      AM.set(ctx, AM.mul(m, anPartMatrix(part, P)));
      ctx.globalAlpha = a;
      ctx.drawImage(img, painting ? pt.ox : 0, painting ? pt.oy : 0);
    }
  }
}

function anDrawMesh(ctx, part, img, P, m, a) {
  const pos = anMeshPositions(part, P);
  const uv = part.mesh.verts;
  const s = AM.scaleOf(m);
  const grow = 0.9 / s;
  ctx.globalAlpha = a;
  for (const [i0, i1, i2] of part.mesh.tris) {
    const p0 = pos[i0], p1 = pos[i1], p2 = pos[i2];
    const u0 = uv[i0], u1 = uv[i1], u2 = uv[i2];
    const du1 = u1[0] - u0[0], dv1 = u1[1] - u0[1], du2 = u2[0] - u0[0], dv2 = u2[1] - u0[1];
    const det = du1 * dv2 - du2 * dv1;
    if (Math.abs(det) < 1e-9) continue;
    const dx1 = p1.x - p0.x, dy1 = p1.y - p0.y, dx2 = p2.x - p0.x, dy2 = p2.y - p0.y;
    const A = (dx1 * dv2 - dx2 * dv1) / det, B = (dy1 * dv2 - dy2 * dv1) / det;
    const C = (dx2 * du1 - dx1 * du2) / det, D = (dy2 * du1 - dy1 * du2) / det;
    const E = p0.x - A * u0[0] - C * u0[1], F = p0.y - B * u0[0] - D * u0[1];
    const cx = (p0.x + p1.x + p2.x) / 3, cy = (p0.y + p1.y + p2.y) / 3;
    const g = (p) => { const dx = p.x - cx, dy = p.y - cy, L = Math.hypot(dx, dy) || 1; return [p.x + (dx / L) * grow, p.y + (dy / L) * grow]; };
    ctx.save();
    AM.set(ctx, m);
    ctx.beginPath();
    const q0 = g(p0), q1 = g(p1), q2 = g(p2);
    ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); ctx.lineTo(q2[0], q2[1]); ctx.closePath();
    ctx.clip();
    ctx.transform(A, B, C, D, E, F);
    const ux = Math.max(0, Math.floor(Math.min(u0[0], u1[0], u2[0]) - 2)), uy = Math.max(0, Math.floor(Math.min(u0[1], u1[1], u2[1]) - 2));
    const uw = Math.min(img.width - ux, Math.ceil(Math.max(u0[0], u1[0], u2[0]) + 2) - ux), uh = Math.min(img.height - uy, Math.ceil(Math.max(u0[1], u1[1], u2[1]) + 2) - uy);
    if (uw > 0 && uh > 0) ctx.drawImage(img, ux, uy, uw, uh, ux, uy, uw, uh);
    ctx.restore();
  }
}

// ---------- Límites y selección ----------

function anRectUnion(b, x, y) {
  if (!b) return { x1: x, y1: y, x2: x, y2: y };
  b.x1 = Math.min(b.x1, x); b.y1 = Math.min(b.y1, y); b.x2 = Math.max(b.x2, x); b.y2 = Math.max(b.y2, y);
  return b;
}

function anBoundsThrough(b, m, out) {
  if (!b) return out;
  for (const [x, y] of [[b.x1, b.y1], [b.x2, b.y1], [b.x2, b.y2], [b.x1, b.y2]]) { const p = AM.apply(m, x, y); out = anRectUnion(out, p.x, p.y); }
  return out;
}

function anTimelineBounds(tl, f, depth) {
  let out = null;
  if (depth > 8) return null;
  for (const L of tl.layers) {
    if (L.type !== 'normal' || !L.visible) continue;
    const st = anLayerState(L, f, tl);
    if (!st) continue;
    const lm = anLayerMatrix(tl, L, f);
    for (const e of st.elements) out = anBoundsThrough(anContentBounds(e, st.local, depth + 1), AM.mul(lm, anElMatrix(e)), out);
  }
  return out;
}

// Límites del contenido de un elemento en su espacio local.
function anContentBounds(e, local = 0, depth = 0) {
  if (e.kind === 'light' || e.kind === 'emitter') return anSpecialBounds(e);
  if (e.kind === 'image' || e.kind === 'drawing') {
    const pt = Anim.paint;
    if (pt && pt.kind === 'el' && pt.id === e.id) return { x1: pt.ox, y1: pt.oy, x2: pt.ox + pt.canvas.width, y2: pt.oy + pt.canvas.height };
    const a = anFindAsset(e.ref);
    if (!a) return null;
    return { x1: a.ox || 0, y1: a.oy || 0, x2: (a.ox || 0) + a.w, y2: (a.oy || 0) + a.h };
  }
  if (e.kind === 'symbol') {
    const s = anFindSymbol(e.ref);
    return s ? anTimelineBounds(s.timeline, anSymFrame(e, local, s), depth) : null;
  }
  if (e.kind === 'rig') {
    const rig = anFindRig(e.ref);
    return rig ? anRigBounds(rig, e.pose || {}) : null;
  }
  return null;
}

function anRigBounds(rig, pose) {
  const P = anRigPose(rig, pose);
  let out = null;
  for (const part of rig.parts) {
    if (part.hidden) continue;
    if (part.mesh && part.mesh.tris.length) { for (const p of anMeshPositions(part, P)) out = anRectUnion(out, p.x, p.y); }
    else out = anBoundsThrough(anPartLocalBounds(part), anPartMatrix(part, P), out);
  }
  for (const b of rig.bones) {
    const e = anBoneEnds(P.rest, P, b.id);
    out = anRectUnion(anRectUnion(out, e.h.x, e.h.y), e.t.x, e.t.y);
  }
  return out;
}

// ¿El punto (x,y) del espacio local toca el contenido visible?
function anHitContent(e, local, x, y, depth = 0) {
  if (depth > 8) return false;
  if (e.kind === 'light' || e.kind === 'emitter') { const b = anSpecialBounds(e); return x >= b.x1 && x <= b.x2 && y >= b.y1 && y <= b.y2; }
  if (e.kind === 'image' || e.kind === 'drawing') {
    const a = anFindAsset(e.ref);
    if (!a) return false;
    return anAlphaAt(e.ref, x - (a.ox || 0), y - (a.oy || 0)) > 10;
  }
  if (e.kind === 'symbol') {
    const s = anFindSymbol(e.ref);
    if (!s) return false;
    return anHitTimeline(s.timeline, anSymFrame(e, local, s), x, y, depth + 1);
  }
  if (e.kind === 'rig') {
    const rig = anFindRig(e.ref);
    return !!(rig && anHitRigPart(rig, e.pose || {}, x, y));
  }
  return false;
}

function anHitTimeline(tl, f, x, y, depth) {
  for (const L of tl.layers) {
    if (L.type !== 'normal' || !L.visible) continue;
    const st = anLayerState(L, f, tl);
    if (!st) continue;
    const lm = anLayerMatrix(tl, L, f);
    for (let i = st.elements.length - 1; i >= 0; i--) {
      const e = st.elements[i];
      const p = AM.apply(AM.inv(AM.mul(lm, anElMatrix(e))), x, y);
      if (anHitContent(e, st.local, p.x, p.y, depth)) return true;
    }
  }
  return false;
}

// Devuelve la pieza del personaje bajo el punto (espacio del personaje).
function anHitRigPart(rig, pose, x, y) {
  const P = anRigPose(rig, pose);
  for (let i = rig.parts.length - 1; i >= 0; i--) {
    const part = rig.parts[i];
    if (part.hidden) continue;
    if (part.sym) {
      const s = anFindSymbol(part.sym);
      const p = AM.apply(AM.inv(anPartMatrix(part, P)), x, y);
      if (s && anHitTimeline(s.timeline, 0, p.x, p.y, 1)) return part;
      continue;
    }
    if (part.mesh && part.mesh.tris.length) {
      const pos = anMeshPositions(part, P), uv = part.mesh.verts;
      for (const [a, b, c] of part.mesh.tris) {
        const A = pos[a], B = pos[b], C = pos[c];
        const d = (B.y - C.y) * (A.x - C.x) + (C.x - B.x) * (A.y - C.y);
        if (Math.abs(d) < 1e-9) continue;
        const l1 = ((B.y - C.y) * (x - C.x) + (C.x - B.x) * (y - C.y)) / d;
        const l2 = ((C.y - A.y) * (x - C.x) + (A.x - C.x) * (y - C.y)) / d;
        const l3 = 1 - l1 - l2;
        if (l1 < 0 || l2 < 0 || l3 < 0) continue;
        const u = l1 * uv[a][0] + l2 * uv[b][0] + l3 * uv[c][0], v = l1 * uv[a][1] + l2 * uv[b][1] + l3 * uv[c][1];
        if (anAlphaAt(part.asset, u, v) > 10) return part;
      }
      continue;
    }
    const p = AM.apply(AM.inv(anPartMatrix(part, P)), x, y);
    if (anAlphaAt(part.asset, p.x, p.y) > 10) return part;
  }
  return null;
}

// ---------- Historial ----------

function anSnapshot() { return JSON.stringify(Anim.project); }

function anHistReset() {
  Anim.hist = [{ label: 'Inicio', snap: anSnapshot() }];
  Anim.hIndex = 0;
}

let anSimVersion = 0; // cambia con cada edición: invalida las cachés de física y partículas
function anCommit(label) {
  anSimVersion++;
  Anim.hist.splice(Anim.hIndex + 1);
  Anim.hist.push({ label, snap: anSnapshot() });
  if (Anim.hist.length > 120) Anim.hist.shift();
  Anim.hIndex = Anim.hist.length - 1;
  setAnimDirty(true);
}

function anRestore(snap) {
  anSimVersion++;
  Anim.project = JSON.parse(snap);
  if (!anP().scenes.some((s) => s.id === Anim.sceneId)) Anim.sceneId = anP().scenes[0].id;
  Anim.ctx = Anim.ctx.filter((c) => (c.type === 'symbol' ? anFindSymbol(c.id) : anFindRig(c.id)));
  const tl = anTimeline();
  if (!tl.layers.some((l) => l.id === Anim.layerId)) Anim.layerId = tl.layers[0]?.id || null;
  Anim.frame = clamp(Anim.frame, 0, anTlLength(tl) - 1);
  Anim.sel = Anim.sel.filter((id) => anFindSelected(id));
  setAnimDirty(true);
  AnimUI.refreshAll();
}

function anUndo() { if (Anim.hIndex > 0) { Anim.hIndex--; anRestore(Anim.hist[Anim.hIndex].snap); } }
function anRedo() { if (Anim.hIndex < Anim.hist.length - 1) { Anim.hIndex++; anRestore(Anim.hist[Anim.hIndex].snap); } }

function setAnimDirty(v) {
  Anim.dirty = v;
  updateTitle();
  window.api?.setDirty(App.dirty || (typeof Video !== 'undefined' && Video.dirty) || Anim.dirty);
}

// ---------- Operaciones de la línea de tiempo ----------

function anInsertFrames(layer, f, n = 1) {
  if (f >= layer.end) { layer.end = f + 1; return; }
  for (const k of layer.keys) if (k.f > f) k.f += n;
  layer.end += n;
}

function anRemoveFrame(layer, f) {
  if (f >= layer.end || layer.end <= 1) return false;
  const span = anSpanOf(layer, f);
  if (span && span.key.f === f && span.end - f === 1 && layer.keys.length > 1) layer.keys.splice(span.index, 1);
  for (const k of layer.keys) if (k.f > f) k.f--;
  layer.end--;
  if (!layer.keys.length) layer.keys.push(anNewKey(0));
  return true;
}

// Inserta un fotograma clave en f (copia el contenido visible, o vacío).
function anInsertKey(layer, f, blank = false, tl = anTimeline()) {
  const ex = anKeyAt(layer, f);
  if (ex) return ex;
  const prev = layer.end > 0 ? anLayerState(layer, Math.min(f, layer.end - 1), tl) : null;
  if (f >= layer.end) layer.end = f + 1;
  const k = anNewKey(f);
  if (prev && !blank) {
    const adv = f - prev.key.f;
    k.elements = anDeep(prev.elements).map((e) => {
      if (e.kind === 'symbol' && e.loop !== 'single') e.first = (e.first || 0) + adv;
      return e;
    });
    if (layer.type === 'camera') k.cam = { ...(prev.cam || anDefaultCam()) };
    if (layer.type === 'guide' && prev.key.path) k.path = anDeep(prev.key.path);
    if (prev.key.tween && f < (anSpanOf(layer, prev.key.f)?.end ?? 0)) {
      Object.assign(k, { tween: true, ease: prev.key.ease, bez: [...(prev.key.bez || [0.25, 0.1, 0.25, 1])], rotate: prev.key.rotate, spin: 0, orient: prev.key.orient });
    }
  } else if (layer.type === 'camera') k.cam = { ...(prev?.cam || anDefaultCam()) };
  layer.keys.push(k);
  anSortKeys(layer);
  return k;
}

function anEnsureKey(layer, f, tl = anTimeline()) {
  return anKeyAt(layer, f) || anInsertKey(layer, f, false, tl);
}

function anClearKey(layer, f) {
  const i = layer.keys.findIndex((k) => k.f === f);
  if (i < 0) return false;
  if (layer.keys.length === 1) { layer.keys[0].elements = []; return true; }
  layer.keys.splice(i, 1);
  return true;
}

function anDefaultCam() { return { x: anP().width / 2, y: anP().height / 2, zoom: 1, rot: 0 }; }

function anSceneCamera(scene, f) {
  const L = scene.timeline.layers.find((l) => l.type === 'camera' && l.visible);
  if (!L) return null;
  const st = anLayerState(L, Math.min(f, L.end - 1), scene.timeline);
  return st?.cam || null;
}

function anCamMatrix(cam) {
  if (!cam) return AM.id();
  const P = anP();
  return AM.chain(AM.tr(P.width / 2, P.height / 2), AM.rot(-(cam.rot || 0) * AN_DEG), AM.sc(cam.zoom || 1), AM.tr(-cam.x, -cam.y));
}

// ---------- Elementos seleccionados ----------

// Busca un elemento por id en el fotograma actual: {layer, el (estado evaluado), st}
// pm = matriz de la capa (padre); la matriz «mundial» del elemento es pm · anElMatrix(el)
function anFindSelected(id, tl = anTimeline(), f = Anim.frame) {
  for (const L of tl.layers) {
    if (!anIsObjLayer(L)) continue;
    const st = anLayerState(L, f, tl);
    const e = st && st.elements.find((x) => x.id === id);
    if (e) return { layer: L, el: e, st, pm: anLayerMatrix(tl, L, f) };
  }
  return null;
}

function anSelected() { return Anim.sel.map((id) => anFindSelected(id)).filter(Boolean); }

// Modifica elementos en el fotograma actual (crea el fotograma clave si hace falta).
function anEditElements(ids, fn, f = Anim.frame) {
  const tl = anTimeline();
  let n = 0;
  for (const id of ids) {
    const found = anFindSelected(id, tl, f);
    if (!found || found.layer.locked) continue;
    const k = anEnsureKey(found.layer, f, tl);
    const e = k.elements.find((x) => x.id === id);
    if (e) { fn(e, found.layer, k); n++; }
  }
  return n;
}

// Elementos del nivel actual con su matriz en el espacio de la línea de tiempo, de arriba a abajo.
function anVisibleElements(tl = anTimeline(), f = Anim.frame, includeLocked = false) {
  const out = [];
  for (const L of tl.layers) {
    if (!anIsObjLayer(L) || !L.visible || (L.locked && !includeLocked)) continue;
    const st = anLayerState(L, f, tl);
    if (!st) continue;
    const pm = anLayerMatrix(tl, L, f);
    for (let i = st.elements.length - 1; i >= 0; i--) out.push({ layer: L, el: st.elements[i], st, pm, m: AM.mul(pm, anElMatrix(st.elements[i])) });
  }
  return out;
}

function anHitAt(x, y) {
  for (const it of anVisibleElements()) {
    const p = AM.apply(AM.inv(it.m), x, y);
    if (anHitContent(it.el, it.st.local, p.x, p.y)) return it;
  }
  return null;
}

// Convierte elementos en un símbolo nuevo (F8).
function anConvertToSymbol(name) {
  const tl = anTimeline();
  const items = anSelected().filter((s) => !s.layer.locked);
  if (!items.length) return null;
  if (items.length === 1) {
    // Un solo objeto: el símbolo toma su punto de giro como origen y la instancia conserva el mismo id
    // en todos los fotogramas clave de la capa, así las interpolaciones siguen funcionando.
    const { layer, el: src } = items[0];
    const content = { ...anDeep(src), id: anId('e'), x: 0, y: 0, rot: 0, sx: 1, sy: 1, alpha: 1, tint: null };
    const sym = { id: anId('y'), name, timeline: { layers: [anNewLayer('Capa 1')] } };
    sym.timeline.layers[0].keys[0].elements = [content];
    anP().symbols.push(sym);
    anEnsureKey(layer, Anim.frame, tl);
    for (const k of layer.keys) {
      k.elements = k.elements.map((e) => (e.id !== src.id ? e : {
        id: e.id, kind: 'symbol', ref: sym.id, x: e.x, y: e.y, rot: e.rot, sx: e.sx, sy: e.sy, px: 0, py: 0,
        alpha: e.alpha ?? 1, tint: e.tint || null, loop: 'loop', first: 0,
      }));
    }
    Anim.layerId = layer.id;
    Anim.sel = [src.id];
    return sym;
  }
  let b = null;
  for (const it of items) b = anBoundsThrough(anContentBounds(it.el, it.st.local), anElMatrix(it.el), b);
  const cx = b ? (b.x1 + b.x2) / 2 : 0, cy = b ? (b.y1 + b.y2) / 2 : 0;
  const order = tl.layers.slice().reverse();
  items.sort((p, q) => order.indexOf(p.layer) - order.indexOf(q.layer));
  const sym = { id: anId('y'), name, timeline: { layers: [anNewLayer('Capa 1')] } };
  sym.timeline.layers[0].keys[0].elements = items.map((it) => ({ ...anDeep(it.el), x: it.el.x - cx, y: it.el.y - cy }));
  anP().symbols.push(sym);
  const topLayer = items[items.length - 1].layer;
  for (const it of items) {
    const k = anEnsureKey(it.layer, Anim.frame, tl);
    k.elements = k.elements.filter((e) => e.id !== it.el.id);
  }
  const inst = anNewElement('symbol', sym.id, { x: cx, y: cy, loop: 'loop', first: 0 });
  anEnsureKey(topLayer, Anim.frame, tl).elements.push(inst);
  Anim.layerId = topLayer.id;
  Anim.sel = [inst.id];
  return sym;
}

// Duración total y conversión de fotograma global a escena.
function anMovieLength() { return anP().scenes.reduce((n, s) => n + anTlLength(s.timeline), 0); }
function anSceneAt(g) {
  for (const s of anP().scenes) {
    const n = anTlLength(s.timeline);
    if (g < n) return { scene: s, f: g };
    g -= n;
  }
  const last = anP().scenes[anP().scenes.length - 1];
  return { scene: last, f: anTlLength(last.timeline) - 1 };
}

// Dibuja un fotograma final (con cámara) en un lienzo del tamaño del documento.
function anRenderOutput(ctx, scene, f, opts = {}) {
  const P = anP();
  const sx = ctx.canvas.width / P.width, sy = ctx.canvas.height / P.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  if (opts.transparent) ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  else { ctx.fillStyle = P.bg; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height); }
  const m = AM.mul(AM.sc(sx, sy), anCamMatrix(anSceneCamera(scene, f)));
  ctx.imageSmoothingQuality = 'high';
  anDrawTimeline(ctx, scene.timeline, f, {}, m, 1, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
}

// ---------- Poses y acciones (por nombre de hueso, para poder reutilizarlas) ----------

function anPoseToNames(rig, pose) {
  const out = {};
  for (const b of rig.bones) if (pose[b.id]) out[b.name] = Math.round(pose[b.id] * 100) / 100;
  return out;
}
function anPoseFromNames(rig, named, base = {}) {
  const out = { ...base };
  for (const b of rig.bones) if (named[b.name] != null) out[b.id] = anClampBone(b, named[b.name]);
  return out;
}

// Aplica una acción a un elemento con personaje a partir del fotograma f0.
// action: {len, loop, cycleDx, keys:[{f, pose:{nombreHueso: grados}, dx, dy, ease}]}
// opts.path: puntos [[x,y]…] de una trayectoria (el suelo). El personaje avanza sobre ella con los pies
// en la línea, en vez de en horizontal, y se inclina un poco al subir o bajar.
function anApplyAction(action, elId, f0, frames, reps = 1, move = true, opts = {}) {
  const tl = anTimeline();
  const found = anFindSelected(elId, tl, f0);
  if (!found || found.el.kind !== 'rig') return false;
  const rig = anFindRig(found.el.ref);
  const layer = found.layer;
  const base = anDeep(found.el);
  // ady = altura que puso la acción anterior (agacharse, botar…); se descuenta para no sumarla dos veces.
  base.y -= base.ady || 0;
  const scale = frames / Math.max(1, action.len);
  const targets = new Map();
  for (let r = 0; r < reps; r++) {
    for (const ak of action.keys) {
      if (r > 0 && ak.f === 0) continue;
      targets.set(f0 + Math.round((r * action.len + ak.f) * scale), { ak, r });
    }
  }
  const fs = [...targets.keys()].sort((a, b) => a - b);
  const end = fs[fs.length - 1];
  for (const k of [...layer.keys]) if (k.f > f0 && k.f <= end) anClearKey(layer, k.f);
  anEnsureKey(layer, f0, tl);
  if (layer.end <= end) layer.end = end + 1;
  const s = Math.abs(base.sx ?? 1), dir = Math.sign(base.sx || 1);
  // Sobre una trayectoria: punto de partida = el punto del camino más cercano a los pies.
  let walk = null;
  if (opts.path && opts.path.length > 1) {
    const S = anPathSampler(opts.path);
    const foot = anRigFootY(rig) * Math.abs(base.sy ?? 1);
    const s0 = anPathNearest(S, base.x, base.y + foot);
    const a = S.at(0), b = S.at(1);
    walk = { S, foot, s0, sgn: Math.sign(b.x - a.x) || 1, torso: rig.bones.find((x) => x.name === 'torso') };
    if (layer.guide) layer.guide = null; // la trayectoria queda «horneada» en los fotogramas clave
  }
  for (const f of fs) {
    const { ak, r } = targets.get(f);
    const k = anInsertKey(layer, f, false, tl);
    const e = k.elements.find((x) => x.id === elId);
    if (!e) continue;
    e.pose = anPoseFromNames(rig, ak.pose || {}, {});
    if (move && walk) {
      const W = walk, L = W.S.len || 1;
      const d = W.s0 + ((action.cycleDx || 0) * r + (ak.dx || 0)) * s * dir * W.sgn;
      const p = W.S.at(d / L);
      const q = W.S.at((d + dir * W.sgn * 30) / L);
      e.x = p.x;
      e.y = p.y - W.foot + (ak.dy || 0) * s;
      e.ady = (ak.dy || 0) * s;
      // Cuesta arriba se inclina hacia delante; cuesta abajo, un poco hacia atrás.
      const climb = Math.atan2(p.y - q.y, Math.abs(q.x - p.x) || 1e-6) / AN_DEG;
      if (W.torso && Math.abs(climb) > 1) e.pose[W.torso.id] = anClampBone(W.torso, (e.pose[W.torso.id] || 0) + clamp(climb, -40, 40) * 0.35);
      // En pendiente: cada pie mide la altura del suelo justo debajo de él (y no la del centro).
      e.y += anSlopeFix(rig, e, W.S, p);
    } else if (move) {
      e.x = base.x + ((action.cycleDx || 0) * r + (ak.dx || 0)) * s * dir;
      e.y = base.y + (ak.dy || 0) * s;
      e.ady = (ak.dy || 0) * s;
    } else { e.x = base.x; e.y = base.y; e.ady = 0; }
    k.tween = f !== end;
    k.ease = ak.ease || 'inout';
  }
  return true;
}

// Diferencia entre apoyar los pies en la pendiente real y en un suelo plano a la altura de p.
function anSlopeFix(rig, e, S, p) {
  const legs = rig.bones.filter((b) => /^pierna_inf/.test(b.name));
  if (!legs.length) return 0;
  const P = anRigPose(rig, e.pose || {});
  const m = anElMatrix(e);
  let flat = Infinity, slope = Infinity;
  for (const b of legs) {
    const t = anBoneEnds(P.rest, P, b.id).t;
    const w = AM.apply(m, t.x, t.y + 20);
    flat = Math.min(flat, p.y - w.y);
    slope = Math.min(slope, anPathYAt(S, w.x, p.y) - w.y);
  }
  return Number.isFinite(slope) ? slope - flat : 0;
}

// Altura del camino en la coordenada x (el tramo más cercano en altura a yNear, por si el camino da la vuelta).
function anPathYAt(S, x, yNear) {
  const d = S.dense;
  let best = null;
  for (let i = 1; i < d.length; i++) {
    const a = d[i - 1], b = d[i];
    if ((x - a[0]) * (x - b[0]) > 0 || a[0] === b[0]) continue;
    const y = a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
    if (best == null || Math.abs(y - yNear) < Math.abs(best - yNear)) best = y;
  }
  if (best != null) return best;
  const end = Math.abs(x - d[0][0]) < Math.abs(x - d[d.length - 1][0]) ? d[0] : d[d.length - 1];
  return end[1];
}

// Altura de los pies del personaje (en su espacio, con la pose de reposo).
function anRigFootY(rig) {
  const b = anRigBounds(rig, {});
  return b ? b.y2 - 4 : 0;
}

// Distancia a lo largo de la trayectoria del punto más cercano a (x, y).
function anPathNearest(S, x, y) {
  let best = Infinity, at = 0, acc = 0;
  const d = S.dense;
  for (let i = 1; i < d.length; i++) {
    const ax = d[i - 1][0], ay = d[i - 1][1], bx = d[i][0], by = d[i][1];
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, L = Math.sqrt(L2);
    const t = L2 ? clamp(((x - ax) * dx + (y - ay) * dy) / L2, 0, 1) : 0;
    const dist = Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
    if (dist < best) { best = dist; at = acc + L * t; }
    acc += L;
  }
  return at;
}

// Trayectorias de las capas guía de una línea de tiempo en el fotograma f: [{layer, path}]
function anGuidePaths(tl, f) {
  const out = [];
  for (const L of tl.layers) {
    if (L.type !== 'guide') continue;
    const st = anLayerState(L, Math.min(f, L.end - 1), null);
    if (st && st.key.path && st.key.path.length > 1) out.push({ layer: L, path: st.key.path });
  }
  return out;
}

// ---------- Cámara automática ----------

// Rectángulo (en el escenario) de la imagen más grande de la escena en el fotograma f: el «fondo».
function anBackgroundBounds(tl, f) {
  let best = null, area = 0;
  for (const L of tl.layers) {
    if (L.type !== 'normal') continue;
    const st = anLayerState(L, Math.min(f, L.end - 1), tl);
    for (const e of st?.elements || []) {
      if (e.kind !== 'image' && e.kind !== 'drawing') continue;
      const b = anContentBounds(e);
      if (!b) continue;
      const m = anElMatrix(e);
      const pts = [[b.x1, b.y1], [b.x2, b.y1], [b.x2, b.y2], [b.x1, b.y2]].map(([x, y]) => AM.apply(m, x, y));
      const r = { x1: Math.min(...pts.map((p) => p.x)), y1: Math.min(...pts.map((p) => p.y)), x2: Math.max(...pts.map((p) => p.x)), y2: Math.max(...pts.map((p) => p.y)) };
      const A = (r.x2 - r.x1) * (r.y2 - r.y1);
      if (A > area) { area = A; best = r; }
    }
  }
  return best;
}

// Cámara que encuadra todo el rectángulo b.
function anCamFit(b, margin = 1) {
  const P = anP();
  const zoom = Math.min(P.width / (b.x2 - b.x1), P.height / (b.y2 - b.y1)) * margin;
  return { x: (b.x1 + b.x2) / 2, y: (b.y1 + b.y2) / 2, zoom, rot: 0 };
}

// No dejar que la cámara muestre lo que hay fuera del rectángulo b.
function anCamClamp(cam, b) {
  if (!b) return cam;
  const P = anP();
  const z = Math.max(cam.zoom, Math.max(P.width / (b.x2 - b.x1), P.height / (b.y2 - b.y1)));
  const hw = P.width / 2 / z, hh = P.height / 2 / z;
  return { ...cam, zoom: z, x: clamp(cam.x, b.x1 + hw, b.x2 - hw), y: clamp(cam.y, b.y1 + hh, b.y2 - hh) };
}

// Genera fotogramas clave de cámara que siguen a un elemento entre f0 y f1.
// o: {zoom0, zoom1, ease, smooth (0–1), step, lead (px hacia donde mira), up (fracción de la altura), limit}
function anCameraFollow(elId, f0, f1, o = {}) {
  const tl = anScene().timeline;
  const P = anP();
  let L = tl.layers.find((l) => l.type === 'camera');
  if (!L) {
    L = anNewLayer('Cámara', 'camera', Math.max(f1 + 1, anTlLength(tl)));
    L.color = '#ff9f1a';
    L.keys[0].cam = anDefaultCam();
    tl.layers.unshift(L);
  }
  const zoom0 = o.zoom0 ?? 1, zoom1 = o.zoom1 ?? zoom0, step = Math.max(1, o.step || 4);
  const limit = o.limit ? anBackgroundBounds(tl, f0) : null;
  // Posición objetivo en cada fotograma
  const raw = [];
  for (let f = f0; f <= f1; f++) {
    const found = anFindSelected(elId, tl, f);
    if (!found) { raw.push(raw[raw.length - 1] || { x: P.width / 2, y: P.height / 2 }); continue; }
    const e = found.el;
    const b = anContentBounds(e) || { x1: 0, y1: 0, x2: 0, y2: 0 };
    const m = anElMatrix(e);
    const c = AM.apply(m, (b.x1 + b.x2) / 2, b.y1 + (b.y2 - b.y1) * (0.5 - (o.up || 0)));
    raw.push({ x: c.x + (o.lead || 0) * Math.sign(e.sx || 1), y: c.y });
  }
  // Suavizado en los dos sentidos (sin retraso)
  const a = clamp(1 - (o.smooth ?? 0.85), 0.02, 1);
  const fw = raw.map((p) => ({ ...p }));
  for (let i = 1; i < fw.length; i++) { fw[i].x = fw[i - 1].x + (raw[i].x - fw[i - 1].x) * a; fw[i].y = fw[i - 1].y + (raw[i].y - fw[i - 1].y) * a; }
  for (let i = fw.length - 2; i >= 0; i--) { fw[i].x = fw[i + 1].x + (fw[i].x - fw[i + 1].x) * a; fw[i].y = fw[i + 1].y + (fw[i].y - fw[i + 1].y) * a; }
  L.keys = L.keys.filter((k) => k.f < f0 || k.f > f1);
  const n = f1 - f0;
  for (let f = f0; f <= f1; f += step) add(f);
  if ((f1 - f0) % step) add(f1);
  function add(f) {
    const t = n ? (f - f0) / n : 1;
    let cam = { x: fw[f - f0].x, y: fw[f - f0].y, zoom: anLerp(zoom0, zoom1, anEase(o.ease || 'inout', t)), rot: 0 };
    if (limit) cam = anCamClamp(cam, limit);
    L.keys.push(anNewKey(f, { cam, tween: true, ease: 'linear' }));
  }
  anSortKeys(L);
  if (L.end <= f1) L.end = f1 + 1;
  return L;
}

// Pone (o reemplaza) un fotograma clave de cámara.
function anSetCamKey(f, cam, ease = 'inout', tween = true) {
  const tl = anScene().timeline;
  let L = tl.layers.find((l) => l.type === 'camera');
  if (!L) { L = anNewLayer('Cámara', 'camera', f + 1); L.color = '#ff9f1a'; L.keys[0].cam = anDefaultCam(); tl.layers.unshift(L); }
  const k = anKeyAt(L, f) || anInsertKey(L, f, false, tl);
  Object.assign(k, { cam: { ...cam }, tween, ease });
  if (L.end <= f) L.end = f + 1;
  return k;
}
