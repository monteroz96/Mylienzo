'use strict';
// Animador: física secundaria.
//  - Huesos dinámicos (pelo, coletas, capa, cola, orejas…): un hueso con «física» no copia la pose,
//    la sigue con retraso, se balancea y se asienta con gravedad, inercia y viento cuando el cuerpo
//    corre, salta o gira.
//  - Tela: una imagen (bandera, cortina, capa, falda…) se convierte en una malla de puntos anclada por un
//    borde que ondea con el viento y con el movimiento del objeto.
// Se simula fotograma a fotograma desde el principio de la capa y se guarda en caché (se invalida con
// cada edición), así que adelantar y retroceder da siempre el mismo resultado.

const AN_DYN_DEF = { on: false, stiff: 0.18, damp: 0.1, grav: 1, wind: 0 };
const AN_CLOTH_DEF = { on: false, pin: 'top', cols: 12, rows: 9, stiff: 0.9, damp: 0.025, grav: 1, wind: 900, gust: 0.7 };
const AN_GRAVITY = 2400; // px/s²

const anSimCache = new Map(); // clave -> {ver, frames: []}

function anSimEntry(key) {
  let c = anSimCache.get(key);
  if (!c || c.ver !== anSimVersion) { c = { ver: anSimVersion, frames: [] }; anSimCache.set(key, c); }
  if (anSimCache.size > 300) { const first = anSimCache.keys().next().value; anSimCache.delete(first); }
  return c;
}

const anHasDyn = (rig) => !!rig?.bones.some((b) => b.dyn?.on);

// Orden padre → hijos y datos de reposo
function anRigOrder(rig) {
  const rest = anRigRest(rig);
  const order = [], seen = new Set();
  const visit = (b, g = 0) => { if (seen.has(b.id) || g > 64) return; const p = b.parent && rig.bones.find((x) => x.id === b.parent); if (p) visit(p, g + 1); seen.add(b.id); order.push(b); };
  rig.bones.forEach((b) => visit(b));
  const local = new Map();
  for (const b of order) {
    const R = rest.get(b.id), par = b.parent && rest.get(b.parent);
    local.set(b.id, par ? AM.mul(par.inv, R.w) : R.w);
  }
  return { rest, order, local };
}

// Pose de un personaje con física en el fotograma f
function anDynPose(tl, L, e, f) {
  const rig = anFindRig(e.ref);
  if (!anHasDyn(rig) || !tl || !L) return e.pose;
  const C = anSimEntry('r|' + L.id + '|' + e.id);
  if (!C.info) C.info = anRigOrder(rig);
  const { rest, order, local } = C.info;
  const fps = anP().fps, dt = 1 / fps;
  const start = Math.max(0, C.frames.length);
  for (let fr = start; fr <= f; fr++) {
    const st = anLayerState(L, fr, tl);
    const el = st?.elements.find((x) => x.id === e.id);
    const prevS = C.frames[fr - 1];
    if (!el) { C.frames[fr] = { pose: null, tips: null }; continue; }
    const EM = AM.mul(anLayerMatrix(tl, L, fr), anElMatrix(el));
    const iEM = AM.inv(EM);
    const pose = { ...(el.pose || {}) }, tips = {};
    const W = new Map(); // matriz mundial (del personaje) de cada hueso con la física aplicada
    const t = fr * dt;
    for (const b of order) {
      const base = b.parent ? AM.mul(W.get(b.parent) || AM.id(), local.get(b.id)) : local.get(b.id);
      const kin = AM.mul(base, AM.rot((pose[b.id] || 0) * AN_DEG));
      if (!b.dyn?.on) { W.set(b.id, kin); continue; }
      const d = { ...AN_DYN_DEF, ...b.dyn };
      const len = rest.get(b.id).len;
      const hR = AM.apply(base, 0, 0), tKinR = AM.apply(kin, len, 0);
      const h = AM.apply(EM, hR.x, hR.y), tk = AM.apply(EM, tKinR.x, tKinR.y);
      const lenW = Math.hypot(tk.x - h.x, tk.y - h.y) || len;
      const old = prevS?.tips?.[b.id];
      let tip, prv;
      if (!old) { tip = { ...tk }; prv = { ...tk }; }
      else {
        const vx = (old.tip.x - old.prev.x) * (1 - d.damp), vy = (old.tip.y - old.prev.y) * (1 - d.damp);
        const wind = d.wind * (1 + 0.5 * Math.sin(t * 1.7 + b.id.length) + 0.3 * Math.sin(t * 4.3));
        tip = { x: old.tip.x + vx + wind * dt * dt, y: old.tip.y + vy + AN_GRAVITY * d.grav * dt * dt };
        // muelle hacia la pose animada
        tip.x += (tk.x - tip.x) * d.stiff; tip.y += (tk.y - tip.y) * d.stiff;
        prv = old.tip;
      }
      // longitud fija desde la cabeza del hueso
      const dx = tip.x - h.x, dy = tip.y - h.y, n = Math.hypot(dx, dy) || 1;
      tip = { x: h.x + (dx / n) * lenW, y: h.y + (dy / n) * lenW };
      tips[b.id] = { tip, prev: prv };
      // ángulo de vuelta al espacio del personaje
      const tR = AM.apply(iEM, tip.x, tip.y);
      const ang = Math.atan2(tR.y - hR.y, tR.x - hR.x);
      const baseAng = Math.atan2(base[1], base[0]);
      pose[b.id] = anNormDeg((ang - baseAng) / AN_DEG);
      W.set(b.id, AM.mul(base, AM.rot(pose[b.id] * AN_DEG)));
    }
    C.frames[fr] = { pose, tips };
  }
  return C.frames[f]?.pose || e.pose;
}

