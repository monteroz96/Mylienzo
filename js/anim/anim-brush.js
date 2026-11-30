'use strict';
// Animador: tipos de pincel y pinceles de textura hechos con imágenes.
// El pincel «Redondo» es el trazo vectorial suave de siempre; los demás estampan una punta a lo largo del
// trazo (con espaciado, dispersión, variación de tamaño, giro y presión del lápiz digital).

const AN_BRUSH_TYPES = [
  ['round', 'Redondo (suave)'], ['marker', 'Marcador'], ['pencil', 'Lápiz'], ['ink', 'Tinta (grosor según velocidad)'],
  ['calligraphy', 'Caligrafía (plumilla)'], ['airbrush', 'Aerógrafo'], ['charcoal', 'Carboncillo / tiza'],
  ['watercolor', 'Acuarela'], ['spray', 'Spray'], ['texture', 'Textura (imagen)'],
];
// Valores por tipo: espaciado (fracción del tamaño), dispersión, variación de tamaño
const AN_BRUSH_PRESET = {
  pencil: { spacing: 0.12, scatter: 0, jitter: 0.05 },
  ink: { spacing: 0.06, scatter: 0, jitter: 0 },
  calligraphy: { spacing: 0.04, scatter: 0, jitter: 0 },
  airbrush: { spacing: 0.08, scatter: 0, jitter: 0 },
  charcoal: { spacing: 0.14, scatter: 0.08, jitter: 0.2 },
  watercolor: { spacing: 0.18, scatter: 0.06, jitter: 0.25 },
  spray: { spacing: 0.35, scatter: 0, jitter: 0 },
  texture: { spacing: 0.25, scatter: 0.1, jitter: 0.2 },
};
Object.assign(AN_OPTS.brush, {
  type: 'round', spacing: 25, scatter: 10, jitter: 20, angle: 45, follow: true, ownColors: false, pressure: true, texture: null, textureName: '',
});

// Recupera la última textura usada (si el navegador la guardó)
try {
  const t = localStorage.getItem('lienzo.anim.brushTexture');
  if (t) { const o = JSON.parse(t); anLoadBrushTexture(o.data, o.name, false); }
} catch (e) { /* sin almacenamiento */ }

function anLoadBrushTexture(dataURL, name, save = true) {
  const img = new Image();
  img.onload = () => {
    const s = Math.min(1, 256 / Math.max(img.width, img.height));
    const c = createCanvas(Math.max(1, Math.round(img.width * s)), Math.max(1, Math.round(img.height * s)));
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0, c.width, c.height);
    // Si la imagen no tiene transparencia, se usa su oscuridad como forma (negro = pinta, blanco = nada)
    const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
    let opaque = true;
    for (let i = 3; i < p.length; i += 4) if (p[i] < 250) { opaque = false; break; }
    if (opaque) for (let i = 0; i < p.length; i += 4) { const l = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]; p[i + 3] = 255 - l; }
    x.putImageData(d, 0, 0);
    AN_OPTS.brush.texture = c;
    AN_OPTS.brush.textureName = name || 'Textura';
    anBrushTipCache.clear();
    if (save) { try { localStorage.setItem('lienzo.anim.brushTexture', JSON.stringify({ data: c.toDataURL('image/png'), name })); } catch (e) { /* lleno */ } }
    if (typeof AnimUI !== 'undefined' && AnimView.tool === 'brush') AnimUI.buildOptions();
  };
  img.src = dataURL;
}

