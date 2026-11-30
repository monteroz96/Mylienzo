'use strict';
// Editor de video: seguimiento de movimiento (como el «tracker» de After Effects).
// Un texto, sticker o imagen se pega a un punto de un video (una cara, una pelota, un coche…):
// se elige el punto en la vista previa y se sigue fotograma a fotograma por correlación de plantillas.
// c.track = { src: id del clip de video, pts: [[t, x, y], …] (posición del punto en el proyecto), ax, ay (punto inicial) }

// Desplazamiento del seguimiento en el instante t (o null)
function trackOffset(c, t) {
  const T = c.track;
  if (!T || !T.pts || T.pts.length < 1) return null;
  const P = T.pts;
  let x, y;
  if (t <= P[0][0]) { x = P[0][1]; y = P[0][2]; }
  else if (t >= P[P.length - 1][0]) { const l = P[P.length - 1]; x = l[1]; y = l[2]; }
  else {
    let lo = 0, hi = P.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (P[mid][0] <= t) lo = mid; else hi = mid; }
    const a = P[lo], b = P[hi], k = (t - a[0]) / (b[0] - a[0] || 1);
    x = a[1] + (b[1] - a[1]) * k; y = a[2] + (b[2] - a[2]) * k;
  }
  return { dx: x - T.ax, dy: y - T.ay };
}

// Imagen en escala de grises (Float32) de un fotograma
function trkGray(ctx, w, h) {
  const d = ctx.getImageData(0, 0, w, h).data, g = new Float32Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
  return g;
}

function trkPatch(g, w, h, cx, cy, R) {
  const n = (2 * R + 1) ** 2, p = new Float32Array(n);
  let k = 0, sum = 0;
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const X = clamp(Math.round(cx + x), 0, w - 1), Y = clamp(Math.round(cy + y), 0, h - 1);
    const v = g[Y * w + X]; p[k++] = v; sum += v;
  }
  const m = sum / n;
  let ss = 0;
  for (let i = 0; i < n; i++) { p[i] -= m; ss += p[i] * p[i]; }
  return { p, norm: Math.sqrt(ss) || 1 };
}

// Correlación normalizada de la plantilla T en (cx, cy)
function trkNcc(g, w, h, T, R, cx, cy) {
  const n = (2 * R + 1) ** 2;
  let sum = 0, k = 0;
  const vals = trkNcc.buf && trkNcc.buf.length >= n ? trkNcc.buf : (trkNcc.buf = new Float32Array(n));
  for (let y = -R; y <= R; y++) {
    const Y = clamp(cy + y, 0, h - 1) * w;
    for (let x = -R; x <= R; x++) { const v = g[Y + clamp(cx + x, 0, w - 1)]; vals[k++] = v; sum += v; }
  }
  const m = sum / n;
  let dot = 0, ss = 0;
  for (let i = 0; i < n; i++) { const v = vals[i] - m; dot += v * T.p[i]; ss += v * v; }
  return dot / ((Math.sqrt(ss) || 1) * T.norm);
}

// Busca la plantilla alrededor de (px, py): primero grueso, luego fino, y ajuste subpíxel
function trkSearch(g, w, h, T, R, px, py, S) {
  let best = -2, bx = Math.round(px), by = Math.round(py);
  const x0 = Math.round(px), y0 = Math.round(py);
  for (let dy = -S; dy <= S; dy += 2) for (let dx = -S; dx <= S; dx += 2) {
    const v = trkNcc(g, w, h, T, R, x0 + dx, y0 + dy);
    if (v > best) { best = v; bx = x0 + dx; by = y0 + dy; }
  }
  const cx = bx, cy = by;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const v = trkNcc(g, w, h, T, R, cx + dx, cy + dy);
    if (v > best) { best = v; bx = cx + dx; by = cy + dy; }
  }
  const f = (dx, dy) => trkNcc(g, w, h, T, R, bx + dx, by + dy);
  const l = f(-1, 0), r = f(1, 0), u = f(0, -1), d = f(0, 1);
  const sx = (l - r) / (2 * (l - 2 * best + r) || 1), sy = (u - d) / (2 * (u - 2 * best + d) || 1);
  return { x: bx + clamp(sx, -0.5, 0.5), y: by + clamp(sy, -0.5, 0.5), score: best };
}

