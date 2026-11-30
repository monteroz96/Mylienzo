'use strict';
// Herramientas: pincel, lápiz, borrador, selecciones, mover, recortar, bote, degradado, formas, texto, cuentagotas, mano, zoom.

const svg = (inner) => `<svg viewBox="0 0 24 24">${inner}</svg>`;
const ICONS = {
  move: svg('<path d="M12 2v20M2 12h20M12 2 9 5M12 2l3 3M12 22l-3-3M12 22l3-3M2 12l3-3M2 12l3 3M22 12l-3-3M22 12l-3 3"/>'),
  rectSelect: svg('<rect x="4" y="5" width="16" height="14" stroke-dasharray="3 2.5"/>'),
  ellipseSelect: svg('<ellipse cx="12" cy="12" rx="9" ry="7" stroke-dasharray="3 2.5"/>'),
  lasso: svg('<path d="M8 17.5c-3.2-1.3-5-3.6-5-6.2C3 7.3 7 4 12 4s9 3.3 9 7.3-4 7.2-9 7.2c-1.2 0-2.3-.2-3.3-.5"/><path d="M8.7 18c-.5 1.6.3 3 2.3 3"/><circle cx="8.3" cy="17.6" r="1.3"/>'),
  wand: svg('<path d="m3 21 11-11"/><path d="M15 3v3M15 12v3M10.5 7.5h-2M21.5 7.5h-2M18.5 4l-1.4 1.4M18.5 11l-1.4-1.4M11.5 4l1.4 1.4"/>'),
  crop: svg('<path d="M6 2v16h16"/><path d="M2 6h16v16"/>'),
  brush: svg('<path d="M18.4 2.6a2 2 0 0 1 2.9 2.9L11 15.8 8.2 13z"/><path d="M8 14c-2 0-4 1.5-4 4 0 1-.5 2-2 2 1.5 1.5 4 2 6 1s3-3 2-5"/>'),
  pencil: svg('<path d="M17 3l4 4L8 20H4v-4z"/><path d="M14 6l4 4"/>'),
  eraser: svg('<path d="M7 21h13"/><path d="M5 15l9-9a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L11 21H8z"/><path d="M9.5 10.5l5.5 5.5"/>'),
  fill: svg('<path d="M5 11l7-7 8 8-7 7a2 2 0 0 1-2.8 0L5 13.8a2 2 0 0 1 0-2.8z"/><path d="M5 12h15"/><path d="M21 16s1.5 2 1.5 3.2a1.5 1.5 0 0 1-3 0C19.5 18 21 16 21 16z"/>'),
  gradient: svg('<defs><linearGradient id="ig-grad"><stop offset="0" stop-color="currentColor"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><rect x="3" y="5" width="18" height="14" rx="2" fill="url(#ig-grad)"/>'),
  text: svg('<path d="M5 6V4h14v2M12 4v16M9 20h6"/>'),
  shape: svg('<rect x="3" y="10" width="10" height="10" rx="1"/><circle cx="16" cy="8" r="5"/>'),
  eyedropper: svg('<path d="m14 7 3 3"/><path d="M20.5 3.5a2.1 2.1 0 0 0-3 0L14 7l-1-1-2 2 1 1-7 7v4h4l7-7 1 1 2-2-1-1 3.5-3.5a2.1 2.1 0 0 0 0-3z"/>'),
  hand: svg('<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4a1.5 1.5 0 0 1 3 0v6M14 10V5.5a1.5 1.5 0 0 1 3 0V11M17 8.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-1a7 7 0 0 1-5.6-2.8L3.5 15.4a1.6 1.6 0 0 1 2.5-2l2 2"/>'),
  zoom: svg('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21M8 10.5h5M10.5 8v5"/>'),
  eye: svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: svg('<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.6 3.5M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7c1.8 0 3.4-.5 4.7-1.3"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
  plus: svg('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 8v8M8 12h8"/>'),
  copy: svg('<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>'),
  trash: svg('<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 11v6M14 11v6"/>'),
  merge: svg('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 21h16"/>'),
  up: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  down: svg('<path d="M12 5v14M6 13l6 6 6-6"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  unlock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>'),
  props: svg('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
};

const FONTS = ['Arial', 'Arial Black', 'Calibri', 'Cambria', 'Comic Sans MS', 'Consolas', 'Courier New', 'Georgia',
  'Impact', 'Segoe UI', 'Segoe Script', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana'];

function requireLayer() {
  const l = activeLayer();
  if (!l) { toast('No hay ninguna capa activa'); return null; }
  if (!l.visible) { toast('La capa activa está oculta'); return null; }
  if (!layerEditable(l)) return null;
  ensureRaster(l);
  return l;
}
const paintColor = (e) => (e && e.button === 2 ? App.colors.secondary : App.colors.primary);
const otherColor = (e) => (e && e.button === 2 ? App.colors.primary : App.colors.secondary);
const selMode = (e) => (e.shiftKey ? 'add' : e.altKey ? 'sub' : 'new');

// ---------- Trazo temporal compartido ----------

const Stroke = {
  canvas: null, ctx: null, layer: null, bbox: null, op: 'source-over', alpha: 1,
  // Zona pintada desde el último update (para recomponer solo eso). all = hay que recomponer todo.
  dirty: null, all: true,

  begin(layer, op = 'source-over', alpha = 1) {
    const w = App.doc.width, h = App.doc.height;
    if (!this.canvas || this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas = createCanvas(w, h);
      this.ctx = this.canvas.getContext('2d');
    }
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, w, h);
    this.layer = layer;
    this.op = op;
    this.alpha = alpha;
    this.bbox = emptyRect();
    this.dirty = null;
    this.all = false; // el trazo nuevo está vacío: la imagen no cambia hasta que se pinta algo
    App.preview = { layerId: layer.id, canvas: this.canvas, x: 0, y: 0, op, alpha };
  },
  clear() { this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height); this.bbox = emptyRect(); this.all = true; },
  extend(x1, y1, x2, y2) {
    rectExtend(this.bbox, x1, y1, x2, y2);
    const d = this.dirty;
    this.dirty = d ? { x1: Math.min(d.x1, x1), y1: Math.min(d.y1, y1), x2: Math.max(d.x2, x2), y2: Math.max(d.y2, y2) } : { x1, y1, x2, y2 };
  },
  full() { this.bbox = { x1: 0, y1: 0, x2: App.doc.width, y2: App.doc.height }; this.all = true; },
  update() {
    const d = this.all ? null : this.dirty;
    if (App.selection && (this.all || d)) {
      const c = this.ctx;
      c.save();
      if (d) { c.beginPath(); c.rect(d.x1 - 2, d.y1 - 2, d.x2 - d.x1 + 4, d.y2 - d.y1 + 4); c.clip(); }
      c.globalCompositeOperation = 'destination-in';
      c.drawImage(App.selection.mask, 0, 0);
      c.restore();
    }
    if (this.all) View.invalidate();
    else if (d) View.invalidate(d);
    this.dirty = null;
    this.all = false;
  },
  commit(label) {
    const r = rectToXYWH(this.bbox, App.doc.width, App.doc.height);
    if (!r) { this.cancel(); return; }
    const l = this.layer;
    const before = cropCanvas(l.canvas, r);
    const c = l.canvas.getContext('2d');
    c.save();
    c.globalAlpha = this.alpha;
    c.globalCompositeOperation = this.op;
    c.drawImage(this.canvas, 0, 0);
    c.restore();
    App.preview = null;
    this.layer = null;
    pushLayerChange(label, l, before, r);
  },
  cancel() { App.preview = null; this.layer = null; View.invalidate(); },
  get active() { return !!this.layer; },
};

function makeDab(size, hardness, color) {
  const d = Math.max(1, Math.ceil(size)) + 2;
  const c = createCanvas(d, d);
  const x = c.getContext('2d');
  const r = size / 2, m = d / 2;
  if (hardness >= 100 || size <= 2) {
    x.fillStyle = color;
    x.beginPath();
    x.arc(m, m, Math.max(r, 0.5), 0, Math.PI * 2);
    x.fill();
  } else {
    const g = x.createRadialGradient(m, m, (r * hardness) / 100, m, m, r);
    g.addColorStop(0, color);
    g.addColorStop(1, rgba(color, 0));
    x.fillStyle = g;
    x.beginPath();
    x.arc(m, m, r, 0, Math.PI * 2);
    x.fill();
  }
  return c;
}

function drawBrushCursor(o, v, size, square = false) {
  const p = Tools.pointer;
  if (!p || !Tools.hovering) return;
  const z = v.zoom;
  o.save();
  o.lineWidth = 1 / z;
  if (square) {
    const s = Math.max(1, size), off = Math.floor((s - 1) / 2);
    const x = Math.floor(p.x) - off, y = Math.floor(p.y) - off;
    o.strokeStyle = '#000'; o.strokeRect(x, y, s, s);
    o.strokeStyle = '#fff'; o.strokeRect(x - 1 / z, y - 1 / z, s + 2 / z, s + 2 / z);
  } else {
    const r = Math.max(size / 2, 1 / z);
    o.strokeStyle = '#000'; o.beginPath(); o.arc(p.x, p.y, r, 0, Math.PI * 2); o.stroke();
    o.strokeStyle = '#fff'; o.beginPath(); o.arc(p.x, p.y, r + 1 / z, 0, Math.PI * 2); o.stroke();
  }
  o.restore();
}

function dashedShape(o, v, drawPath) {
  o.save();
  o.lineWidth = 1 / v.zoom;
  o.strokeStyle = '#fff';
  o.beginPath(); drawPath(o); o.stroke();
  o.setLineDash([4 / v.zoom, 4 / v.zoom]);
  o.strokeStyle = '#000';
  o.beginPath(); drawPath(o); o.stroke();
  o.restore();
}

// ---------- Definiciones ----------

function brushLike(id, name, key, icon, eraser) {
  return {
    id, name, key, icon, cursor: 'crosshair', coalesced: true,
    hint: eraser ? 'Mayús+clic: línea recta · [ ] tamaño' : 'Clic derecho: color secundario · Mayús+clic: línea recta · [ ] tamaño',
    options: [
      { type: 'range', key: 'size', label: 'Tamaño', min: 1, max: 500, unit: 'px' },
      { type: 'range', key: 'opacity', label: 'Opacidad', min: 1, max: 100, unit: '%' },
      { type: 'range', key: 'hardness', label: 'Dureza', min: 0, max: 100, unit: '%' },
    ],
    down(p, e) {
      const l = requireLayer();
      if (!l) return false;
      const o = App.opts[id];
      this.dab = makeDab(o.size, o.hardness, eraser ? '#000000' : paintColor(e));
      this.spacing = Math.max(0.5, o.size * 0.1);
      this.rem = 0;
      Stroke.begin(l, eraser ? 'destination-out' : 'source-over', o.opacity / 100);
      if (e.shiftKey && this.lastEnd) {
        this.last = this.lastEnd;
        this.stamp(this.last.x, this.last.y);
        this.lineTo(p);
      } else {
        this.last = p;
        this.stamp(p.x, p.y);
      }
      Stroke.update();
    },
    move(p) { this.lineTo(p); Stroke.update(); },
    up() { this.lastEnd = { ...this.last }; Stroke.commit(name); },
    cancel() { Stroke.cancel(); },
    stamp(x, y) {
      const r = this.dab.width / 2;
      Stroke.ctx.drawImage(this.dab, x - r, y - r);
      Stroke.extend(x - r, y - r, x + r, y + r);
    },
    lineTo(p) {
      const dx = p.x - this.last.x, dy = p.y - this.last.y;
      const dist = Math.hypot(dx, dy);
      if (dist === 0) return;
      let t = this.spacing - this.rem, lastT = null;
      while (t <= dist) {
        this.stamp(this.last.x + (dx * t) / dist, this.last.y + (dy * t) / dist);
        lastT = t;
        t += this.spacing;
      }
      this.rem = lastT === null ? this.rem + dist : dist - lastT;
      this.last = p;
    },
    overlay(o, v) { drawBrushCursor(o, v, App.opts[id].size); },
  };
}

const PencilTool = {
  id: 'pencil', name: 'Lápiz', key: 'N', icon: ICONS.pencil, cursor: 'crosshair', coalesced: true,
  hint: 'Píxeles sin suavizado · Clic derecho: color secundario · Mayús+clic: línea recta',
  options: [
    { type: 'range', key: 'size', label: 'Tamaño', min: 1, max: 100, unit: 'px' },
    { type: 'range', key: 'opacity', label: 'Opacidad', min: 1, max: 100, unit: '%' },
  ],
  down(p, e) {
    const l = requireLayer();
    if (!l) return false;
    Stroke.begin(l, 'source-over', App.opts.pencil.opacity / 100);
    Stroke.ctx.fillStyle = paintColor(e);
    const q = { x: Math.floor(p.x), y: Math.floor(p.y) };
    if (e.shiftKey && this.lastEnd) this.line(this.lastEnd, q); else this.plot(q.x, q.y);
    this.last = q;
    Stroke.update();
  },
  move(p) {
    const q = { x: Math.floor(p.x), y: Math.floor(p.y) };
    this.line(this.last, q);
    this.last = q;
    Stroke.update();
  },
  up() { this.lastEnd = this.last; Stroke.commit('Lápiz'); },
  cancel() { Stroke.cancel(); },
  plot(x, y) {
    const s = App.opts.pencil.size, off = Math.floor((s - 1) / 2);
    Stroke.ctx.fillRect(x - off, y - off, s, s);
    Stroke.extend(x - off, y - off, x - off + s, y - off + s);
  },
  line(a, b) {
    let x0 = a.x, y0 = a.y;
    const x1 = b.x, y1 = b.y;
    const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1, dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.plot(x0, y0);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  },
  overlay(o, v) { drawBrushCursor(o, v, App.opts.pencil.size, true); },
};

// Marca los píxeles de una región parecida al color del punto (x,y).
function regionMarks(d, w, h, sx, sy, tol, contiguous) {
  const marks = new Uint8Array(w * h);
  const i0 = (sy * w + sx) * 4;
  const r0 = d[i0], g0 = d[i0 + 1], b0 = d[i0 + 2], a0 = d[i0 + 3];
  const match = (i) => {
    const j = i * 4;
    return Math.abs(d[j] - r0) <= tol && Math.abs(d[j + 1] - g0) <= tol &&
      Math.abs(d[j + 2] - b0) <= tol && Math.abs(d[j + 3] - a0) <= tol;
  };
  if (!contiguous) {
    for (let i = 0; i < w * h; i++) if (match(i)) marks[i] = 1;
    return marks;
  }
  const stack = [[sx, sy]];
  while (stack.length) {
    const [x, y] = stack.pop();
    const row = y * w;
    if (marks[row + x] || !match(row + x)) continue;
    let lx = x, rx = x;
    while (lx > 0 && !marks[row + lx - 1] && match(row + lx - 1)) lx--;
    while (rx < w - 1 && !marks[row + rx + 1] && match(row + rx + 1)) rx++;
    for (let xx = lx; xx <= rx; xx++) marks[row + xx] = 1;
    for (const ny of [y - 1, y + 1]) {
      if (ny < 0 || ny >= h) continue;
      let inSpan = false;
      for (let xx = lx; xx <= rx; xx++) {
        const ii = ny * w + xx;
        const ok = !marks[ii] && match(ii);
        if (ok && !inSpan) { stack.push([xx, ny]); inSpan = true; } else if (!ok) inSpan = false;
      }
    }
  }
  return marks;
}

function sampleSource(allLayers, layer) {
  return allLayers ? compositeCanvas() : layer.canvas;
}

const FillTool = {
  id: 'fill', name: 'Bote de pintura', key: 'G', icon: ICONS.fill, cursor: 'crosshair',
  hint: 'Rellena zonas de color parecido · Clic derecho: color secundario',
  options: [
    { type: 'range', key: 'tolerance', label: 'Tolerancia', min: 0, max: 255 },
    { type: 'range', key: 'opacity', label: 'Opacidad', min: 1, max: 100, unit: '%' },
    { type: 'check', key: 'contiguous', label: 'Contiguo' },
    { type: 'check', key: 'allLayers', label: 'Todas las capas' },
  ],
  down(p, e) {
    const l = requireLayer();
    if (!l) return false;
    const w = App.doc.width, h = App.doc.height;
    const x = Math.floor(p.x), y = Math.floor(p.y);
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    const o = App.opts.fill;
    const src = sampleSource(o.allLayers, l);
    const marks = regionMarks(src.getContext('2d').getImageData(0, 0, w, h).data, w, h, x, y, o.tolerance, o.contiguous);
    const mdata = App.selection ? App.selection.mask.getContext('2d').getImageData(0, 0, w, h).data : null;
    const before = cloneCanvas(l.canvas);
    const ctx = l.canvas.getContext('2d');
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const { r, g, b } = hexToRgb(paintColor(e));
    const a = o.opacity / 100;
    for (let i = 0; i < w * h; i++) {
      if (!marks[i]) continue;
      let k = a;
      if (mdata) k *= mdata[i * 4 + 3] / 255;
      if (k <= 0) continue;
      const j = i * 4;
      const da = d[j + 3] / 255;
      const oa = k + da * (1 - k);
      d[j] = (r * k + d[j] * da * (1 - k)) / oa;
      d[j + 1] = (g * k + d[j + 1] * da * (1 - k)) / oa;
      d[j + 2] = (b * k + d[j + 2] * da * (1 - k)) / oa;
      d[j + 3] = oa * 255;
    }
    ctx.putImageData(img, 0, 0);
    pushLayerChange('Bote de pintura', l, before);
    return false;
  },
};

const WandTool = {
  id: 'wand', name: 'Varita mágica', key: 'W', icon: ICONS.wand, cursor: 'crosshair',
  hint: 'Selecciona zonas de color parecido · Mayús: añadir · Alt: restar',
  options: [
    { type: 'range', key: 'tolerance', label: 'Tolerancia', min: 0, max: 255 },
    { type: 'check', key: 'contiguous', label: 'Contiguo' },
    { type: 'check', key: 'allLayers', label: 'Todas las capas' },
  ],
  down(p, e) {
    const l = activeLayer();
    if (!l) return false;
    const w = App.doc.width, h = App.doc.height;
    const x = Math.floor(p.x), y = Math.floor(p.y);
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    const o = App.opts.wand;
    const src = sampleSource(o.allLayers, l);
    const marks = regionMarks(src.getContext('2d').getImageData(0, 0, w, h).data, w, h, x, y, o.tolerance, o.contiguous);
    const img = new ImageData(w, h);
    const d = img.data;
    for (let i = 0; i < w * h; i++) {
      if (marks[i]) { const j = i * 4; d[j] = d[j + 1] = d[j + 2] = d[j + 3] = 255; }
    }
    const m = createCanvas(w, h);
    m.getContext('2d').putImageData(img, 0, 0);
    setSelection(m, null, selMode(e));
    return false;
  },
};

function marquee(id, name, key, icon, ellipse) {
  return {
    id, name, key, icon, cursor: 'crosshair',
    hint: 'Mayús: añadir · Alt: restar · Mayús al arrastrar: proporción 1:1 · Ctrl+D: deseleccionar',
    down(p, e) {
      this.mode = selMode(e);
      this.a = { x: Math.round(p.x), y: Math.round(p.y) };
      this.b = this.a;
    },
    move(p, e) {
      let b = { x: Math.round(p.x), y: Math.round(p.y) };
      if (e.shiftKey && this.mode === 'new') {
        const dx = b.x - this.a.x, dy = b.y - this.a.y;
        const s = Math.max(Math.abs(dx), Math.abs(dy));
        b = { x: this.a.x + Math.sign(dx || 1) * s, y: this.a.y + Math.sign(dy || 1) * s };
      }
      this.b = b;
      const r = this.rect();
      UI.setMsg(`${r.w} × ${r.h} px`);
    },
    up() {
      const r = this.rect();
      this.a = null;
      UI.setMsg('');
      if (!r || r.w < 1 || r.h < 1) { if (this.mode === 'new') deselect(); return; }
      const path = new Path2D();
      if (ellipse) path.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2, 0, 0, Math.PI * 2);
      else path.rect(r.x, r.y, r.w, r.h);
      selectPath(path, this.mode);
    },
    cancel() { this.a = null; },
    rect() {
      if (!this.a) return null;
      return { x: Math.min(this.a.x, this.b.x), y: Math.min(this.a.y, this.b.y), w: Math.abs(this.b.x - this.a.x), h: Math.abs(this.b.y - this.a.y) };
    },
    overlay(o, v) {
      const r = this.rect();
      if (!r) return;
      dashedShape(o, v, (c) => {
        if (ellipse) c.ellipse(r.x + r.w / 2, r.y + r.h / 2, Math.max(r.w / 2, 0.1), Math.max(r.h / 2, 0.1), 0, 0, Math.PI * 2);
        else c.rect(r.x, r.y, r.w, r.h);
      });
    },
  };
}

