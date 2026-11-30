'use strict';
// Vista: zoom, desplazamiento, composición de capas y capa de superposición.

const View = {
  zoom: 1, panX: 0, panY: 0, dpr: 1, cw: 0, ch: 0,
  comp: null, scratch: null, compDirty: true, dirtyRect: null, ants: 0, _raf: 0,
  // Copia de la imagen ya reducida al zoom actual (cuando se ve más pequeña que su tamaño real).
  // Reducir la imagen entera con buena calidad en cada fotograma es lo que más tarda al pintar.
  disp: null, dispZoom: 0, dispDirty: true,

  init() {
    this.ws = $('#workspace');
    this.view = $('#view');
    this.ov = $('#overlay');
    this.vctx = this.view.getContext('2d');
    this.octx = this.ov.getContext('2d');
    this.bg = getComputedStyle(document.documentElement).getPropertyValue('--workspace').trim() || '#3a3b40';
    const pc = createCanvas(16, 16);
    const p = pc.getContext('2d');
    p.fillStyle = '#ffffff'; p.fillRect(0, 0, 16, 16);
    p.fillStyle = '#cfcfcf'; p.fillRect(0, 0, 8, 8); p.fillRect(8, 8, 8, 8);
    this.checkerSrc = pc;
    new ResizeObserver(() => this.resize()).observe(this.ws);
    this.resize();
    setInterval(() => {
      if (App.selection && App.selection.path) { this.ants = (this.ants + 1) % 8; this.renderOverlay(); }
    }, 150);
  },

  resize() {
    const r = this.ws.getBoundingClientRect();
    this.dpr = window.devicePixelRatio || 1;
    this.cw = r.width;
    this.ch = r.height;
    for (const c of [this.view, this.ov]) {
      c.width = Math.max(1, Math.round(r.width * this.dpr));
      c.height = Math.max(1, Math.round(r.height * this.dpr));
      c.style.width = r.width + 'px';
      c.style.height = r.height + 'px';
    }
    this.checker = this.vctx.createPattern(this.checkerSrc, 'repeat');
    this.render();
  },

  fit() {
    if (!App.doc) return;
    const m = 40;
    const z = Math.min((this.cw - m * 2) / App.doc.width, (this.ch - m * 2) / App.doc.height, 1);
    this.zoom = Math.max(z, 0.01);
    this.center();
    this.render();
    UI.refreshZoom();
  },

  center() {
    this.panX = Math.round((this.cw - App.doc.width * this.zoom) / 2);
    this.panY = Math.round((this.ch - App.doc.height * this.zoom) / 2);
  },

  actualSize() {
    if (!App.doc) return;
    this.zoom = 1;
    this.center();
    this.render();
    UI.refreshZoom();
  },

  setZoom(z, sx = this.cw / 2, sy = this.ch / 2) {
    if (!App.doc) return;
    z = clamp(z, 0.01, 32);
    const dx = (sx - this.panX) / this.zoom, dy = (sy - this.panY) / this.zoom;
    this.zoom = z;
    this.panX = sx - dx * z;
    this.panY = sy - dy * z;
    this.render();
    UI.refreshZoom();
  },

  zoomStep(dir, sx, sy) {
    const steps = [0.01, 0.02, 0.03, 0.05, 0.0833, 0.125, 0.1667, 0.25, 0.3333, 0.5, 0.6667, 1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32];
    let z;
    if (dir > 0) z = steps.find((s) => s > this.zoom * 1.001) ?? 32;
    else z = [...steps].reverse().find((s) => s < this.zoom / 1.001) ?? 0.01;
    this.setZoom(z, sx, sy);
  },

  toDoc(clientX, clientY) {
    const r = this.ov.getBoundingClientRect();
    return { x: (clientX - r.left - this.panX) / this.zoom, y: (clientY - r.top - this.panY) / this.zoom };
  },

  // Sin rect: hay que recomponer todo. Con rect {x1,y1,x2,y2}: solo esa zona (por ejemplo, lo que acaba de pintar el pincel).
  invalidate(rect) {
    if (rect && !this.compDirty) {
      const d = this.dirtyRect;
      this.dirtyRect = d ? { x1: Math.min(d.x1, rect.x1), y1: Math.min(d.y1, rect.y1), x2: Math.max(d.x2, rect.x2), y2: Math.max(d.y2, rect.y2) } : { ...rect };
    } else {
      this.compDirty = true;
      this.dirtyRect = null;
    }
    this.scheduleRender();
  },

  scheduleRender() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => { this._raf = 0; this.render(); });
  },

  // Capa con el trazo en curso encima, solo en la zona r = {x, y, w, h}.
  previewLayer(l, p, r) {
    const w = App.doc.width, h = App.doc.height;
    if (!this.scratch || this.scratch.width !== w || this.scratch.height !== h) this.scratch = createCanvas(w, h);
    const s = this.scratch.getContext('2d');
    s.globalCompositeOperation = 'source-over';
    s.globalAlpha = 1;
    s.clearRect(r.x, r.y, r.w, r.h);
    s.drawImage(l.canvas, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
    s.globalAlpha = p.alpha ?? 1;
    s.globalCompositeOperation = p.op || 'source-over';
    const px = p.x || 0, py = p.y || 0;
    const sx = Math.max(0, r.x - px), sy = Math.max(0, r.y - py);
    const sw = Math.min(p.canvas.width, r.x + r.w - px) - sx, sh = Math.min(p.canvas.height, r.y + r.h - py) - sy;
    if (sw > 0 && sh > 0) s.drawImage(p.canvas, sx, sy, sw, sh, sx + px, sy + py, sw, sh);
    s.globalAlpha = 1;
    s.globalCompositeOperation = 'source-over';
    return this.scratch;
  },

  // Recompone las capas; con rect, solo esa zona (mucho más rápido mientras se pinta en imágenes grandes).
  buildComp(rect) {
    const d = App.doc;
    if (!this.comp || this.comp.width !== d.width || this.comp.height !== d.height) { this.comp = createCanvas(d.width, d.height); rect = null; }
    let r = { x: 0, y: 0, w: d.width, h: d.height };
    if (rect) {
      const x = clamp(Math.floor(rect.x1) - 2, 0, d.width), y = clamp(Math.floor(rect.y1) - 2, 0, d.height);
      r = { x, y, w: clamp(Math.ceil(rect.x2) + 2, 0, d.width) - x, h: clamp(Math.ceil(rect.y2) + 2, 0, d.height) - y };
    }
    this.compDirty = false;
    this.dirtyRect = null;
    if (!rect) this.dispDirty = true;
    if (r.w <= 0 || r.h <= 0) return;
    const c = this.comp.getContext('2d');
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    c.clearRect(r.x, r.y, r.w, r.h);
    for (const l of docLayers()) {
      if (!l.visible) continue;
      const p = App.preview;
      const src = p && p.layerId === l.id ? this.previewLayer(l, p, r) : l.canvas;
      c.globalAlpha = l.opacity;
      c.globalCompositeOperation = l.blend;
      c.drawImage(src, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    if (rect && !this.dispDirty) this.updateDisp(r);
  },

  // Copia reducida: completa (r = null) o solo la zona r de la imagen.
  updateDisp(r) {
    const d = App.doc, z = this.zoom;
    const dw = Math.max(1, Math.round(d.width * z)), dh = Math.max(1, Math.round(d.height * z));
    if (!this.disp || this.disp.width !== dw || this.disp.height !== dh || this.dispZoom !== z) {
      if (!this.disp) this.disp = createCanvas(dw, dh);
      this.disp.width = dw; this.disp.height = dh;
      this.dispZoom = z;
      r = null;
    }
    const c = this.disp.getContext('2d');
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    const kx = dw / d.width, ky = dh / d.height;
    if (!r) {
      c.clearRect(0, 0, dw, dh);
      c.drawImage(this.comp, 0, 0, dw, dh);
      this.dispDirty = false;
      return;
    }
    // Zona de destino en píxeles enteros y la zona de la imagen que le corresponde (con margen para el filtro)
    const x1 = Math.max(0, Math.floor(r.x * kx) - 1), y1 = Math.max(0, Math.floor(r.y * ky) - 1);
    const x2 = Math.min(dw, Math.ceil((r.x + r.w) * kx) + 1), y2 = Math.min(dh, Math.ceil((r.y + r.h) * ky) + 1);
    if (x2 <= x1 || y2 <= y1) return;
    // Se copia la zona a un lienzo pequeño y se reduce ese: reducir con calidad directamente desde la imagen
    // grande obligaría a la tarjeta gráfica a preparar la imagen entera en cada fotograma.
    const sx = Math.floor(x1 / kx), sy = Math.floor(y1 / ky);
    const sw = Math.min(d.width, Math.ceil(x2 / kx)) - sx, sh = Math.min(d.height, Math.ceil(y2 / ky)) - sy;
    if (sw <= 0 || sh <= 0) return;
    if (!this.dispTmp) this.dispTmp = createCanvas(1, 1);
    const t = this.dispTmp;
    if (t.width < sw || t.height < sh) { t.width = Math.max(t.width, sw); t.height = Math.max(t.height, sh); }
    const tc = t.getContext('2d');
    tc.globalCompositeOperation = 'copy';
    tc.drawImage(this.comp, sx, sy, sw, sh, 0, 0, sw, sh);
    c.clearRect(x1, y1, x2 - x1, y2 - y1);
    c.drawImage(t, x1 / kx - sx, y1 / ky - sy, (x2 - x1) / kx, (y2 - y1) / ky, x1, y1, x2 - x1, y2 - y1);
  },

  render() {
    const v = this.vctx, dpr = this.dpr;
    v.setTransform(1, 0, 0, 1, 0, 0);
    v.fillStyle = this.bg;
    v.fillRect(0, 0, this.view.width, this.view.height);
    if (!App.doc) { this.renderOverlay(); return; }
    if (this.compDirty) this.buildComp();
    else if (this.dirtyRect) this.buildComp(this.dirtyRect);
    const d = App.doc;
    const x = this.panX, y = this.panY, w = d.width * this.zoom, h = d.height * this.zoom;
    v.setTransform(dpr, 0, 0, dpr, 0, 0);
    v.save();
    v.shadowColor = 'rgba(0,0,0,.45)';
    v.shadowBlur = 14;
    v.fillStyle = '#fff';
    v.fillRect(x, y, w, h);
    v.restore();
    v.save();
    v.translate(Math.round(x), Math.round(y));
    v.fillStyle = this.checker;
    v.fillRect(0, 0, Math.round(x + w) - Math.round(x), Math.round(y + h) - Math.round(y));
    v.restore();
    if (this.zoom < 1) {
      if (this.dispDirty || this.dispZoom !== this.zoom) this.updateDisp(null);
      v.imageSmoothingEnabled = true;
      v.imageSmoothingQuality = 'low';
      v.drawImage(this.disp, x, y, w, h);
    } else {
      v.imageSmoothingEnabled = false;
      v.drawImage(this.comp, x, y, w, h);
    }
    this.renderOverlay();
    UI.scheduleNav();
  },

  renderOverlay() {
    const o = this.octx, dpr = this.dpr;
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.clearRect(0, 0, this.ov.width, this.ov.height);
    if (!App.doc) return;
    const z = this.zoom;
    o.setTransform(dpr * z, 0, 0, dpr * z, dpr * this.panX, dpr * this.panY);
    const sel = App.selection;
    if (sel) {
      o.save();
      if (App.selOffset) o.translate(App.selOffset.x, App.selOffset.y);
      if (sel.path) {
        o.lineWidth = 1 / z;
        o.strokeStyle = '#fff';
        o.stroke(sel.path);
        o.setLineDash([4 / z, 4 / z]);
        o.lineDashOffset = -this.ants / z;
        o.strokeStyle = '#000';
        o.stroke(sel.path);
        o.setLineDash([]);
      } else if (sel.edge) {
        o.imageSmoothingEnabled = false;
        o.drawImage(sel.edge, 0, 0);
      }
      o.restore();
    }
    try { Tools.current?.overlay?.(o, this); } catch (e) { console.error(e); }
  },
};