// ---------- Tela ----------

function anClothRest(e) {
  const a = anFindAsset(e.ref);
  if (!a) return null;
  const c = { ...AN_CLOTH_DEF, ...e.cloth };
  const cols = clamp(c.cols | 0, 2, 30), rows = clamp(c.rows | 0, 2, 30);
  const ox = a.ox || 0, oy = a.oy || 0;
  const uv = [], pin = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    uv.push([(i / cols) * a.w, (j / rows) * a.h]);
    pin.push(c.pin === 'left' ? i === 0 : c.pin === 'right' ? i === cols : c.pin === 'corners' ? j === 0 && (i === 0 || i === cols) : j === 0);
  }
  const tris = [];
  const id = (i, j) => j * (cols + 1) + i;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { tris.push([id(i, j), id(i + 1, j), id(i + 1, j + 1)], [id(i, j), id(i + 1, j + 1), id(i, j + 1)]); }
  const links = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    if (i < cols) links.push([id(i, j), id(i + 1, j)]);
    if (j < rows) links.push([id(i, j), id(i, j + 1)]);
    if (i < cols && j < rows) { links.push([id(i, j), id(i + 1, j + 1)], [id(i + 1, j), id(i, j + 1)]); }
  }
  return { c, cols, rows, ox, oy, uv, pin, tris, links };
}