// ---------- Puntas ----------
const anBrushTipCache = new Map();
function anBrushTip(type, size, color, own) {
  const s = Math.max(2, Math.round(size));
  const key = `${type}|${s}|${color}|${own ? 1 : 0}`;
  let c = anBrushTipCache.get(key);
  if (c) return c;
  if (anBrushTipCache.size > 200) anBrushTipCache.clear();
  const S = s + 2, h = S / 2, r = s / 2;
  c = createCanvas(S, S);
  const x = c.getContext('2d');
  const k = hexToRgb(color);
  const rgba = (a) => `rgba(${k.r},${k.g},${k.b},${a})`;
  const rnd = anRng(s * 31 + type.length);
  if (type === 'airbrush') {
    const g = x.createRadialGradient(h, h, 0, h, h, r); g.addColorStop(0, rgba(0.16)); g.addColorStop(1, rgba(0));
    x.fillStyle = g; x.fillRect(0, 0, S, S);
  } else if (type === 'pencil') {
    x.fillStyle = rgba(0.85); x.beginPath(); x.arc(h, h, r, 0, 7); x.fill();
    x.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < s * s * 0.35; i++) { x.fillStyle = `rgba(0,0,0,${0.3 + rnd() * 0.6})`; x.fillRect(rnd() * S, rnd() * S, 1, 1); }
  } else if (type === 'charcoal') {
    for (let i = 0; i < s * s * 0.5; i++) {
      const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r;
      x.fillStyle = rgba(0.12 + rnd() * 0.35);
      x.fillRect(h + Math.cos(a) * d, h + Math.sin(a) * d, 1 + rnd() * 1.5, 1 + rnd() * 1.5);
    }
  } else if (type === 'watercolor') {
    const g = x.createRadialGradient(h, h, 0, h, h, r);
    g.addColorStop(0, rgba(0.05)); g.addColorStop(0.75, rgba(0.09)); g.addColorStop(0.92, rgba(0.16)); g.addColorStop(1, rgba(0));
    x.fillStyle = g; x.beginPath();
    for (let i = 0; i <= 24; i++) { const a = (i / 24) * 6.283, rr = r * (0.82 + rnd() * 0.18); i ? x.lineTo(h + Math.cos(a) * rr, h + Math.sin(a) * rr) : x.moveTo(h + Math.cos(a) * rr, h + Math.sin(a) * rr); }
    x.closePath(); x.fill();
  } else if (type === 'texture' && AN_OPTS.brush.texture) {
    const t = AN_OPTS.brush.texture, sc = s / Math.max(t.width, t.height);
    const w = Math.max(1, t.width * sc), hh = Math.max(1, t.height * sc);
    x.drawImage(t, h - w / 2, h - hh / 2, w, hh);
    if (!own) { x.globalCompositeOperation = 'source-in'; x.fillStyle = rgba(1); x.fillRect(0, 0, S, S); }
  } else {
    x.fillStyle = rgba(1); x.beginPath(); x.arc(h, h, r, 0, 7); x.fill();
  }
  anBrushTipCache.set(key, c);
  return c;
}

// ---------- Trazo por estampado ----------
AnimView._brushMoveOrig = AnimView.move;
AnimView.move = function (e) {
  this._pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 1;
  return this._brushMoveOrig(e);
};
AnimView._brushDownOrig = AnimView.down;
AnimView.down = function (e) {
  this._pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 1;
  return this._brushDownOrig(e);
};
AnimView._paintMoveOrig = AnimView.paintMove;
AnimView.paintMove = function (p) {
  const d = this.drag, B = AN_OPTS.brush;
  // Redondo y marcador: el trazo vectorial suave (el marcador es el mismo trazo con opacidad parcial)
  if (d.tool !== 'brush' || B.type === 'round' || B.type === 'marker' || (B.type === 'texture' && !B.texture)) return this._paintMoveOrig(p);
  const S = d.S;
  const lp = AM.apply(S.inv, p.x, p.y);
  const x = lp.x - S.ox, y = lp.y - S.oy;
  const base = Math.max(1, B.size / S.scale);
  const pres = B.pressure ? clamp(this._pressure ?? 1, 0.05, 1) : 1;
  const sc = S.stroke.getContext('2d');
  const pre = AN_BRUSH_PRESET[B.type] || AN_BRUSH_PRESET.texture;
  const spacingF = B.type === 'texture' ? clamp(B.spacing / 100, 0.02, 3) : pre.spacing;
  const scatterF = B.type === 'texture' || B.type === 'charcoal' || B.type === 'watercolor' ? B.scatter / 100 : pre.scatter;
  const jitterF = B.type === 'texture' ? B.jitter / 100 : pre.jitter;
  const stamp = (sx, sy, ang, speed) => {
    let size = base * pres;
    if (B.type === 'ink') size *= clamp(1.25 - speed / (base * 6), 0.35, 1.25);
    if (B.type === 'pencil') size *= 0.6;
    size *= 1 + (Math.random() - 0.5) * 2 * jitterF;
    const ox = (Math.random() - 0.5) * 2 * scatterF * base, oy = (Math.random() - 0.5) * 2 * scatterF * base;
    if (B.type === 'spray') {
      sc.fillStyle = B.color;
      const n = Math.max(4, Math.round(size * 0.6));
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * size / 2; sc.globalAlpha = 0.5 + Math.random() * 0.5; sc.fillRect(sx + Math.cos(a) * r, sy + Math.sin(a) * r, 1.2, 1.2); }
      sc.globalAlpha = 1;
      return;
    }
    if (B.type === 'calligraphy') {
      const a = (B.angle || 45) * AN_DEG;
      sc.save(); sc.translate(sx, sy); sc.rotate(a); sc.fillStyle = B.color;
      sc.beginPath(); sc.ellipse(0, 0, Math.max(0.6, size / 2), Math.max(0.5, size * 0.09), 0, 0, 7); sc.fill(); sc.restore();
      return;
    }
    const tip = anBrushTip(B.type, size, B.color, B.ownColors);
    sc.save();
    sc.translate(sx + ox, sy + oy);
    if (B.type === 'texture') sc.rotate(B.follow ? ang : Math.random() * 6.283);
    else if (B.type === 'charcoal' || B.type === 'watercolor') sc.rotate(Math.random() * 6.283);
    sc.drawImage(tip, -tip.width / 2, -tip.height / 2);
    sc.restore();
  };
  if (!d.last) { stamp(x, y, 0, 0); d.acc = 0; }
  else {
    const dx = x - d.last.x, dy = y - d.last.y, dist = Math.hypot(dx, dy);
    const step = Math.max(0.5, base * pres * spacingF);
    const ang = Math.atan2(dy, dx);
    let t = (d.acc ?? 0);
    while (t + step <= dist) { t += step; stamp(d.last.x + (dx * t) / dist, d.last.y + (dy * t) / dist, ang, dist); }
    d.acc = t - dist;
  }
  d.prev = d.last;
  d.last = { x, y };
  this.paintComposite(d);
};

