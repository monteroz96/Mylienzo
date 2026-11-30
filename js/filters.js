'use strict';
// Ajustes de color y filtros. Cada uno recibe un lienzo y devuelve uno nuevo.

function pixelMap(src, fn) {
  const w = src.width, h = src.height;
  const img = src.getContext('2d').getImageData(0, 0, w, h);
  fn(img.data, w, h);
  const out = createCanvas(w, h);
  out.getContext('2d').putImageData(img, 0, 0);
  return out;
}

function lutMap(src, lut) {
  return pixelMap(src, (d) => {
    for (let i = 0; i < d.length; i += 4) { d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]]; }
  });
}

function convolve3(src, k, offset = 0) {
  const w = src.width, h = src.height;
  const s = src.getContext('2d').getImageData(0, 0, w, h).data;
  const out = new ImageData(w, h);
  const o = out.data;
  for (let y = 0; y < h; y++) {
    const y0 = y > 0 ? y - 1 : 0, y2 = y < h - 1 ? y + 1 : h - 1;
    for (let x = 0; x < w; x++) {
      const x0 = x > 0 ? x - 1 : 0, x2 = x < w - 1 ? x + 1 : w - 1;
      const rows = [y0 * w, y * w, y2 * w], cols = [x0, x, x2];
      let r = 0, g = 0, b = 0;
      for (let ky = 0; ky < 3; ky++) {
        for (let kx = 0; kx < 3; kx++) {
          const kv = k[ky * 3 + kx];
          if (!kv) continue;
          const j = (rows[ky] + cols[kx]) * 4;
          r += s[j] * kv; g += s[j + 1] * kv; b += s[j + 2] * kv;
        }
      }
      const i = (y * w + x) * 4;
      o[i] = r + offset; o[i + 1] = g + offset; o[i + 2] = b + offset; o[i + 3] = s[i + 3];
    }
  }
  const c = createCanvas(w, h);
  c.getContext('2d').putImageData(out, 0, 0);
  return c;
}

function gaussianBlur(src, radius) {
  const w = src.width, h = src.height;
  const pad = Math.ceil(radius * 3) + 2;
  const t = createCanvas(w + pad * 2, h + pad * 2);
  const x = t.getContext('2d');
  // Extiende los bordes para que no se oscurezcan al desenfocar
  x.drawImage(src, pad, pad);
  x.drawImage(src, 0, 0, 1, h, 0, pad, pad, h);
  x.drawImage(src, w - 1, 0, 1, h, pad + w, pad, pad, h);
  x.drawImage(src, 0, 0, w, 1, pad, 0, w, pad);
  x.drawImage(src, 0, h - 1, w, 1, pad, pad + h, w, pad);
  x.drawImage(src, 0, 0, 1, 1, 0, 0, pad, pad);
  x.drawImage(src, w - 1, 0, 1, 1, pad + w, 0, pad, pad);
  x.drawImage(src, 0, h - 1, 1, 1, 0, pad + h, pad, pad);
  x.drawImage(src, w - 1, h - 1, 1, 1, pad + w, pad + h, pad, pad);
  const b = createCanvas(t.width, t.height);
  const bx = b.getContext('2d');
  bx.filter = `blur(${radius}px)`;
  bx.drawImage(t, 0, 0);
  const out = createCanvas(w, h);
  out.getContext('2d').drawImage(b, -pad, -pad);
  return out;
}