const LassoTool = {
  id: 'lasso', name: 'Lazo', key: 'L', icon: ICONS.lasso, cursor: 'crosshair', coalesced: true,
  hint: 'Dibuja a mano alzada el contorno · Mayús: añadir · Alt: restar',
  down(p, e) { this.mode = selMode(e); this.pts = [p]; },
  move(p) {
    const last = this.pts[this.pts.length - 1];
    if (Math.hypot(p.x - last.x, p.y - last.y) * View.zoom >= 2) this.pts.push(p);
  },
  up() {
    const pts = this.pts;
    this.pts = null;
    if (!pts || pts.length < 3) { if (this.mode === 'new') deselect(); return; }
    const path = new Path2D();
    path.moveTo(pts[0].x, pts[0].y);
    for (const q of pts.slice(1)) path.lineTo(q.x, q.y);
    path.closePath();
    selectPath(path, this.mode);
  },
  cancel() { this.pts = null; },
  overlay(o, v) {
    if (!this.pts) return;
    dashedShape(o, v, (c) => {
      c.moveTo(this.pts[0].x, this.pts[0].y);
      for (const q of this.pts.slice(1)) c.lineTo(q.x, q.y);
    });
  },
};

const MoveTool = {
  id: 'move', name: 'Mover', key: 'V', icon: ICONS.move, cursor: 'move',
  hint: 'Clic en una imagen, figura o texto: asas para cambiar su tamaño (esquinas; Mayús: deformar), estirarla (lados), girarla (círculo) o moverla · Doble clic: tamaño exacto · Con una selección: mueve solo lo seleccionado · Flechas: 1 px (Mayús: 10 px)',
  down(p, e) {
    this.objMode = false;
    if (!App.selection && ObjEdit.down(p, e)) { this.objMode = true; return; }
    if (!App.selection) {   // una imagen normal bajo el cursor: se le ponen asas (sin cambiar sus píxeles) y se agarra
      const img = ObjEdit.imageAt(p);
      if (img && img.locked) { layerEditable(img); return false; }
      if (img && rasterToImageObj(img)) {
        if (App.doc.active !== img.id) App.doc.active = img.id;
        ObjEdit.hidden = false;
        UI.refreshLayers();
        if (ObjEdit.down(p, e)) { this.objMode = true; View.renderOverlay(); return; }
      }
    }
    if (!App.selection && activeLayer()?.obj) { ObjEdit.hidden = true; View.renderOverlay(); return false; }
    const l = requireLayer();
    if (!l) return false;
    if (l.obj) ensureRaster(l);   // mover una parte seleccionada de una imagen con asas la vuelve imagen normal
    this.layer = l;
    this.before = cloneCanvas(l.canvas);
    this.start = p;
    this.dx = 0; this.dy = 0;
    const f = cloneCanvas(l.canvas);
    const lc = l.canvas.getContext('2d');
    if (App.selection) {
      const fc = f.getContext('2d');
      fc.globalCompositeOperation = 'destination-in';
      fc.drawImage(App.selection.mask, 0, 0);
      lc.save();
      lc.globalCompositeOperation = 'destination-out';
      lc.drawImage(App.selection.mask, 0, 0);
      lc.restore();
    } else {
      lc.clearRect(0, 0, l.canvas.width, l.canvas.height);
    }
    this.float = f;
    App.preview = { layerId: l.id, canvas: f, x: 0, y: 0, op: 'source-over', alpha: 1 };
    View.invalidate();
  },
  move(p, e) {
    if (this.objMode) { ObjEdit.move(p, e); return; }
    this.dx = Math.round(p.x - this.start.x);
    this.dy = Math.round(p.y - this.start.y);
    App.preview.x = this.dx;
    App.preview.y = this.dy;
    if (App.selection) App.selOffset = { x: this.dx, y: this.dy };
    UI.setMsg(`Desplazamiento: ${this.dx}, ${this.dy}`);
    View.invalidate();
  },
  up() {
    if (this.objMode) { this.objMode = false; ObjEdit.up(); return; }
    const l = this.layer;
    App.preview = null;
    App.selOffset = null;
    UI.setMsg('');
    if (this.dx || this.dy) {
      l.canvas.getContext('2d').drawImage(this.float, this.dx, this.dy);
      if (App.selection) translateSelection(this.dx, this.dy);
      History.push({ label: 'Mover', steps: [{ t: 'layer', id: l.id, before: this.before, after: cloneCanvas(l.canvas) }] });
      UI.refreshLayers();
    } else {
      l.canvas = this.before;
    }
    this.float = null;
    View.invalidate();
  },
  hoverAt(p) { View.ov.style.cursor = ObjEdit.cursorAt(p) || 'move'; },
  dblclick(e) { objDblclick(e); },
  onKey(e) { return objKeys(e); },
  overlay(o, v) { ObjEdit.overlay(o, v); },
  cancel() {
    if (this.objMode) { this.objMode = false; ObjEdit.cancel(); return; }
    if (!this.layer) return;
    this.layer.canvas = this.before;
    App.preview = null;
    App.selOffset = null;
    this.float = null;
    View.invalidate();
  },
};

