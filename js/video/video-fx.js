'use strict';
// Filtros (estilos de color) y efectos de video, procesados en la tarjeta gráfica con WebGL2.
// Un único shader aplica geometría (espejo, ondas, pixelado...), color (filtros) y superposiciones (grano, viñeta...).

const FX_VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FX_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;
uniform vec2 uRes;
uniform float uTime;
uniform float uPixel, uWave, uFish, uKaleido, uGlitch, uChroma, uVHS;
uniform int uMirror;
uniform float uExposure, uBright, uContrast, uSat, uVibrance, uTemp, uTint, uHue, uFade, uSepia, uGray, uInvert, uPoster, uEdge;
uniform float uSplit; uniform vec3 uShadow; uniform vec3 uHigh;
uniform float uDuo; uniform vec3 uDuoA; uniform vec3 uDuoB;
uniform float uVig, uGrain, uScan, uLeak;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
vec4 samp(vec2 uv) { return texture(uTex, clamp(uv, 0.0, 1.0)); }

void main() {
  vec2 uv = vUv;
  float t = uTime;
  if (uMirror == 1 || uMirror == 3) uv.x = uv.x > 0.5 ? 1.0 - uv.x : uv.x;
  if (uMirror == 2 || uMirror == 3) uv.y = uv.y < 0.5 ? 1.0 - uv.y : uv.y;
  if (uKaleido > 0.0) {
    float asp = uRes.x / uRes.y;
    vec2 p = uv - 0.5; p.x *= asp;
    float seg = floor(3.0 + uKaleido * 9.0);
    float a = atan(p.y, p.x) + t * 0.15;
    float r = length(p);
    float sa = 6.2831853 / seg;
    a = mod(a, sa); a = abs(a - sa * 0.5);
    p = vec2(cos(a), sin(a)) * r; p.x /= asp;
    uv = p + 0.5;
  }
  if (uFish > 0.0) {
    vec2 p = uv - 0.5;
    float r2 = dot(p, p);
    uv = 0.5 + p * (1.0 - uFish * 0.6 + uFish * 1.6 * r2) / (1.0 - uFish * 0.2);
  }
  if (uWave > 0.0) {
    uv.x += sin(uv.y * 14.0 + t * 3.0) * 0.015 * uWave;
    uv.y += cos(uv.x * 10.0 + t * 2.0) * 0.01 * uWave;
  }
  if (uVHS > 0.0) {
    uv.x += sin(uv.y * 180.0 + t * 8.0) * 0.0012 * uVHS;
    float band = step(0.985, fract(uv.y * 1.3 - t * 0.35));
    uv.x += band * (hash(vec2(floor(t * 30.0), uv.y)) - 0.5) * 0.04 * uVHS;
  }
  float gshift = 0.0;
  if (uGlitch > 0.0) {
    float st = floor(t * 10.0);
    float row = floor(uv.y * 24.0);
    if (hash(vec2(row, st)) < uGlitch * 0.35) {
      float d = (hash(vec2(st, row + 7.0)) - 0.5) * 0.12 * uGlitch;
      uv.x += d; gshift = abs(d);
    }
  }
  if (uPixel > 0.0) {
    float b = max(1.0, uPixel * uRes.x * 0.06);
    uv = (floor(uv * uRes / b) + 0.5) * b / uRes;
  }
  vec4 base = samp(uv);
  vec3 c = base.rgb;
  float alpha = base.a;
  float ca = uChroma * 0.012 + gshift * 0.5 + uVHS * 0.004;
  if (ca > 0.0) { c.r = samp(uv + vec2(ca, 0.0)).r; c.b = samp(uv - vec2(ca, 0.0)).b; }
  if (uVHS > 0.0) {
    vec3 bl = (samp(uv + vec2(0.002, 0.0)).rgb + samp(uv - vec2(0.002, 0.0)).rgb + c) / 3.0;
    c = mix(c, bl, 0.6 * uVHS);
  }
  if (uEdge > 0.0) {
    vec2 px = 1.0 / uRes;
    float tl = luma(samp(uv + px * vec2(-1.0, 1.0)).rgb), tc = luma(samp(uv + px * vec2(0.0, 1.0)).rgb), tr = luma(samp(uv + px * vec2(1.0, 1.0)).rgb);
    float ml = luma(samp(uv + px * vec2(-1.0, 0.0)).rgb), mr = luma(samp(uv + px * vec2(1.0, 0.0)).rgb);
    float bl = luma(samp(uv + px * vec2(-1.0, -1.0)).rgb), bc = luma(samp(uv + px * vec2(0.0, -1.0)).rgb), br = luma(samp(uv + px * vec2(1.0, -1.0)).rgb);
    float gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
    float gy = tl + 2.0 * tc + tr - bl - 2.0 * bc - br;
    float e = smoothstep(0.15, 0.5, length(vec2(gx, gy)));
    vec3 poster = floor(c * 5.0 + 0.5) / 5.0;
    c = mix(c, poster * (1.0 - e), uEdge);
  }
  c *= exp2(uExposure);
  c.r += uTemp * 0.1; c.b -= uTemp * 0.1; c.g += uTint * 0.08;
  c += uBright * 0.25;
  c = (c - 0.5) * (1.0 + uContrast) + 0.5;
  float l = luma(c);
  c = mix(vec3(l), c, 1.0 + uSat);
  if (uVibrance != 0.0) {
    float s = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
    c = mix(vec3(l), c, 1.0 + uVibrance * (1.0 - s));
  }
  if (uHue != 0.0) {
    mat3 toYIQ = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312);
    mat3 toRGB = mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703);
    vec3 yiq = toYIQ * c;
    float an = uHue * 3.14159265, cs = cos(an), sn = sin(an);
    yiq.yz = mat2(cs, sn, -sn, cs) * yiq.yz;
    c = toRGB * yiq;
  }
  if (uSplit > 0.0) c += (mix(uShadow, uHigh, clamp(luma(c), 0.0, 1.0)) - 0.5) * 0.35 * uSplit;
  if (uFade > 0.0) c = mix(c, c * 0.8 + 0.12, uFade);
  if (uSepia > 0.0) {
    vec3 s = vec3(dot(c, vec3(0.393, 0.769, 0.189)), dot(c, vec3(0.349, 0.686, 0.168)), dot(c, vec3(0.272, 0.534, 0.131)));
    c = mix(c, s, uSepia);
  }
  if (uGray > 0.0) c = mix(c, vec3(luma(c)), uGray);
  if (uDuo > 0.0) c = mix(c, mix(uDuoA, uDuoB, clamp(luma(c), 0.0, 1.0)), uDuo);
  if (uPoster > 0.0) { float n = mix(16.0, 2.0, uPoster); c = floor(c * n + 0.5) / n; }
  if (uInvert > 0.0) c = mix(c, 1.0 - c, uInvert);
  if (uLeak > 0.0) {
    float x = vUv.x + sin(t * 0.6) * 0.35;
    vec3 leak = vec3(1.0, 0.55, 0.2) * smoothstep(0.55, 0.0, abs(x - 0.15))
              + vec3(1.0, 0.2, 0.4) * smoothstep(0.45, 0.0, abs(vUv.y - 0.85 + sin(t * 0.4) * 0.2)) * 0.6;
    c = 1.0 - (1.0 - c) * (1.0 - clamp(leak * uLeak * 0.7, 0.0, 1.0));
  }
  if (uScan > 0.0 || uVHS > 0.0) {
    float s = 0.5 + 0.5 * sin(vUv.y * uRes.y * 1.5707963);
    c *= 1.0 - (uScan * 0.35 + uVHS * 0.15) * s;
  }
  if (uGrain > 0.0 || uVHS > 0.0) {
    float g = hash(vUv * uRes + fract(t * 7.3) * 100.0) - 0.5;
    c += g * (uGrain * 0.22 + uVHS * 0.08);
  }
  if (uVig > 0.0) c *= 1.0 - uVig * smoothstep(0.35, 0.9, distance(vUv, vec2(0.5)) * 1.2);
  c = clamp(c, 0.0, 1.0);
  outColor = vec4(c * alpha, alpha);
}`;

const FX_NEUTRAL = {
  uPixel: 0, uWave: 0, uFish: 0, uKaleido: 0, uGlitch: 0, uChroma: 0, uVHS: 0, uMirror: 0,
  uExposure: 0, uBright: 0, uContrast: 0, uSat: 0, uVibrance: 0, uTemp: 0, uTint: 0, uHue: 0, uFade: 0,
  uSepia: 0, uGray: 0, uInvert: 0, uPoster: 0, uEdge: 0,
  uSplit: 0, uShadow: [0.5, 0.5, 0.5], uHigh: [0.5, 0.5, 0.5],
  uDuo: 0, uDuoA: [0, 0, 0], uDuoB: [1, 1, 1],
  uVig: 0, uGrain: 0, uScan: 0, uLeak: 0,
};

// Filtros: estilos de color completos
const LOOKS = {
  vintage: { name: 'Vintage', p: { uFade: 0.5, uSat: -0.25, uTemp: 0.15, uContrast: -0.1, uVig: 0.4, uSplit: 0.35, uShadow: [0.1, 0.25, 0.3], uHigh: [1, 0.85, 0.6] } },
  bw: { name: 'Blanco y negro', p: { uGray: 1, uContrast: 0.15 } },
  noir: { name: 'Noir', p: { uGray: 1, uContrast: 0.45, uVig: 0.6, uExposure: -0.15 } },
  sepia: { name: 'Sepia', p: { uSepia: 1, uVig: 0.3 } },
  warm: { name: 'Cálido', p: { uTemp: 0.4, uSat: 0.1 } },
  cool: { name: 'Frío', p: { uTemp: -0.4, uTint: 0.05 } },
  cinema: { name: 'Cine', p: { uSplit: 0.7, uShadow: [0.0, 0.4, 0.5], uHigh: [1.0, 0.7, 0.4], uContrast: 0.2, uSat: -0.1, uVig: 0.25 } },
  vivid: { name: 'Vívido', p: { uSat: 0.45, uVibrance: 0.4, uContrast: 0.15 } },
  faded: { name: 'Desvaído', p: { uFade: 0.7, uContrast: -0.25, uSat: -0.3 } },
  dramatic: { name: 'Dramático', p: { uContrast: 0.5, uSat: -0.35, uExposure: -0.1, uVig: 0.5 } },
  sunset: { name: 'Atardecer', p: { uTemp: 0.5, uTint: 0.15, uSplit: 0.4, uShadow: [0.4, 0.1, 0.4], uHigh: [1, 0.7, 0.3] } },
  retro80: { name: 'Retro 80s', p: { uSplit: 0.8, uShadow: [0.25, 0.0, 0.5], uHigh: [1.0, 0.45, 0.7], uSat: 0.2, uContrast: 0.1 } },
  pastel: { name: 'Pastel', p: { uFade: 0.5, uSat: -0.2, uExposure: 0.15, uContrast: -0.2 } },
  matrix: { name: 'Matrix', p: { uDuo: 1, uDuoA: [0, 0.05, 0], uDuoB: [0.5, 1, 0.5], uContrast: 0.2 } },
  duotone: { name: 'Duotono', p: { uDuo: 1, uDuoA: [0.15, 0.05, 0.4], uDuoB: [1, 0.55, 0.35] } },
  invert: { name: 'Negativo', p: { uInvert: 1 } },
};

// Efectos: cada uno con intensidad (0-100)
const EFFECTS = {
  vignette: { name: 'Viñeta', icon: '◉', def: 60, u: 'uVig' },
  grain: { name: 'Grano de película', icon: '░', def: 50, u: 'uGrain' },
  vhs: { name: 'VHS', icon: '📼', def: 70, u: 'uVHS' },
  glitch: { name: 'Glitch', icon: '⚡', def: 60, u: 'uGlitch' },
  chroma: { name: 'Aberración cromática', icon: '🌈', def: 40, u: 'uChroma' },
  scan: { name: 'Líneas de TV', icon: '📺', def: 60, u: 'uScan' },
  leak: { name: 'Destellos de luz', icon: '✨', def: 60, u: 'uLeak' },
  pixelate: { name: 'Pixelado', icon: '▦', def: 35, u: 'uPixel' },
  comic: { name: 'Cómic', icon: '💥', def: 80, u: 'uEdge' },
  poster: { name: 'Posterizar', icon: '🎨', def: 60, u: 'uPoster' },
  wave: { name: 'Ondulación', icon: '〰', def: 40, u: 'uWave' },
  fisheye: { name: 'Ojo de pez', icon: '🐟', def: 50, u: 'uFish' },
  kaleido: { name: 'Caleidoscopio', icon: '❄', def: 40, u: 'uKaleido' },
  mirrorH: { name: 'Espejo horizontal', icon: '⇋', def: 100, mirror: 1, fixed: true },
  mirrorV: { name: 'Espejo vertical', icon: '⇵', def: 100, mirror: 2, fixed: true },
  mirror4: { name: 'Espejo cuádruple', icon: '✣', def: 100, mirror: 3, fixed: true },
  hue: { name: 'Cambio de color', icon: '🎡', def: 50, u: 'uHue', bipolar: true },
  kenburns: { name: 'Zoom lento (Ken Burns)', icon: '🔍', def: 50, motion: true },
  handheld: { name: 'Cámara en mano', icon: '🤳', def: 50, motion: true },
};

const hasFx = (c) => !!(c && ((c.look && c.look.id !== 'none' && (c.look.amount ?? 100) > 0) || (c.effects && c.effects.length)));
const hasShaderFx = (c) => !!(c && ((c.look && c.look.id !== 'none' && (c.look.amount ?? 100) > 0) || (c.effects || []).some((e) => !EFFECTS[e.id]?.motion)));

// Parámetros del shader para un clip
function fxParams(c) {
  const p = { ...FX_NEUTRAL };
  const L = c.look && LOOKS[c.look.id];
  if (L) {
    const k = (c.look.amount ?? 100) / 100;
    for (const [key, v] of Object.entries(L.p)) p[key] = Array.isArray(v) ? v : v * k;
  }
  for (const e of c.effects || []) {
    const d = EFFECTS[e.id];
    if (!d || d.motion) continue;
    const a = (e.amount ?? d.def) / 100;
    if (d.mirror) p.uMirror = d.mirror;
    else p[d.u] = clamp((p[d.u] || 0) + a, 0, 1.5);
  }
  return p;
}

// Movimientos de cámara (no usan el shader)
function fxMotion(c, t) {
  const m = { dx: 0, dy: 0, scale: 1, rot: 0 };
  const P = Video.project;
  const local = clamp(t - c.start, 0, c.duration), prog = c.duration > 0 ? local / c.duration : 0;
  for (const e of c.effects || []) {
    const a = (e.amount ?? EFFECTS[e.id]?.def ?? 50) / 100;
    if (e.id === 'kenburns') { m.scale *= 1 + 0.2 * a * prog; m.dx += P.width * 0.03 * a * (prog - 0.5); m.dy += P.height * 0.02 * a * (0.5 - prog); }
    if (e.id === 'handheld') {
      const s = Math.min(P.width, P.height) * 0.012 * a;
      m.dx += (Math.sin(local * 1.3) + Math.sin(local * 2.9 + 1) * 0.5) * s;
      m.dy += (Math.cos(local * 1.7) + Math.sin(local * 3.7 + 2) * 0.5) * s;
      m.rot += Math.sin(local * 1.1) * 0.6 * a;
      m.scale *= 1 + 0.04 * a; // evita ver los bordes
    }
  }
  return m;
}

const FX = {
  gl: null, canvas: null, failed: false, loc: {},

  init() {
    if (this.gl || this.failed) return !!this.gl;
    try {
      this.canvas = document.createElement('canvas');
      const gl = this.canvas.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true, alpha: true, antialias: false });
      if (!gl) throw new Error('WebGL2 no disponible');
      const sh = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
      };
      const prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, FX_VERT));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FX_FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const aPos = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
      this.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      for (const name of ['uTex', 'uRes', 'uTime', ...Object.keys(FX_NEUTRAL)]) this.loc[name] = gl.getUniformLocation(prog, name);
      gl.uniform1i(this.loc.uTex, 0);
      this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.gl = null; this.failed = true; toast('La tarjeta gráfica se reinició; los efectos se desactivaron hasta reiniciar la app'); });
      this.gl = gl;
      return true;
    } catch (e) {
      console.error(e);
      this.failed = true;
      toast('Los efectos de video necesitan WebGL2, que no está disponible en este equipo', 5000);
      return false;
    }
  },

  // Procesa una imagen/video/lienzo y devuelve el lienzo WebGL con el resultado (válido hasta la siguiente llamada).
  process(src, w, h, params, time, isStatic = false) {
    if (!this.init()) return null;
    const gl = this.gl;
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    gl.viewport(0, 0, w, h);
    try {
      if (isStatic) {
        // Imágenes fijas: se suben a la tarjeta gráfica una sola vez
        this.staticTex ||= new WeakMap();
        let tex = this.staticTex.get(src);
        if (!tex) {
          tex = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, tex);
          for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
          this.staticTex.set(src, tex);
        }
        gl.bindTexture(gl.TEXTURE_2D, tex);
      } else {
        gl.bindTexture(gl.TEXTURE_2D, this.tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      }
    } catch (e) { console.warn(e); return null; }
    gl.uniform2f(this.loc.uRes, w, h);
    gl.uniform1f(this.loc.uTime, time);
    for (const [k, v] of Object.entries(params)) {
      const l = this.loc[k];
      if (!l) continue;
      if (k === 'uMirror') gl.uniform1i(l, v);
      else if (Array.isArray(v)) gl.uniform3f(l, v[0], v[1], v[2]);
      else gl.uniform1f(l, v);
    }
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return this.canvas;
  },
};

// Imagen de muestra para las miniaturas de filtros y efectos
let fxSampleImg = null;
function fxSample() {
  if (fxSampleImg) return fxSampleImg;
  const c = createCanvas(192, 108);
  const x = c.getContext('2d');
  const sky = x.createLinearGradient(0, 0, 0, 108);
  sky.addColorStop(0, '#3b7dd8'); sky.addColorStop(0.6, '#f5b26b'); sky.addColorStop(1, '#f08a5d');
  x.fillStyle = sky; x.fillRect(0, 0, 192, 108);
  x.fillStyle = '#ffe9a8'; x.beginPath(); x.arc(130, 52, 16, 0, 7); x.fill();
  x.fillStyle = '#3f7d3a'; x.beginPath(); x.moveTo(0, 80); x.quadraticCurveTo(50, 55, 100, 78); x.quadraticCurveTo(150, 95, 192, 70); x.lineTo(192, 108); x.lineTo(0, 108); x.fill();
  x.fillStyle = '#2b5a2a'; x.beginPath(); x.moveTo(0, 95); x.quadraticCurveTo(90, 75, 192, 100); x.lineTo(192, 108); x.lineTo(0, 108); x.fill();
  x.fillStyle = '#c0392b'; x.fillRect(30, 70, 22, 16); x.fillStyle = '#7f2a1f'; x.beginPath(); x.moveTo(27, 70); x.lineTo(41, 60); x.lineTo(55, 70); x.fill();
  x.fillStyle = '#f2d0b5'; x.beginPath(); x.arc(80, 40, 9, 0, 7); x.fill();
  fxSampleImg = c;
  return c;
}

function fxPreview(target, clipLike, time) {
  const out = FX.process(fxSample(), target.width, target.height, fxParams(clipLike), time);
  const x = target.getContext('2d');
  x.clearRect(0, 0, target.width, target.height);
  const m = fxMotion({ ...clipLike, start: 0, duration: 3 }, time % 3);
  x.save();
  x.translate(target.width / 2 + m.dx * target.width / 1920, target.height / 2 + m.dy * target.height / 1080);
  x.rotate((m.rot * Math.PI) / 180);
  x.scale(m.scale, m.scale);
  x.drawImage(out || fxSample(), -target.width / 2, -target.height / 2, target.width, target.height);
  x.restore();
}

// ---------- Aplicar a clips ----------

const fxTarget = (c) => c && (c.kind === 'video' || c.kind === 'image' || c.kind === 'adjust' || c.kind === 'text' || c.kind === 'sticker' || c.kind === 'hole');

// ---------- Efectos propios del texto ----------
function setTextFx(c, id) {
  const d = TEXT_FX[id] || TEXT_FX.none;
  c.text.fx = id;
  if (d.color) c.text.fxColor = d.color;
  if (d.amount != null) c.text.fxAmount = d.amount;
  vCommit(id === 'none' ? 'Quitar efecto de texto' : `Efecto de texto: ${d.name}`);
  VideoUI.renderInspector(); VideoUI.renderTimeline(); VEngine.requestRender();
}

function textFxPreview(cv, id) {
  const x = cv.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.filter = 'none';
  x.globalAlpha = 1;
  x.fillStyle = '#24262b';
  x.fillRect(0, 0, cv.width, cv.height);
  const d = TEXT_FX[id];
  const c = {
    scale: 1,
    text: { ...TEXT_DEFAULTS, content: 'Aa', size: 40, font: 'Arial Black', bold: false, color: id === 'extrude' ? '#ffca28' : id === 'gradient' ? '#ffeb3b' : '#ffffff', fx: id, fxColor: d.color || '#ff2bd6', fxAmount: d.amount ?? 50 },
  };
  x.save();
  x.translate(cv.width / 2, cv.height / 2);
  drawTextContent(x, c, null);
  x.restore();
}

function applyLook(c, id, amount = 100) {
  c.look = id === 'none' ? undefined : { id, amount };
  vCommit(id === 'none' ? 'Quitar filtro' : `Filtro: ${LOOKS[id].name}`);
  VideoUI.renderInspector(); VideoUI.renderTimeline(); VEngine.requestRender();
}

function addEffect(c, id) {
  c.effects ||= [];
  const d = EFFECTS[id];
  if (d.mirror) c.effects = c.effects.filter((e) => !EFFECTS[e.id]?.mirror);
  const ex = c.effects.find((e) => e.id === id);
  if (!ex) c.effects.push({ id, amount: d.def });
  vCommit(`Efecto: ${d.name}`);
  VideoUI.renderInspector(); VideoUI.renderTimeline(); VEngine.requestRender();
}

function removeEffect(c, id) {
  c.effects = (c.effects || []).filter((e) => e.id !== id);
  if (!c.effects.length) c.effects = undefined;
  vCommit('Quitar efecto');
  VideoUI.renderInspector(); VideoUI.renderTimeline(); VEngine.requestRender();
}

// Capa de ajuste: aplica sus filtros/efectos a todo lo que hay debajo durante su tiempo
function addAdjustClip(fx = null) {
  const P = Video.project;
  let tr = P.tracks.find((t) => t.type === 'video' && /^Ajuste/.test(t.name));
  if (!tr) {
    tr = { id: vid('t'), type: 'video', name: 'Ajuste', hidden: false, muted: false };
    const subIdx = P.tracks.findIndex((t) => t.name === 'Subtítulos');
    P.tracks.splice(subIdx >= 0 ? subIdx + 1 : 0, 0, tr);
  }
  const start = Video.time;
  const end = projectEnd();
  const c = { id: vid('c'), trackId: tr.id, mediaId: null, kind: 'adjust', start, duration: end > start + 1 ? end - start : 5, in: 0, ...CLIP_DEFAULTS };
  if (fx?.look) c.look = { id: fx.look, amount: 100 };
  if (fx?.effect) c.effects = [{ id: fx.effect, amount: EFFECTS[fx.effect].def }];
  P.clips.push(c);
  Video.selected = c.id;
  vCommit('Capa de ajuste');
  VideoUI.refreshAll();
  VEngine.requestRender();
  return c;
}

// Aplica algo arrastrado/elegido en el panel ("look:id" o "fx:id") a un clip o crea una capa de ajuste.
function applyFxPayload(payload, clip = findClip(Video.selected)) {
  const [kind, id] = payload.split(':');
  if (kind === 'tfx') {
    if (clip?.kind !== 'text') { addTextClip(); clip = findClip(Video.selected); toast('Se añadió un texto nuevo con el efecto. Selecciona un texto antes para aplicárselo.', 4500); }
    setTextFx(clip, id);
    return;
  }
  if (!fxTarget(clip)) {
    addAdjustClip(kind === 'look' ? { look: id } : { effect: id });
    toast('Se creó una capa de ajuste: afecta a todo lo que hay debajo. Selecciona un clip antes para aplicarlo solo a ese clip.', 5000);
    return;
  }
  Video.selected = clip.id;
  if (kind === 'look') applyLook(clip, id); else addEffect(clip, id);
}

function applyAdjustLayer(ctx, c, t) {
  if (!hasShaderFx(c) && filterString(c) === 'none') return;
  const S = c.anim ? animState(c, t) : null;
  const alpha = c.opacity * fadeFactor(c, t) * (S ? S.alpha : 1);
  if (alpha <= 0.001) return;
  const P = Video.project;
  const out = hasShaderFx(c) ? FX.process(ctx.canvas, P.width, P.height, fxParams(c), t) : ctx.canvas;
  if (!out) return;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.filter = filterString(c);
  if (out === ctx.canvas) {
    const tmp = cloneCanvas(ctx.canvas);
    ctx.drawImage(tmp, 0, 0);
  } else {
    ctx.drawImage(out, 0, 0, P.width, P.height);
  }
  ctx.restore();
}