const ADJUSTMENTS = [
  {
    id: 'brightness', name: 'Brillo y contraste',
    params: [
      { key: 'brightness', label: 'Brillo', min: -100, max: 100, value: 0 },
      { key: 'contrast', label: 'Contraste', min: -100, max: 100, value: 0 },
    ],
    apply(c, p) {
      const b = p.brightness * 2.55, ct = p.contrast * 2.55 * 0.99;
      const f = (259 * (ct + 255)) / (255 * (259 - ct));
      const lut = new Uint8ClampedArray(256);
      for (let v = 0; v < 256; v++) lut[v] = f * (v - 128) + 128 + b;
      return lutMap(c, lut);
    },
  },
  {
    id: 'huesat', name: 'Tono y saturación',
    params: [
      { key: 'hue', label: 'Tono', min: -180, max: 180, value: 0, unit: '°' },
      { key: 'saturation', label: 'Saturación', min: -100, max: 100, value: 0 },
      { key: 'lightness', label: 'Luminosidad', min: -100, max: 100, value: 0 },
    ],
    apply(c, p) {
      const dh = p.hue / 360, ds = p.saturation / 100, dl = p.lightness / 100;
      return pixelMap(c, (d) => {
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] === 0) continue;
          let [h, s, l] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
          h = (h + dh + 1) % 1;
          s = ds > 0 ? s + (1 - s) * ds : s * (1 + ds);
          l = dl > 0 ? l + (1 - l) * dl : l * (1 + dl);
          const [r, g, b] = hslToRgb(h, s, l);
          d[i] = r; d[i + 1] = g; d[i + 2] = b;
        }
      });
    },
  },
  {
    id: 'temperature', name: 'Temperatura y matiz',
    params: [
      { key: 'temp', label: 'Temperatura', min: -100, max: 100, value: 0 },
      { key: 'tint', label: 'Matiz', min: -100, max: 100, value: 0 },
    ],
    apply(c, p) {
      const t = p.temp * 0.6, g = p.tint * 0.6;
      return pixelMap(c, (d) => {
        for (let i = 0; i < d.length; i += 4) { d[i] += t; d[i + 1] += g; d[i + 2] -= t; }
      });
    },
  },
  {
    id: 'autolevels', name: 'Niveles automáticos', sep: true,
    apply(c) {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      const hist = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
      let n = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;
        hist[0][d[i]]++; hist[1][d[i + 1]]++; hist[2][d[i + 2]]++; n++;
      }
      const luts = hist.map((hst) => {
        const cut = n * 0.005;
        let lo = 0, hi = 255, acc = 0;
        while (lo < 255 && (acc += hst[lo]) <= cut) lo++;
        acc = 0;
        while (hi > 0 && (acc += hst[hi]) <= cut) hi--;
        const lut = new Uint8ClampedArray(256);
        for (let v = 0; v < 256; v++) lut[v] = hi > lo ? ((v - lo) * 255) / (hi - lo) : v;
        return lut;
      });
      return pixelMap(c, (dd) => {
        for (let i = 0; i < dd.length; i += 4) { dd[i] = luts[0][dd[i]]; dd[i + 1] = luts[1][dd[i + 1]]; dd[i + 2] = luts[2][dd[i + 2]]; }
      });
    },
  },
  {
    id: 'invert', name: 'Invertir colores', accel: 'Ctrl+I',
    apply: (c) => pixelMap(c, (d) => { for (let i = 0; i < d.length; i += 4) { d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; } }),
  },
  {
    id: 'desaturate', name: 'Blanco y negro', accel: 'Ctrl+Shift+U',
    apply: (c) => pixelMap(c, (d) => {
      for (let i = 0; i < d.length; i += 4) { const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; d[i] = d[i + 1] = d[i + 2] = v; }
    }),
  },
  {
    id: 'sepia', name: 'Sepia',
    apply: (c) => pixelMap(c, (d) => {
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        d[i] = 0.393 * r + 0.769 * g + 0.189 * b;
        d[i + 1] = 0.349 * r + 0.686 * g + 0.168 * b;
        d[i + 2] = 0.272 * r + 0.534 * g + 0.131 * b;
      }
    }),
  },
  {
    id: 'threshold', name: 'Umbral', sep: true,
    params: [{ key: 'level', label: 'Nivel', min: 0, max: 255, value: 128 }],
    apply: (c, p) => pixelMap(c, (d) => {
      for (let i = 0; i < d.length; i += 4) { const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] >= p.level ? 255 : 0; d[i] = d[i + 1] = d[i + 2] = v; }
    }),
  },
  {
    id: 'posterize', name: 'Posterizar',
    params: [{ key: 'levels', label: 'Niveles', min: 2, max: 32, value: 6 }],
    apply(c, p) {
      const step = 255 / (p.levels - 1);
      const lut = new Uint8ClampedArray(256);
      for (let v = 0; v < 256; v++) lut[v] = Math.round(Math.round(v / step) * step);
      return lutMap(c, lut);
    },
  },
];