function applyCrop() {
  if (!App.cropRect) return;
  const r = App.cropRect;
  App.cropRect = null;
  cropTo(r);
  UI.buildOptions();
}

function cancelCrop() {
  App.cropRect = null;
  View.renderOverlay();
  UI.buildOptions();
}

const CropTool = {
  id: 'crop', name: 'Recortar', key: 'C', icon: ICONS.crop, cursor: 'crosshair',
  hint: 'Arrastra para marcar el área · Arrastra dentro para moverla · Enter o doble clic: aplicar · Esc: cancelar',
  get options() {
    return App.cropRect
      ? [{ type: 'button', label: 'Aplicar recorte', primary: true, action: applyCrop }, { type: 'button', label: 'Cancelar', action: cancelCrop }]
      : [];
  },
  down(p) {
    const r = App.cropRect;
    const q = this.clampPt(p);
    if (r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
      this.moving = { ox: p.x - r.x, oy: p.y - r.y };
    } else {
      this.moving = null;
      this.a = q;
      App.cropRect = null;
    }
  },
  move(p) {
    if (this.moving) {
      const r = App.cropRect;
      r.x = Math.round(clamp(p.x - this.moving.ox, 0, App.doc.width - r.w));
      r.y = Math.round(clamp(p.y - this.moving.oy, 0, App.doc.height - r.h));
    } else {
      const b = this.clampPt(p);
      App.cropRect = { x: Math.min(this.a.x, b.x), y: Math.min(this.a.y, b.y), w: Math.abs(b.x - this.a.x), h: Math.abs(b.y - this.a.y) };
    }
    UI.setMsg(`${App.cropRect.w} × ${App.cropRect.h} px`);
  },
  up() {
    if (App.cropRect && (App.cropRect.w < 2 || App.cropRect.h < 2)) App.cropRect = null;
    this.moving = null;
    UI.buildOptions();
  },
  dblclick() { applyCrop(); },
  deactivate() { App.cropRect = null; },
  clampPt(p) { return { x: Math.round(clamp(p.x, 0, App.doc.width)), y: Math.round(clamp(p.y, 0, App.doc.height)) }; },
  overlay(o, v) {
    const r = App.cropRect;
    if (!r) return;
    o.save();
    o.fillStyle = 'rgba(0,0,0,.55)';
    o.beginPath();
    o.rect(0, 0, App.doc.width, App.doc.height);
    o.rect(r.x, r.y, r.w, r.h);
    o.fill('evenodd');
    o.lineWidth = 1 / v.zoom;
    o.strokeStyle = 'rgba(255,255,255,.35)';
    o.beginPath();
    for (let i = 1; i < 3; i++) {
      o.moveTo(r.x + (r.w * i) / 3, r.y); o.lineTo(r.x + (r.w * i) / 3, r.y + r.h);
      o.moveTo(r.x, r.y + (r.h * i) / 3); o.lineTo(r.x + r.w, r.y + (r.h * i) / 3);
    }
    o.stroke();
    o.strokeStyle = '#fff';
    o.lineWidth = 1.5 / v.zoom;
    o.strokeRect(r.x, r.y, r.w, r.h);
    o.restore();
  },
};

