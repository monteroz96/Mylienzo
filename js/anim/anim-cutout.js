'use strict';
// Animador: recorte automático de formas.
//  - Quitar el fondo: borra el color de fondo que toca los bordes de la imagen (relleno desde los bordes con tolerancia).
//  - Separar en piezas: cada «isla» de píxeles (zonas que no se tocan) pasa a ser una imagen independiente,
//    en el mismo sitio; ideal para convertir un dibujo en las piezas de un personaje.

// Recorta los bordes transparentes. Devuelve {canvas, x, y} o null si está vacío.
function anTrimCanvas(c) {
  const w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data;
  let x1 = w, y1 = h, x2 = -1, y2 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 6) { if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y; }
  if (x2 < 0) return null;
  const out = createCanvas(x2 - x1 + 1, y2 - y1 + 1);
  out.getContext('2d').drawImage(c, -x1, -y1);
  return { canvas: out, x: x1, y: y1 };
}

// Quita el fondo conectado a los bordes. tol: 0–255. soft: px de borde suavizado.
function anRemoveBackground(src, tol = 40, soft = 1) {
  const w = src.width, h = src.height;
  const c = createCanvas(w, h), x = c.getContext('2d');
  x.drawImage(src, 0, 0);
  const img = x.getImageData(0, 0, w, h), p = img.data;
  // Color de fondo: el más repetido en el borde
  const counts = new Map();
  const key = (i) => ((p[i] >> 4) << 8) | ((p[i + 1] >> 4) << 4) | (p[i + 2] >> 4);
  const edge = [];
  for (let X = 0; X < w; X++) edge.push(X, (h - 1) * w + X);
  for (let Y = 0; Y < h; Y++) edge.push(Y * w, Y * w + w - 1);
  for (const q of edge) { if (p[q * 4 + 3] < 10) continue; const k = key(q * 4); counts.set(k, (counts.get(k) || 0) + 1); }
  let best = null, bc = 0;
  for (const [k, n] of counts) if (n > bc) { bc = n; best = k; }
  if (best == null) return c; // ya era transparente
  // Media real de los píxeles del borde con ese color
  let r = 0, g = 0, b = 0, n = 0;
  for (const q of edge) { const i = q * 4; if (p[i + 3] >= 10 && key(i) === best) { r += p[i]; g += p[i + 1]; b += p[i + 2]; n++; } }
  r /= n; g /= n; b /= n;
  const dist = (i) => Math.max(Math.abs(p[i] - r), Math.abs(p[i + 1] - g), Math.abs(p[i + 2] - b));
  const seen = new Uint8Array(w * h);
  const stack = [];
  for (const q of edge) if (!seen[q] && (p[q * 4 + 3] < 10 || dist(q * 4) <= tol)) { seen[q] = 1; stack.push(q); }
  while (stack.length) {
    const q = stack.pop(), X = q % w, Y = (q / w) | 0;
    p[q * 4 + 3] = 0;
    const nb = [X > 0 ? q - 1 : -1, X < w - 1 ? q + 1 : -1, Y > 0 ? q - w : -1, Y < h - 1 ? q + w : -1];
    for (const m of nb) {
      if (m < 0 || seen[m]) continue;
      if (p[m * 4 + 3] < 10 || dist(m * 4) <= tol) { seen[m] = 1; stack.push(m); }
    }
  }
  // Borde suave: los píxeles junto al fondo borrado se aclaran según su parecido con el fondo
  if (soft > 0) {
    for (let Y = 1; Y < h - 1; Y++) for (let X = 1; X < w - 1; X++) {
      const q = Y * w + X;
      if (seen[q]) continue;
      if (!(seen[q - 1] || seen[q + 1] || seen[q - w] || seen[q + w])) continue;
      const dd = dist(q * 4);
      if (dd < tol * 2.2) p[q * 4 + 3] = Math.round(p[q * 4 + 3] * clamp((dd - tol) / (tol * 1.2 + 1), 0.15, 1));
    }
  }
  x.putImageData(img, 0, 0);
  return c;
}

