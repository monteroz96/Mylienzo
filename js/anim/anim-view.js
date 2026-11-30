'use strict';
// Animador: escenario (vista, zoom, papel cebolla, superposiciones) y herramientas.

const AN_TOOLS = [
  { id: 'select', name: 'Selección y transformación', key: 'V', icon: '➤', modes: ['stage', 'rig'] },
  { id: 'rotate', name: 'Rotar (Mayús: de 15 en 15 · arrastra el centro para mover el punto de giro)', key: 'R', icon: '⟳', modes: ['stage'] },
  { id: 'brush', name: 'Pincel', key: 'B', icon: '🖌', modes: ['stage', 'rig'] },
  { id: 'eraser', name: 'Borrador', key: 'E', icon: '⌫', modes: ['stage', 'rig'] },
  { id: 'shape', name: 'Formas', key: 'U', icon: '◼', modes: ['stage'] },
  { id: 'pose', name: 'Huesos: mover el personaje (cinemática inversa)', key: 'K', icon: '🦴', modes: ['stage', 'rig'] },
  { id: 'bone', name: 'Crear huesos', key: 'X', icon: '✚', modes: ['rig'] },
  { id: 'lasso', name: 'Recortar pieza con lazo', key: 'L', icon: '✂', modes: ['rig'] },
  { id: 'path', name: 'Trayectoria de movimiento', key: 'G', icon: '〰', modes: ['stage'] },
  { id: 'camera', name: 'Cámara', key: 'C', icon: '🎥', modes: ['stage'] },
  { id: 'hand', name: 'Mano (Espacio)', key: 'H', icon: '✋', modes: ['stage', 'rig'] },
  { id: 'zoom', name: 'Zoom (Alt: alejar)', key: 'Z', icon: '🔍', modes: ['stage', 'rig'] },
];

const AN_OPTS = {
  brush: { size: 8, opacity: 100, color: '#1b1b1b', smooth: true },
  eraser: { size: 24 },
  shape: { shape: 'rect', fill: true, width: 4, color: '#3d8bfd' },
  pose: { ik: true },
  trail: false, // ver la trayectoria completa del elemento seleccionado
};