const GradientTool = {
  id: 'gradient', name: 'Degradado', key: 'Q', icon: ICONS.gradient, cursor: 'crosshair',
  hint: 'Arrastra para trazar el degradado · Mayús: ángulos de 45° · Clic derecho: invierte colores',
  options: [
    { type: 'select', key: 'type', label: 'Tipo', options: [['linear', 'Lineal'], ['radial', 'Radial']] },
    { type: 'select', key: 'mode', label: 'Colores', options: [['colors', 'Principal → Secundario'], ['transparent', 'Principal → Transparente']] },
    { type: 'range', key: 'opacity', label: 'Opacidad', min: 1, max: 100, unit: '%' },
  ],
  down(p, e) {
    const l = requireLayer();
    if (!l) return false;
    this.c1 = paintColor(e);
    this.c2 = otherColor(e);
    this.a = p; this.b = p; this.moved = false;
    Stroke.begin(l, 'source-over', App.opts.gradient.opacity / 100);
  },
  move(p, e) {
    this.b = e.shiftKey ? snap45(this.a, p) : p;
    this.moved = true;
    this.draw();
  },
  draw() {
    const o = App.opts.gradient, { a, b } = this, c = Stroke.ctx;
    Stroke.clear();
    let g;
    if (o.type === 'radial') g = c.createRadialGradient(a.x, a.y, 0, a.x, a.y, Math.max(0.1, Math.hypot(b.x - a.x, b.y - a.y)));
    else g = c.createLinearGradient(a.x, a.y, b.x, b.y);
    g.addColorStop(0, this.c1);
    g.addColorStop(1, o.mode === 'transparent' ? rgba(this.c1, 0) : this.c2);
    c.fillStyle = g;
    c.fillRect(0, 0, App.doc.width, App.doc.height);
    Stroke.full();
    Stroke.update();
  },
  up() {
    if (this.moved) Stroke.commit('Degradado'); else Stroke.cancel();
    this.a = null;
  },
  cancel() { Stroke.cancel(); this.a = null; },
  overlay(o, v) {
    if (!this.a || !this.moved) return;
    o.save();
    o.lineWidth = 1.5 / v.zoom;
    o.strokeStyle = '#fff';
    o.beginPath(); o.moveTo(this.a.x, this.a.y); o.lineTo(this.b.x, this.b.y); o.stroke();
    for (const q of [this.a, this.b]) {
      o.fillStyle = '#fff'; o.beginPath(); o.arc(q.x, q.y, 4 / v.zoom, 0, Math.PI * 2); o.fill();
      o.strokeStyle = '#000'; o.lineWidth = 1 / v.zoom; o.stroke();
    }
    o.restore();
  },
};

const ShapeTool = {
  id: 'shape', name: 'Formas', key: 'U', icon: ICONS.shape, cursor: 'crosshair',
  hint: 'Mayús: proporción 1:1 (líneas a 45°) · Relleno = color principal · Contorno = secundario en "Relleno + contorno"',
  options: [
    { type: 'select', key: 'shape', label: 'Forma', options: [['rect', 'Rectángulo'], ['rounded', 'Rect. redondeado'], ['ellipse', 'Elipse'], ['line', 'Línea']] },
    { type: 'select', key: 'style', label: 'Estilo', options: [['fill', 'Relleno'], ['stroke', 'Contorno'], ['both', 'Relleno + contorno']] },
    { type: 'range', key: 'lineWidth', label: 'Grosor', min: 1, max: 100, unit: 'px' },
    { type: 'range', key: 'radius', label: 'Radio', min: 0, max: 200, unit: 'px' },
    { type: 'range', key: 'opacity', label: 'Opacidad', min: 1, max: 100, unit: '%' },
  ],
  down(p, e) {
    const l = requireLayer();
    if (!l) return false;
    const o = App.opts.shape;
    this.a = p; this.b = p; this.moved = false;
    this.fillC = paintColor(e);
    this.strokeC = o.style === 'both' ? otherColor(e) : paintColor(e);
    Stroke.begin(l, 'source-over', o.opacity / 100);
  },
  move(p, e) {
    const o = App.opts.shape;
    let b = p;
    if (e.shiftKey) {
      if (o.shape === 'line') b = snap45(this.a, p);
      else {
        const dx = p.x - this.a.x, dy = p.y - this.a.y, s = Math.max(Math.abs(dx), Math.abs(dy));
        b = { x: this.a.x + Math.sign(dx || 1) * s, y: this.a.y + Math.sign(dy || 1) * s };
      }
    }
    this.b = b;
    this.moved = true;
    this.draw();
  },
  draw() {
    const o = App.opts.shape, c = Stroke.ctx, { a, b } = this, lw = o.lineWidth;
    Stroke.clear();
    c.save();
    c.lineWidth = lw;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.fillStyle = this.fillC;
    c.strokeStyle = this.strokeC;
    if (o.shape === 'line') {
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    } else {
      const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
      const path = new Path2D();
      if (o.shape === 'ellipse') path.ellipse(x + w / 2, y + h / 2, Math.max(w / 2, 0.1), Math.max(h / 2, 0.1), 0, 0, Math.PI * 2);
      else if (o.shape === 'rounded') path.roundRect(x, y, w, h, Math.min(o.radius, w / 2, h / 2));
      else path.rect(x, y, w, h);
      if (o.style !== 'stroke') c.fill(path);
      if (o.style !== 'fill') c.stroke(path);
    }
    c.restore();
    Stroke.extend(a.x - lw, a.y - lw, b.x + lw, b.y + lw);
    Stroke.extend(b.x - lw, b.y - lw, a.x + lw, a.y + lw);
    Stroke.update();
  },
  up() {
    if (this.moved) Stroke.commit('Forma'); else Stroke.cancel();
  },
  cancel() { Stroke.cancel(); },
};

function drawText(ctx, text, x, y, o, color) {
  ctx.save();
  ctx.font = `${o.italic ? 'italic ' : ''}${o.bold ? 'bold ' : ''}${o.size}px "${o.font}"`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';
  const lines = String(text).split('\n');
  const lh = o.size * 1.2;
  const widths = lines.map((s) => ctx.measureText(s).width);
  const maxW = Math.max(0, ...widths);
  lines.forEach((s, i) => {
    let dx = 0;
    if (o.align === 'center') dx = (maxW - widths[i]) / 2;
    else if (o.align === 'right') dx = maxW - widths[i];
    ctx.fillText(s, x + dx, y + i * lh);
  });
  ctx.restore();
}