function anClothPoints(tl, L, e, f) {
  const C = anSimEntry('c|' + L.id + '|' + e.id);
  if (!C.rest || C.rest.ref !== e.ref) { C.rest = anClothRest(e); if (C.rest) C.rest.ref = e.ref; C.frames = []; }
  const R = C.rest;
  if (!R) return null;
  const fps = anP().fps, dt = 1 / fps, c = R.c;
  for (let fr = C.frames.length; fr <= f; fr++) {
    const st = anLayerState(L, fr, tl);
    const el = st?.elements.find((x) => x.id === e.id);
    if (!el) { C.frames[fr] = null; continue; }
    const EM = AM.mul(anLayerMatrix(tl, L, fr), anElMatrix(el));
    const restW = R.uv.map(([u, v]) => AM.apply(EM, u + R.ox, v + R.oy));
    const prev = C.frames[fr - 1];
    let pts, old;
    if (!prev) { pts = restW.map((p) => ({ ...p })); old = restW.map((p) => ({ ...p })); }
    else {
      old = prev.pts;
      const t = fr * dt;
      pts = prev.pts.map((p, i) => {
        if (R.pin[i]) return restW[i];
        const q = prev.old[i];
        const vx = (p.x - q.x) * (1 - c.damp), vy = (p.y - q.y) * (1 - c.damp);
        const [u, v] = R.uv[i];
        // viento con ráfagas + ondas que recorren la tela desde el lado sujeto (aleteo)
        const far = R.pin[0] && R.pin[R.cols] ? v : u; // distancia aproximada al borde sujeto
        const gust = c.wind * (0.75 + c.gust * (0.45 * Math.sin(t * 1.9 + u * 0.01) + 0.25 * Math.sin(t * 4.7 + v * 0.02)));
        const flap = c.wind * c.gust * 0.55 * Math.sin(t * 7.5 - far * 0.045 + v * 0.015);
        return { x: p.x + vx + gust * dt * dt, y: p.y + vy + (AN_GRAVITY * c.grav + flap) * dt * dt };
      });
    }
    // restricciones de distancia (la tela no se estira)
    const lens = R.links.map(([a, b]) => Math.hypot(restW[a].x - restW[b].x, restW[a].y - restW[b].y));
    const iters = Math.round(4 + c.stiff * 10);
    for (let it = 0; it < iters; it++) {
      R.links.forEach(([a, b], k) => {
        const pa = pts[a], pb = pts[b];
        const dx = pb.x - pa.x, dy = pb.y - pa.y, d = Math.hypot(dx, dy) || 1e-6;
        const diff = ((d - lens[k]) / d) * 0.5 * c.stiff;
        const fa = R.pin[a] ? 0 : R.pin[b] ? 2 : 1, fb = R.pin[b] ? 0 : R.pin[a] ? 2 : 1;
        if (fa) { pa.x += dx * diff * fa; pa.y += dy * diff * fa; }
        if (fb) { pb.x -= dx * diff * fb; pb.y -= dy * diff * fb; }
      });
    }
    C.frames[fr] = { pts, old: prev ? prev.pts : old, EM };
  }
  const S = C.frames[f];
  if (!S) return null;
  // a coordenadas locales del elemento (para dibujar con su matriz normal)
  const iEM = AM.inv(S.EM);
  return { R, local: S.pts.map((p) => AM.apply(iEM, p.x, p.y)) };
}

// Sustituye los elementos que tienen física por su versión simulada (lo llama anDrawLayer)
function anDynElements(tl, L, els, f) {
  let out = null;
  els.forEach((e, i) => {
    let r = null;
    if (e.kind === 'rig' && anHasDyn(anFindRig(e.ref))) r = { ...e, pose: anDynPose(tl, L, e, f) };
    else if ((e.kind === 'image' || e.kind === 'drawing') && e.cloth?.on && !(Anim.paint && Anim.paint.id === e.id)) {
      const cl = anClothPoints(tl, L, e, f);
      if (cl) r = { ...e, _cloth: cl };
    }
    if (r) { out = out || els.slice(); out[i] = r; }
  });
  return out || els;
}

// Dibuja una imagen deformada por una malla de triángulos (uv en píxeles de la imagen, pos en espacio local)
function anDrawWarped(ctx, img, uv, pos, tris, m, a) {
  const s = AM.scaleOf(m) || 1, grow = 0.9 / s;
  ctx.globalAlpha = a;
  for (const [i0, i1, i2] of tris) {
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
    const g = (p) => { const dx = p.x - cx, dy = p.y - cy, Lh = Math.hypot(dx, dy) || 1; return [p.x + (dx / Lh) * grow, p.y + (dy / Lh) * grow]; };
    ctx.save();
    AM.set(ctx, m);
    ctx.beginPath();
    const q0 = g(p0), q1 = g(p1), q2 = g(p2);
    ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); ctx.lineTo(q2[0], q2[1]); ctx.closePath();
    ctx.clip();
    ctx.transform(A, B, C, D, E, F);
    ctx.drawImage(img, 0, 0);
    ctx.restore();
  }
}

// ---------- Capa y coleta con física (para los personajes de ejemplo) ----------

// Pesos de la malla repartidos solo entre los huesos indicados
function anWeightToBones(rig, part, boneIds) {
  const bones = rig.bones.filter((b) => boneIds.includes(b.id));
  part.mesh.w = part.mesh.verts.map((v) => {
    const p = AM.apply(part.m, v[0], v[1]);
    const ds = bones.map((b) => [b.id, anDistToSeg(p.x, p.y, b.hx, b.hy, b.tx, b.ty)]).sort((a, b) => a[1] - b[1]).slice(0, 2);
    const ws = ds.map(([id, d]) => [id, 1 / Math.pow(d + 8, 3)]);
    const sum = ws.reduce((s, [, w]) => s + w, 0) || 1;
    return ws.map(([id, w]) => [id, Math.round((w / sum) * 1000) / 1000]);
  });
}

