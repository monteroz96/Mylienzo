'use strict';
// Documento, capas, selección, operaciones de imagen y portapapeles.

const BLEND_MODES = [
  ['source-over', 'Normal'], ['multiply', 'Multiplicar'], ['screen', 'Trama'], ['overlay', 'Superponer'],
  ['darken', 'Oscurecer'], ['lighten', 'Aclarar'], ['color-dodge', 'Sobreexponer color'], ['color-burn', 'Subexponer color'],
  ['hard-light', 'Luz fuerte'], ['soft-light', 'Luz suave'], ['difference', 'Diferencia'], ['exclusion', 'Exclusión'],
  ['hue', 'Tono'], ['saturation', 'Saturación'], ['color', 'Color'], ['luminosity', 'Luminosidad'],
];

const App = {
  doc: null,             // {width, height, order:[ids de abajo a arriba], active, nameSeq}
  layers: new Map(),     // id -> capa (incluye capas eliminadas que siguen en el historial)
  selection: null,       // {mask, path, edge, bounds}
  selOffset: null,       // desplazamiento temporal al mover una selección
  preview: null,         // {layerId, canvas, x, y, op, alpha} trazo en curso
  cropRect: null,
  colors: { primary: '#000000', secondary: '#ffffff' },
  opts: {
    brush: { size: 20, opacity: 100, hardness: 80 },
    pencil: { size: 1, opacity: 100 },
    eraser: { size: 30, opacity: 100, hardness: 80 },
    fill: { tolerance: 32, contiguous: true, allLayers: false, opacity: 100 },
    wand: { tolerance: 32, contiguous: true, allLayers: false },
    gradient: { type: 'linear', mode: 'colors', opacity: 100 },
    shape: { shape: 'rect', style: 'fill', lineWidth: 4, radius: 16, opacity: 100 },
    line: { width: 3, opacity: 100, snap: true },
    figure: { fig: 'calendar', cat: 'office', mode: 'orig', opacity: 100, newLayer: true },
    text: { font: 'Arial', size: 48, bold: false, italic: false, align: 'left' },
    eyedropper: { source: 'comp' },
  },
  file: { path: null, name: 'Sin título', format: null },
  dirty: false,
  clip: null,
};

let layerSeq = 1;

function newLayer(name, w = App.doc.width, h = App.doc.height) {
  const id = 'L' + layerSeq++;
  const layer = { id, name, canvas: createCanvas(w, h), visible: true, opacity: 1, blend: 'source-over', locked: false };
  App.layers.set(id, layer);
  return layer;
}

function docLayers() { return App.doc ? App.doc.order.map((id) => App.layers.get(id)) : []; }
function activeLayer() { return App.doc ? App.layers.get(App.doc.active) : null; }

// Una capa bloqueada no se puede pintar ni modificar (sí ocultar, mover de orden o cambiar su opacidad).
function layerEditable(l) {
  if (!l) return false;
  if (l.locked) { toast(`La capa «${l.name}» está bloqueada. Desbloquéala con el candado del panel Capas.`, 3500); return false; }
  return true;
}

function setDirty(v) {
  App.dirty = v;
  updateTitle();
  window.api?.setDirty(App.dirty || (typeof Video !== 'undefined' && Video.dirty) || (typeof Anim !== 'undefined' && Anim.dirty));
}

function updateTitle() {
  if (typeof UI !== 'undefined' && UI.mode === 'anim' && typeof Anim !== 'undefined') {
    document.title = `${Anim.file.name}${Anim.dirty ? ' •' : ''} — Lienzo Animación`;
    return;
  }
  if (typeof UI !== 'undefined' && UI.mode === 'video' && typeof Video !== 'undefined') {
    document.title = `${Video.file.name}${Video.dirty ? ' •' : ''} — Lienzo Video`;
    return;
  }
  document.title = App.doc ? `${App.file.name}${App.dirty ? ' •' : ''} — Lienzo` : 'Lienzo';
}