const AnimView = {
  zoom: 0.5, panX: 40, panY: 40, dpr: 1, cw: 0, ch: 0,
  tool: 'select', drag: null, hover: null, space: false, _raf: 0,

  init() {
    this.wrap = $('#a-stage');
    this.cv = $('#a-view');
    this.ctx = this.cv.getContext('2d');
    new ResizeObserver(() => this.resize()).observe(this.wrap);
    this.cv.addEventListener('pointerdown', (e) => this.down(e));
    this.cv.addEventListener('pointermove', (e) => this.move(e));
    this.cv.addEventListener('pointerup', (e) => this.up(e));
    this.cv.addEventListener('pointercancel', (e) => this.up(e));
    this.cv.addEventListener('dblclick', (e) => this.dbl(e));
    this.cv.addEventListener('contextmenu', (e) => e.preventDefault());
    this.cv.addEventListener('pointerleave', () => { this.hover = null; this.requestRender(); });
    this.wrap.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    this.wrap.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('text/x-lienzo-lib')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    this.wrap.addEventListener('drop', (e) => {
      const id = e.dataTransfer.getData('text/x-lienzo-lib');
      if (!id) return;
      e.preventDefault();
      e.stopPropagation();
      runAction({ action: () => AnimUI.placeLibraryItem(id, this.toLocal(e)) });
    });
    this.resize();
  },

  resize() {
    const r = this.wrap.getBoundingClientRect();
    this.dpr = window.devicePixelRatio || 1;
    this.cw = r.width; this.ch = r.height;
    this.cv.width = Math.max(1, Math.round(r.width * this.dpr));
    this.cv.height = Math.max(1, Math.round(r.height * this.dpr));
    this.cv.style.width = r.width + 'px';
    this.cv.style.height = r.height + 'px';
    if (!this.fitted && anP() && r.width > 50) { this.fitted = true; this.fit(); }
    this.render();
  },

  fit() {
    const P = anP();
    if (!P || !this.cw) return;
    const m = 50;
    this.zoom = Math.max(0.02, Math.min((this.cw - m * 2) / P.width, (this.ch - m * 2) / P.height, 2));
    this.panX = Math.round((this.cw - P.width * this.zoom) / 2);
    this.panY = Math.round((this.ch - P.height * this.zoom) / 2);
    AnimUI.refreshZoom();
    this.render();
  },

  // Encaja unos límites (espacio de símbolo/personaje, origen en el centro del escenario).
  fitBounds(b) {
    const P = anP();
    if (!b || !this.cw) return this.fit();
    const w = Math.max(20, b.x2 - b.x1), h = Math.max(20, b.y2 - b.y1);
    this.zoom = clamp(Math.min((this.cw - 120) / w, (this.ch - 100) / h), 0.05, 4);
    const cx = P.width / 2 + (b.x1 + b.x2) / 2, cy = P.height / 2 + (b.y1 + b.y2) / 2;
    this.panX = this.cw / 2 - cx * this.zoom;
    this.panY = this.ch / 2 - cy * this.zoom;
    AnimUI.refreshZoom();
    this.requestRender();
  },

  setZoom(z, cx = this.cw / 2, cy = this.ch / 2) {
    z = clamp(z, 0.02, 32);
    const wx = (cx - this.panX) / this.zoom, wy = (cy - this.panY) / this.zoom;
    this.zoom = z;
    this.panX = cx - wx * z;
    this.panY = cy - wy * z;
    AnimUI.refreshZoom();
    this.requestRender();
  },

  viewM() { const z = this.zoom * this.dpr; return [z, 0, 0, z, this.panX * this.dpr, this.panY * this.dpr]; },

  // Espacio de la línea de tiempo (o del personaje) -> píxeles del lienzo
  contentM() {
    const P = anP(), V = this.viewM();
    if (anTop()) return AM.mul(V, AM.tr(P.width / 2, P.height / 2));
    if (Anim.camView) return AM.mul(V, anCamMatrix(anSceneCamera(anScene(), Anim.frame)));
    return V;
  },

  toLocal(e) {
    const r = this.cv.getBoundingClientRect();
    return AM.apply(AM.inv(this.contentM()), (e.clientX - r.left) * this.dpr, (e.clientY - r.top) * this.dpr);
  },
  toScreen(e) { const r = this.cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * this.dpr, y: (e.clientY - r.top) * this.dpr }; },

  requestRender() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => { this._raf = 0; this.render(); });
  },

  // ---------- Dibujo ----------

  render() {
    const c = this.ctx, P = anP();
    if (!P || !this.cv.width) return;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#3a3b40';
    c.fillRect(0, 0, this.cv.width, this.cv.height);
    const V = this.viewM(), Mc = this.contentM();
    const top = anTop();
    // Escenario
    c.setTransform(V[0], 0, 0, V[3], V[4], V[5]);
    c.fillStyle = P.bg;
    c.globalAlpha = top ? 0.92 : 1;
    c.fillRect(0, 0, P.width, P.height);
    c.globalAlpha = 1;
    c.imageSmoothingQuality = 'high';
    if (anInRig()) {
      const rig = anCurRig();
      if (rig) anDrawRig(c, rig, Anim.testPose, Mc, 1, { editor: true }, 0, {}, 0);
    } else {
      const tl = anTimeline();
      if (Anim.onion.on && !Anim.playing) this.drawOnion(c, tl, Mc);
      anDrawTimeline(c, tl, Anim.frame, { editor: true }, Mc, 1, 0);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    // Fuera del escenario, atenuado
    if (!top) {
      const a = AM.apply(V, 0, 0), b = AM.apply(V, P.width, P.height);
      c.fillStyle = 'rgba(58,59,64,0.72)';
      c.beginPath();
      c.rect(0, 0, this.cv.width, this.cv.height);
      c.rect(a.x, a.y, b.x - a.x, b.y - a.y);
      c.fill('evenodd');
      c.strokeStyle = '#111'; c.lineWidth = 1;
      c.strokeRect(Math.round(a.x) + 0.5, Math.round(a.y) + 0.5, Math.round(b.x - a.x), Math.round(b.y - a.y));
    } else {
      const o = AM.apply(Mc, 0, 0);
      c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(o.x - 9, o.y + 0.5); c.lineTo(o.x + 9, o.y + 0.5); c.moveTo(o.x + 0.5, o.y - 9); c.lineTo(o.x + 0.5, o.y + 9); c.stroke();
    }
    if (!Anim.playing) this.drawOverlays(c, Mc);
  },

  drawOnion(c, tl, Mc) {
    const len = anTlLength(tl);
    const pass = (df, color) => {
      const f = Anim.frame + df;
      if (f < 0 || f >= len) return;
      const off = anPoolCanvas(0, this.cv.width, this.cv.height);
      const ox = off.getContext('2d');
      anDrawTimeline(ox, tl, f, { editor: true }, Mc, 1, 0);
      ox.setTransform(1, 0, 0, 1, 0, 0);
      ox.globalCompositeOperation = 'source-atop';
      ox.globalAlpha = 0.55;
      ox.fillStyle = color;
      ox.fillRect(0, 0, off.width, off.height);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 0.42 / Math.sqrt(Math.abs(df));
      c.drawImage(off, 0, 0);
      c.globalAlpha = 1;
    };
    for (let i = Anim.onion.before; i >= 1; i--) pass(-i, '#ff3b3b');
    for (let i = Anim.onion.after; i >= 1; i--) pass(i, '#22b14c');
  },

  drawOverlays(c, Mc) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    const dpr = this.dpr;
    if (anInRig()) { this.drawRigOverlay(c, Mc); this.drawDragPreview(c, Mc); return; }
    const tl = anTimeline();
    // Guías de movimiento
    for (const L of tl.layers) {
      if (L.type !== 'guide' || !L.visible) continue;
      const st = anLayerState(L, Anim.frame, tl);
      const pts = st?.key.path;
      if (!pts || pts.length < 2) continue;
      const S = anPathSampler(pts);
      c.strokeStyle = 'rgba(155,89,255,.9)'; c.lineWidth = 2 * dpr; c.setLineDash([]);
      c.beginPath();
      S.dense.forEach((p, i) => { const q = AM.apply(Mc, p[0], p[1]); if (i) c.lineTo(q.x, q.y); else c.moveTo(q.x, q.y); });
      c.stroke();
      const a = AM.apply(Mc, pts[0][0], pts[0][1]), b = AM.apply(Mc, pts[pts.length - 1][0], pts[pts.length - 1][1]);
      c.fillStyle = '#9b59ff';
      c.beginPath(); c.arc(a.x, a.y, 4 * dpr, 0, 7); c.fill();
      c.beginPath(); c.arc(b.x, b.y, 4 * dpr, 0, 7); c.fill();
    }
    // Marco de la cámara
    if (!anTop() && !Anim.camView) {
      const cam = anSceneCamera(anScene(), Anim.frame);
      if (cam) {
        const P = anP(), inv = AM.inv(anCamMatrix(cam));
        const pts = [[0, 0], [P.width, 0], [P.width, P.height], [0, P.height]].map(([x, y]) => { const w = AM.apply(inv, x, y); return AM.apply(Mc, w.x, w.y); });
        c.strokeStyle = '#ff9f1a'; c.lineWidth = 2 * dpr; c.setLineDash([8 * dpr, 5 * dpr]);
        c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.closePath(); c.stroke();
        c.setLineDash([]);
        c.fillStyle = '#ff9f1a'; c.font = `${11 * dpr}px Segoe UI`;
        c.fillText('🎥 Cámara', pts[0].x + 4 * dpr, pts[0].y - 5 * dpr);
      }
    }
    // Trayectoria del elemento seleccionado durante su interpolación
    const sel = anSelected();
    if (sel.length === 1) this.drawMotionDots(c, Mc, sel[0]);
    // Huesos de los personajes
    for (const it of anVisibleElements(tl, Anim.frame, true)) {
      if (it.el.kind !== 'rig') continue;
      if (this.tool !== 'pose' && !Anim.sel.includes(it.el.id)) continue;
      const rig = anFindRig(it.el.ref);
      if (rig) this.drawBones(c, rig, it.el.pose || {}, AM.mul(Mc, it.m), it.el.id, null, this.tool !== 'pose');
    }
    // Selección
    for (const it of sel) {
      const b = anContentBounds(it.el, it.st.local);
      if (!b) continue;
      const m = AM.chain(Mc, it.pm || AM.id(), anElMatrix(it.el));
      const pts = [[b.x1, b.y1], [b.x2, b.y1], [b.x2, b.y2], [b.x1, b.y2]].map(([x, y]) => AM.apply(m, x, y));
      c.strokeStyle = it.layer.locked ? '#888' : '#3d8bfd'; c.lineWidth = 1.2 * dpr;
      c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.closePath(); c.stroke();
    }
    if (this.tool === 'select' || this.tool === 'rotate') {
      const box = this.selBox();
      if (box) {
        c.fillStyle = '#fff'; c.strokeStyle = '#3d8bfd'; c.lineWidth = 1.2 * dpr;
        for (const h of box.handles) {
          const p = AM.apply(Mc, h.x, h.y);
          if (h.kind === 'rot') {
            const q = AM.apply(Mc, box.topMid.x, box.topMid.y);
            c.beginPath(); c.moveTo(q.x, q.y); c.lineTo(p.x, p.y); c.stroke();
            c.beginPath(); c.arc(p.x, p.y, 5 * dpr, 0, 7); c.fill(); c.stroke();
          } else if (h.kind === 'pivot') {
            c.beginPath(); c.arc(p.x, p.y, 4.5 * dpr, 0, 7); c.fill(); c.stroke();
            c.beginPath(); c.arc(p.x, p.y, 1.5 * dpr, 0, 7); c.fillStyle = '#3d8bfd'; c.fill(); c.fillStyle = '#fff';
          } else {
            const s = 4 * dpr;
            c.fillRect(p.x - s, p.y - s, s * 2, s * 2); c.strokeRect(p.x - s, p.y - s, s * 2, s * 2);
          }
        }
      }
    }
    this.drawDragPreview(c, Mc);
  },

  drawDragPreview(c, Mc) {
    const d = this.drag, dpr = this.dpr;
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (d && d.type === 'rotate' && d.showAngle && d.items?.[0]) {
      const it = d.items[0], ang = anNormDeg((it.e.rot || 0) - (it.start.rot || 0));
      const pv = AM.apply(Mc, d.box.pivot.x, d.box.pivot.y), h = this.hover;
      c.strokeStyle = 'rgba(255,176,46,.85)'; c.lineWidth = 1.2 * dpr; c.setLineDash([4 * dpr, 3 * dpr]);
      if (h) { c.beginPath(); c.moveTo(pv.x, pv.y); c.lineTo(h.sx, h.sy); c.stroke(); }
      c.setLineDash([]);
      const txt = (ang > 0 ? '+' : '') + ang.toFixed(1) + '°';
      c.font = `600 ${12 * dpr}px Segoe UI, sans-serif`;
      const tx = (h ? h.sx : pv.x) + 14 * dpr, ty = (h ? h.sy : pv.y) - 12 * dpr, w = c.measureText(txt).width + 12 * dpr;
      c.fillStyle = 'rgba(20,20,24,.85)'; c.fillRect(tx, ty - 11 * dpr, w, 20 * dpr);
      c.fillStyle = '#ffb02e'; c.textBaseline = 'middle'; c.fillText(txt, tx + 6 * dpr, ty - 1 * dpr);
    }
    if (d && d.type === 'marquee' && d.cur) {
      const a = AM.apply(Mc, d.start.x, d.start.y), b = AM.apply(Mc, d.cur.x, d.cur.y);
      c.strokeStyle = '#3d8bfd'; c.fillStyle = 'rgba(61,139,253,.12)'; c.lineWidth = 1 * dpr; c.setLineDash([4 * dpr, 3 * dpr]);
      c.fillRect(a.x, a.y, b.x - a.x, b.y - a.y); c.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y); c.setLineDash([]);
    }
    if (d && (d.type === 'path' || d.type === 'lasso') && d.pts.length > 1) {
      c.strokeStyle = d.type === 'path' ? '#9b59ff' : '#ff3b3b'; c.lineWidth = 2 * dpr; c.setLineDash(d.type === 'lasso' ? [5 * dpr, 4 * dpr] : []);
      c.beginPath(); d.pts.forEach((p, i) => { const q = AM.apply(Mc, p[0], p[1]); if (i) c.lineTo(q.x, q.y); else c.moveTo(q.x, q.y); });
      if (d.type === 'lasso') c.closePath();
      c.stroke(); c.setLineDash([]);
    }
    if (d && d.type === 'bone-new' && d.cur) {
      this.drawBoneShape(c, AM.apply(Mc, d.start.x, d.start.y), AM.apply(Mc, d.cur.x, d.cur.y), true);
    }
    if (d && d.type === 'shape' && d.cur) {
      const o = AN_OPTS.shape;
      const a = AM.apply(Mc, d.start.x, d.start.y), b = AM.apply(Mc, d.cur.x, d.cur.y);
      c.strokeStyle = o.color; c.fillStyle = rgba(o.color, 0.35); c.lineWidth = Math.max(1, o.width * this.zoom * dpr);
      c.beginPath();
      if (o.shape === 'rect') c.rect(a.x, a.y, b.x - a.x, b.y - a.y);
      else if (o.shape === 'ellipse') c.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, 7);
      else { c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); }
      if (o.fill && o.shape !== 'line') c.fill();
      c.stroke();
    }
    // Pincel: círculo del tamaño
    if ((this.tool === 'brush' || this.tool === 'eraser') && this.hover && !this.space) {
      const r = (this.tool === 'brush' ? AN_OPTS.brush.size : AN_OPTS.eraser.size) / 2;
      const s = AM.scaleOf(Mc);
      c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 1;
      c.beginPath(); c.arc(this.hover.sx, this.hover.sy, Math.max(1.5, r * s), 0, 7); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,.7)';
      c.beginPath(); c.arc(this.hover.sx, this.hover.sy, Math.max(1.5, r * s) + 1, 0, 7); c.stroke();
    }
  },

  // Trazo guía del movimiento: la interpolación actual o, con «Ver › Trayectoria completa», toda la capa
  drawMotionDots(c, Mc, it) {
    const tl = anTimeline();
    let f0, f1;
    if (AN_OPTS.trail) { f0 = 0; f1 = it.layer.end - 1; }
    else {
      const span = anSpanOf(it.layer, Anim.frame);
      if (!span || !span.key.tween || !span.next) return;
      f0 = span.start; f1 = span.next.f;
    }
    if (f1 - f0 > 2000) f1 = f0 + 2000;
    c.fillStyle = 'rgba(61,139,253,.85)';
    let prev = null;
    c.strokeStyle = 'rgba(61,139,253,.5)'; c.lineWidth = 1 * this.dpr;
    for (let f = f0; f <= f1; f++) {
      const st = anLayerState(it.layer, f, tl);
      const e = st?.elements.find((x) => x.id === it.el.id);
      if (!e) { prev = null; continue; }
      const p = AM.apply(AM.mul(Mc, anLayerMatrix(tl, it.layer, f)), e.x, e.y);
      if (st.key.f === f) { c.save(); c.fillStyle = '#ffb02e'; c.beginPath(); c.arc(p.x, p.y, 4.5 * this.dpr, 0, 7); c.fill(); c.restore(); }
      if (prev) { c.beginPath(); c.moveTo(prev.x, prev.y); c.lineTo(p.x, p.y); c.stroke(); }
      c.beginPath(); c.arc(p.x, p.y, (f === Anim.frame ? 3.5 : 2) * this.dpr, 0, 7); c.fill();
      prev = p;
    }
  },

  drawBoneShape(c, h, t, active, faint) {
    const dx = t.x - h.x, dy = t.y - h.y, L = Math.hypot(dx, dy) || 1;
    const w = Math.max(4 * this.dpr, Math.min(L * 0.14, 14 * this.dpr));
    const nx = -dy / L, ny = dx / L;
    const mx = h.x + dx * 0.18, my = h.y + dy * 0.18;
    c.beginPath();
    c.moveTo(h.x, h.y); c.lineTo(mx + nx * w, my + ny * w); c.lineTo(t.x, t.y); c.lineTo(mx - nx * w, my - ny * w); c.closePath();
    c.fillStyle = active ? 'rgba(255,170,40,.75)' : faint ? 'rgba(80,160,255,.28)' : 'rgba(80,160,255,.55)';
    c.strokeStyle = active ? '#ffb02e' : 'rgba(20,60,120,.9)';
    c.lineWidth = 1 * this.dpr;
    c.fill(); c.stroke();
    for (const p of [h, t]) { c.beginPath(); c.arc(p.x, p.y, 3.2 * this.dpr, 0, 7); c.fillStyle = '#fff'; c.fill(); c.stroke(); }
  },

  drawBones(c, rig, pose, m, elId, selBone, faint = false) {
    const P = anRigPose(rig, pose);
    for (const b of rig.bones) {
      const e = anBoneEnds(P.rest, P, b.id);
      const active = (this.hover && this.hover.bone === b.id && this.hover.el === elId) || (this.drag?.bone === b.id && this.drag?.elId === elId) || selBone === b.id;
      if (faint) c.globalAlpha = 0.45;
      this.drawBoneShape(c, AM.apply(m, e.h.x, e.h.y), AM.apply(m, e.t.x, e.t.y), active, faint);
      c.globalAlpha = 1;
      if (b.pin) { const p = AM.apply(m, e.h.x, e.h.y); c.fillStyle = '#ff3b3b'; c.beginPath(); c.arc(p.x, p.y, 4 * this.dpr, 0, 7); c.fill(); }
    }
  },

  drawRigOverlay(c, Mc) {
    const rig = anCurRig();
    if (!rig) return;
    const P = anRigPose(rig, Anim.testPose);
    const part = rig.parts.find((p) => p.id === Anim.rigSel.part);
    if (part) {
      const b = anPartLocalBounds(part);
      const m = AM.mul(Mc, anPartMatrix(part, P));
      const pts = [[b.x1, b.y1], [b.x2, b.y1], [b.x2, b.y2], [b.x1, b.y2]].map(([x, y]) => AM.apply(m, x, y));
      c.strokeStyle = '#3d8bfd'; c.lineWidth = 1.2 * this.dpr;
      c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.closePath(); c.stroke();
      if (part.mesh && part.mesh.tris.length && AnimUI.showMesh) {
        const pos = anMeshPositions(part, P);
        c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 0.7 * this.dpr;
        c.beginPath();
        for (const [a, bb, cc] of part.mesh.tris) {
          const A = AM.apply(Mc, pos[a].x, pos[a].y), B = AM.apply(Mc, pos[bb].x, pos[bb].y), C = AM.apply(Mc, pos[cc].x, pos[cc].y);
          c.moveTo(A.x, A.y); c.lineTo(B.x, B.y); c.lineTo(C.x, C.y); c.closePath();
        }
        c.stroke();
      }
      if (this.tool === 'select') {
        const box = this.selBox();
        if (box) {
          c.fillStyle = '#fff'; c.strokeStyle = '#3d8bfd';
          for (const h of box.handles) {
            const p = AM.apply(Mc, h.x, h.y);
            if (h.kind === 'rot') { const q = AM.apply(Mc, box.topMid.x, box.topMid.y); c.beginPath(); c.moveTo(q.x, q.y); c.lineTo(p.x, p.y); c.stroke(); c.beginPath(); c.arc(p.x, p.y, 5 * this.dpr, 0, 7); c.fill(); c.stroke(); }
            else if (h.kind !== 'pivot') { const s = 4 * this.dpr; c.fillRect(p.x - s, p.y - s, s * 2, s * 2); c.strokeRect(p.x - s, p.y - s, s * 2, s * 2); }
          }
        }
      }
    }
    this.drawBones(c, rig, Anim.testPose, Mc, '_rig', Anim.rigSel.bone);
  },

  // ---------- Caja de transformación ----------

  // Devuelve {B (local->espacio), b (límites locales), handles[], topMid} o null
  selBox() {
    const Mc = this.contentM(), s = AM.scaleOf(Mc) / this.dpr;
    let B, b, pivot = null;
    if (anInRig()) {
      const rig = anCurRig();
      const part = rig?.parts.find((p) => p.id === Anim.rigSel.part);
      if (!part) return null;
      B = anPartMatrix(part, anRigPose(rig, Anim.testPose));
      b = anPartLocalBounds(part);
    } else {
      const sel = anSelected().filter((x) => !x.layer.locked);
      if (!sel.length) return null;
      if (sel.length === 1) {
        const pm = sel[0].pm || AM.id();
        B = AM.mul(pm, anElMatrix(sel[0].el));
        b = anContentBounds(sel[0].el, sel[0].st.local);
        pivot = AM.apply(pm, sel[0].el.x, sel[0].el.y);
      } else {
        B = AM.id();
        for (const it of sel) b = anBoundsThrough(anContentBounds(it.el, it.st.local), AM.mul(it.pm || AM.id(), anElMatrix(it.el)), b);
      }
      if (!b) return null;
    }
    const P = (x, y) => AM.apply(B, x, y);
    const mx = (b.x1 + b.x2) / 2, my = (b.y1 + b.y2) / 2;
    const handles = [
      { kind: 'scale', lx: b.x1, ly: b.y1, ax: b.x2, ay: b.y2, fx: 1, fy: 1 }, { kind: 'scale', lx: mx, ly: b.y1, ax: mx, ay: b.y2, fx: 0, fy: 1 },
      { kind: 'scale', lx: b.x2, ly: b.y1, ax: b.x1, ay: b.y2, fx: 1, fy: 1 }, { kind: 'scale', lx: b.x2, ly: my, ax: b.x1, ay: my, fx: 1, fy: 0 },
      { kind: 'scale', lx: b.x2, ly: b.y2, ax: b.x1, ay: b.y1, fx: 1, fy: 1 }, { kind: 'scale', lx: mx, ly: b.y2, ax: mx, ay: b.y1, fx: 0, fy: 1 },
      { kind: 'scale', lx: b.x1, ly: b.y2, ax: b.x2, ay: b.y1, fx: 1, fy: 1 }, { kind: 'scale', lx: b.x1, ly: my, ax: b.x2, ay: my, fx: 1, fy: 0 },
    ].map((h) => ({ ...h, ...P(h.lx, h.ly) }));
    const topMid = P(mx, b.y1);
    // Asa de giro: por encima del borde superior, 26 px de pantalla
    const up = AM.apply(B, mx, b.y1 - 1); const ux = topMid.x - up.x, uy = topMid.y - up.y;
    const ul = Math.hypot(ux, uy) || 1;
    handles.push({ kind: 'rot', x: topMid.x - (ux / ul) * (26 / s), y: topMid.y - (uy / ul) * (26 / s) });
    const pv = pivot || P(mx, my);
    handles.push({ kind: 'pivot', x: pv.x, y: pv.y });
    return { B, b, handles, topMid, pivot: pv, center: P(mx, my) };
  },

  handleAt(p) {
    const box = this.selBox();
    if (!box) return null;
    const s = AM.scaleOf(this.contentM()) / this.dpr;
    const tol = 7 / s;
    for (const h of [...box.handles].reverse()) if (Math.hypot(h.x - p.x, h.y - p.y) <= tol) return { h, box };
    return null;
  },

  // ---------- Ratón ----------

  effTool(e) { return this.space || e?.button === 1 ? 'hand' : this.tool; },

  down(e) {
    if (Anim.playing) AnimPlayer.stop();
    if (animExportState) return;
    this.cv.setPointerCapture(e.pointerId);
    const p = this.toLocal(e), sp = this.toScreen(e);
    const tool = this.effTool(e);
    try {
      if (tool === 'hand') { this.drag = { type: 'pan', sx: e.clientX, sy: e.clientY, px: this.panX, py: this.panY }; return; }
      if (tool === 'zoom') { const r = this.cv.getBoundingClientRect(); this.setZoom(this.zoom * (e.altKey || e.button === 2 ? 1 / 1.5 : 1.5), e.clientX - r.left, e.clientY - r.top); return; }
      if (anInRig()) return this.rigDown(e, p, tool);
      if (tool === 'select') return this.selectDown(e, p);
      if (tool === 'rotate') return this.rotateDown(e, p);
      if (tool === 'brush' || tool === 'eraser') return this.paintDown(e, p, tool);
      if (tool === 'shape') { if (this.paintLayer()) this.drag = { type: 'shape', start: p, cur: p }; return; }
      if (tool === 'pose') return this.poseDown(e, p, sp);
      if (tool === 'path') return this.pathDown(e, p);
      if (tool === 'camera') return this.cameraDown(e, p);
    } finally { this.requestRender(); }
  },

  move(e) {
    const p = this.toLocal(e), sp = this.toScreen(e);
    const d = this.drag;
    this.hover = { x: p.x, y: p.y, sx: sp.x, sy: sp.y };
    if (!d) {
      if (this.effTool(e) === 'pose') this.hoverBone(sp);
      this.updateCursor(p);
      AnimUI.setPos(p);
      if (this.tool === 'brush' || this.tool === 'eraser' || this.tool === 'pose') this.requestRender();
      return;
    }
    switch (d.type) {
      case 'pan': this.panX = d.px + e.clientX - d.sx; this.panY = d.py + e.clientY - d.sy; break;
      case 'move': case 'scale': case 'rotate': case 'pivot': this.transformMove(e, p); break;
      case 'marquee': d.cur = p; break;
      case 'paint': this.paintMove(p); break;
      case 'shape': d.cur = e.shiftKey && AN_OPTS.shape.shape !== 'line' ? { x: d.start.x + Math.sign(p.x - d.start.x) * Math.max(Math.abs(p.x - d.start.x), Math.abs(p.y - d.start.y)), y: d.start.y + Math.sign(p.y - d.start.y) * Math.max(Math.abs(p.x - d.start.x), Math.abs(p.y - d.start.y)) } : p; break;
      case 'pose': this.poseMove(e, p); break;
      case 'path': case 'lasso': { const l = d.pts[d.pts.length - 1]; if (Math.hypot(l[0] - p.x, l[1] - p.y) * this.zoom > 2) d.pts.push([p.x, p.y]); break; }
      case 'camera': this.cameraMove(e); break;
      case 'bone-new': d.cur = p; break;
      case 'joint': this.jointMove(p); break;
      case 'part-move': this.partMove(e, p); break;
      default: break;
    }
    AnimUI.setPos(p);
    this.requestRender();
  },

  up(e) {
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    try {
      const p = this.toLocal(e);
      switch (d.type) {
        case 'move': case 'scale': case 'rotate': case 'pivot':
          if (d.changed) { anCommit(d.type === 'move' ? 'Mover' : d.type === 'rotate' ? 'Girar' : d.type === 'pivot' ? 'Punto de giro' : 'Escalar'); AnimUI.refreshPanels(); AnimTimeline.render(); }
          break;
        case 'marquee': this.marqueeEnd(d, e); break;
        case 'shape': this.shapeEnd(d, p); break;
        case 'pose': if (d.changed) { anCommit(anInRig() ? 'Pose de prueba' : 'Pose'); AnimUI.refreshPanels(); AnimTimeline.render(); } break;
        case 'path': this.pathEnd(d); break;
        case 'camera': if (d.changed) { anCommit('Mover cámara'); AnimTimeline.render(); AnimUI.refreshPanels(); } break;
        case 'bone-new': this.boneNewEnd(d, p); break;
        case 'joint': if (d.changed) { anCommit('Mover articulación'); AnimUI.refreshPanels(); } break;
        case 'part-move': if (d.changed) { anCommit('Transformar pieza'); AnimUI.refreshPanels(); } break;
        case 'lasso': this.lassoEnd(d); break;
        default: break;
      }
    } catch (err) { reportError(err); }
    this.requestRender();
  },

  dbl(e) {
    if (anInRig() || this.tool !== 'select') return;
    const lp = this.toLocal(e);
    const hit = anHitAt(lp.x, lp.y);
    if (!hit) { if (anTop()) AnimUI.exitContext(); return; }
    if (hit.el.kind === 'symbol') AnimUI.enterSymbol(hit.el.ref);
    else if (hit.el.kind === 'rig') AnimUI.enterRig(hit.el.ref);
  },

  wheel(e) {
    e.preventDefault();
    if (this.tool === 'camera' && !anTop() && !e.ctrlKey) {
      const L = AnimUI.ensureCameraLayer();
      const k = anEnsureKey(L, Anim.frame);
      k.cam.zoom = clamp(k.cam.zoom * Math.pow(1.0015, -e.deltaY), 0.05, 40);
      clearTimeout(this._camT);
      this._camT = setTimeout(() => { anCommit('Zoom de cámara'); AnimUI.refreshPanels(); AnimTimeline.render(); }, 350);
      this.requestRender();
      return;
    }
    const r = this.cv.getBoundingClientRect();
    if (e.ctrlKey || e.altKey || !e.shiftKey) this.setZoom(this.zoom * Math.pow(1.0018, -e.deltaY), e.clientX - r.left, e.clientY - r.top);
    else { this.panX -= e.deltaY; this.requestRender(); }
  },

  updateCursor(p) {
    const t = this.space ? 'hand' : this.tool;
    let cur = 'default';
    if (t === 'hand') cur = this.drag ? 'grabbing' : 'grab';
    else if (t === 'zoom') cur = 'zoom-in';
    else if (t === 'brush' || t === 'eraser') cur = 'none';
    else if (t === 'shape' || t === 'path' || t === 'bone' || t === 'lasso') cur = 'crosshair';
    else if (t === 'camera') cur = 'move';
    else if (t === 'pose') cur = this.hover?.bone ? 'grab' : 'default';
    else if (t === 'rotate') cur = p && this.handleAt(p)?.h.kind === 'pivot' ? 'crosshair' : 'alias';
    else if (t === 'select' && p) {
      const h = this.handleAt(p);
      if (h) cur = h.h.kind === 'rot' ? 'alias' : h.h.kind === 'pivot' ? 'crosshair' : 'nwse-resize';
    }
    this.cv.style.cursor = cur;
  },

  // ---------- Selección y transformación ----------

  // Herramienta Rotar: gira la selección alrededor de su punto de giro arrastrando en cualquier sitio
  rotateDown(e, p) {
    const h = this.handleAt(p);
    if (h && h.h.kind === 'pivot') return this.transformStart(e, p, 'pivot', h);
    const hit = anHitAt(p.x, p.y);
    if (hit && !Anim.sel.includes(hit.el.id)) { Anim.sel = [hit.el.id]; Anim.layerId = hit.layer.id; AnimUI.refreshPanels(); AnimTimeline.render(); }
    if (!anSelected().length) { toast('Selecciona primero lo que quieres girar'); return; }
    this.transformStart(e, p, 'rotate');
    if (this.drag) this.drag.showAngle = true;
  },

  selectDown(e, p) {
    const h = this.handleAt(p);
    if (h) return this.transformStart(e, p, h.h.kind === 'scale' ? 'scale' : h.h.kind === 'rot' ? 'rotate' : 'pivot', h);
    const hit = anHitAt(p.x, p.y);
    if (hit) {
      Anim.layerId = hit.layer.id;
      if (e.shiftKey) {
        Anim.sel = Anim.sel.includes(hit.el.id) ? Anim.sel.filter((x) => x !== hit.el.id) : [...Anim.sel, hit.el.id];
      } else if (!Anim.sel.includes(hit.el.id)) Anim.sel = [hit.el.id];
      AnimUI.refreshPanels();
      AnimTimeline.render();
      if (Anim.sel.includes(hit.el.id)) this.transformStart(e, p, 'move');
      return;
    }
    if (!e.shiftKey) Anim.sel = [];
    this.drag = { type: 'marquee', start: p, cur: null };
    AnimUI.refreshPanels();
  },

  transformStart(e, p, type, h) {
    const ids = anSelected().filter((x) => !x.layer.locked).map((x) => x.el.id);
    if (!ids.length) return;
    const box = h ? h.box : this.selBox();
    const items = [];
    for (const id of ids) {
      const pm = anFindSelected(id)?.pm || AM.id();
      anEditElements([id], (el) => items.push({ e: el, start: anDeep(el), m: AM.mul(pm, anElMatrix(el)), ipm: AM.inv(pm) }));
    }
    this.drag = { type, start: p, items, box, handle: h?.h, changed: false };
  },

  transformMove(ev, p) {
    const d = this.drag;
    let G = null;
    if (d.type === 'move') {
      let dx = p.x - d.start.x, dy = p.y - d.start.y;
      if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      G = AM.tr(dx, dy);
    } else if (d.type === 'rotate') {
      const c = d.box.pivot;
      let a = Math.atan2(p.y - c.y, p.x - c.x) - Math.atan2(d.start.y - c.y, d.start.x - c.x);
      if (ev.shiftKey) a = Math.round(a / (15 * AN_DEG)) * 15 * AN_DEG;
      G = AM.chain(AM.tr(c.x, c.y), AM.rot(a), AM.tr(-c.x, -c.y));
    } else if (d.type === 'scale') {
      const h = d.handle, B = d.box.B, inv = AM.inv(B);
      const q = AM.apply(inv, p.x, p.y);
      let ax = h.ax, ay = h.ay;
      if (ev.altKey) { ax = (d.box.b.x1 + d.box.b.x2) / 2; ay = (d.box.b.y1 + d.box.b.y2) / 2; }
      let kx = h.fx ? (q.x - ax) / ((h.lx - ax) || 1) : 1;
      let ky = h.fy ? (q.y - ay) / ((h.ly - ay) || 1) : 1;
      if (ev.shiftKey && h.fx && h.fy) { const k = Math.max(Math.abs(kx), Math.abs(ky)); kx = k * Math.sign(kx || 1); ky = k * Math.sign(ky || 1); }
      kx = Math.abs(kx) < 0.01 ? 0.01 * Math.sign(kx || 1) : kx;
      ky = Math.abs(ky) < 0.01 ? 0.01 * Math.sign(ky || 1) : ky;
      G = AM.chain(B, AM.tr(ax, ay), AM.sc(kx, ky), AM.tr(-ax, -ay), inv);
    } else if (d.type === 'pivot') {
      if (d.items.length !== 1) return;
      const it = d.items[0];
      const lp = AM.apply(AM.inv(it.m), p.x, p.y);
      const q = AM.apply(it.ipm, p.x, p.y);
      it.e.px = lp.x; it.e.py = lp.y; it.e.x = q.x; it.e.y = q.y;
      d.changed = true;
      return;
    }
    for (const it of d.items) {
      Object.assign(it.e, { x: it.start.x, y: it.start.y, rot: it.start.rot, sx: it.start.sx, sy: it.start.sy });
      anSetElFromMatrix(it.e, AM.chain(it.ipm, G, it.m));
      if (d.type === 'rotate') it.e.rot = it.start.rot + anNormDeg(it.e.rot - it.start.rot);
    }
    d.changed = true;
  },

  marqueeEnd(d, e) {
    if (!d.cur) { AnimUI.refreshPanels(); AnimTimeline.render(); return; }
    const x1 = Math.min(d.start.x, d.cur.x), x2 = Math.max(d.start.x, d.cur.x), y1 = Math.min(d.start.y, d.cur.y), y2 = Math.max(d.start.y, d.cur.y);
    const ids = [];
    for (const it of anVisibleElements()) {
      const b = anBoundsThrough(anContentBounds(it.el, it.st.local), it.m, null);
      if (b && b.x1 < x2 && b.x2 > x1 && b.y1 < y2 && b.y2 > y1) ids.push(it.el.id);
    }
    Anim.sel = e.shiftKey ? [...new Set([...Anim.sel, ...ids])] : ids;
    AnimUI.refreshPanels();
    AnimTimeline.render();
  },

  // ---------- Pincel y borrador ----------

  paintLayer() {
    const L = anLayer();
    if (!L || (L.type !== 'normal' && L.type !== 'mask')) { toast('Elige una capa normal (o de máscara) para dibujar'); return null; }
    if (L.locked) { toast('La capa está bloqueada'); return null; }
    if (!L.visible) { toast('La capa está oculta'); return null; }
    return L;
  },

  // Prepara un lienzo de trabajo en el espacio local del objetivo.
  paintSession(localM, existing, viewMargin = 0.25) {
    const Mc = this.contentM();
    const toLocal = AM.inv(AM.mul(Mc, localM));
    let b = null;
    for (const [x, y] of [[0, 0], [this.cv.width, 0], [this.cv.width, this.cv.height], [0, this.cv.height]]) { const q = AM.apply(toLocal, x, y); b = anRectUnion(b, q.x, q.y); }
    const mw = (b.x2 - b.x1) * viewMargin, mh = (b.y2 - b.y1) * viewMargin;
    b.x1 -= mw; b.x2 += mw; b.y1 -= mh; b.y2 += mh;
    if (existing) { b = anRectUnion(b, existing.x, existing.y); b = anRectUnion(b, existing.x + existing.canvas.width, existing.y + existing.canvas.height); }
    const maxSide = 6000;
    if (b.x2 - b.x1 > maxSide) { const cx = (b.x1 + b.x2) / 2; b.x1 = cx - maxSide / 2; b.x2 = cx + maxSide / 2; }
    if (b.y2 - b.y1 > maxSide) { const cy = (b.y1 + b.y2) / 2; b.y1 = cy - maxSide / 2; b.y2 = cy + maxSide / 2; }
    const ox = Math.floor(b.x1), oy = Math.floor(b.y1);
    const w = Math.ceil(b.x2) - ox, h = Math.ceil(b.y2) - oy;
    const base = createCanvas(w, h);
    if (existing) base.getContext('2d').drawImage(existing.canvas, existing.x - ox, existing.y - oy);
    return { base, stroke: createCanvas(w, h), out: createCanvas(w, h), ox, oy, localM, inv: AM.inv(localM), scale: AM.scaleOf(localM) };
  },

  paintDown(e, p, tool) {
    if (Anim.playing) return;
    let target = null, isNew = false, existing = null, localM = AM.id();
    if (anInRig()) return;
    const L = this.paintLayer();
    if (!L) return;
    const k = anEnsureKey(L, Anim.frame);
    target = k.elements.find((x) => x.kind === 'drawing' && Anim.sel.includes(x.id)) || [...k.elements].reverse().find((x) => x.kind === 'drawing');
    if (!target) {
      if (tool === 'eraser') {
        target = [...k.elements].reverse().find((x) => x.kind === 'image');
        if (!target) { toast('No hay nada que borrar en este fotograma'); return; }
      } else {
        target = anNewElement('drawing', null);
        k.elements.push(target);
        isNew = true;
      }
    }
    localM = AM.mul(anLayerMatrix(anTimeline(), L, Anim.frame), anElMatrix(target));
    const r = target.ref && Anim.rt.get(target.ref), as = target.ref && anFindAsset(target.ref);
    if (r?.canvas) existing = { canvas: r.canvas, x: as.ox || 0, y: as.oy || 0 };
    const S = this.paintSession(localM, existing);
    Anim.paint = { kind: 'el', id: target.id, canvas: S.out, ox: S.ox, oy: S.oy };
    this.drag = { type: 'paint', tool, S, target, isNew, key: k, last: null };
    this.paintMove(p);
  },

  paintMove(p) {
    const d = this.drag, S = d.S;
    const lp = AM.apply(S.inv, p.x, p.y);
    const x = lp.x - S.ox, y = lp.y - S.oy;
    const o = d.tool === 'brush' ? AN_OPTS.brush : AN_OPTS.eraser;
    const size = Math.max(0.5, o.size / S.scale);
    const sc = S.stroke.getContext('2d');
    sc.lineCap = 'round'; sc.lineJoin = 'round';
    sc.strokeStyle = sc.fillStyle = d.tool === 'brush' ? AN_OPTS.brush.color : '#000';
    sc.lineWidth = size;
    if (!d.last) { sc.beginPath(); sc.arc(x, y, size / 2, 0, 7); sc.fill(); }
    else if (AN_OPTS.brush.smooth && d.prev) {
      const mx0 = (d.prev.x + d.last.x) / 2, my0 = (d.prev.y + d.last.y) / 2, mx1 = (d.last.x + x) / 2, my1 = (d.last.y + y) / 2;
      sc.beginPath(); sc.moveTo(mx0, my0); sc.quadraticCurveTo(d.last.x, d.last.y, mx1, my1); sc.stroke();
    } else { sc.beginPath(); sc.moveTo(d.last.x, d.last.y); sc.lineTo(x, y); sc.stroke(); }
    d.prev = d.last;
    d.last = { x, y };
    this.paintComposite(d);
  },

  paintComposite(d) {
    const S = d.S, oc = S.out.getContext('2d');
    oc.globalCompositeOperation = 'source-over';
    oc.globalAlpha = 1;
    oc.clearRect(0, 0, S.out.width, S.out.height);
    oc.drawImage(S.base, 0, 0);
    if (d.tool === 'eraser') oc.globalCompositeOperation = 'destination-out';
    oc.globalAlpha = d.tool === 'brush' ? AN_OPTS.brush.opacity / 100 : 1;
    oc.drawImage(S.stroke, 0, 0);
    oc.globalCompositeOperation = 'source-over';
    oc.globalAlpha = 1;
  },

  shapeEnd(d, p) {
    const o = AN_OPTS.shape;
    const end = d.cur || p;
    if (Math.hypot(end.x - d.start.x, end.y - d.start.y) < 2) return;
    const L = this.paintLayer();
    if (!L) return;
    const k = anEnsureKey(L, Anim.frame);
    const target = anNewElement('drawing', null);
    k.elements.push(target);
    const S = this.paintSession(AM.id(), null, 0);
    const sc = S.stroke.getContext('2d');
    const a = { x: d.start.x - S.ox, y: d.start.y - S.oy }, b = { x: end.x - S.ox, y: end.y - S.oy };
    sc.strokeStyle = sc.fillStyle = o.color; sc.lineWidth = o.width; sc.lineCap = 'round'; sc.lineJoin = 'round';
    sc.beginPath();
    if (o.shape === 'rect') sc.rect(a.x, a.y, b.x - a.x, b.y - a.y);
    else if (o.shape === 'ellipse') sc.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, 7);
    else { sc.moveTo(a.x, a.y); sc.lineTo(b.x, b.y); }
    if (o.fill && o.shape !== 'line') sc.fill(); else sc.stroke();
    const dd = { tool: 'brush', S, target, isNew: true, key: k };
    const prevOp = AN_OPTS.brush.opacity;
    AN_OPTS.brush.opacity = 100;
    this.paintComposite(dd);
    AN_OPTS.brush.opacity = prevOp;
    this.finishPaint(dd, 'Forma');
  },

  finishPaint(d, label) {
    const S = d.S;
    Anim.paint = null;
    const t = anTrimCanvas(S.out);
    if (anInRig()) return this.finishPartPaint(d, t, label);
    if (!t) {
      d.key.elements = d.key.elements.filter((x) => x.id !== d.target.id);
      Anim.sel = Anim.sel.filter((x) => x !== d.target.id);
    } else {
      const a = anAddCanvasAsset(t.canvas, 'Dibujo', { ox: S.ox + t.x, oy: S.oy + t.y, internal: true });
      d.target.ref = a.id;
      if (d.target.kind === 'image') d.target.kind = 'drawing';
      if (d.isNew) {
        const b = anContentBounds(d.target);
        d.target.px = (b.x1 + b.x2) / 2; d.target.py = (b.y1 + b.y2) / 2;
        d.target.x = d.target.px; d.target.y = d.target.py;
      }
    }
    anCommit(label);
    AnimUI.refreshPanels();
    AnimTimeline.render();
    this.requestRender();
  },

  // ---------- Huesos (pose) ----------

  boneHitList(sp) {
    const out = [];
    const Mc = this.contentM();
    const consider = (rig, pose, m, elId) => {
      const P = anRigPose(rig, pose);
      for (const b of rig.bones) {
        const e = anBoneEnds(P.rest, P, b.id);
        const h = AM.apply(m, e.h.x, e.h.y), t = AM.apply(m, e.t.x, e.t.y);
        const d = anDistToSeg(sp.x, sp.y, h.x, h.y, t.x, t.y);
        if (d < 9 * this.dpr) out.push({ elId, bone: b.id, d, rig, m });
      }
    };
    if (anInRig()) { const rig = anCurRig(); if (rig) consider(rig, Anim.testPose, Mc, '_rig'); }
    else for (const it of anVisibleElements()) if (it.el.kind === 'rig') { const rig = anFindRig(it.el.ref); if (rig) consider(rig, it.el.pose || {}, AM.mul(Mc, it.m), it.el.id); }
    out.sort((a, b) => a.d - b.d);
    return out[0] || null;
  },

  hoverBone(sp) {
    const h = this.boneHitList(sp);
    const prev = this.hover?.bone;
    if (this.hover) { this.hover.bone = h?.bone || null; this.hover.el = h?.elId || null; }
    if (prev !== (h?.bone || null)) this.requestRender();
  },

  poseDown(e, p, sp) {
    const hit = this.boneHitList(sp);
    if (!hit) {
      if (!anInRig()) { const h = anHitAt(p.x, p.y); Anim.sel = h ? [h.el.id] : []; if (h) Anim.layerId = h.layer.id; AnimUI.refreshPanels(); AnimTimeline.render(); }
      return;
    }
    const rig = hit.rig, bone = rig.bones.find((b) => b.id === hit.bone);
    let el = null;
    if (hit.elId !== '_rig') {
      Anim.sel = [hit.elId];
      const f = anFindSelected(hit.elId);
      if (f) Anim.layerId = f.layer.id;
      if (f?.layer.locked) { toast('La capa está bloqueada'); return; }
      anEditElements([hit.elId], (x) => { el = x; });
      if (!el) return;
      el.pose = el.pose || {};
    }
    const ik = AN_OPTS.pose.ik !== e.altKey;
    const root = !bone.parent;
    this.drag = {
      type: 'pose', bone: bone.id, elId: hit.elId, el, rig, ik, start: p, changed: false,
      moveRoot: root && ik && !e.shiftKey && hit.elId !== '_rig' && anBoneChildren(rig, bone.id).length !== 0,
      startEl: el ? { x: el.x, y: el.y } : null,
      lastAng: null,
    };
    AnimUI.refreshPanels();
    AnimTimeline.render();
  },

  poseMove(e, p) {
    const d = this.drag;
    const pose = d.el ? d.el.pose : Anim.testPose;
    const pm = d.el ? anFindSelected(d.elId)?.pm || AM.id() : AM.id();
    const toRig = d.el ? AM.inv(AM.mul(pm, anElMatrix(d.el))) : AM.id();
    if (d.moveRoot) {
      const ip = AM.inv(pm), dx = p.x - d.start.x, dy = p.y - d.start.y;
      d.el.x = d.startEl.x + ip[0] * dx + ip[2] * dy; d.el.y = d.startEl.y + ip[1] * dx + ip[3] * dy;
      d.changed = true; return;
    }
    const lp = AM.apply(toRig, p.x, p.y);
    const bone = d.rig.bones.find((b) => b.id === d.bone);
    if (d.ik && bone.parent) {
      anSolveIK(d.rig, pose, d.bone, lp);
    } else {
      const P = anRigPose(d.rig, pose);
      const h = AM.apply(P.posed.get(d.bone), 0, 0);
      const a = Math.atan2(lp.y - h.y, lp.x - h.x);
      if (d.lastAng != null) pose[d.bone] = anClampBone(bone, anNormDeg((pose[d.bone] || 0) + anNormRad(a - d.lastAng) / AN_DEG));
      d.lastAng = a;
    }
    d.changed = true;
  },

  // ---------- Trayectoria ----------

  pathDown(e, p) {
    const tl = anTimeline();
    let L = anLayer(tl);
    if (!L) return;
    let guide = L.type === 'guide' ? L : L.guide ? anFindLayer(L.guide, tl) : null;
    this.drag = { type: 'path', pts: [[p.x, p.y]], guideId: guide?.id || null, layerId: L.id };
  },

  pathEnd(d) {
    if (d.pts.length < 3) return;
    const tl = anTimeline();
    let guide = d.guideId && anFindLayer(d.guideId, tl);
    const L = anFindLayer(d.layerId, tl);
    if (!guide) {
      if (!L || L.type !== 'normal') { toast('Elige la capa del objeto que debe seguir la trayectoria'); return; }
      guide = anNewLayer('Guía: ' + L.name, 'guide', L.end);
      guide.color = '#9b59ff';
      tl.layers.splice(tl.layers.indexOf(L), 0, guide);
      L.guide = guide.id;
    }
    const pts = anSimplify(d.pts, 1.2 / this.zoom).map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
    const target = L && L.type === 'normal' ? L : null;
    if (target) guide.end = Math.max(guide.end, target.end);
    const span = anSpanOf(guide, Anim.frame) || anSpanOf(guide, 0);
    const k = span ? span.key : anEnsureKey(guide, Anim.frame, tl);
    k.path = pts;
    anCommit('Trayectoria de movimiento');
    AnimUI.refreshAll();
    const tw = target && anSpanOf(target, Anim.frame);
    toast(tw && tw.key.tween ? 'El objeto seguirá la trayectoria durante la interpolación' : 'Trayectoria creada. Crea una interpolación en la capa del objeto para que la siga.', 4500);
  },

  // ---------- Cámara ----------

  cameraDown(e, p) {
    if (anTop()) { toast('La cámara se usa en la escena, no dentro de un símbolo'); return; }
    const L = AnimUI.ensureCameraLayer();
    const k = anEnsureKey(L, Anim.frame);
    const Mc0 = this.contentM();
    this.drag = { type: 'camera', key: k, cam0: { ...k.cam }, Mc0, s0: (() => { const sp = this.toScreen(e); return AM.apply(AM.inv(Mc0), sp.x, sp.y); })(), changed: false };
  },

  cameraMove(e) {
    const d = this.drag;
    const sp = this.toScreen(e);
    const q = AM.apply(AM.inv(d.Mc0), sp.x, sp.y);
    const dx = q.x - d.s0.x, dy = q.y - d.s0.y;
    const s = Anim.camView ? -1 : 1;
    d.key.cam.x = d.cam0.x + dx * s;
    d.key.cam.y = d.cam0.y + dy * s;
    d.changed = true;
  },

  // ---------- Editor de personajes ----------

  rigDown(e, p, tool) {
    const rig = anCurRig();
    if (!rig) return;
    if (tool !== 'pose' && Object.keys(Anim.testPose).some((k) => Anim.testPose[k])) { Anim.testPose = {}; toast('Pose de prueba restablecida para editar'); }
    const sp = this.toScreen(e);
    if (tool === 'pose') return this.poseDown(e, p, sp);
    if (tool === 'bone') {
      let start = p, parent = null;
      const tol = 10 / (AM.scaleOf(this.contentM()) / this.dpr);
      for (const b of rig.bones) if (Math.hypot(b.tx - p.x, b.ty - p.y) < tol) { start = { x: b.tx, y: b.ty }; parent = b.id; break; }
      if (!parent) {
        let best = null, bd = tol;
        for (const b of rig.bones) { const dd = anDistToSeg(p.x, p.y, b.hx, b.hy, b.tx, b.ty); if (dd < bd) { bd = dd; best = b; } }
        if (best) parent = best.id;
      }
      this.drag = { type: 'bone-new', start, parent, cur: null };
      return;
    }
    if (tool === 'lasso') { this.drag = { type: 'lasso', pts: [[p.x, p.y]] }; return; }
    if (tool === 'brush' || tool === 'eraser') return this.partPaintDown(e, p, tool, rig);
    if (tool === 'select') {
      const h = this.handleAt(p);
      const part0 = rig.parts.find((x) => x.id === Anim.rigSel.part);
      if (h && part0 && h.h.kind !== 'pivot') {
        this.drag = { type: 'part-move', mode: h.h.kind === 'rot' ? 'rotate' : 'scale', handle: h.h, box: h.box, start: p, part: part0, m0: [...part0.m], changed: false };
        return;
      }
      // Articulaciones
      const tol = 7 / (AM.scaleOf(this.contentM()) / this.dpr);
      for (const b of rig.bones) {
        for (const end of ['t', 'h']) {
          const x = end === 't' ? b.tx : b.hx, y = end === 't' ? b.ty : b.hy;
          if (Math.hypot(x - p.x, y - p.y) < tol) {
            Anim.rigSel.bone = b.id;
            const linked = end === 't' ? rig.bones.filter((c) => c.parent === b.id && Math.hypot(c.hx - b.tx, c.hy - b.ty) < 0.5) : [];
            this.drag = { type: 'joint', bone: b, end, linked, changed: false };
            AnimUI.refreshPanels();
            return;
          }
        }
      }
      const bh = this.boneHitList(sp);
      if (bh) { Anim.rigSel.bone = bh.bone; AnimUI.refreshPanels(); this.requestRender(); return; }
      const part = anHitRigPart(rig, Anim.testPose, p.x, p.y);
      Anim.rigSel.part = part ? part.id : null;
      Anim.rigSel.bone = null;
      AnimUI.refreshPanels();
      if (part) this.drag = { type: 'part-move', mode: 'move', start: p, part, m0: [...part.m], changed: false };
    }
  },

  jointMove(p) {
    const d = this.drag, b = d.bone;
    if (d.end === 't') { b.tx = p.x; b.ty = p.y; for (const c of d.linked) { c.hx = p.x; c.hy = p.y; } }
    else { b.hx = p.x; b.hy = p.y; }
    d.changed = true;
  },

  partMove(e, p) {
    const d = this.drag;
    let G;
    if (d.mode === 'move') G = AM.tr(p.x - d.start.x, p.y - d.start.y);
    else if (d.mode === 'rotate') {
      const c = d.box.center;
      let a = Math.atan2(p.y - c.y, p.x - c.x) - Math.atan2(d.start.y - c.y, d.start.x - c.x);
      if (e.shiftKey) a = Math.round(a / (15 * AN_DEG)) * 15 * AN_DEG;
      G = AM.chain(AM.tr(c.x, c.y), AM.rot(a), AM.tr(-c.x, -c.y));
    } else {
      const h = d.handle, B = d.box.B, inv = AM.inv(B), q = AM.apply(inv, p.x, p.y);
      let kx = h.fx ? (q.x - h.ax) / ((h.lx - h.ax) || 1) : 1, ky = h.fy ? (q.y - h.ay) / ((h.ly - h.ay) || 1) : 1;
      if (e.shiftKey && h.fx && h.fy) { const k = Math.max(Math.abs(kx), Math.abs(ky)); kx = k * Math.sign(kx || 1); ky = k * Math.sign(ky || 1); }
      G = AM.chain(B, AM.tr(h.ax, h.ay), AM.sc(kx || 0.01, ky || 0.01), AM.tr(-h.ax, -h.ay), inv);
    }
    d.part.m = AM.mul(G, d.m0);
    d.changed = true;
  },

  boneNewEnd(d, p) {
    const end = d.cur || p;
    const s = AM.scaleOf(this.contentM()) / this.dpr;
    if (Math.hypot(end.x - d.start.x, end.y - d.start.y) * s < 8) return;
    const rig = anCurRig();
    const n = rig.bones.length + 1;
    const b = { id: anId('b'), name: 'hueso_' + n, parent: d.parent, hx: d.start.x, hy: d.start.y, tx: end.x, ty: end.y, min: null, max: null, pin: false };
    rig.bones.push(b);
    Anim.rigSel.bone = b.id;
    anCommit('Crear hueso');
    AnimUI.refreshPanels();
  },

  lassoEnd(d) {
    if (d.pts.length < 3) return;
    const rig = anCurRig();
    const poly = d.pts.map(([x, y]) => ({ x, y }));
    let part = rig.parts.find((x) => x.id === Anim.rigSel.part && !x.sym);
    if (!part || !anPolyTouchesPart(part, poly)) part = [...rig.parts].reverse().find((x) => !x.sym && anPolyTouchesPart(x, poly));
    if (!part) { toast('El lazo no rodea ninguna parte de la imagen'); return; }
    const np = anCutPart(rig, part, poly);
    if (np) {
      Anim.rigSel.part = np.id;
      anCommit('Recortar pieza');
      AnimUI.refreshPanels();
      toast(`Nueva pieza: ${np.name}. Sigue recortando o crea los huesos (X).`, 3500);
    }
  },

  partPaintDown(e, p, tool, rig) {
    let part = rig.parts.find((x) => x.id === Anim.rigSel.part && !x.sym);
    let isNew = false;
    if (!part) {
      if (tool === 'eraser') { toast('Selecciona la pieza que quieres borrar'); return; }
      part = { id: anId('p'), name: 'Pieza ' + (rig.parts.length + 1), asset: null, bone: null, m: AM.id(), mesh: null };
      rig.parts.push(part);
      Anim.rigSel.part = part.id;
      isNew = true;
    }
    const r = part.asset && Anim.rt.get(part.asset);
    const S = this.paintSession(part.m, r?.canvas ? { canvas: r.canvas, x: 0, y: 0 } : null);
    Anim.paint = { kind: 'part', id: part.id, canvas: S.out, ox: S.ox, oy: S.oy };
    this.drag = { type: 'paint', tool, S, target: part, isNew, part, last: null };
    this.paintMove(p);
  },

  finishPartPaint(d, t, label) {
    const rig = anCurRig();
    const part = d.part;
    if (!t) {
      if (d.isNew || part.asset == null) rig.parts = rig.parts.filter((x) => x.id !== part.id);
      else { rig.parts = rig.parts.filter((x) => x.id !== part.id); Anim.rigSel.part = null; }
    } else {
      const a = anAddCanvasAsset(t.canvas, part.name, { internal: true });
      part.asset = a.id;
      part.m = AM.mul(part.m, AM.tr(d.S.ox + t.x, d.S.oy + t.y));
      if (part.mesh) { part.mesh = anBuildMesh(part); anAutoWeights(rig, part); }
    }
    anCommit(label);
    AnimUI.refreshPanels();
    this.requestRender();
  },
};

