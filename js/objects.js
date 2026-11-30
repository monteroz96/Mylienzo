'use strict';
// Objetos editables: figuras y textos que siguen siendo editables después de insertarlos.
// La capa guarda qué es (layer.obj) y se vuelve a dibujar en vectorial al moverla, escalarla o girarla.
//   figura: {kind:'figure', fig, mode, colors:{primary, secondary}, cx, cy, w, h, rot, flip, alpha}
//   texto:  {kind:'text', text, font, size, bold, italic, align, color, cx, cy, w, h, rot}
//   imagen: {kind:'image', cx, cy, w, h, rot, flip, alpha, srcW, srcH}. Los píxeles originales van en layer.imgSrc
//           (no en obj, que se copia como JSON): al escalar siempre se parte del original y no se pierde calidad.

const objClone = (o) => (o ? JSON.parse(JSON.stringify(o)) : null);
const OBJ_DEG = Math.PI / 180;

function objTextSize(o) {
  const c = createCanvas(4, 4).getContext('2d');
  c.font = `${o.italic ? 'italic ' : ''}${o.bold ? 'bold ' : ''}${o.size}px "${o.font}"`;
  const lines = String(o.text).split('\n');
  const w = Math.max(1, ...lines.map((s) => c.measureText(s).width));
  return { w: Math.ceil(w), h: Math.ceil(lines.length * o.size * 1.2) };
}

// Vuelve a dibujar la capa a partir de su objeto.
function renderObjLayer(l) {
  const o = l.obj;
  if (!o) return;
  if (o.kind === 'image' && !l.imgSrc) { l.obj = null; return; }   // sin los píxeles originales queda como imagen normal, tal cual
  const c = l.canvas.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, l.canvas.width, l.canvas.height);
  if (o.kind === 'text') {
    const s = objTextSize(o);
    o.w = s.w; o.h = s.h;
  }
  c.save();
  c.translate(o.cx, o.cy);
  c.rotate((o.rot || 0) * OBJ_DEG);
  if (o.flip) c.scale(-1, 1);
  if (o.kind === 'figure') {
    const fig = figById(o.fig);
    const w = Math.max(1, Math.ceil(o.w)), h = Math.max(1, Math.ceil(o.h));
    // Se dibuja aparte y se pega: algunas figuras recortan huecos y no deben agujerear la capa
    const t = createCanvas(w + 4, h + 4);
    drawFigure(t.getContext('2d'), fig, 2, 2, o.w, o.h, o.mode, o.colors);
    c.globalAlpha = o.alpha ?? 1;
    c.drawImage(t, -o.w / 2 - 2, -o.h / 2 - 2);
  } else if (o.kind === 'text') {
    drawText(c, o.text, -o.w / 2, -o.h / 2, o, o.color);
  } else if (o.kind === 'image') {
    c.globalAlpha = o.alpha ?? 1;
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.drawImage(l.imgSrc, -o.w / 2, -o.h / 2, o.w, o.h);
  }
  c.restore();
}

// Esquinas del objeto en la imagen (con el giro aplicado)
function objToWorld(o, x, y) {
  const r = (o.rot || 0) * OBJ_DEG, cs = Math.cos(r), sn = Math.sin(r);
  return { x: o.cx + x * cs - y * sn, y: o.cy + x * sn + y * cs };
}
function objToLocal(o, p) {
  const r = -(o.rot || 0) * OBJ_DEG, cs = Math.cos(r), sn = Math.sin(r), dx = p.x - o.cx, dy = p.y - o.cy;
  return { x: dx * cs - dy * sn, y: dx * sn + dy * cs };
}
function objBounds(o, pad = 4) {
  const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => objToWorld(o, (sx * o.w) / 2, (sy * o.h) / 2));
  return { x1: Math.min(...pts.map((p) => p.x)) - pad, y1: Math.min(...pts.map((p) => p.y)) - pad, x2: Math.max(...pts.map((p) => p.x)) + pad, y2: Math.max(...pts.map((p) => p.y)) + pad };
}