function createDocument(w, h, bg = '#ffffff', name = 'Sin título') {
  App.layers.clear();
  layerSeq = 1;
  App.doc = { width: w, height: h, order: [], active: null, nameSeq: 0 };
  const l = newLayer('Fondo', w, h);
  if (bg && bg !== 'transparent') {
    const c = l.canvas.getContext('2d');
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
  }
  App.doc.order = [l.id];
  App.doc.active = l.id;
  App.selection = null;
  App.preview = null;
  App.cropRect = null;
  if (typeof LineTool !== 'undefined') LineTool.reset();
  App.file = { path: null, name, format: null };
  History.reset('Nuevo');
  setDirty(false);
  View.comp = null;
  View.fit();
  View.invalidate();
  UI.onDocChanged();
  return l;
}

function closeDocument() {
  App.doc = null;
  App.layers.clear();
  App.selection = null;
  App.preview = null;
  App.cropRect = null;
  if (typeof LineTool !== 'undefined') LineTool.reset();
  App.file = { path: null, name: 'Sin título', format: null };
  History.reset('Nuevo');
  setDirty(false);
  View.render();
  UI.onDocChanged();
}

// ---------- Historial: instantáneas de estructura ----------

function structSnap() {
  const meta = {};
  for (const id of App.doc.order) {
    const l = App.layers.get(id);
    meta[id] = { name: l.name, visible: l.visible, opacity: l.opacity, blend: l.blend, locked: !!l.locked, obj: l.obj ? JSON.parse(JSON.stringify(l.obj)) : null };
  }
  return { w: App.doc.width, h: App.doc.height, order: [...App.doc.order], active: App.doc.active, meta };
}

function restoreStruct(s) {
  App.doc.width = s.w;
  App.doc.height = s.h;
  App.doc.order = [...s.order];
  App.doc.active = s.active;
  for (const [id, m] of Object.entries(s.meta)) {
    const l = App.layers.get(id);
    if (l) { Object.assign(l, m); l.obj = m.obj ? JSON.parse(JSON.stringify(m.obj)) : null; }
  }
}

// Ejecuta fn() y guarda en el historial los cambios de estructura y de las capas indicadas.
function transact(label, fn, layers = 'none') {
  if (!App.doc) return;
  let ids = layers === 'all' ? [...App.doc.order]
    : layers === 'active' ? [App.doc.active]
    : Array.isArray(layers) ? layers : [];
  ids = ids.filter(Boolean);
  const sb = structSnap();
  const before = ids.map((id) => [id, cloneCanvas(App.layers.get(id).canvas)]);
  const result = fn();
  const sa = structSnap();
  const steps = [{ t: 'struct', before: sb, after: sa }];
  for (const [id, c] of before) steps.push({ t: 'layer', id, before: c, after: cloneCanvas(App.layers.get(id).canvas) });
  History.push({ label, steps });
  if (sb.w !== sa.w || sb.h !== sa.h) {
    App.selection = null;
    App.cropRect = null;
    View.comp = null;
    View.fit();
    UI.refreshSize();
  }
  View.invalidate();
  UI.refreshLayers();
  return result;
}

function pushLayerChange(label, layer, before, rect) {
  const step = { t: 'layer', id: layer.id, before, after: rect ? cropCanvas(layer.canvas, rect) : cloneCanvas(layer.canvas) };
  if (rect) step.rect = rect;
  History.push({ label, steps: [step] });
  View.invalidate();
  UI.refreshLayers();
}

// ---------- Composición ----------

function compositeCanvas() {
  const c = createCanvas(App.doc.width, App.doc.height);
  const x = c.getContext('2d');
  for (const l of docLayers()) {
    if (!l.visible) continue;
    x.globalAlpha = l.opacity;
    x.globalCompositeOperation = l.blend;
    x.drawImage(l.canvas, 0, 0);
  }
  return c;
}

// ---------- Capas ----------

function insertAbove(l, refId = App.doc.active) {
  const o = App.doc.order;
  const i = o.indexOf(refId);
  o.splice(i < 0 ? o.length : i + 1, 0, l.id);
  App.doc.active = l.id;
}