// Al soltar el pincel se guarda el dibujo (necesita el arrastre completo).
{
  const origUp = AnimView.up;
  AnimView.up = function (e) {
    if (this.drag && this.drag.type === 'paint') {
      const d = this.drag;
      this.drag = null;
      try { this.finishPaint(d, d.tool === 'brush' ? 'Pincel' : 'Borrador'); } catch (err) { Anim.paint = null; reportError(err); }
      return;
    }
    return origUp.call(this, e);
  };
}

function anPolyTouchesPart(part, poly) {
  const inv = AM.inv(part.m);
  const lp = poly.map((p) => AM.apply(inv, p.x, p.y));
  const a = anFindAsset(part.asset);
  if (!a) return false;
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const p of lp) { x1 = Math.min(x1, p.x); y1 = Math.min(y1, p.y); x2 = Math.max(x2, p.x); y2 = Math.max(y2, p.y); }
  x1 = Math.max(0, Math.floor(x1)); y1 = Math.max(0, Math.floor(y1)); x2 = Math.min(a.w - 1, Math.ceil(x2)); y2 = Math.min(a.h - 1, Math.ceil(y2));
  const step = Math.max(1, Math.floor(Math.max(x2 - x1, y2 - y1) / 60));
  for (let y = y1; y <= y2; y += step) for (let x = x1; x <= x2; x += step) if (anAlphaAt(part.asset, x, y) > 10 && anPointInPoly(x, y, lp)) return true;
  return false;
}