// Ventana de texto. pos: punto donde empieza un texto nuevo; edit: capa-objeto de texto que se edita.
function openTextDialog(pos, edit = null) {
  if (!App.doc) return;
  if (edit && !layerEditable(edit)) return;
  const o = App.opts.text;
  const prev = edit ? objClone(edit.obj) : null;
  const sb = edit ? structSnap() : null, before = edit ? cloneCanvas(edit.canvas) : null;
  const preview = edit ? null : activeLayer();
  const build = (v) => {
    const ob = {
      kind: 'text', text: v.text || '', font: v.font, size: v.size, bold: v.bold, italic: v.italic, align: v.align,
      color: parseColorCode(v.color) || prev?.color || App.colors.primary, rot: prev?.rot || 0,
    };
    const sz = objTextSize(ob);
    ob.w = sz.w; ob.h = sz.h;
    if (prev) { ob.cx = prev.cx; ob.cy = prev.cy; } else { ob.cx = pos.x + sz.w / 2; ob.cy = pos.y + sz.h / 2; }
    return ob;
  };
  const render = (v) => {
    if (edit) { edit.obj = build(v); renderObjLayer(edit); View.invalidate(); return; }
    if (!preview) return;
    Stroke.begin(preview, 'source-over', 1);
    renderObjLayer({ canvas: Stroke.canvas, obj: build(v) });
    View.invalidate();
  };
  const src = prev || o;
  Dialog.open({
    title: edit ? 'Editar texto' : 'Texto', preview: true, width: 420,
    fields: [
      { type: 'textarea', key: 'text', label: 'Texto', value: prev ? prev.text : '' },
      { type: 'select', key: 'font', label: 'Fuente', options: FONTS.map((f) => [f, f]), value: src.font },
      { type: 'range', key: 'size', label: 'Tamaño', min: 6, max: 600, value: Math.round(src.size), unit: 'px' },
      { type: 'check', key: 'bold', label: 'Negrita', value: src.bold },
      { type: 'check', key: 'italic', label: 'Cursiva', value: src.italic },
      { type: 'select', key: 'align', label: 'Alineación', options: [['left', 'Izquierda'], ['center', 'Centro'], ['right', 'Derecha']], value: src.align },
      { type: 'text', key: 'color', label: 'Color (código)', value: prev ? prev.color : App.colors.primary },
      { type: 'info', html: '<span class="muted">El texto queda editable: con Mover (V) o Texto (T) haz clic en él para moverlo, escalarlo o girarlo, y doble clic (o clic con Texto) para cambiarlo.</span>' },
    ],
    onChange: render,
    onOk: (v) => {
      if (!edit) Stroke.cancel();
      Object.assign(o, { font: v.font, size: v.size, bold: v.bold, italic: v.italic, align: v.align });
      UI.buildOptions();
      const label = (t) => 'Texto: ' + t.trim().split('\n')[0].slice(0, 20);
      if (edit) {
        if (!v.text.trim()) { edit.obj = prev; renderObjLayer(edit); View.invalidate(); return; }
        edit.obj = build(v);
        edit.name = label(v.text);
        renderObjLayer(edit);
        History.push({ label: 'Editar texto', steps: [{ t: 'struct', before: sb, after: structSnap() }, { t: 'layer', id: edit.id, before, after: cloneCanvas(edit.canvas) }] });
        View.invalidate();
        UI.refreshLayers();
        ObjEdit.hidden = false;
        return;
      }
      if (!v.text.trim()) return;
      transact('Texto', () => {
        const nl = newLayer(label(v.text));
        nl.obj = build(v);
        renderObjLayer(nl);
        insertAbove(nl);
      });
      ObjEdit.hidden = false;
    },
    onCancel: () => {
      if (edit) { edit.obj = prev; renderObjLayer(edit); View.invalidate(); } else Stroke.cancel();
    },
  });
}

const TextTool = {
  id: 'text', name: 'Texto', key: 'T', icon: ICONS.text, cursor: 'text',
  hint: 'Clic: texto nuevo (en su propia capa) · Clic en un texto: editarlo · Arrastra sus asas: tamaño y giro',
  options: [
    { type: 'select', key: 'font', label: 'Fuente', options: FONTS.map((f) => [f, f]) },
    { type: 'range', key: 'size', label: 'Tamaño', min: 6, max: 400, unit: 'px' },
    { type: 'check', key: 'bold', label: 'Negrita' },
    { type: 'check', key: 'italic', label: 'Cursiva' },
  ],
  down(p, e) {
    this.objMode = false;
    this.pos = null;
    if (ObjEdit.down(p, e, { kind: 'text' })) { this.objMode = true; return; }
    this.pos = { x: Math.round(p.x), y: Math.round(p.y) };
  },
  move(p, e) { if (this.objMode) ObjEdit.move(p, e); },
  up() {
    if (this.objMode) {
      this.objMode = false;
      const d = ObjEdit.up();
      if (d && !d.moved && d.part === 'in') setTimeout(() => openTextDialog(null, d.l), 0);
      return;
    }
    const pos = this.pos;
    this.pos = null;
    if (pos) setTimeout(() => openTextDialog(pos), 0);
  },
  cancel() { if (this.objMode) { this.objMode = false; ObjEdit.cancel(); } },
  hoverAt(p) {
    const l = ObjEdit.pickAt(p, 'text');
    View.ov.style.cursor = (activeLayer()?.obj?.kind === 'text' && ObjEdit.cursorAt(p)) || (l ? 'pointer' : 'text');
  },
  onKey(e) { return objKeys(e); },
  overlay(o, v) { if (activeLayer()?.obj?.kind === 'text') ObjEdit.overlay(o, v); },
};

const EyedropperTool = {
  id: 'eyedropper', name: 'Cuentagotas', key: 'I', icon: ICONS.eyedropper, cursor: 'crosshair',
  hint: 'Clic: color principal · Clic derecho o Alt+clic: color secundario · El código del color aparece abajo y en el panel Muestras',
  get options() {
    return [
      { type: 'select', key: 'source', label: 'Muestrear', options: [['comp', 'Todas las capas'], ['layer', 'Capa actual']] },
      { type: 'button', label: '💧 Tomar de la pantalla', action: async () => { const c = await pickScreenColor(); if (c) { App.colors.primary = c; RecentColors.add(c); UI.refreshColors(); UI.setMsg('Color: ' + c); } } },
      { type: 'button', label: 'Copiar código', action: () => navigator.clipboard?.writeText(App.colors.primary).then(() => toast('Copiado: ' + App.colors.primary)).catch(() => {}) },
    ];
  },
  down(p, e) { this.secondary = e.button === 2 || e.altKey; this.pick(p); },
  up() { RecentColors.add(this.secondary ? App.colors.secondary : App.colors.primary); },
  move(p) { this.pick(p); },
  pick(p) {
    const x = Math.floor(p.x), y = Math.floor(p.y);
    if (x < 0 || y < 0 || x >= App.doc.width || y >= App.doc.height) return;
    let src;
    if (App.opts.eyedropper.source === 'layer') src = activeLayer()?.canvas;
    else { if (View.compDirty) View.buildComp(); else if (View.dirtyRect) View.buildComp(View.dirtyRect); src = View.comp; }
    if (!src) return;
    // Se lee a través de un lienzo de 1 píxel: leer directamente de la imagen grande haría que el navegador
    // la pasara a la CPU y el pincel volvería a ir lento.
    if (!this.px) this.px = createCanvas(1, 1).getContext('2d', { willReadFrequently: true });
    this.px.globalCompositeOperation = 'copy';
    this.px.drawImage(src, x, y, 1, 1, 0, 0, 1, 1);
    const d = this.px.getImageData(0, 0, 1, 1).data;
    if (d[3] === 0) return;
    const hex = rgbToHex(d[0], d[1], d[2]);
    if (this.secondary) App.colors.secondary = hex; else App.colors.primary = hex;
    UI.refreshColors();
    UI.setMsg(`${this.secondary ? 'Color secundario' : 'Color'}: ${hex}  ·  RGB ${d[0]}, ${d[1]}, ${d[2]}`);
  },
};

const HandTool = {
  id: 'hand', name: 'Mano', key: 'H', icon: ICONS.hand, cursor: 'grab',
  hint: 'Arrastra para desplazarte · También: mantén Espacio o usa el botón central del ratón',
  down(p, e) { this.s = { x: e.clientX, y: e.clientY, px: View.panX, py: View.panY }; View.ov.style.cursor = 'grabbing'; },
  move(p, e) {
    View.panX = this.s.px + e.clientX - this.s.x;
    View.panY = this.s.py + e.clientY - this.s.y;
    View.render();
  },
  up() { View.ov.style.cursor = 'grab'; },
};

const ZoomTool = {
  id: 'zoom', name: 'Zoom', key: 'Z', icon: ICONS.zoom, cursor: 'zoom-in',
  hint: 'Clic: acercar · Alt+clic o clic derecho: alejar · Rueda del ratón: zoom en cualquier herramienta',
  down(p, e) {
    const r = View.ov.getBoundingClientRect();
    View.zoomStep(e.altKey || e.button === 2 ? -1 : 1, e.clientX - r.left, e.clientY - r.top);
    return false;
  },
};

// ---------- Línea curvable (como en los programas de animación clásicos) ----------
// Se trazan líneas rectas que quedan editables: arrastrar el medio de una línea la curva,
// arrastrar desde un extremo traza otra línea unida, Alt+arrastrar un extremo lo mueve (y con él
// las líneas unidas) y Ctrl+arrastrar sobre una línea crea una esquina.
// Enter (o cambiar de herramienta) las pinta en la capa; Esc las descarta.

function lnQuad(a, c, b, t) {
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
}
const lnCtrl = (s) => s.c || { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 };