function nextLayerName() {
  App.doc.nameSeq = (App.doc.nameSeq || 0) + 1;
  return `Capa ${App.doc.nameSeq}`;
}

function addLayer() {
  if (!App.doc) return;
  transact('Nueva capa', () => { insertAbove(newLayer(nextLayerName())); });
}

function duplicateLayer() {
  const s = activeLayer();
  if (!s) return;
  transact('Duplicar capa', () => {
    const l = newLayer(s.name + ' copia');
    l.canvas.getContext('2d').drawImage(s.canvas, 0, 0);
    Object.assign(l, { visible: s.visible, opacity: s.opacity, blend: s.blend });
    l.obj = s.obj ? JSON.parse(JSON.stringify(s.obj)) : null;
    l.imgSrc = s.imgSrc || null;   // los píxeles originales de una imagen con asas (no se modifican: se pueden compartir)
    insertAbove(l, s.id);
  });
}

function deleteLayer(id = App.doc?.active) {
  if (!App.doc) return;
  const o = App.doc.order;
  if (o.length <= 1) { toast('La imagen debe tener al menos una capa'); return; }
  transact('Eliminar capa', () => {
    const i = o.indexOf(id);
    o.splice(i, 1);
    App.doc.active = o[Math.max(0, i - 1)];
  });
}

function mergeDown() {
  if (!App.doc) return;
  const o = App.doc.order;
  const i = o.indexOf(App.doc.active);
  if (i <= 0) { toast('No hay ninguna capa debajo'); return; }
  const up = App.layers.get(o[i]), lo = App.layers.get(o[i - 1]);
  transact('Combinar hacia abajo', () => {
    const c = createCanvas(App.doc.width, App.doc.height);
    const x = c.getContext('2d');
    if (lo.visible) { x.globalAlpha = lo.opacity; x.drawImage(lo.canvas, 0, 0); }
    if (up.visible) { x.globalAlpha = up.opacity; x.globalCompositeOperation = up.blend; x.drawImage(up.canvas, 0, 0); }
    lo.canvas = c;
    lo.opacity = 1;
    lo.visible = true;
    lo.obj = null;
    o.splice(i, 1);
    App.doc.active = lo.id;
  }, [lo.id]);
}

function moveLayer(dir) {
  if (!App.doc) return;
  const o = App.doc.order;
  const i = o.indexOf(App.doc.active), j = i + dir;
  if (j < 0 || j >= o.length) return;
  transact(dir > 0 ? 'Subir capa' : 'Bajar capa', () => { [o[i], o[j]] = [o[j], o[i]]; });
}

function moveLayerTo(id, newIndex) {
  const o = App.doc.order;
  const i = o.indexOf(id);
  if (i < 0) return;
  newIndex = clamp(newIndex, 0, o.length - 1);
  if (i === newIndex) return;
  transact('Reordenar capas', () => {
    o.splice(i, 1);
    o.splice(newIndex, 0, id);
    App.doc.active = id;
  });
}

function setLayerVisible(id, visible) {
  const l = App.layers.get(id);
  transact(visible ? 'Mostrar capa' : 'Ocultar capa', () => { l.visible = visible; });
}

function toggleLayerLock(id) {
  const l = App.layers.get(id);
  if (!l) return;
  if (Tools.current?.commit && Stroke.active && Stroke.layer === l) Tools.current.commit();
  transact(l.locked ? 'Desbloquear capa' : 'Bloquear capa', () => { l.locked = !l.locked; });
  toast(l.locked ? `Capa «${l.name}» bloqueada` : `Capa «${l.name}» desbloqueada`);
}

function setLayerProps(id, props, label = 'Propiedades de capa') {
  const l = App.layers.get(id);
  transact(label, () => { Object.assign(l, props); });
}

function flipLayer(horiz) {
  const l = activeLayer();
  if (!layerEditable(l)) return;
  transact(horiz ? 'Voltear capa horizontal' : 'Voltear capa vertical', () => {
    if (l.obj) { l.obj.flip = !l.obj.flip; if (!horiz) l.obj.rot = ((l.obj.rot || 0) + 360) % 360 - 180; renderObjLayer(l); }
    else l.canvas = flipCanvas(l.canvas, horiz);
  }, 'active');
}

