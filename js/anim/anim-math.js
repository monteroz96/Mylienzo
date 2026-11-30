'use strict';
// Animador: matemáticas 2D (matrices afines, curvas de suavizado y trayectorias).

const AN_DEG = Math.PI / 180;

// Matriz afín [a, b, c, d, e, f], igual que en canvas: x' = a·x + c·y + e ; y' = b·x + d·y + f
const AM = {
  id: () => [1, 0, 0, 1, 0, 0],
  // m · n  (se aplica primero n)
  mul(m, n) {
    return [
      m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
      m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
      m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
    ];
  },
  chain(...ms) { return ms.reduce((acc, m) => AM.mul(acc, m)); },
  inv(m) {
    let det = m[0] * m[3] - m[1] * m[2];
    if (Math.abs(det) < 1e-12) det = 1e-12;
    const a = m[3] / det, b = -m[1] / det, c = -m[2] / det, d = m[0] / det;
    return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
  },
  apply(m, x, y) { return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] }; },
  tr: (x, y) => [1, 0, 0, 1, x, y],
  rot(r) { const c = Math.cos(r), s = Math.sin(r); return [c, s, -s, c, 0, 0]; },
  sc: (x, y = x) => [x, 0, 0, y, 0, 0],
  set(ctx, m) { ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]); },
  scaleOf(m) { return Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1; },
};

// Matriz de un elemento: T(x,y) · R(rot) · S(sx,sy) · T(-px,-py). (x,y) es donde queda el punto de giro.
function anElMatrix(e) {
  const r = (e.rot || 0) * AN_DEG, c = Math.cos(r), s = Math.sin(r);
  const sx = e.sx ?? 1, sy = e.sy ?? 1, px = e.px || 0, py = e.py || 0;
  const a = c * sx, b = s * sx, cc = -s * sy, d = c * sy;
  return [a, b, cc, d, (e.x || 0) - (a * px + cc * py), (e.y || 0) - (b * px + d * py)];
}

// Ajusta x, y, rot, sx, sy de un elemento para que su matriz sea m (conservando el punto de giro).
function anSetElFromMatrix(e, m) {
  const sx = Math.hypot(m[0], m[1]);
  const rot = Math.atan2(m[1], m[0]);
  const sy = (m[0] * m[3] - m[1] * m[2]) / (sx || 1);
  e.sx = sx; e.sy = sy; e.rot = anNormDeg(rot / AN_DEG);
  const p = AM.apply(m, e.px || 0, e.py || 0);
  e.x = p.x; e.y = p.y;
}

const anNormDeg = (d) => { d = ((d + 180) % 360 + 360) % 360 - 180; return d === -180 ? 180 : d; };
const anNormRad = (r) => Math.atan2(Math.sin(r), Math.cos(r));
const anLerp = (a, b, t) => a + (b - a) * t;

// ---------- Suavizado ----------

const AN_EASES = [
  ['linear', 'Lineal'], ['in', 'Entrada lenta'], ['out', 'Salida lenta'], ['inout', 'Entrada y salida lentas'],
  ['in3', 'Entrada fuerte'], ['out3', 'Salida fuerte'], ['inout3', 'Entrada y salida fuertes'],
  ['back', 'Pasarse y volver'], ['elastic', 'Elástico'], ['bounce', 'Rebote'], ['custom', 'Curva personalizada'],
];

function anBounce(p) {
  const n = 7.5625, d = 2.75;
  if (p < 1 / d) return n * p * p;
  if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75;
  if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375;
  return n * (p -= 2.625 / d) * p + 0.984375;
}

// Curva de Bézier cúbica (0,0)-(x1,y1)-(x2,y2)-(1,1), como cubic-bezier de CSS.
function anBezier(x1, y1, x2, y2, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bx = (t) => 3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t;
  const by = (t) => 3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t;
  let lo = 0, hi = 1, t = x;
  for (let i = 0; i < 30; i++) {
    const v = bx(t);
    if (Math.abs(v - x) < 1e-5) break;
    if (v < x) lo = t; else hi = t;
    t = (lo + hi) / 2;
  }
  return by(t);
}

function anEase(type, p, bez) {
  p = clamp(p, 0, 1);
  switch (type) {
    case 'in': return p * p;
    case 'out': return 1 - (1 - p) * (1 - p);
    case 'inout': return p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p);
    case 'in3': return p * p * p;
    case 'out3': return 1 - Math.pow(1 - p, 3);
    case 'inout3': return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    case 'back': { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); }
    case 'elastic': return p === 0 || p === 1 ? p : Math.pow(2, -10 * p) * Math.sin((p * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
    case 'bounce': return anBounce(p);
    case 'custom': { const b = bez || [0.25, 0.1, 0.25, 1]; return anBezier(b[0], b[1], b[2], b[3], p); }
    default: return p;
  }
}

// ---------- Trayectorias (guías de movimiento) ----------

// Suaviza la lista de puntos con Catmull-Rom y la recorre por longitud de arco.
const anPathCache = new WeakMap();
function anPathSampler(pts) {
  if (anPathCache.has(pts)) return anPathCache.get(pts);
  const dense = [];
  const P = (i) => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const steps = 8;
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      dense.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  dense.push(pts[pts.length - 1]);
  const cum = [0];
  for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const len = cum[cum.length - 1];
  const s = {
    dense, len,
    at(p) {
      const d = clamp(p, 0, 1) * len;
      let lo = 0, hi = cum.length - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] < d) lo = mid; else hi = mid; }
      const seg = cum[hi] - cum[lo] || 1, f = (d - cum[lo]) / seg;
      const a = dense[lo], b = dense[hi];
      return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, ang: Math.atan2(b[1] - a[1], b[0] - a[0]) };
    },
  };
  anPathCache.set(pts, s);
  return s;
}

// Reduce los puntos de un trazo a mano (Ramer-Douglas-Peucker).
function anSimplify(pts, eps = 2) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let best = -1, bd = eps;
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const L = Math.hypot(bx - ax, by - ay) || 1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / L;
      if (d > bd) { bd = d; best = i; }
    }
    if (best > 0) { keep[best] = 1; stack.push([a, best], [best, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

function anPointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y, xj = poly[j].x, yj = poly[j].y;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function anDistToSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  const t = L2 ? clamp(((px - ax) * dx + (py - ay) * dy) / L2, 0, 1) : 0;
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

// Recorta un lienzo a la zona con píxeles visibles.
function anTrimCanvas(c) {
  const w = c.width, h = c.height;
  const d = c.getContext('2d').getImageData(0, 0, w, h).data;
  let x1 = w, y1 = h, x2 = -1, y2 = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (d[row + x * 4 + 3] > 2) {
        if (x < x1) x1 = x; if (x > x2) x2 = x;
        if (y < y1) y1 = y; if (y > y2) y2 = y;
      }
    }
  }
  if (x2 < 0) return null;
  const out = createCanvas(x2 - x1 + 1, y2 - y1 + 1);
  out.getContext('2d').drawImage(c, -x1, -y1);
  return { canvas: out, x: x1, y: y1 };
}
