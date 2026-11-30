'use strict';
// Figuras para pósters y presentaciones. Todos los dibujos son originales y vectoriales (se dibujan con
// código a cualquier tamaño sin perder calidad). Cada figura usa 4 colores con nombre (m: principal,
// d: oscuro, l: claro, a: acento) más blanco (w), tinta (k) y gris (g), para poder teñirlas con tus colores.

const FIG_CATS = [
  ['office', 'Oficina y datos'],
  ['tools', 'Herramientas'],
  ['nature', 'Naturaleza'],
  ['poster', 'Póster y decoración'],
  ['places', 'Lugares y símbolos'],
];

const FIG_PAL = {
  office: { m: '#2d6cdf', d: '#1b3f8a', l: '#cfe0ff', a: '#ff9f1c' },
  tools: { m: '#8a99ab', d: '#4f5b69', l: '#dfe6ee', a: '#e4572e' },
  nature: { m: '#3fa34d', d: '#26753a', l: '#a5d96a', a: '#8b5a2b' },
  poster: { m: '#ff4d6d', d: '#b5173f', l: '#ffd0da', a: '#ffd166' },
  places: { m: '#7b5cff', d: '#4b2fc0', l: '#ddd4ff', a: '#ffb703' },
};

// --- ayudas de dibujo ---
const FG = {
  rr(c, x, y, w, h, r, fill, stroke, lw) { c.beginPath(); c.roundRect(x, y, w, h, r); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.lineWidth = lw || 3; c.strokeStyle = stroke; c.stroke(); } },
  circ(c, x, y, r, fill, stroke, lw) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.lineWidth = lw || 3; c.strokeStyle = stroke; c.stroke(); } },
  poly(c, pts, fill, stroke, lw) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.lineWidth = lw || 3; c.strokeStyle = stroke; c.stroke(); } },
  line(c, pts, stroke, lw) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.lineWidth = lw || 3; c.strokeStyle = stroke; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); },
  star(c, cx, cy, n, r1, r2, rot = -Math.PI / 2) { const p = []; for (let i = 0; i < n * 2; i++) { const r = i % 2 ? r2 : r1, a = rot + (i * Math.PI) / n; p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return p; },
};