const FILTERS = [
  {
    id: 'blur', name: 'Desenfoque gaussiano',
    params: [{ key: 'radius', label: 'Radio', min: 0.5, max: 100, step: 0.5, value: 4, unit: 'px' }],
    apply: (c, p) => gaussianBlur(c, p.radius),
  },
  {
    id: 'sharpen', name: 'Enfocar',
    params: [{ key: 'amount', label: 'Cantidad', min: 1, max: 300, value: 60, unit: '%' }],
    apply(c, p) { const a = p.amount / 100; return convolve3(c, [0, -a, 0, -a, 1 + 4 * a, -a, 0, -a, 0]); },
  },
  {
    id: 'noise', name: 'Añadir ruido',
    params: [
      { key: 'amount', label: 'Cantidad', min: 1, max: 100, value: 20, unit: '%' },
      { type: 'check', key: 'mono', label: 'Monocromático', value: true },
    ],
    apply(c, p) {
      const amt = p.amount * 2.55;
      return pixelMap(c, (d) => {
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] === 0) continue;
          if (p.mono) { const n = (Math.random() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
          else { d[i] += (Math.random() - 0.5) * amt; d[i + 1] += (Math.random() - 0.5) * amt; d[i + 2] += (Math.random() - 0.5) * amt; }
        }
      });
    },
  },
  {
    id: 'pixelate', name: 'Pixelar',
    params: [{ key: 'size', label: 'Tamaño de celda', min: 2, max: 100, value: 10, unit: 'px' }],
    apply(c, p) {
      const s = p.size;
      const small = createCanvas(Math.ceil(c.width / s), Math.ceil(c.height / s));
      const sx = small.getContext('2d');
      sx.imageSmoothingQuality = 'high';
      sx.drawImage(c, 0, 0, c.width / s, c.height / s);
      const out = createCanvas(c.width, c.height);
      const ox = out.getContext('2d');
      ox.imageSmoothingEnabled = false;
      ox.drawImage(small, 0, 0, small.width * s, small.height * s);
      return out;
    },
  },
  {
    id: 'vignette', name: 'Viñeta',
    params: [
      { key: 'amount', label: 'Intensidad', min: 1, max: 100, value: 60, unit: '%' },
      { key: 'size', label: 'Tamaño', min: 0, max: 100, value: 50, unit: '%' },
    ],
    apply(c, p) {
      const out = cloneCanvas(c);
      const x = out.getContext('2d');
      const cx = c.width / 2, cy = c.height / 2, R = Math.hypot(cx, cy);
      const g = x.createRadialGradient(cx, cy, R * (p.size / 100) * 0.9, cx, cy, R);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, `rgba(0,0,0,${p.amount / 100})`);
      x.globalCompositeOperation = 'source-atop';
      x.fillStyle = g;
      x.fillRect(0, 0, c.width, c.height);
      return out;
    },
  },
  {
    id: 'emboss', name: 'Relieve', sep: true,
    apply(c) {
      const e = convolve3(c, [-2, -1, 0, -1, 1, 1, 0, 1, 2]);
      return e;
    },
  },
  {
    id: 'edges', name: 'Detectar bordes',
    apply: (c) => convolve3(c, [-1, -1, -1, -1, 8, -1, -1, -1, -1]),
  },
];

// Aplica un ajuste/filtro a la capa activa (respetando la selección), con vista previa si tiene parámetros.
function runFilter(def) {
  const l = activeLayer();
  if (!l) return;
  if (!l.visible) { toast('La capa activa está oculta'); return; }
  if (!layerEditable(l)) return;
  ensureRaster(l);
  const orig = cloneCanvas(l.canvas);
  const sel = App.selection;
  let lastKey = null;

  const compose = (out) => {
    if (sel) {
      const tmp = cloneCanvas(out);
      const t = tmp.getContext('2d');
      t.globalCompositeOperation = 'destination-in';
      t.drawImage(sel.mask, 0, 0);
      const res = cloneCanvas(orig);
      const r = res.getContext('2d');
      r.globalCompositeOperation = 'destination-out';
      r.drawImage(sel.mask, 0, 0);
      r.globalCompositeOperation = 'source-over';
      r.drawImage(tmp, 0, 0);
      l.canvas = res;
    } else {
      l.canvas = out;
    }
  };
  const preview = (v) => {
    const key = JSON.stringify(v);
    if (key === lastKey) return;
    lastKey = key;
    UI.setMsg('Procesando…');
    try { compose(def.apply(orig, v)); } catch (e) { reportError(e); }
    UI.setMsg('');
    View.invalidate();
    UI.refreshLayers();
  };
  const commit = () => {
    History.push({ label: def.name, steps: [{ t: 'layer', id: l.id, before: orig, after: cloneCanvas(l.canvas) }] });
    View.invalidate();
    UI.refreshLayers();
  };

  if (!def.params || !def.params.length) {
    preview({});
    commit();
    return;
  }
  Dialog.open({
    title: def.name, preview: true,
    fields: def.params.map((p) => ({ type: p.type || 'range', ...p })),
    onChange: preview,
    onOk: (v) => { preview(v); commit(); },
    onCancel: () => { l.canvas = orig; View.invalidate(); UI.refreshLayers(); },
  });
}