const LineTool = {
  id: 'line', name: 'Línea curvable', key: 'K', cursor: 'crosshair',
  icon: svg('<path d="M3 19C7 5 17 5 21 19"/><circle cx="3" cy="19" r="1.6"/><circle cx="21" cy="19" r="1.6"/>'),
  hint: 'Arrastra: línea recta (desde un extremo, sigue unida) · Arrastra una línea: curvarla · Ctrl+arrastrar: esquina · Alt+arrastrar un extremo: moverlo · Doble clic: enderezar · Supr: borrar · Ctrl+Z: deshacer · Enter: aplicar · Esc: descartar',
  pts: [], segs: [], undo: [], hover: null, sel: null, drag: null, box: null,

  get options() {
    const base = [
      { type: 'range', key: 'width', label: 'Grosor', min: 1, max: 100, unit: 'px' },
      { type: 'range', key: 'opacity', label: 'Opacidad', min: 1, max: 100, unit: '%' },
      { type: 'check', key: 'snap', label: 'Unir extremos' },
    ];
    if (!this.segs.length) return base;
    return [
      { type: 'button', label: `Aplicar ${this.segs.length === 1 ? 'la línea' : `${this.segs.length} líneas`} (Enter)`, primary: true, action: () => this.commit() },
      { type: 'button', label: 'Descartar', action: () => this.discard() },
      ...base,
    ];
  },

  // ----- estado -----
  snapshot() {
    return { pts: this.pts.map((p) => ({ x: p.x, y: p.y })), segs: this.segs.map((s) => ({ a: this.pts.indexOf(s.a), b: this.pts.indexOf(s.b), c: s.c ? { ...s.c } : null })) };
  },
  restore(st) {
    this.pts = st.pts.map((p) => ({ ...p }));
    this.segs = st.segs.map((s) => ({ a: this.pts[s.a], b: this.pts[s.b], c: s.c ? { ...s.c } : null }));
    this.hover = this.sel = null;
  },
  remember() { this.undo.push(this.snapshot()); if (this.undo.length > 200) this.undo.shift(); },
  tol() { return 7 / View.zoom; },

  hitPoint(p) {
    let best = null, bd = this.tol();
    for (const q of this.pts) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d <= bd) { bd = d; best = q; } }
    return best;
  },
  // Línea más cercana a p: {seg, t, d}
  hitSeg(p, tol = this.tol() + (App.opts.line.width / 2)) {
    let best = null;
    for (const s of this.segs) {
      const c = lnCtrl(s);
      let prev = s.a, prevT = 0;
      for (let i = 1; i <= 32; i++) {
        const t = i / 32, q = lnQuad(s.a, c, s.b, t);
        const dx = q.x - prev.x, dy = q.y - prev.y, L2 = dx * dx + dy * dy;
        const k = L2 ? clamp(((p.x - prev.x) * dx + (p.y - prev.y) * dy) / L2, 0, 1) : 0;
        const d = Math.hypot(p.x - (prev.x + dx * k), p.y - (prev.y + dy * k));
        if (d <= tol && (!best || d < best.d)) best = { seg: s, t: prevT + (t - prevT) * k, d };
        prev = q; prevT = t;
      }
    }
    return best;
  },
  // Un punto existente cerca (para unir líneas) o uno nuevo.
  pointAt(p, except) {
    if (App.opts.line.snap) {
      const q = this.hitPoint(p);
      if (q && q !== except) return q;
    }
    const n = { x: p.x, y: p.y };
    this.pts.push(n);
    return n;
  },
  cleanup() {
    this.segs = this.segs.filter((s) => s.a !== s.b && Math.hypot(s.a.x - s.b.x, s.a.y - s.b.y) > 0.5);
    const used = new Set(this.segs.flatMap((s) => [s.a, s.b]));
    this.pts = this.pts.filter((q) => used.has(q));
  },

  // ----- dibujo en la capa (vista previa real, con el color y la opacidad finales) -----
  ensureStroke() {
    const l = Stroke.active && App.layers.get(Stroke.layer.id) === Stroke.layer ? Stroke.layer : requireLayer();
    if (!l) return false;
    if (!Stroke.active || Stroke.layer !== l) Stroke.begin(l, 'source-over', App.opts.line.opacity / 100);
    Stroke.alpha = App.opts.line.opacity / 100;
    if (App.preview) App.preview.alpha = Stroke.alpha;
    return true;
  },
  redraw() {
    if (!this.segs.length && !Stroke.active) return;
    if (!this.ensureStroke()) return;
    const o = App.opts.line, c = Stroke.ctx, w = o.width;
    const old = this.box;
    if (old) c.clearRect(old.x1, old.y1, old.x2 - old.x1, old.y2 - old.y1);
    const box = emptyRect();
    c.save();
    c.strokeStyle = App.colors.primary;
    c.lineWidth = w;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    for (const s of this.segs) {
      c.moveTo(s.a.x, s.a.y);
      if (s.c) c.quadraticCurveTo(s.c.x, s.c.y, s.b.x, s.b.y); else c.lineTo(s.b.x, s.b.y);
      for (const q of [s.a, s.b, lnCtrl(s)]) rectExtend(box, q.x - w, q.y - w, q.x + w, q.y + w);
    }
    c.stroke();
    c.restore();
    const has = box.x2 > box.x1;
    this.box = has ? { x1: Math.floor(box.x1 - 2), y1: Math.floor(box.y1 - 2), x2: Math.ceil(box.x2 + 2), y2: Math.ceil(box.y2 + 2) } : null;
    Stroke.bbox = has ? { ...this.box } : emptyRect();
    const u = old && this.box ? { x1: Math.min(old.x1, this.box.x1), y1: Math.min(old.y1, this.box.y1), x2: Math.max(old.x2, this.box.x2), y2: Math.max(old.y2, this.box.y2) } : (old || this.box);
    Stroke.dirty = u;
    Stroke.all = false;
    Stroke.update();
  },

  // ----- ratón -----
  down(p, e) {
    if (!this.segs.length && !requireLayer()) return false;
    const pt = this.hitPoint(p);
    const hs = pt ? null : this.hitSeg(p);
    this.remember();
    if (pt && e.altKey) {
      this.drag = { kind: 'point', q: pt, ox: p.x - pt.x, oy: p.y - pt.y };
    } else if (hs && (e.ctrlKey || e.metaKey)) {
      // Esquina: partir la línea en dos por el punto y arrastrar el punto nuevo
      const s = hs.seg, c = lnCtrl(s), t = hs.t, m = lnQuad(s.a, c, s.b, t);
      const np = { x: m.x, y: m.y };
      this.pts.push(np);
      const s2 = { a: np, b: s.b, c: null };
      if (s.c) {
        // Partir la curva cuadrática (de Casteljau)
        const c1 = { x: s.a.x + (c.x - s.a.x) * t, y: s.a.y + (c.y - s.a.y) * t };
        const c2 = { x: c.x + (s.b.x - c.x) * t, y: c.y + (s.b.y - c.y) * t };
        s.c = c1; s2.c = c2;
      }
      s.b = np;
      this.segs.splice(this.segs.indexOf(s) + 1, 0, s2);
      this.sel = s2;
      this.drag = { kind: 'point', q: np, ox: p.x - np.x, oy: p.y - np.y };
    } else if (hs) {
      // Curvar: la línea pasa por el ratón en el punto donde se agarró
      this.sel = hs.seg;
      this.drag = { kind: 'bend', seg: hs.seg, t: clamp(hs.t, 0.12, 0.88) };
    } else {
      const a = pt || this.pointAt(p);
      const b = { x: a.x, y: a.y };
      this.pts.push(b);
      const s = { a, b, c: null };
      this.segs.push(s);
      this.sel = s;
      this.drag = { kind: 'new', seg: s, a };
    }
    this.redraw();
    UI.buildOptions();
  },
  move(p, e) {
    const d = this.drag;
    if (!d) return;
    if (d.kind === 'point') {
      const q = d.q, nx = p.x - d.ox, ny = p.y - d.oy, dx = nx - q.x, dy = ny - q.y;
      // Las curvas unidas a este punto se deforman con él (su punto de control se mueve la mitad)
      for (const s of this.segs) if (s.c && (s.a === q || s.b === q)) { s.c.x += dx / 2; s.c.y += dy / 2; }
      q.x = nx; q.y = ny;
    } else if (d.kind === 'bend') {
      const s = d.seg, t = d.t, u = 1 - t;
      s.c = { x: (p.x - u * u * s.a.x - t * t * s.b.x) / (2 * u * t), y: (p.y - u * u * s.a.y - t * t * s.b.y) / (2 * u * t) };
    } else if (d.kind === 'new') {
      const end = e.shiftKey ? snap45(d.a, p) : p;
      d.seg.b.x = end.x; d.seg.b.y = end.y;
    }
    this.redraw();
  },
  up(p) {
    const d = this.drag;
    this.drag = null;
    if (d && d.kind === 'new') {
      // Unir el final a un punto existente si se soltó encima de él
      const b = d.seg.b;
      if (App.opts.line.snap) {
        const q = this.pts.find((x) => x !== b && x !== d.seg.a && Math.hypot(x.x - b.x, x.y - b.y) <= this.tol());
        if (q) { d.seg.b = q; }
      }
    } else if (d && d.kind === 'point' && App.opts.line.snap) {
      // Soltar un extremo sobre otro los une
      const q = d.q, other = this.pts.find((x) => x !== q && Math.hypot(x.x - q.x, x.y - q.y) <= this.tol());
      if (other) for (const s of this.segs) { if (s.a === q) s.a = other; if (s.b === q) s.b = other; }
    }
    this.cleanup();
    if (this.undo.length && JSON.stringify(this.undo[this.undo.length - 1]) === JSON.stringify(this.snapshot())) this.undo.pop();
    this.redraw();
    if (!this.segs.length) this.discard(true);
    UI.buildOptions();
  },
  cancel() {
    if (this.undo.length) this.restore(this.undo.pop());
    this.drag = null;
    this.redraw();
  },
  hoverAt(p, e) {
    const pt = this.hitPoint(p);
    const hs = pt ? null : this.hitSeg(p);
    this.hover = pt ? { point: pt } : hs ? { seg: hs.seg } : null;
    View.ov.style.cursor = pt ? (e.altKey ? 'move' : 'crosshair') : hs ? (e.ctrlKey ? 'cell' : 'grab') : 'crosshair';
  },
  dblclick(e) {
    const hs = this.hitSeg(View.toDoc(e.clientX, e.clientY));
    if (!hs || !hs.seg.c) return;
    this.remember();
    hs.seg.c = null;
    this.redraw();
  },
  onKey(e) {
    if (!this.segs.length) return false;
    if (e.key === 'Enter') { this.commit(); return true; }
    if (e.key === 'Escape') { this.discard(); return true; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && (this.sel || this.hover?.seg)) {
      this.remember();
      const s = this.hover?.seg || this.sel;
      this.segs = this.segs.filter((x) => x !== s);
      this.sel = this.hover = null;
      this.cleanup();
      this.redraw();
      if (!this.segs.length) this.discard(true);
      UI.buildOptions();
      return true;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      if (this.undo.length) { this.restore(this.undo.pop()); this.redraw(); if (!this.segs.length) this.discard(true); UI.buildOptions(); }
      return true;
    }
    if (e.key === 'Control') { if (this.hover?.seg) View.ov.style.cursor = 'cell'; return false; }
    return false;
  },
  optionChanged() { if (this.segs.length) this.redraw(); },

  // ----- aplicar / descartar -----
  commit() {
    if (!this.segs.length) return;
    if (!Stroke.active || !App.doc || !App.layers.has(Stroke.layer.id)) { this.discard(true); return; }
    this.redraw();
    const n = this.segs.length;
    Stroke.commit(n === 1 ? 'Línea' : `${n} líneas`);
    this.reset();
    UI.buildOptions();
    View.renderOverlay();
  },
  discard(silent) {
    if (Stroke.active) Stroke.cancel();
    const had = this.segs.length;
    this.reset();
    if (had && !silent) toast('Líneas descartadas');
    UI.buildOptions();
    View.renderOverlay();
  },
  reset() { this.pts = []; this.segs = []; this.undo = []; this.hover = this.sel = this.drag = null; this.box = null; },
  deactivate() { this.commit(); },

  overlay(o, v) {
    if (!this.segs.length) return;
    const z = v.zoom;
    o.save();
    o.lineCap = 'round';
    // Solo se resalta la línea bajo el ratón (o la que se está editando), para ver bien el trazo real al calcar.
    for (const s of this.segs) {
      const on = s === this.hover?.seg || s === this.drag?.seg;
      if (!on) continue;
      o.lineWidth = 1.5 / z;
      o.strokeStyle = 'rgba(47,140,255,.9)';
      o.beginPath();
      o.moveTo(s.a.x, s.a.y);
      if (s.c) o.quadraticCurveTo(s.c.x, s.c.y, s.b.x, s.b.y); else o.lineTo(s.b.x, s.b.y);
      o.stroke();
    }
    const r = 3 / z;
    for (const q of this.pts) {
      const on = q === this.hover?.point || q === this.drag?.q;
      o.fillStyle = on ? '#2f8cff' : '#fff';
      o.strokeStyle = '#2f8cff';
      o.lineWidth = 1.5 / z;
      o.fillRect(q.x - r, q.y - r, r * 2, r * 2);
      o.strokeRect(q.x - r, q.y - r, r * 2, r * 2);
    }
    o.restore();
  },
};