const FIGURES = [
  // ---------------- Oficina y datos ----------------
  { id: 'calendar', name: 'Calendario', cat: 'office', size: [100, 100], draw(c, P) {
    FG.rr(c, 6, 14, 88, 80, 10, P.w, P.k, 3);
    c.save(); c.beginPath(); c.roundRect(6, 14, 88, 24, [10, 10, 0, 0]); c.fillStyle = P.m; c.fill(); c.restore();
    for (const x of [28, 72]) FG.rr(c, x - 4, 6, 8, 18, 4, P.d);
    for (let r = 0; r < 4; r++) for (let k = 0; k < 5; k++) {
      const hot = r === 1 && k === 3;
      FG.rr(c, 14 + k * 15.5, 45 + r * 11.5, 11, 8, 2, hot ? P.a : P.l);
    }
  } },
  { id: 'report', name: 'Hoja o informe', cat: 'office', size: [80, 100], draw(c, P) {
    FG.poly(c, [[6, 4], [56, 4], [74, 22], [74, 96], [6, 96]], P.w, P.k, 3);
    FG.poly(c, [[56, 4], [56, 22], [74, 22]], P.l, P.k, 3);
    FG.rr(c, 14, 14, 34, 7, 3, P.m);
    for (let i = 0; i < 4; i++) FG.rr(c, 14, 30 + i * 8, i === 3 ? 34 : 52, 4, 2, P.g);
    [[16, 18], [28, 26], [40, 14], [52, 22]].forEach(([x, h], i) => FG.rr(c, x, 86 - h, 8, h, 2, i === 2 ? P.a : P.m));
    FG.line(c, [[12, 87], [68, 87]], P.k, 2);
  } },
  { id: 'barchart', name: 'Gráfico de barras', cat: 'office', size: [100, 90], draw(c, P) {
    FG.line(c, [[8, 6], [8, 84], [96, 84]], P.k, 4);
    [[16, 26, P.l], [34, 42, P.m], [52, 34, P.m], [70, 60, P.d]].forEach(([x, h, f]) => FG.rr(c, x, 80 - h, 14, h, [3, 3, 0, 0], f));
    FG.line(c, [[18, 50], [40, 34], [58, 40], [86, 12]], P.a, 5);
    FG.poly(c, [[86, 12], [74, 12], [86, 24]], P.a);
  } },
  { id: 'piechart', name: 'Gráfico circular', cat: 'office', size: [100, 100], draw(c, P) {
    const sl = [[0, 0.58, P.m], [0.58, 0.83, P.a], [0.83, 1, P.l]];
    sl.forEach(([a0, a1, f], i) => {
      const off = i === 1 ? 6 : 0, mid = ((a0 + a1) / 2) * Math.PI * 2 - Math.PI / 2;
      const cx = 50 + Math.cos(mid) * off, cy = 50 + Math.sin(mid) * off;
      c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, 42, a0 * Math.PI * 2 - Math.PI / 2, a1 * Math.PI * 2 - Math.PI / 2); c.closePath();
      c.fillStyle = f; c.fill(); c.lineWidth = 3; c.strokeStyle = P.w; c.stroke();
    });
  } },
  { id: 'folder', name: 'Carpeta', cat: 'office', size: [100, 80], draw(c, P) {
    FG.rr(c, 4, 6, 40, 20, 6, P.d);
    FG.rr(c, 4, 16, 92, 60, 8, P.m);
    FG.rr(c, 4, 26, 92, 50, 8, P.a);
    FG.rr(c, 12, 34, 40, 5, 2, 'rgba(255,255,255,.45)');
  } },
  { id: 'clipboard', name: 'Lista de tareas', cat: 'office', size: [80, 100], draw(c, P) {
    FG.rr(c, 4, 8, 72, 90, 8, P.d);
    FG.rr(c, 12, 18, 56, 74, 4, P.w);
    FG.rr(c, 26, 2, 28, 14, 5, P.g, P.k, 2);
    for (let i = 0; i < 4; i++) {
      const y = 30 + i * 15, done = i < 2;
      FG.rr(c, 18, y - 5, 10, 10, 2, done ? P.m : P.w, P.k, 2);
      if (done) FG.line(c, [[20, y], [23, y + 3], [27, y - 3]], P.w, 2);
      FG.rr(c, 33, y - 2, i === 3 ? 18 : 28, 4, 2, P.g);
    }
  } },
  { id: 'laptop', name: 'Portátil', cat: 'office', size: [110, 80], draw(c, P) {
    FG.rr(c, 16, 4, 78, 56, 6, P.k);
    FG.rr(c, 22, 10, 66, 44, 2, P.l);
    [[30, 20], [42, 30], [54, 24], [66, 36]].forEach(([x, h], i) => FG.rr(c, x, 48 - h, 8, h, 1, i === 3 ? P.a : P.m));
    FG.poly(c, [[2, 64], [108, 64], [100, 76], [10, 76]], P.g, P.k, 2);
    FG.rr(c, 44, 64, 22, 4, 2, P.k);
  } },
  { id: 'envelope', name: 'Sobre o correo', cat: 'office', size: [100, 70], draw(c, P) {
    FG.rr(c, 4, 4, 92, 62, 8, P.w, P.k, 3);
    FG.line(c, [[8, 10], [50, 40], [92, 10]], P.m, 5);
    FG.circ(c, 84, 12, 10, P.a);
  } },
  { id: 'bulb', name: 'Bombilla (idea)', cat: 'office', size: [70, 100], draw(c, P) {
    FG.circ(c, 35, 38, 34, 'rgba(255,209,102,.35)');
    FG.circ(c, 35, 38, 24, P.a);
    FG.poly(c, [[24, 56], [46, 56], [44, 70], [26, 70]], P.a);
    FG.rr(c, 24, 70, 22, 8, 2, P.g, P.k, 2); FG.rr(c, 26, 80, 18, 8, 2, P.g, P.k, 2);
    FG.line(c, [[28, 42], [35, 34], [42, 42]], P.w, 3);
  } },
  { id: 'target', name: 'Diana (objetivo)', cat: 'office', size: [100, 100], draw(c, P) {
    [[44, P.m], [34, P.w], [24, P.m], [14, P.w], [6, P.a]].forEach(([r, f]) => FG.circ(c, 46, 54, r, f));
    FG.line(c, [[46, 54], [88, 12]], P.k, 4);
    FG.poly(c, [[88, 12], [80, 10], [90, 2], [98, 6], [94, 16]], P.a);
  } },

  // ---------------- Herramientas ----------------
  { id: 'wrench', name: 'Llave inglesa', cat: 'tools', size: [100, 100], draw(c, P) {
    c.save(); c.translate(50, 50); c.rotate(-Math.PI / 4);
    FG.rr(c, -9, -10, 18, 52, 8, P.m, P.d, 3);
    c.beginPath(); c.arc(0, -26, 22, 0, Math.PI * 2); c.fillStyle = P.m; c.fill(); c.lineWidth = 3; c.strokeStyle = P.d; c.stroke();
    c.globalCompositeOperation = 'destination-out'; FG.rr(c, -8, -52, 16, 28, 2, '#000'); c.globalCompositeOperation = 'source-over';
    FG.rr(c, -5, 10, 10, 26, 4, P.l);
    c.restore();
  } },
  { id: 'hammer', name: 'Martillo', cat: 'tools', size: [100, 100], draw(c, P) {
    c.save(); c.translate(50, 50); c.rotate(-Math.PI / 5);
    FG.rr(c, -6, -18, 12, 66, 5, P.a, P.d, 2);
    FG.rr(c, -30, -36, 60, 20, 5, P.m, P.d, 3);
    FG.rr(c, 20, -40, 12, 28, 4, P.d);
    c.restore();
  } },
  { id: 'gear', name: 'Engranaje', cat: 'tools', size: [100, 100], draw(c, P) {
    c.beginPath();
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 36 : 46; c.lineTo(50 + Math.cos(a - 0.1) * r, 50 + Math.sin(a - 0.1) * r); c.lineTo(50 + Math.cos(a + 0.1) * r, 50 + Math.sin(a + 0.1) * r); }
    c.closePath(); c.fillStyle = P.m; c.fill(); c.lineWidth = 3; c.strokeStyle = P.d; c.stroke();
    FG.circ(c, 50, 50, 16, P.w, P.d, 3);
  } },
  { id: 'screwdriver', name: 'Destornillador', cat: 'tools', size: [100, 100], draw(c, P) {
    c.save(); c.translate(50, 50); c.rotate(Math.PI / 4);
    FG.rr(c, -11, 4, 22, 44, 9, P.a, P.d, 2);
    for (let i = 0; i < 3; i++) FG.rr(c, -6 + i * 5, 10, 2, 32, 1, 'rgba(0,0,0,.25)');
    FG.rr(c, -4, -44, 8, 50, 2, P.m, P.d, 2);
    FG.poly(c, [[-4, -44], [4, -44], [2, -50], [-2, -50]], P.d);
    c.restore();
  } },
  { id: 'pencil', name: 'Lápiz', cat: 'tools', size: [100, 100], draw(c, P) {
    c.save(); c.translate(50, 50); c.rotate(-Math.PI / 4);
    FG.rr(c, -10, -34, 20, 62, 2, P.a, P.d, 2);
    FG.rr(c, -10, -44, 20, 12, [6, 6, 0, 0], '#ff8fa3', P.d, 2);
    FG.rr(c, -10, -34, 20, 6, 0, P.g);
    FG.poly(c, [[-10, 28], [10, 28], [0, 48]], '#f1d3a6', P.d, 2);
    FG.poly(c, [[-3.5, 41], [3.5, 41], [0, 48]], P.k);
    c.restore();
  } },
  { id: 'toolbox', name: 'Caja de herramientas', cat: 'tools', size: [100, 80], draw(c, P) {
    FG.rr(c, 34, 4, 32, 18, 6, null, P.d, 6);
    FG.rr(c, 4, 18, 92, 58, 8, P.a, P.d, 3);
    FG.rr(c, 4, 18, 92, 16, [8, 8, 0, 0], P.d);
    FG.rr(c, 42, 40, 16, 10, 3, P.l, P.d, 2);
  } },

  // ---------------- Naturaleza ----------------
  { id: 'tree', name: 'Árbol', cat: 'nature', size: [90, 100], draw(c, P) {
    FG.poly(c, [[38, 98], [52, 98], [50, 58], [40, 58]], P.a);
    FG.line(c, [[45, 70], [58, 58]], P.a, 5);
    for (const [x, y, r, f] of [[45, 36, 32, P.m], [22, 50, 20, P.d], [68, 50, 20, P.d], [32, 24, 18, P.l], [60, 28, 16, P.m]]) FG.circ(c, x, y, r, f);
    FG.circ(c, 45, 42, 22, P.m);
  } },
  { id: 'pine', name: 'Pino', cat: 'nature', size: [80, 100], draw(c, P) {
    FG.rr(c, 34, 80, 12, 18, 2, P.a);
    FG.poly(c, [[40, 4], [62, 34], [52, 34], [70, 58], [58, 58], [76, 84], [4, 84], [22, 58], [10, 58], [28, 34], [18, 34]], P.d);
    FG.poly(c, [[40, 4], [52, 22], [40, 18], [30, 26]], P.l);
  } },
  { id: 'flower', name: 'Flor', cat: 'nature', size: [80, 100], draw(c, P) {
    FG.line(c, [[40, 50], [40, 98]], P.d, 5);
    c.beginPath(); c.ellipse(52, 78, 12, 6, -0.5, 0, Math.PI * 2); c.fillStyle = P.m; c.fill();
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; c.beginPath(); c.ellipse(40 + Math.cos(a) * 18, 32 + Math.sin(a) * 18, 14, 9, a, 0, Math.PI * 2); c.fillStyle = '#ff6b9a'; c.fill(); }
    FG.circ(c, 40, 32, 11, P.a === '#8b5a2b' ? '#ffd166' : P.a);
  } },
  { id: 'leaf', name: 'Hoja', cat: 'nature', size: [100, 100], draw(c, P) {
    c.beginPath(); c.moveTo(12, 88); c.bezierCurveTo(8, 30, 50, 8, 92, 8); c.bezierCurveTo(90, 52, 60, 92, 12, 88); c.fillStyle = P.m; c.fill(); c.lineWidth = 3; c.strokeStyle = P.d; c.stroke();
    FG.line(c, [[12, 88], [80, 20]], P.d, 3);
    for (const t of [0.3, 0.5, 0.7]) { const x = 12 + 68 * t, y = 88 - 68 * t; FG.line(c, [[x, y], [x + 14, y + 4]], P.d, 2); FG.line(c, [[x, y], [x - 4, y - 14]], P.d, 2); }
  } },
  { id: 'sun', name: 'Sol', cat: 'nature', size: [100, 100], draw(c, P) {
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; FG.line(c, [[50 + Math.cos(a) * 32, 50 + Math.sin(a) * 32], [50 + Math.cos(a) * 46, 50 + Math.sin(a) * 46]], '#ffb703', 6); }
    FG.circ(c, 50, 50, 26, '#ffd166', '#ffb703', 4);
  } },
  { id: 'cloud', name: 'Nube', cat: 'nature', size: [110, 70], draw(c, P) {
    c.beginPath(); c.arc(32, 44, 20, Math.PI * 0.5, Math.PI * 1.5); c.arc(52, 26, 22, Math.PI, 0); c.arc(80, 38, 18, Math.PI * 1.3, Math.PI * 0.5); c.closePath();
    c.fillStyle = P.w; c.fill(); c.lineWidth = 3; c.strokeStyle = P.g; c.stroke();
  } },
  { id: 'mountains', name: 'Montañas', cat: 'nature', size: [120, 80], draw(c, P) {
    FG.poly(c, [[0, 78], [42, 14], [84, 78]], P.d);
    FG.poly(c, [[42, 14], [54, 32], [46, 28], [38, 34], [32, 30]], P.w);
    FG.poly(c, [[40, 78], [82, 30], [120, 78]], P.m);
    FG.poly(c, [[82, 30], [92, 42], [84, 40], [76, 44]], P.w);
  } },
  { id: 'cactus', name: 'Cactus en maceta', cat: 'nature', size: [80, 100], draw(c, P) {
    FG.rr(c, 30, 14, 20, 66, 10, P.m, P.d, 2);
    FG.rr(c, 10, 36, 14, 26, 7, P.m, P.d, 2); FG.rr(c, 14, 54, 20, 10, 5, P.m);
    FG.rr(c, 56, 28, 14, 24, 7, P.m, P.d, 2); FG.rr(c, 46, 44, 20, 10, 5, P.m);
    FG.poly(c, [[18, 74], [62, 74], [56, 98], [24, 98]], '#e07a5f', '#a0522d', 2);
  } },

  // ---------------- Póster y decoración ----------------
  { id: 'star', name: 'Estrella', cat: 'poster', size: [100, 100], draw(c, P) { FG.poly(c, FG.star(c, 50, 54, 5, 46, 20), P.a, '#e0a800', 3); } },
  { id: 'heart', name: 'Corazón', cat: 'poster', size: [100, 90], draw(c, P) {
    c.beginPath(); c.moveTo(50, 84); c.bezierCurveTo(-4, 50, 8, 2, 50, 24); c.bezierCurveTo(92, 2, 104, 50, 50, 84); c.fillStyle = P.m; c.fill(); c.lineWidth = 3; c.strokeStyle = P.d; c.stroke();
    c.beginPath(); c.ellipse(30, 30, 9, 6, -0.6, 0, Math.PI * 2); c.fillStyle = 'rgba(255,255,255,.45)'; c.fill();
  } },
  { id: 'arrow', name: 'Flecha', cat: 'poster', size: [110, 70], draw(c, P) { FG.poly(c, [[4, 24], [64, 24], [64, 4], [106, 35], [64, 66], [64, 46], [4, 46]], P.m, P.d, 3); } },
  { id: 'curvedArrow', name: 'Flecha curva', cat: 'poster', size: [100, 90], draw(c, P) {
    c.beginPath(); c.moveTo(10, 80); c.quadraticCurveTo(20, 14, 76, 24); c.lineWidth = 12; c.strokeStyle = P.m; c.lineCap = 'round'; c.stroke();
    FG.poly(c, [[66, 6], [96, 26], [64, 42]], P.m);
  } },
  { id: 'bubble', name: 'Bocadillo', cat: 'poster', size: [110, 90], draw(c, P) {
    FG.rr(c, 4, 4, 102, 62, 18, P.w, P.k, 3);
    FG.poly(c, [[26, 64], [18, 86], [46, 64]], P.w); FG.line(c, [[26, 65], [18, 86], [46, 65]], P.k, 3);
    for (let i = 0; i < 3; i++) FG.circ(c, 36 + i * 19, 35, 6, P.m);
  } },
  { id: 'thought', name: 'Bocadillo de pensamiento', cat: 'poster', size: [110, 90], draw(c, P) {
    c.beginPath(); for (const [x, y, r] of [[30, 34, 22], [55, 24, 24], [80, 34, 22], [68, 52, 18], [40, 52, 18]]) { c.moveTo(x + r, y); c.arc(x, y, r, 0, Math.PI * 2); }
    c.lineWidth = 6; c.strokeStyle = P.k; c.stroke(); c.fillStyle = P.w; c.fill();
    FG.circ(c, 24, 76, 7, P.w, P.k, 3); FG.circ(c, 12, 86, 4, P.w, P.k, 2);
  } },
  { id: 'ribbon', name: 'Cinta para títulos', cat: 'poster', size: [140, 50], draw(c, P) {
    FG.poly(c, [[2, 16], [26, 16], [26, 46], [2, 46], [12, 31]], P.d);
    FG.poly(c, [[138, 16], [114, 16], [114, 46], [138, 46], [128, 31]], P.d);
    FG.poly(c, [[18, 6], [122, 6], [122, 38], [18, 38]], P.m);
    FG.poly(c, [[18, 38], [26, 46], [26, 38]], '#7a0f2a'); FG.poly(c, [[122, 38], [114, 46], [114, 38]], '#7a0f2a');
  } },
  { id: 'seal', name: 'Sello o insignia', cat: 'poster', size: [100, 100], draw(c, P) {
    FG.poly(c, [[30, 60], [20, 98], [36, 88], [44, 100], [50, 64]], P.d);
    FG.poly(c, [[70, 60], [80, 98], [64, 88], [56, 100], [50, 64]], P.d);
    FG.poly(c, FG.star(c, 50, 42, 16, 40, 34), P.a);
    FG.circ(c, 50, 42, 28, P.m); FG.circ(c, 50, 42, 22, null, P.w, 3);
    FG.poly(c, FG.star(c, 50, 43, 5, 13, 6), P.w);
  } },
  { id: 'tag', name: 'Etiqueta de precio', cat: 'poster', size: [110, 70], draw(c, P) {
    FG.poly(c, [[30, 4], [104, 4], [104, 66], [30, 66], [4, 35]], P.a, '#d9a400', 3);
    FG.circ(c, 26, 35, 6, P.w, '#d9a400', 2);
  } },
  { id: 'burst', name: 'Explosión «¡Oferta!»', cat: 'poster', size: [100, 100], draw(c, P) {
    FG.poly(c, FG.star(c, 50, 50, 14, 48, 36), P.a, P.d, 3);
    FG.poly(c, FG.star(c, 50, 50, 14, 38, 30), P.m);
  } },
  { id: 'frame', name: 'Marco decorativo', cat: 'poster', size: [100, 120], draw(c, P) {
    FG.rr(c, 4, 4, 92, 112, 4, null, P.d, 6);
    FG.rr(c, 12, 12, 76, 96, 2, null, P.a, 2);
    for (const [x, y] of [[12, 12], [88, 12], [12, 108], [88, 108]]) FG.poly(c, FG.star(c, x, y, 4, 8, 3, 0), P.a);
  } },
  { id: 'confetti', name: 'Confeti', cat: 'poster', size: [100, 100], draw(c, P) {
    const cols = [P.m, P.a, P.d, '#4cc9f0', '#80ed99'];
    for (let i = 0; i < 26; i++) {
      const x = 8 + ((i * 37) % 84), y = 8 + ((i * 53) % 84), f = cols[i % cols.length];
      c.save(); c.translate(x, y); c.rotate(i * 0.7);
      if (i % 3 === 0) FG.circ(c, 0, 0, 3.5, f); else FG.rr(c, -5, -2, 10, 4, 1, f);
      c.restore();
    }
  } },

  // ---------------- Lugares y símbolos ----------------
  { id: 'person', name: 'Persona', cat: 'places', size: [70, 100], draw(c, P) {
    FG.circ(c, 35, 22, 16, P.l, P.d, 2);
    c.beginPath(); c.moveTo(4, 98); c.bezierCurveTo(4, 50, 66, 50, 66, 98); c.closePath(); c.fillStyle = P.m; c.fill();
  } },
  { id: 'team', name: 'Equipo', cat: 'places', size: [110, 90], draw(c, P) {
    for (const [x, s, f] of [[24, 0.8, P.l], [86, 0.8, P.l], [55, 1, P.m]]) {
      FG.circ(c, x, 26 / s + (1 - s) * 30, 13 * s, f === P.m ? P.l : P.w, P.d, 2);
      c.beginPath(); const by = 88, w = 26 * s; c.moveTo(x - w, by); c.bezierCurveTo(x - w, by - 44 * s, x + w, by - 44 * s, x + w, by); c.closePath(); c.fillStyle = f === P.m ? P.m : P.d; c.fill();
    }
  } },
  { id: 'house', name: 'Casa', cat: 'places', size: [100, 100], draw(c, P) {
    FG.rr(c, 16, 44, 68, 52, 2, P.w, P.k, 3);
    FG.poly(c, [[6, 48], [50, 8], [94, 48]], P.m, P.d, 3);
    FG.rr(c, 42, 66, 16, 30, 2, P.a);
    FG.rr(c, 24, 56, 12, 12, 1, P.l, P.k, 2); FG.rr(c, 64, 56, 12, 12, 1, P.l, P.k, 2);
  } },
  { id: 'pin', name: 'Ubicación', cat: 'places', size: [70, 100], draw(c, P) {
    c.beginPath(); c.moveTo(35, 98); c.bezierCurveTo(10, 66, 2, 52, 2, 36); c.arc(35, 36, 33, Math.PI, 0); c.bezierCurveTo(68, 52, 60, 66, 35, 98); c.fillStyle = P.m; c.fill(); c.lineWidth = 3; c.strokeStyle = P.d; c.stroke();
    FG.circ(c, 35, 36, 13, P.w);
  } },
  { id: 'clock', name: 'Reloj', cat: 'places', size: [100, 100], draw(c, P) {
    FG.circ(c, 50, 50, 44, P.w, P.m, 7);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; FG.circ(c, 50 + Math.cos(a) * 33, 50 + Math.sin(a) * 33, i % 3 ? 2 : 3.5, P.k); }
    FG.line(c, [[50, 50], [50, 24]], P.k, 5); FG.line(c, [[50, 50], [68, 58]], P.a, 4); FG.circ(c, 50, 50, 4, P.k);
  } },
  { id: 'phone', name: 'Teléfono móvil', cat: 'places', size: [60, 100], draw(c, P) {
    FG.rr(c, 4, 2, 52, 96, 10, P.k);
    FG.rr(c, 9, 12, 42, 72, 3, P.l);
    FG.rr(c, 14, 20, 32, 12, 2, P.m); FG.rr(c, 14, 38, 20, 6, 2, P.w); FG.rr(c, 14, 48, 28, 6, 2, P.w);
    FG.circ(c, 30, 91, 3.5, P.g);
  } },
  { id: 'megaphone', name: 'Megáfono', cat: 'places', size: [100, 80], draw(c, P) {
    FG.poly(c, [[20, 28], [74, 6], [74, 74], [20, 52]], P.m, P.d, 3);
    FG.rr(c, 6, 26, 18, 28, 4, P.d);
    FG.rr(c, 26, 52, 12, 22, 4, P.d);
    for (const [r, a] of [[10, 0.6], [18, 0.6]]) { c.beginPath(); c.arc(80, 40, r, -a, a); c.lineWidth = 4; c.strokeStyle = P.a; c.stroke(); }
  } },
  { id: 'trophy', name: 'Trofeo', cat: 'places', size: [90, 100], draw(c, P) {
    FG.rr(c, 6, 14, 16, 26, 8, null, '#e0a800', 5); FG.rr(c, 68, 14, 16, 26, 8, null, '#e0a800', 5);
    c.beginPath(); c.moveTo(18, 6); c.lineTo(72, 6); c.bezierCurveTo(72, 50, 56, 58, 45, 58); c.bezierCurveTo(34, 58, 18, 50, 18, 6); c.fillStyle = '#ffd166'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#e0a800'; c.stroke();
    FG.rr(c, 40, 58, 10, 18, 2, '#e0a800');
    FG.rr(c, 24, 76, 42, 18, 4, P.d);
    FG.poly(c, FG.star(c, 45, 28, 5, 11, 5), P.w);
  } },
  { id: 'check', name: 'Correcto', cat: 'places', size: [100, 100], draw(c, P) {
    FG.circ(c, 50, 50, 44, '#2ecc71');
    FG.line(c, [[28, 52], [44, 68], [74, 34]], P.w, 10);
  } },
  { id: 'warning', name: 'Atención', cat: 'places', size: [100, 90], draw(c, P) {
    c.lineJoin = 'round';
    FG.poly(c, [[50, 6], [96, 84], [4, 84]], P.a, '#d9a400', 6);
    FG.rr(c, 45, 28, 10, 32, 4, P.k); FG.circ(c, 50, 72, 6, P.k);
  } },
  { id: 'globe', name: 'Mundo', cat: 'places', size: [100, 100], draw(c, P) {
    FG.circ(c, 50, 50, 44, '#4cc9f0', '#1d7fa3', 3);
    c.save(); c.beginPath(); c.arc(50, 50, 44, 0, Math.PI * 2); c.clip();
    FG.poly(c, [[20, 24], [44, 16], [50, 34], [36, 44], [40, 62], [26, 66], [16, 44]], '#80ed99');
    FG.poly(c, [[60, 22], [84, 30], [90, 52], [74, 58], [66, 80], [56, 64], [62, 44]], '#80ed99');
    c.restore();
    c.beginPath(); c.ellipse(50, 50, 20, 44, 0, 0, Math.PI * 2); c.moveTo(6, 50); c.lineTo(94, 50); c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,.6)'; c.stroke();
  } },
];