// ---------- Opciones de la barra ----------
const AN_BRUSH_UI = {
  brushOptions(opts, range) {
    const B = AN_OPTS.brush;
    opts.append(el('label', { class: 'opt' }, 'Pincel', anSelect(AN_BRUSH_TYPES, B.type, (v) => { B.type = v; if (v === 'marker' && B.opacity === 100) B.opacity = 55; this.buildOptions(); })),
      range(B, 'size', 1, 300, 'Tamaño', ' px'), range(B, 'opacity', 1, 100, 'Opacidad', '%'));
    if (B.type === 'round') opts.append(anCheck('Suavizar', B.smooth, (v) => { B.smooth = v; }));
    if (B.type === 'calligraphy') opts.append(range(B, 'angle', 0, 180, 'Ángulo', '°'));
    if (B.type === 'charcoal' || B.type === 'watercolor') opts.append(range(B, 'scatter', 0, 100, 'Dispersión', '%'));
    if (B.type === 'texture') {
      const inp = el('input', { type: 'file', accept: 'image/*', class: 'hidden-input' });
      inp.onchange = () => { const f = inp.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => anLoadBrushTexture(r.result, f.name); r.readAsDataURL(f); };
      const prev = B.texture ? (() => { const c = createCanvas(28, 28); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 28, 28); const s = 26 / Math.max(B.texture.width, B.texture.height); x.drawImage(B.texture, 14 - (B.texture.width * s) / 2, 14 - (B.texture.height * s) / 2, B.texture.width * s, B.texture.height * s); c.className = 'a-brush-prev'; c.title = B.textureName; return c; })() : null;
      opts.append(anBtn(B.texture ? '🖼 Cambiar imagen…' : '🖼 Elegir imagen…', () => inp.click(), 'btn a-mini', 'Cualquier imagen sirve de punta: con transparencia usa su forma; sin ella, lo oscuro pinta y lo blanco no'), inp);
      if (prev) opts.append(prev);
      opts.append(range(B, 'spacing', 2, 300, 'Espaciado', '%'), range(B, 'scatter', 0, 200, 'Dispersión', '%'), range(B, 'jitter', 0, 100, 'Variar tamaño', '%'),
        anCheck('Girar con el trazo', B.follow, (v) => { B.follow = v; }), anCheck('Colores de la imagen', B.ownColors, (v) => { B.ownColors = v; anBrushTipCache.clear(); }));
      if (!B.texture) opts.append(el('span', { class: 'opt-hint' }, 'Elige una imagen para usarla como punta (hojas, estrellas, pelo, hierba, ladrillos…)'));
    }
    if (B.type !== 'round' && B.type !== 'marker') opts.append(anCheck('Presión del lápiz', B.pressure, (v) => { B.pressure = v; }));
  },
};