// ---------- Figuras (calendario, informe, herramientas, árboles, cintas, iconos…) ----------

const figById = (id) => FIGURES.find((f) => f.id === id) || FIGURES[0];

const FigureTool = {
  id: 'figure', name: 'Figuras', key: 'F', cursor: 'crosshair',
  icon: svg('<rect x="3" y="4" width="10" height="9" rx="1.5"/><path d="M3 7h10M6 3v2M10 3v2"/><path d="M17 21v-4"/><circle cx="17" cy="13" r="4"/>'),
  hint: 'Arrastra para colocar la figura (Mayús: deformarla) · Clic: tamaño normal · «Elegir figura…»: galería',

  get options() {
    const f = figById(App.opts.figure.fig);
    return [
      { type: 'button', label: `Elegir figura… (${f.name})`, primary: true, action: () => openFigureGallery() },
      { type: 'button', label: 'Colocar en el centro', action: () => this.placeCenter() },
      { type: 'select', key: 'mode', label: 'Colores', options: [['orig', 'Originales'], ['mine', 'Mis colores']] },
      { type: 'range', key: 'opacity', label: 'Opacidad', min: 1, max: 100, unit: '%' },
      { type: 'check', key: 'newLayer', label: 'En una capa nueva' },
    ];
  },
  fig() { return figById(App.opts.figure.fig); },
  // Tamaño por defecto: un tercio del lado menor de la imagen, con la proporción de la figura
  defaultRect(cx, cy) {
    const [fw, fh] = this.fig().size, k = (Math.min(App.doc.width, App.doc.height) * 0.33) / Math.max(fw, fh);
    return { x: cx - (fw * k) / 2, y: cy - (fh * k) / 2, w: fw * k, h: fh * k };
  },
  targetLayer() {
    if (App.opts.figure.newLayer) { const l = activeLayer(); if (!l) toast('No hay ninguna capa activa'); return l; }
    return requireLayer();
  },
  render(r) {
    // Se dibuja aparte y luego se pega: algunas figuras recortan huecos y no deben borrar la capa
    const w = Math.max(1, Math.ceil(r.w) + 4), h = Math.max(1, Math.ceil(r.h) + 4);
    if (!this.tmp || this.tmp.width < w || this.tmp.height < h) this.tmp = createCanvas(Math.max(w, this.tmp?.width || 0), Math.max(h, this.tmp?.height || 0));
    const tc = this.tmp.getContext('2d');
    tc.setTransform(1, 0, 0, 1, 0, 0);
    tc.clearRect(0, 0, this.tmp.width, this.tmp.height);
    drawFigure(tc, this.fig(), 2, 2, r.w, r.h, App.opts.figure.mode);
    return { canvas: this.tmp, x: r.x - 2, y: r.y - 2, w, h };
  },
  down(p, e) {
    this.objMode = false;
    if (ObjEdit.down(p, e)) { this.objMode = true; return; }
    this.deselectOnly = ObjEdit.shown();
    const l = this.targetLayer();
    if (!l) return false;
    this.layer = l;
    this.a = p;
    this.rect = null;
    Stroke.begin(l, 'source-over', App.opts.figure.opacity / 100);
  },
  move(p, e) {
    if (this.objMode) { ObjEdit.move(p, e); return; }
    const a = this.a;
    let w = p.x - a.x, h = p.y - a.y;
    if (!e.shiftKey) {
      // Mantener la proporción de la figura
      const [fw, fh] = this.fig().size, k = Math.max(Math.abs(w) / fw, Math.abs(h) / fh);
      w = Math.sign(w || 1) * fw * k; h = Math.sign(h || 1) * fh * k;
    }
    this.rect = { x: Math.min(a.x, a.x + w), y: Math.min(a.y, a.y + h), w: Math.abs(w), h: Math.abs(h) };
    this.preview();
  },
  preview() {
    const r = this.rect;
    Stroke.clear();
    if (r && r.w > 1 && r.h > 1) {
      const out = this.render(r);
      Stroke.ctx.drawImage(out.canvas, 0, 0, out.w, out.h, out.x, out.y, out.w, out.h);
      Stroke.extend(out.x, out.y, out.x + out.w, out.y + out.h);
    }
    Stroke.update();
  },
  up(p) {
    if (this.objMode) { this.objMode = false; ObjEdit.up(); return; }
    if (!this.rect || this.rect.w < 6 || this.rect.h < 6) {
      // Un clic fuera de la figura seleccionada solo la deselecciona (para poner otra, clic de nuevo o arrastra)
      if (this.deselectOnly) { Stroke.cancel(); this.rect = null; ObjEdit.hidden = true; View.renderOverlay(); return; }
      this.rect = this.defaultRect(p.x, p.y); this.preview();
    }
    this.commit();
  },
  cancel() { if (this.objMode) { this.objMode = false; ObjEdit.cancel(); return; } Stroke.cancel(); this.rect = null; },
  hoverAt(p) { View.ov.style.cursor = ObjEdit.cursorAt(p) || 'crosshair'; },
  dblclick(e) { objDblclick(e); },
  onKey(e) { return objKeys(e); },
  placeCenter() {
    if (!App.doc) return;
    const l = this.targetLayer();
    if (!l) return;
    this.layer = l;
    Stroke.begin(l, 'source-over', App.opts.figure.opacity / 100);
    this.rect = this.defaultRect(App.doc.width / 2, App.doc.height / 2);
    this.preview();
    this.commit();
  },
  commit() {
    const fig = this.fig(), r = this.rect;
    if (!r) { Stroke.cancel(); return; }
    if (App.opts.figure.newLayer) {
      const alpha = App.opts.figure.opacity / 100;
      Stroke.cancel();
      const out = this.render(r);
      transact('Figura: ' + fig.name, () => {
        const nl = newLayer(fig.name);
        insertAbove(nl);
        nl.obj = {
          kind: 'figure', fig: fig.id, mode: App.opts.figure.mode, colors: { primary: App.colors.primary, secondary: App.colors.secondary },
          cx: r.x + r.w / 2, cy: r.y + r.h / 2, w: r.w, h: r.h, rot: 0, flip: false, alpha,
        };
        renderObjLayer(nl);
      });
      ObjEdit.hidden = false;
    } else {
      Stroke.commit('Figura: ' + fig.name);
    }
    this.rect = null;
  },
  overlay(o, v) {
    const r = this.rect;
    if (!r || !Tools.active || this.objMode) { ObjEdit.overlay(o, v); return; }
    dashedShape(o, v, (c) => c.rect(r.x, r.y, r.w, r.h));
  },
};