// Mezcla dos colores hex (t = 0 → a, 1 → b)
function figMix(a, b, t) {
  const x = hexToRgb(a), y = hexToRgb(b);
  return rgbToHex(x.r + (y.r - x.r) * t, x.g + (y.g - x.g) * t, x.b + (y.b - x.b) * t);
}

// Colores con los que se dibuja una figura. mode: 'orig' o 'mine' (tus colores principal y secundario).
function figPalette(fig, mode, cols) {
  const base = { w: '#ffffff', k: '#2b2d42', g: '#c7d0db' };
  if (mode !== 'mine') return { ...base, ...FIG_PAL[fig.cat] };
  const m = cols?.primary || App.colors.primary;
  let a = cols?.secondary || App.colors.secondary;
  if (a.toLowerCase() === m.toLowerCase() || /^#(fff|ffffff|000|000000)$/i.test(a)) a = figMix(m, '#000000', 0.55);
  return { ...base, m, d: figMix(m, '#000000', 0.35), l: figMix(m, '#ffffff', 0.6), a };
}

// Dibuja la figura dentro del rectángulo (x, y, w, h).
function drawFigure(c, fig, x, y, w, h, mode = 'orig', cols = null) {
  const [fw, fh] = fig.size;
  c.save();
  c.translate(x, y);
  c.scale(w / fw, h / fh);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  fig.draw(c, figPalette(fig, mode, cols));
  c.restore();
}

function figureThumb(fig, size = 64, mode = 'orig') {
  const cv = createCanvas(size, size);
  const [fw, fh] = fig.size, k = (size - 8) / Math.max(fw, fh);
  drawFigure(cv.getContext('2d'), fig, (size - fw * k) / 2, (size - fh * k) / 2, fw * k, fh * k, mode);
  return cv;
}