const OBJ_HANDLES = [
  ['nw', -1, -1], ['n', 0, -1], ['ne', 1, -1], ['e', 1, 0], ['se', 1, 1], ['s', 0, 1], ['sw', -1, 1], ['w', -1, 0],
];

// ¿Qué parte del objeto hay bajo p? 'rot', un asa ('nw', 'e'…), 'in' o null
function objHit(o, p) {
  const z = View.zoom, tol = 7 / z, q = objToLocal(o, p);
  const hw = o.w / 2, hh = o.h / 2;
  if (Math.hypot(q.x, q.y + hh + 26 / z) <= tol + 1 / z) return 'rot';
  for (const [id, sx, sy] of OBJ_HANDLES) {
    if (o.kind === 'text' && (sx === 0 || sy === 0)) continue;
    if (Math.abs(q.x - sx * hw) <= tol && Math.abs(q.y - sy * hh) <= tol) return id;
  }
  if (Math.abs(q.x) <= hw + 2 / z && Math.abs(q.y) <= hh + 2 / z) return 'in';
  return null;
}

// Pasar una capa-objeto a imagen normal (al pintar encima, filtros…). Se puede deshacer.
function ensureRaster(l) {
  if (!l || !l.obj) return;
  if (l.obj.kind === 'image') { l.obj = null; return; }   // una imagen con asas ya es una imagen normal: se suelta sin avisar
  const kind = l.obj.kind === 'text' ? 'El texto' : 'La figura';
  transact('Convertir en imagen', () => { l.obj = null; });
  toast(`${kind} «${l.name}» ahora es una imagen normal: ya no se edita como objeto (Ctrl+Z para volver).`, 4500);
}

// Recolocar los objetos cuando cambia el tamaño o el encuadre de toda la imagen
function objsAfterDocChange(fn) {
  for (const l of docLayers()) {
    if (!l.obj) continue;
    if (fn(l.obj) === false) l.obj = null; else renderObjLayer(l);
  }
}

// Imagen normal -> imagen con asas, sin cambiar un píxel: se recorta a lo que tiene contenido y se guarda el original.
function rasterToImageObj(l) {
  if (!l || l.obj) return false;
  const b = maskBounds(l.canvas);
  if (!b) return false;
  const src = createCanvas(b.w, b.h);
  src.getContext('2d').drawImage(l.canvas, -b.x, -b.y);
  l.imgSrc = src;
  l.obj = { kind: 'image', cx: b.x + b.w / 2, cy: b.y + b.h / 2, w: b.w, h: b.h, rot: 0, flip: false, alpha: 1, srcW: b.w, srcH: b.h };
  return true;
}
// ¿Hay píxel (no transparente) de la capa l en p?
function layerHasPixel(l, p) {
  const x = Math.floor(p.x), y = Math.floor(p.y);
  if (x < 0 || y < 0 || x >= l.canvas.width || y >= l.canvas.height) return false;
  return l.canvas.getContext('2d').getImageData(x, y, 1, 1).data[3] > 8;
}