// Doble clic sobre una figura o un texto: editarlo
function objDblclick(e) {
  const p = View.toDoc(e.clientX, e.clientY);
  const l = ObjEdit.pickAt(p);
  if (!l) return;
  if (App.doc.active !== l.id) { App.doc.active = l.id; UI.refreshLayers(); }
  ObjEdit.hidden = false;
  ObjEdit.editProps(l);
}

// Teclas con una figura o texto seleccionado: Supr la borra, Enter la edita, Esc la deselecciona
function objKeys(e) {
  if (!ObjEdit.shown() || App.selection || e.ctrlKey || e.metaKey || e.altKey) return false;
  if (e.key === 'Escape') { ObjEdit.hidden = true; View.renderOverlay(); return true; }
  if (e.key === 'Delete' || e.key === 'Backspace') { const l = ObjEdit.layer(); if (layerEditable(l)) deleteLayer(l.id); return true; }
  if (e.key === 'Enter') { ObjEdit.editProps(); return true; }
  return false;
}

function openFigureGallery() {
  let cat = App.opts.figure.cat || FIGURES.find((f) => f.id === App.opts.figure.fig)?.cat || FIG_CATS[0][0];
  const tabs = el('div', { class: 'fig-tabs' });
  const grid = el('div', { class: 'fig-grid' });
  const search = el('input', { type: 'text', class: 'fig-search', placeholder: 'Buscar: árbol, calendario, flecha…' });
  const mode = App.opts.figure.mode;
  const choose = (f, place) => {
    App.opts.figure.fig = f.id;
    App.opts.figure.cat = f.cat;
    Dialog.cur?.doOk();
    Tools.select('figure');
    UI.buildOptions();
    if (place) FigureTool.placeCenter();
    else toast(`«${f.name}»: arrastra sobre la imagen para colocarla`, 3000);
  };
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const fill = () => {
    grid.innerHTML = '';
    const q = norm(search.value.trim());
    const list = q ? FIGURES.filter((f) => norm(f.name).includes(q)) : FIGURES.filter((f) => f.cat === cat);
    for (const b of tabs.children) b.classList.toggle('active', !q && b.dataset.cat === cat);
    for (const f of list) {
      const item = el('button', { class: 'fig-item' + (f.id === App.opts.figure.fig ? ' sel' : ''), title: `${f.name} · clic: elegir · doble clic: colocar en el centro` }, figureThumb(f, 64, mode), el('span', {}, f.name));
      let t = 0;
      item.addEventListener('click', (e) => { e.preventDefault(); clearTimeout(t); t = setTimeout(() => choose(f, false), 220); });
      item.addEventListener('dblclick', (e) => { e.preventDefault(); clearTimeout(t); choose(f, true); });
      grid.append(item);
    }
    if (!list.length) grid.append(el('div', { class: 'muted fig-none' }, 'No hay figuras con ese nombre.'));
  };
  for (const [id, name] of FIG_CATS) {
    const b = el('button', { class: 'fig-tab', 'data-cat': id }, name);
    b.addEventListener('click', (e) => { e.preventDefault(); cat = id; search.value = ''; fill(); });
    tabs.append(b);
  }
  search.addEventListener('input', fill);
  fill();
  Dialog.open({
    title: 'Figuras', width: 620, okText: 'Cerrar', noCancel: true,
    fields: [{ type: 'element', node: el('div', { class: 'fig-gallery' }, search, tabs, grid) }],
  });
}

const TOOL_GROUPS = [
  [MoveTool],
  [marquee('rectSelect', 'Selección rectangular', 'M', ICONS.rectSelect, false), marquee('ellipseSelect', 'Selección elíptica', 'O', ICONS.ellipseSelect, true), LassoTool, WandTool],
  [CropTool],
  [brushLike('brush', 'Pincel', 'B', ICONS.brush, false), PencilTool, brushLike('eraser', 'Borrador', 'E', ICONS.eraser, true)],
  [FillTool, GradientTool],
  [TextTool, ShapeTool, FigureTool, LineTool],
  [EyedropperTool],
  [HandTool, ZoomTool],
];

// ---------- Controlador de puntero ----------

const Tools = {
  list: TOOL_GROUPS.flat(),
  byId: {},
  current: null, dragTool: null, active: false,
  pointer: null, hovering: false, space: false, pan: null,

  init() {
    for (const t of this.list) this.byId[t.id] = t;
    const ov = View.ov;
    ov.addEventListener('pointerdown', (e) => this.onDown(e));
    ov.addEventListener('pointermove', (e) => this.onMove(e));
    ov.addEventListener('pointerup', (e) => this.onUp(e));
    ov.addEventListener('pointercancel', (e) => this.onUp(e));
    ov.addEventListener('pointerenter', () => { this.hovering = true; });
    ov.addEventListener('pointerleave', () => { this.hovering = false; UI.setPos(null); View.renderOverlay(); });
    ov.addEventListener('contextmenu', (e) => e.preventDefault());
    ov.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    ov.addEventListener('dblclick', (e) => { if (App.doc && !this.active) this.current?.dblclick?.(e); });
    this.select('brush');
  },

  select(id) {
    if (this.active) return;
    const t = this.byId[id];
    if (!t) return;
    if (this.current && this.current !== t) this.current.deactivate?.();
    this.current = t;
    this.updateCursor();
    UI.buildOptions();
    UI.refreshTools();
    View.renderOverlay();
  },

  updateCursor() {
    const ov = View.ov;
    if (this.pan) ov.style.cursor = 'grabbing';
    else if (this.space) ov.style.cursor = 'grab';
    else ov.style.cursor = this.current?.cursor || 'default';
  },

  onDown(e) {
    if (!App.doc || Dialog.isOpen) return;
    UI.closeMenu();
    View.ov.setPointerCapture(e.pointerId);
    if (e.button === 1 || this.space) {
      this.pan = { sx: e.clientX, sy: e.clientY, px: View.panX, py: View.panY };
      this.updateCursor();
      e.preventDefault();
      return;
    }
    if ((e.button !== 0 && e.button !== 2) || this.active) return;
    const p = View.toDoc(e.clientX, e.clientY);
    this.pointer = p;
    this.dragTool = this.current;
    let r;
    try { r = this.current.down?.(p, e); } catch (err) { reportError(err); r = false; }
    this.active = r !== false;
    View.renderOverlay();
  },

  onMove(e) {
    const p = View.toDoc(e.clientX, e.clientY);
    this.pointer = p;
    this.hovering = true;
    if (App.doc) UI.setPos(p);
    if (this.pan) {
      View.panX = this.pan.px + e.clientX - this.pan.sx;
      View.panY = this.pan.py + e.clientY - this.pan.sy;
      View.render();
      return;
    }
    if (!this.active && App.doc && !this.space) this.current?.hoverAt?.(p, e);
    if (this.active) {
      const t = this.dragTool;
      try {
        const evs = t.coalesced && e.getCoalescedEvents ? e.getCoalescedEvents() : [];
        if (evs.length) for (const ce of evs) t.move?.(View.toDoc(ce.clientX, ce.clientY), ce);
        else t.move?.(p, e);
      } catch (err) { reportError(err); }
    }
    View.renderOverlay();
  },

  onUp(e) {
    if (this.pan) { this.pan = null; this.updateCursor(); return; }
    if (!this.active) return;
    this.active = false;
    const p = View.toDoc(e.clientX, e.clientY);
    try { this.dragTool.up?.(p, e); } catch (err) { reportError(err); }
    this.dragTool = null;
    View.renderOverlay();
  },

  onWheel(e) {
    if (!App.doc) return;
    e.preventDefault();
    const r = View.ov.getBoundingClientRect();
    const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
    View.setZoom(View.zoom * f, e.clientX - r.left, e.clientY - r.top);
  },

  cancel() {
    if (!this.active) return;
    this.active = false;
    try { this.dragTool?.cancel?.(); } catch (err) { console.error(err); }
    if (Stroke.active) Stroke.cancel();
    this.dragTool = null;
    View.renderOverlay();
  },
};