// Separa las islas de píxeles. Devuelve [{canvas, x, y, area}] (x, y = posición en la imagen original).
function anSplitIslands(src, minArea = 30) {
  const w = src.width, h = src.height;
  const d = src.getContext('2d').getImageData(0, 0, w, h).data;
  const lab = new Int32Array(w * h).fill(-1);
  const islands = [];
  for (let s = 0; s < w * h; s++) {
    if (lab[s] >= 0 || d[s * 4 + 3] <= 12) continue;
    const id = islands.length, stack = [s];
    lab[s] = id;
    let x1 = w, y1 = h, x2 = 0, y2 = 0, area = 0;
    while (stack.length) {
      const q = stack.pop(), X = q % w, Y = (q / w) | 0;
      area++; if (X < x1) x1 = X; if (X > x2) x2 = X; if (Y < y1) y1 = Y; if (Y > y2) y2 = Y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = X + dx, ny = Y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const m = ny * w + nx;
        if (lab[m] < 0 && d[m * 4 + 3] > 12) { lab[m] = id; stack.push(m); }
      }
    }
    islands.push({ id, x1, y1, x2, y2, area });
  }
  const big = islands.filter((i) => i.area >= minArea);
  // Las islas pequeñas (puntitos, motas) se unen a la grande más cercana
  const small = islands.filter((i) => i.area < minArea);
  const owner = new Map();
  for (const s of small) {
    let bestI = null, bd = Infinity;
    for (const b of big) { const dx = Math.max(b.x1 - s.x2, 0, s.x1 - b.x2), dy = Math.max(b.y1 - s.y2, 0, s.y1 - b.y2), dd = dx * dx + dy * dy; if (dd < bd) { bd = dd; bestI = b; } }
    if (bestI) { owner.set(s.id, bestI.id); bestI.x1 = Math.min(bestI.x1, s.x1); bestI.y1 = Math.min(bestI.y1, s.y1); bestI.x2 = Math.max(bestI.x2, s.x2); bestI.y2 = Math.max(bestI.y2, s.y2); }
  }
  const src2 = src.getContext('2d').getImageData(0, 0, w, h);
  return big.map((I) => {
    const cw = I.x2 - I.x1 + 1, ch = I.y2 - I.y1 + 1;
    const c = createCanvas(cw, ch), x = c.getContext('2d');
    const out = x.createImageData(cw, ch);
    for (let Y = I.y1; Y <= I.y2; Y++) for (let X = I.x1; X <= I.x2; X++) {
      const q = Y * w + X, l = lab[q];
      if (l !== I.id && owner.get(l) !== I.id) continue;
      const o = ((Y - I.y1) * cw + (X - I.x1)) * 4, i = q * 4;
      out.data[o] = src2.data[i]; out.data[o + 1] = src2.data[i + 1]; out.data[o + 2] = src2.data[i + 2]; out.data[o + 3] = src2.data[i + 3];
    }
    x.putImageData(out, 0, 0);
    return { canvas: c, x: I.x1, y: I.y1, area: I.area };
  }).sort((a, b) => b.area - a.area);
}

const AN_CUTOUT_UI = {
  async removeBackgroundDialog() {
    const sel = anSelected().filter((it) => (it.el.kind === 'image' || it.el.kind === 'drawing') && !it.layer.locked);
    if (sel.length !== 1) { toast('Selecciona una imagen'); return; }
    const v = await Dialog.prompt({ title: '✂ Quitar el fondo', width: 420, fields: [
      { type: 'info', html: 'Borra el color de fondo que toca los bordes de la imagen (por ejemplo el blanco de un dibujo escaneado o una foto con fondo liso).' },
      { type: 'range', key: 'tol', label: 'Tolerancia', min: 2, max: 160, value: 42 },
      { type: 'check', key: 'soft', label: 'Suavizar el borde', value: true },
    ] });
    if (!v) return;
    const it = sel[0], r = Anim.rt.get(it.el.ref), a = anFindAsset(it.el.ref);
    if (!r?.canvas) return;
    const t = anTrimCanvas(anRemoveBackground(r.canvas, v.tol, v.soft ? 1 : 0));
    if (!t) { toast('Con esa tolerancia no queda nada: bájala'); return; }
    const na = anAddCanvasAsset(t.canvas, (a.name || 'Imagen') + ' (sin fondo)', { ox: (a.ox || 0) + t.x, oy: (a.oy || 0) + t.y });
    this.editSel('Quitar fondo', (x) => { x.ref = na.id; if (x.kind === 'drawing') x.kind = 'image'; });
    toast('Fondo quitado. Si borró de más o de menos, deshaz (Ctrl+Z) y cambia la tolerancia.', 4500);
  },

  splitIslands() {
    const sel = anSelected().filter((it) => (it.el.kind === 'image' || it.el.kind === 'drawing') && !it.layer.locked);
    if (sel.length !== 1) { toast('Selecciona una imagen o un dibujo'); return; }
    const it = sel[0], r = Anim.rt.get(it.el.ref), a = anFindAsset(it.el.ref);
    if (!r?.canvas) return;
    const parts = anSplitIslands(r.canvas, Math.max(20, Math.round((r.canvas.width * r.canvas.height) / 4000)));
    if (parts.length < 2) { toast('La imagen es una sola pieza. Si tiene fondo, quítalo primero («Quitar el fondo»).', 5000); return; }
    const tl = anTimeline();
    const k = anEnsureKey(it.layer, Anim.frame, tl);
    const idx = k.elements.findIndex((x) => x.id === it.el.id);
    const els = parts.map((p, i) => {
      const na = anAddCanvasAsset(p.canvas, `${a.name || 'Pieza'} ${i + 1}`, { ox: (a.ox || 0) + p.x, oy: (a.oy || 0) + p.y });
      return { ...anDeep(it.el), id: anId('e'), kind: 'image', ref: na.id };
    });
    k.elements.splice(idx, 1, ...els);
    Anim.sel = els.map((x) => x.id);
    anCommit('Separar en piezas');
    this.refreshAll();
    toast(`${parts.length} piezas separadas. Ahora puedes moverlas o convertirlas en símbolo (F8).`, 4500);
  },
};