// ---------- Operaciones de imagen ----------

function scaleCanvas(src, w, h) {
  let cur = src;
  while (cur.width / 2 >= w && cur.height / 2 >= h) {
    const t = createCanvas(Math.round(cur.width / 2), Math.round(cur.height / 2));
    const c = t.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(cur, 0, 0, t.width, t.height);
    cur = t;
  }
  const out = createCanvas(w, h);
  const c = out.getContext('2d');
  c.imageSmoothingQuality = 'high';
  c.drawImage(cur, 0, 0, w, h);
  return out;
}

function rotateCanvas(src, deg) {
  const swap = deg % 180 !== 0;
  const c = createCanvas(swap ? src.height : src.width, swap ? src.width : src.height);
  const x = c.getContext('2d');
  x.translate(c.width / 2, c.height / 2);
  x.rotate((deg * Math.PI) / 180);
  x.drawImage(src, -src.width / 2, -src.height / 2);
  return c;
}

function flipCanvas(src, horiz) {
  const c = createCanvas(src.width, src.height);
  const x = c.getContext('2d');
  if (horiz) { x.translate(c.width, 0); x.scale(-1, 1); } else { x.translate(0, c.height); x.scale(1, -1); }
  x.drawImage(src, 0, 0);
  return c;
}

function resizeImage(w, h) {
  transact('Tamaño de imagen', () => {
    const kx = w / App.doc.width, ky = h / App.doc.height;
    for (const l of docLayers()) l.canvas = scaleCanvas(l.canvas, w, h);
    App.doc.width = w;
    App.doc.height = h;
    objsAfterDocChange((o) => { o.cx *= kx; o.cy *= ky; o.w *= kx; o.h *= ky; if (o.kind === 'text') o.size *= Math.sqrt(kx * ky); });
  }, 'all');
}

function resizeCanvas(w, h, ax = 0.5, ay = 0.5, label = 'Tamaño del lienzo') {
  const dx = Math.round((w - App.doc.width) * ax), dy = Math.round((h - App.doc.height) * ay);
  transact(label, () => {
    for (const l of docLayers()) {
      const c = createCanvas(w, h);
      c.getContext('2d').drawImage(l.canvas, dx, dy);
      l.canvas = c;
    }
    App.doc.width = w;
    App.doc.height = h;
    objsAfterDocChange((o) => { o.cx += dx; o.cy += dy; });
  }, 'all');
}

function rotateImage(deg) {
  const label = deg === 180 ? 'Rotar 180°' : deg > 0 ? 'Rotar 90° horario' : 'Rotar 90° antihorario';
  transact(label, () => {
    for (const l of docLayers()) l.canvas = rotateCanvas(l.canvas, deg);
    if (deg % 180 !== 0) [App.doc.width, App.doc.height] = [App.doc.height, App.doc.width];
    objsAfterDocChange(() => false);
  }, 'all');
}

function flipImage(horiz) {
  transact(horiz ? 'Voltear horizontal' : 'Voltear vertical', () => {
    for (const l of docLayers()) l.canvas = flipCanvas(l.canvas, horiz);
    objsAfterDocChange(() => false);
  }, 'all');
  if (App.selection) deselect();
}

function cropTo(r) {
  const x = clamp(Math.round(r.x), 0, App.doc.width), y = clamp(Math.round(r.y), 0, App.doc.height);
  const w = clamp(Math.round(r.w), 1, App.doc.width - x), h = clamp(Math.round(r.h), 1, App.doc.height - y);
  if (w < 1 || h < 1) return;
  transact('Recortar', () => {
    for (const l of docLayers()) l.canvas = cropCanvas(l.canvas, { x, y, w, h });
    App.doc.width = w;
    App.doc.height = h;
    objsAfterDocChange((o) => { o.cx -= x; o.cy -= y; });
  }, 'all');
}

function cropToSelection() {
  const b = selectionBounds();
  if (!b) { toast('No hay ninguna selección'); return; }
  cropTo(b);
}