// Añade a un personaje una capa (3 huesos) y una coleta (3 huesos) con física. side = −1: detrás hacia la izquierda.
function anAddCapeAndHair(rig, side = -1, colors = { cape: '#c0392b', capeIn: '#7b1f17', hair: '#5a3825' }) {
  const B = (n) => rig.bones.find((b) => b.name === n);
  const torso = B('torso'), head = B('cabeza');
  if (!torso || !head) return rig;
  const addChain = (prefix, parent, pts, dyn) => {
    const ids = [];
    let par = parent.id;
    for (let i = 0; i < pts.length - 1; i++) {
      const id = anId('b');
      rig.bones.push({ id, name: `${prefix}_${i + 1}`, parent: par, hx: pts[i][0], hy: pts[i][1], tx: pts[i + 1][0], ty: pts[i + 1][1], min: null, max: null, pin: false, dyn: { ...AN_DYN_DEF, on: true, ...dyn } });
      ids.push(id); par = id;
    }
    return ids;
  };
  const addPart = (name, x1, y1, x2, y2, draw, bone, chain, front) => {
    const pad = 6, ox = Math.floor(x1 - pad), oy = Math.floor(y1 - pad);
    const c = createCanvas(Math.ceil(x2 - x1 + pad * 2), Math.ceil(y2 - y1 + pad * 2));
    const x = c.getContext('2d');
    x.translate(-ox, -oy); x.lineCap = 'round'; x.lineJoin = 'round';
    draw(x);
    const a = anAddCanvasAsset(c, name, { internal: true });
    const part = { id: anId('p'), name, asset: a.id, bone, m: AM.tr(ox, oy), mesh: null };
    part.mesh = anBuildMesh(part, 16);
    if (part.mesh) anWeightToBones(rig, part, chain);
    if (front) rig.parts.push(part); else rig.parts.unshift(part);
  };
  const s = side;
  // Capa: desde los hombros cae por detrás
  const top = [s * 4, torso.ty + 12];
  const capePts = [top, [s * 30, top[1] + 66], [s * 50, top[1] + 134], [s * 62, top[1] + 206]];
  const cape = addChain('capa', torso, capePts, { stiff: 0.07, damp: 0.07, grav: 1 });
  addPart('Capa', Math.min(s * 108, -16), top[1] - 8, Math.max(s * 108, 16), top[1] + 222, (x) => {
    const g = x.createLinearGradient(0, top[1], 0, top[1] + 200);
    g.addColorStop(0, colors.cape); g.addColorStop(1, colors.capeIn);
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(-12, top[1] - 4); x.lineTo(12, top[1] - 4);
    x.quadraticCurveTo(s * 64 + 26, top[1] + 112, s * 100, top[1] + 212);
    x.lineTo(s * 14, top[1] + 216);
    x.quadraticCurveTo(-s * 10, top[1] + 100, -12, top[1] - 4);
    x.fill();
    x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 3; x.stroke();
  }, torso.id, [torso.id, ...cape], false);
  // Coleta: sale de la nuca
  const nape = [s * 34, head.ty + 34];
  const hairPts = [nape, [s * 66, nape[1] + 10], [s * 88, nape[1] + 36], [s * 100, nape[1] + 70]];
  const tail = addChain('coleta', head, hairPts, { stiff: 0.2, damp: 0.12, grav: 0.8 });
  addPart('Coleta', Math.min(s * 115, s * 20), nape[1] - 20, Math.max(s * 115, s * 20), nape[1] + 85, (x) => {
    x.strokeStyle = colors.hair;
    for (let i = 0; i < 3; i++) {
      x.lineWidth = 22 - i * 6; x.beginPath();
      x.moveTo(hairPts[0][0], hairPts[0][1]);
      for (let k = 1; k < hairPts.length; k++) x.lineTo(hairPts[k][0] + (i - 1) * 2, hairPts[k][1]);
      x.stroke();
    }
    x.fillStyle = '#e84393'; x.beginPath(); x.arc(nape[0] + s * 6, nape[1] + 2, 7, 0, 7); x.fill();
  }, head.id, [head.id, ...tail], false);
  return rig;
}