// Corta la zona del lazo de una pieza y la convierte en una pieza nueva (con un pequeño solape para que no se note el corte).
function anCutPart(rig, part, polyRig) {
  const src = Anim.rt.get(part.asset)?.canvas;
  if (!src) return null;
  const inv = AM.inv(part.m);
  const poly = polyRig.map((p) => AM.apply(inv, p.x, p.y));
  const pathOf = (ctx) => { ctx.beginPath(); poly.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); };
  const piece = createCanvas(src.width, src.height);
  const pc = piece.getContext('2d');
  pathOf(pc); pc.fillStyle = '#000'; pc.fill();
  pc.lineWidth = 3; pc.lineJoin = 'round'; pc.strokeStyle = '#000'; pc.stroke();
  pc.globalCompositeOperation = 'source-in';
  pc.drawImage(src, 0, 0);
  const rest = cloneCanvas(src);
  const rc = rest.getContext('2d');
  rc.globalCompositeOperation = 'destination-out';
  pathOf(rc); rc.fill();
  const tp = anTrimCanvas(piece);
  if (!tp) { toast('No hay píxeles dentro del lazo'); return null; }
  const tr = anTrimCanvas(rest);
  const n = rig.parts.length + 1;
  const a = anAddCanvasAsset(tp.canvas, 'Pieza ' + n, { internal: true });
  const np = { id: anId('p'), name: 'Pieza ' + n, asset: a.id, bone: part.bone, m: AM.mul(part.m, AM.tr(tp.x, tp.y)), mesh: null };
  const idx = rig.parts.indexOf(part);
  if (tr) {
    const ra = anAddCanvasAsset(tr.canvas, part.name, { internal: true });
    part.asset = ra.id;
    part.m = AM.mul(part.m, AM.tr(tr.x, tr.y));
    if (part.mesh) { part.mesh = anBuildMesh(part); anAutoWeights(rig, part); }
    rig.parts.splice(idx + 1, 0, np);
  } else {
    rig.parts.splice(idx, 1, np);
  }
  return np;
}