function flattenImage() {
  if (!App.doc) return;
  transact('Acoplar imagen', () => {
    const comp = compositeCanvas();
    const l = newLayer('Fondo');
    l.canvas = comp;
    App.doc.order = [l.id];
    App.doc.active = l.id;
  });
}

// ---------- Selección ----------

function computeEdge(mask) {
  const w = mask.width, h = mask.height;
  const src = mask.getContext('2d').getImageData(0, 0, w, h).data;
  const out = new ImageData(w, h);
  const o = out.data;
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3] > 127;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (src[i * 4 + 3] <= 127) continue;
      if (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1)) {
        const v = ((x + y) >> 2) & 1 ? 0 : 255;
        o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = v;
        o[i * 4 + 3] = 255;
      }
    }
  }
  const c = createCanvas(w, h);
  c.getContext('2d').putImageData(out, 0, 0);
  return c;
}

function setSelection(mask, path, mode = 'new') {
  if (mode !== 'new' && App.selection) {
    const m = cloneCanvas(App.selection.mask);
    const c = m.getContext('2d');
    c.globalCompositeOperation = mode === 'add' ? 'source-over' : 'destination-out';
    c.drawImage(mask, 0, 0);
    mask = m;
    path = null;
  } else if (mode === 'sub') {
    return; // restar sin selección previa: nada que hacer
  }
  App.selection = { mask, path, edge: path ? null : computeEdge(mask), bounds: undefined };
  View.renderOverlay();
}

function selectPath(path, mode = 'new') {
  const m = createCanvas(App.doc.width, App.doc.height);
  const c = m.getContext('2d');
  c.fillStyle = '#fff';
  c.fill(path);
  setSelection(m, path, mode);
}

function selectAll() {
  if (!App.doc) return;
  const p = new Path2D();
  p.rect(0, 0, App.doc.width, App.doc.height);
  selectPath(p, 'new');
}

function deselect() {
  App.selection = null;
  View.renderOverlay();
}

function invertSelection() {
  if (!App.doc) return;
  if (!App.selection) { selectAll(); return; }
  const m = createCanvas(App.doc.width, App.doc.height);
  const c = m.getContext('2d');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, m.width, m.height);
  c.globalCompositeOperation = 'destination-out';
  c.drawImage(App.selection.mask, 0, 0);
  App.selection = null;
  setSelection(m, null, 'new');
}

function selectionBounds() {
  const sel = App.selection;
  if (!sel) return null;
  if (sel.bounds === undefined) sel.bounds = maskBounds(sel.mask);
  return sel.bounds;
}

function translateSelection(dx, dy) {
  const sel = App.selection;
  if (!sel) return;
  const m = createCanvas(sel.mask.width, sel.mask.height);
  m.getContext('2d').drawImage(sel.mask, dx, dy);
  let path = null;
  if (sel.path) {
    path = new Path2D();
    path.addPath(sel.path, new DOMMatrix().translate(dx, dy));
  }
  App.selection = { mask: m, path, edge: path ? null : computeEdge(m), bounds: undefined };
}

// Mueve el contenido de la capa (o solo lo seleccionado) dx,dy píxeles.
function moveContent(l, dx, dy) {
  const sel = App.selection;
  const f = cloneCanvas(l.canvas);
  const lc = l.canvas.getContext('2d');
  if (sel) {
    const fc = f.getContext('2d');
    fc.globalCompositeOperation = 'destination-in';
    fc.drawImage(sel.mask, 0, 0);
    lc.save();
    lc.globalCompositeOperation = 'destination-out';
    lc.drawImage(sel.mask, 0, 0);
    lc.restore();
  } else {
    lc.clearRect(0, 0, l.canvas.width, l.canvas.height);
  }
  lc.drawImage(f, dx, dy);
  if (sel) translateSelection(dx, dy);
}

function nudge(dx, dy) {
  const l = activeLayer();
  if (!layerEditable(l)) return;
  if (l.obj && !App.selection) { ObjEdit.nudge(l, dx, dy); return; }
  transact('Mover', () => moveContent(l, dx, dy), 'active');
}