// Sigue el punto (x, y del proyecto, en el instante t0) dentro del clip de video vc.
async function trackPointInClip(vc, t0, x, y, onProgress, isCancelled) {
  const m = findMedia(vc.mediaId);
  if (!m?.url) throw new Error('No encuentro el archivo del video');
  const v = document.createElement('video');
  v.muted = true; v.preload = 'auto'; v.crossOrigin = 'anonymous'; v.src = m.url;
  await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = () => rej(new Error('No se pudo abrir el video para seguir el punto')); });
  const box = clipBox(Video.ctx, vc, t0);
  if (!box) throw new Error('El video no está visible en ese momento');
  const W0 = v.videoWidth, H0 = v.videoHeight;
  const ws = Math.min(1, 640 / Math.max(W0, H0));
  const w = Math.max(16, Math.round(W0 * ws)), h = Math.max(16, Math.round(H0 * ws));
  const cv = createCanvas(w, h), cx = cv.getContext('2d', { willReadFrequently: true });
  // proyecto ↔ píxeles de trabajo del video (sin giro del clip)
  const toVid = (px, py) => ({ x: ((px - (box.cx - box.w / 2)) / box.w) * w, y: ((py - (box.cy - box.h / 2)) / box.h) * h });
  const toPrj = (vx, vy) => ({ x: box.cx - box.w / 2 + (vx / w) * box.w, y: box.cy - box.h / 2 + (vy / h) * box.h });
  const seekTo = (st) => new Promise((res) => {
    const done = () => { v.removeEventListener('seeked', done); res(); };
    v.addEventListener('seeked', done);
    v.currentTime = clamp(st, 0, Math.max(0, v.duration - 0.001));
  });
  const fps = Video.project.fps || 30, dt = 1 / fps;
  const t1 = vc.start, t2 = vc.start + vc.duration - 1e-3;
  const R = Math.max(6, Math.round(Math.min(w, h) * 0.022)), S = Math.max(10, Math.round(Math.min(w, h) * 0.05));
  // se busca el centro de cada fotograma (así nunca cae justo en el borde entre dos)
  const frameAt = async (t) => { await seekTo(clipSrcTime(vc, t) + 0.5 / fps); cx.drawImage(v, 0, 0, w, h); return trkGray(cx, w, h); };
  let g = await frameAt(t0);
  const p0 = toVid(x, y);
  if (p0.x < 0 || p0.y < 0 || p0.x >= w || p0.y >= h) throw new Error('El punto está fuera del video');
  const T0 = trkPatch(g, w, h, p0.x, p0.y, R);
  const pts = [[t0, x, y]];
  const total = Math.max(1, Math.round((t2 - t1) / dt));
  let doneN = 0, lost = 0;
  for (const dir of [1, -1]) {
    let T = T0, p = { ...p0 }, vel = { x: 0, y: 0 };
    for (let t = t0 + dir * dt; dir > 0 ? t <= t2 : t >= t1; t += dir * dt) {
      if (isCancelled()) throw new Error('cancel');
      g = await frameAt(t);
      const guess = { x: p.x + vel.x, y: p.y + vel.y };
      let r = trkSearch(g, w, h, T, R, guess.x, guess.y, S);
      if (r.score < 0.45) { lost++; if (lost > 6) break; continue; } // se perdió: se para en este sentido
      lost = 0;
      // Anclaje a la plantilla original: corrige la deriva que acumula la plantilla que se va renovando
      const r0 = trkSearch(g, w, h, T0, R, r.x, r.y, 6);
      if (r0.score > 0.5) r = r0.score >= r.score - 0.12 ? r0 : { x: (r.x + r0.x) / 2, y: (r.y + r0.y) / 2, score: r.score };
      vel = { x: (r.x - p.x) * 0.6 + vel.x * 0.4, y: (r.y - p.y) * 0.6 + vel.y * 0.4 };
      p = r;
      // la plantilla se renueva poco a poco (sigue al objeto aunque cambie) sin perder el original
      const nt = trkPatch(g, w, h, p.x, p.y, R);
      T = { p: T.p.map((q, i) => q * 0.9 + nt.p[i] * 0.1), norm: 0 };
      T.norm = Math.sqrt(T.p.reduce((s, q) => s + q * q, 0)) || 1;
      const q = toPrj(p.x, p.y);
      pts.push([t, q.x, q.y]);
      onProgress(++doneN / total);
      if (doneN % 4 === 0) await new Promise((r2) => setTimeout(r2, 0));
    }
  }
  v.removeAttribute('src'); v.load();
  pts.sort((a, b) => a[0] - b[0]);
  // suavizado ligero (quita temblores de un píxel)
  const sm = pts.map((pt, i) => { if (i === 0 || i === pts.length - 1) return pt; const a = pts[i - 1], b = pts[i + 1]; return [pt[0], (a[1] + 2 * pt[1] + b[1]) / 4, (a[2] + 2 * pt[2] + b[2]) / 4]; });
  return sm.map(([t, X, Y]) => [Math.round(t * 1000) / 1000, Math.round(X * 10) / 10, Math.round(Y * 10) / 10]);
}