const ObjEdit = {
  hidden: false, drag: null,

  layer() { const l = activeLayer(); return l && l.obj && l.visible ? l : null; },
  shown() { return !!this.layer() && !this.hidden; },
  // Capa-objeto visible más alta bajo el punto (para elegirla con un clic)
  pickAt(p, kind) {
    const order = App.doc.order;
    for (let i = order.length - 1; i >= 0; i--) {
      const l = App.layers.get(order[i]);
      if (!l.visible || !l.obj || (kind && l.obj.kind !== kind)) continue;
      const q = objToLocal(l.obj, p);
      if (Math.abs(q.x) <= l.obj.w / 2 && Math.abs(q.y) <= l.obj.h / 2) return l;
    }
    return null;
  },

  // Imagen normal bajo el punto, para darle asas con un clic: primero la capa activa; si no, la más alta con algo
  // pintado ahí. El fondo (la capa de abajo) solo si es la activa: así hacer clic en lo vacío no agarra el fondo.
  imageAt(p) {
    const act = activeLayer();
    if (act && act.visible && !act.obj && layerHasPixel(act, p)) return act;
    const order = App.doc.order;
    for (let i = order.length - 1; i >= 1; i--) {
      const l = App.layers.get(order[i]);
      if (l.visible && !l.obj && layerHasPixel(l, p)) return l;
    }
    return null;
  },

  // Empieza a editar si p toca el objeto activo (sus asas o su interior) u otro objeto. Devuelve true si se encarga.
  down(p, e, opts = {}) {
    let l = this.shown() ? this.layer() : null;
    let part = l ? objHit(l.obj, p) : null;
    if (opts.kind && l && l.obj.kind !== opts.kind) { l = null; part = null; }
    if (!part) {
      const other = this.pickAt(p, opts.kind);
      if (!other) return false;
      l = other;
      part = 'in';
      if (App.doc.active !== l.id) { App.doc.active = l.id; UI.refreshLayers(); }
    }
    if (l.locked) { layerEditable(l); return true; }
    this.hidden = false;
    const o = l.obj;
    this.drag = {
      l, part, p0: p, o0: objClone(o), moved: false,
      sb: structSnap(), before: cloneCanvas(l.canvas),
      a0: Math.atan2(p.y - o.cy, p.x - o.cx) / OBJ_DEG - (o.rot || 0),
    };
    return true;
  },
  move(p, e) {
    const d = this.drag;
    if (!d) return;
    const l = d.l, o0 = d.o0, o = l.obj;
    if (!d.moved && Math.hypot(p.x - d.p0.x, p.y - d.p0.y) * View.zoom < 2) return;
    d.moved = true;
    const old = objBounds(o);
    if (d.part === 'in') {
      o.cx = o0.cx + p.x - d.p0.x; o.cy = o0.cy + p.y - d.p0.y;
    } else if (d.part === 'rot') {
      let a = Math.atan2(p.y - o0.cy, p.x - o0.cx) / OBJ_DEG - d.a0;
      if (e.shiftKey) a = Math.round(a / 15) * 15;
      o.rot = ((a % 360) + 540) % 360 - 180;
    } else {
      const [, sx, sy] = OBJ_HANDLES.find((h) => h[0] === d.part);
      const q = objToLocal(o0, p);
      const ax = (-sx * o0.w) / 2, ay = (-sy * o0.h) / 2;
      let w = sx ? Math.max(4, (q.x - ax) * sx) : o0.w, h = sy ? Math.max(4, (q.y - ay) * sy) : o0.h;
      const uniform = o0.kind === 'text' || (sx && sy && !e.shiftKey);
      if (uniform) { const k = Math.max(sx ? w / o0.w : 0, sy ? h / o0.h : 0); w = o0.w * k; h = o0.h * k; }
      const lc = { x: sx ? ax + (sx * w) / 2 : 0, y: sy ? ay + (sy * h) / 2 : 0 };
      const c = objToWorld(o0, lc.x, lc.y);
      if (o0.kind === 'text') o.size = Math.max(4, o0.size * (w / o0.w));
      o.w = w; o.h = h; o.cx = c.x; o.cy = c.y;
    }
    renderObjLayer(l);
    const nb = objBounds(o);
    View.invalidate({ x1: Math.min(old.x1, nb.x1), y1: Math.min(old.y1, nb.y1), x2: Math.max(old.x2, nb.x2), y2: Math.max(old.y2, nb.y2) });
    this.status(o);
  },
  up() {
    const d = this.drag;
    this.drag = null;
    if (!d) return null;
    if (d.moved) {
      const label = d.part === 'in' ? 'Mover objeto' : d.part === 'rot' ? 'Girar objeto' : 'Cambiar tamaño';
      History.push({ label, steps: [{ t: 'struct', before: d.sb, after: structSnap() }, { t: 'layer', id: d.l.id, before: d.before, after: cloneCanvas(d.l.canvas) }] });
      View.invalidate();
      UI.refreshLayers();
    }
    UI.setMsg('');
    return d;
  },
  cancel() {
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    d.l.obj = d.o0;
    renderObjLayer(d.l);
    View.invalidate();
  },
  status(o) {
    const pct = o.kind === 'image' ? ` · ${Math.round((o.w / o.srcW) * 100)} %${Math.abs(o.w / o.srcW - o.h / o.srcH) > 0.005 ? ` × ${Math.round((o.h / o.srcH) * 100)} %` : ''} del original` : '';
    UI.setMsg(`${Math.round(o.w)} × ${Math.round(o.h)} px${pct}${o.rot ? ` · ${Math.round(o.rot)}°` : ''}${o.kind === 'text' ? ` · ${Math.round(o.size)} px de letra` : ''}`);
  },
  nudge(l, dx, dy) {
    const sb = structSnap(), before = cloneCanvas(l.canvas);
    l.obj.cx += dx; l.obj.cy += dy;
    renderObjLayer(l);
    History.push({ label: 'Mover objeto', steps: [{ t: 'struct', before: sb, after: structSnap() }, { t: 'layer', id: l.id, before, after: cloneCanvas(l.canvas) }] });
    View.invalidate();
  },
  cursorAt(p) {
    const l = this.shown() ? this.layer() : null;
    const part = l ? objHit(l.obj, p) : null;
    if (!part) return this.pickAt(p) ? 'pointer' : null;
    if (part === 'in') return 'move';
    if (part === 'rot') return 'grab';
    // Cursor de redimensionar según el giro
    const [, sx, sy] = OBJ_HANDLES.find((h) => h[0] === part);
    const ang = (((Math.atan2(sy, sx) / OBJ_DEG + (l.obj.rot || 0)) % 180) + 180) % 180;
    return ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][Math.round(ang / 45) % 4];
  },
  overlay(o, v) {
    const l = this.layer();
    if (!l || this.hidden) return;
    const ob = l.obj, z = v.zoom, hw = ob.w / 2, hh = ob.h / 2;
    const P = (x, y) => objToWorld(ob, x, y);
    o.save();
    o.lineWidth = 1.5 / z;
    o.strokeStyle = '#2f8cff';
    o.beginPath();
    [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].forEach(([x, y], i) => { const q = P(x, y); i ? o.lineTo(q.x, q.y) : o.moveTo(q.x, q.y); });
    o.closePath(); o.stroke();
    const top = P(0, -hh), rot = P(0, -hh - 26 / z);
    o.beginPath(); o.moveTo(top.x, top.y); o.lineTo(rot.x, rot.y); o.stroke();
    o.fillStyle = '#fff';
    o.beginPath(); o.arc(rot.x, rot.y, 5 / z, 0, Math.PI * 2); o.fill(); o.stroke();
    const r = 4.5 / z;
    for (const [, sx, sy] of OBJ_HANDLES) {
      if (ob.kind === 'text' && (sx === 0 || sy === 0)) continue;
      const q = P(sx * hw, sy * hh);
      o.fillRect(q.x - r, q.y - r, r * 2, r * 2);
      o.strokeRect(q.x - r, q.y - r, r * 2, r * 2);
    }
    o.restore();
  },

  // Tamaño exacto de una imagen, en % de su tamaño original (sin perder calidad: siempre se parte del original)
  editImage(l) {
    const o0 = objClone(l.obj), sb = structSnap(), before = cloneCanvas(l.canvas);
    const kw0 = o0.w / o0.srcW, kh0 = o0.h / o0.srcH;
    const apply = (v) => {
      const o = l.obj, kw = v.w / 100, kh = v.keep ? kw : v.h / 100;
      o.w = Math.max(1, o.srcW * kw); o.h = Math.max(1, o.srcH * kh);
      o.rot = v.rot; o.flip = v.flip;
      renderObjLayer(l);
      View.invalidate();
      this.status(o);
    };
    Dialog.open({
      title: 'Tamaño de la imagen', width: 420, preview: true,
      fields: [
        { type: 'range', key: 'w', label: 'Ancho', min: 1, max: 400, value: Math.round(kw0 * 100), unit: '%' },
        { type: 'range', key: 'h', label: 'Alto', min: 1, max: 400, value: Math.round(kh0 * 100), unit: '%' },
        { type: 'check', key: 'keep', label: 'Mantener la proporción (el alto sigue al ancho)', value: Math.abs(kw0 - kh0) < 0.005 },
        { type: 'range', key: 'rot', label: 'Giro', min: -180, max: 180, value: Math.round(o0.rot || 0), unit: '°' },
        { type: 'check', key: 'flip', label: 'Voltear horizontal (espejo)', value: !!o0.flip },
        { type: 'info', html: `<span class="muted">Original: ${o0.srcW} × ${o0.srcH} px. También puedes arrastrar las asas sobre la imagen con la herramienta Mover (V): una esquina cambia el tamaño sin deformar (Mayús: deformar), un lado la estira.</span>` },
      ],
      onChange: apply,
      onOk: (v) => {
        apply(v);
        History.push({ label: 'Tamaño de la imagen', steps: [{ t: 'struct', before: sb, after: structSnap() }, { t: 'layer', id: l.id, before, after: cloneCanvas(l.canvas) }] });
        UI.refreshLayers();
        UI.setMsg('');
      },
      onCancel: () => { l.obj = o0; renderObjLayer(l); View.invalidate(); UI.setMsg(''); },
    });
  },

  // Cambiar la figura, sus colores o el texto
  editProps(l = this.layer()) {
    if (!l || !l.obj) return;
    if (!layerEditable(l)) return;
    if (l.obj.kind === 'text') { openTextDialog(null, l); return; }
    if (l.obj.kind === 'image') { this.editImage(l); return; }
    const o0 = objClone(l.obj), sb = structSnap(), before = cloneCanvas(l.canvas);
    const figs = FIG_CATS.flatMap(([cat, cname]) => FIGURES.filter((f) => f.cat === cat).map((f) => [f.id, `${cname} · ${f.name}`]));
    const apply = (v) => {
      const o = l.obj, nf = figById(v.fig);
      if (nf.id !== o.fig) {
        // Al cambiar de figura se conserva el tamaño mayor y se adopta la proporción de la nueva
        const k = Math.max(o.w, o.h) / Math.max(...nf.size);
        o.w = nf.size[0] * k; o.h = nf.size[1] * k; o.fig = nf.id;
      }
      o.mode = v.mode;
      if (v.mode === 'mine' && (o0.mode !== 'mine' || v.recolor)) o.colors = { primary: App.colors.primary, secondary: App.colors.secondary };
      o.alpha = v.alpha / 100;
      o.rot = v.rot;
      o.flip = v.flip;
      renderObjLayer(l);
      View.invalidate();
    };
    Dialog.open({
      title: 'Editar figura', width: 420, preview: true,
      fields: [
        { type: 'select', key: 'fig', label: 'Figura', options: figs, value: o0.fig },
        { type: 'select', key: 'mode', label: 'Colores', options: [['orig', 'Originales'], ['mine', 'Mis colores (principal y secundario)']], value: o0.mode || 'orig' },
        { type: 'check', key: 'recolor', label: 'Usar mis colores actuales', value: false },
        { type: 'range', key: 'alpha', label: 'Opacidad', min: 1, max: 100, value: Math.round((o0.alpha ?? 1) * 100), unit: '%' },
        { type: 'range', key: 'rot', label: 'Giro', min: -180, max: 180, value: Math.round(o0.rot || 0), unit: '°' },
        { type: 'check', key: 'flip', label: 'Voltear horizontal (espejo)', value: !!o0.flip },
        { type: 'info', html: '<span class="muted">Para cambiar el tamaño, girar o mover arrastra las asas sobre la imagen con la herramienta Mover (V) o Figuras (F).</span>' },
      ],
      onChange: apply,
      onOk: (v) => {
        apply(v);
        l.name = figById(l.obj.fig).name;
        History.push({ label: 'Editar figura', steps: [{ t: 'struct', before: sb, after: structSnap() }, { t: 'layer', id: l.id, before, after: cloneCanvas(l.canvas) }] });
        UI.refreshLayers();
      },
      onCancel: () => { l.obj = o0; renderObjLayer(l); View.invalidate(); },
    });
  },
};