function deleteSelection(label = 'Borrar') {
  const l = activeLayer();
  if (l && !layerEditable(l)) return;
  ensureRaster(l);
  if (!l) return;
  transact(label, () => {
    const c = l.canvas.getContext('2d');
    if (App.selection) {
      c.save();
      c.globalCompositeOperation = 'destination-out';
      c.drawImage(App.selection.mask, 0, 0);
      c.restore();
    } else {
      c.clearRect(0, 0, l.canvas.width, l.canvas.height);
    }
  }, 'active');
}

function fillSelection(color) {
  const l = activeLayer();
  if (!layerEditable(l)) return;
  ensureRaster(l);
  transact('Rellenar', () => {
    const t = createCanvas(App.doc.width, App.doc.height);
    const tc = t.getContext('2d');
    tc.fillStyle = color;
    tc.fillRect(0, 0, t.width, t.height);
    if (App.selection) {
      tc.globalCompositeOperation = 'destination-in';
      tc.drawImage(App.selection.mask, 0, 0);
    }
    l.canvas.getContext('2d').drawImage(t, 0, 0);
  }, 'active');
}

function maskedCopy(src) {
  const sel = App.selection;
  const b = sel ? selectionBounds() : { x: 0, y: 0, w: App.doc.width, h: App.doc.height };
  if (!b) return null;
  const out = createCanvas(b.w, b.h);
  const c = out.getContext('2d');
  c.drawImage(src, -b.x, -b.y);
  if (sel) {
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(sel.mask, -b.x, -b.y);
  }
  return { canvas: out, x: b.x, y: b.y };
}

// ---------- Portapapeles ----------

async function writeClipboardImage(canvas) {
  if (window.api) return window.api.clipboardWriteImage(canvas.toDataURL('image/png'));
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
}

async function readClipboardImage() {
  if (window.api) return window.api.clipboardReadImage();
  try {
    const items = await navigator.clipboard.read();
    for (const it of items) {
      const type = it.types.find((t) => t.startsWith('image/'));
      if (type) return readAsDataURL(await it.getType(type));
    }
  } catch (e) { /* sin permiso */ }
  return null;
}

async function copySelection(merged = false) {
  if (!App.doc) return;
  const src = merged ? compositeCanvas() : activeLayer().canvas;
  const r = maskedCopy(src);
  if (!r) { toast('La selección está vacía'); return; }
  App.clip = { x: r.x, y: r.y, w: r.canvas.width, h: r.canvas.height };
  await writeClipboardImage(r.canvas);
  toast(merged ? 'Copiado (combinado)' : 'Copiado');
}

async function cutSelection() {
  if (!App.doc) return;
  await copySelection(false);
  deleteSelection('Cortar');
}

async function paste() {
  const dataURL = await readClipboardImage();
  if (!dataURL) { toast('El portapapeles no contiene ninguna imagen'); return; }
  const img = await loadImage(dataURL);
  if (!App.doc) { IO.imageToDocument(img, 'Pegado.png', null); App.file.format = null; return; }
  pasteImageAsLayer(img, 'Pegado', 'Pegar');
}

function pasteImageAsLayer(img, name, label) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  if ((iw > App.doc.width || ih > App.doc.height) &&
      window.confirm(`La imagen (${iw} × ${ih}) es más grande que el lienzo (${App.doc.width} × ${App.doc.height}).\n¿Ampliar el lienzo para que quepa?`)) {
    resizeCanvas(Math.max(iw, App.doc.width), Math.max(ih, App.doc.height), 0.5, 0.5, 'Ampliar lienzo');
  }
  let x, y;
  if (App.clip && App.clip.w === iw && App.clip.h === ih) { x = App.clip.x; y = App.clip.y; }
  else { x = Math.round((App.doc.width - iw) / 2); y = Math.round((App.doc.height - ih) / 2); }
  transact(label, () => {
    const l = newLayer(name);
    l.canvas.getContext('2d').drawImage(img, x, y);
    insertAbove(l);
  });
}