// Espera a que el usuario haga clic en un punto de la vista previa
function pickPreviewPoint() {
  return new Promise((resolve) => {
    VideoUI._pickPoint = resolve;
    const esc = (e) => { if (e.key === 'Escape') { window.removeEventListener('keydown', esc, true); VideoUI._pickPoint = null; resolve(null); } };
    window.addEventListener('keydown', esc, true);
    VideoUI._pickDone = () => window.removeEventListener('keydown', esc, true);
    $('#v-canvas').style.cursor = 'crosshair';
  });
}

async function trackClipDialog(c) {
  if (!c || !['text', 'sticker', 'image'].includes(c.kind)) { toast('Selecciona un texto, sticker o imagen para pegarlo a algo del video'); return; }
  toast('Haz clic en el punto del video que quieres seguir (Esc para cancelar). Elige algo con detalle o contraste: un ojo, una esquina, un logotipo…', 7000);
  const pt = await pickPreviewPoint();
  $('#v-canvas').style.cursor = '';
  if (!pt) return;
  const t0 = Video.time;
  const vc = activeVisualClips(t0).reverse().find((k) => k.kind === 'video' && k.id !== c.id && (() => { const b = clipBox(Video.ctx, k, t0); return b && Math.abs(pt.x - b.cx) <= b.w / 2 && Math.abs(pt.y - b.cy) <= b.h / 2; })());
  if (!vc) { toast('Ahí no hay ningún video: haz clic sobre el video que se mueve'); return; }
  const panel = sttProgressPanel();
  panel.back.querySelector('header').textContent = '🎯 Siguiendo el punto';
  panel.back.querySelector('.v-info').textContent = 'Lienzo recorre el video fotograma a fotograma buscando el punto que marcaste.';
  let cancelled = false;
  panel.cancel.onclick = () => { cancelled = true; };
  try {
    const pts = await trackPointInClip(vc, t0, pt.x, pt.y, (k) => panel.set(`Analizando el movimiento… ${Math.round(k * 100)} %`, k * 100), () => cancelled);
    if (pts.length < 3) { toast('No se pudo seguir ese punto: prueba con uno con más contraste'); return; }
    c.track = { src: vc.id, pts, ax: pt.x, ay: pt.y };
    vCommit('Seguimiento de movimiento');
    VideoUI.refreshAll();
    VEngine.requestRender();
    const covered = (pts[pts.length - 1][0] - pts[0][0]).toFixed(1);
    toast(`Listo: «${c.kind === 'text' ? 'texto' : c.kind}» pegado al punto durante ${covered} s. Muévelo para ajustar dónde va respecto al punto.`, 6000);
  } catch (e) {
    if (e.message !== 'cancel') reportError(e);
  } finally { panel.close(); }
}
