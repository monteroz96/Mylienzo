'use strict';
// Editor de video: modelo del proyecto, medios, historial, motor de reproducción y audio.

const VIDEO_EXT = ['mp4', 'webm', 'mov', 'mkv', 'm4v', 'ogv'];
const AUDIO_EXT = ['mp3', 'wav', 'ogg', 'oga', 'm4a', 'aac', 'flac', 'opus'];
const IMG_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'avif'];

function mediaKindFromName(name, mime = '') {
  const ext = String(name).split('.').pop().toLowerCase();
  if (VIDEO_EXT.includes(ext) || mime.startsWith('video/')) return 'video';
  if (AUDIO_EXT.includes(ext) || mime.startsWith('audio/')) return 'audio';
  if (IMG_EXT.includes(ext) || mime.startsWith('image/')) return 'image';
  return null;
}

function mediaUrlFromPath(p) { return 'lienzo-media://local/' + encodeURIComponent(p); }

let vSeq = 1;
const vid = (prefix) => prefix + Date.now().toString(36) + '_' + vSeq++;

const CLIP_DEFAULTS = {
  volume: 1, opacity: 1, fadeIn: 0, fadeOut: 0, scale: 1, x: 0, y: 0, rotation: 0, fit: 'contain',
  brightness: 100, contrast: 100, saturation: 100, blur: 0, grayscale: 0,
};
const TEXT_DEFAULTS = {
  content: 'Tu texto aquí', font: 'Arial', size: 80, color: '#ffffff', bold: true, italic: false,
  bg: '#000000', bgOpacity: 0, align: 'center', shadow: false, stroke: '#000000', strokeWidth: 0,
  fx: 'none', fxColor: '#ff2bd6', fxAmount: 50,
};

// Estilos de efecto propios del texto (se dibujan con el texto)
const TEXT_FX = {
  none: { name: 'Ninguno' },
  neon: { name: 'Neón', color: '#ff2bd6', amount: 60 },
  lift: { name: 'Elevar', amount: 50 },
  hollow: { name: 'Hueco', amount: 40 },
  splice: { name: 'Empalme', color: '#00bcd4', amount: 50 },
  echo: { name: 'Eco', color: '#ff9800', amount: 50 },
  extrude: { name: '3D', color: '#8e24aa', amount: 50 },
  glitch: { name: 'Glitch RGB', amount: 50 },
  gradient: { name: 'Degradado', color: '#ff9800', amount: 100 },
};

// ---------- Animaciones (texto y demás clips visuales) ----------
const ANIM_NONE = { in: 'none', inDur: 0.6, out: 'none', outDur: 0.6, loop: 'none', loopSpeed: 1 };
const ANIM_IN = [
  ['none', 'Ninguna'], ['fade', 'Aparecer'], ['slide-up', 'Subir'], ['slide-down', 'Bajar'],
  ['slide-left', 'Desde la derecha'], ['slide-right', 'Desde la izquierda'], ['zoom', 'Crecer'], ['pop', 'Rebote'],
  ['drop', 'Caída con rebote'], ['spin', 'Girar'], ['blur', 'Desenfoque'], ['wipe', 'Revelar'],
  ['typewriter', 'Máquina de escribir'], ['letters', 'Letra a letra'], ['words', 'Palabra a palabra'],
];
const ANIM_OUT = [
  ['none', 'Ninguna'], ['fade', 'Desvanecer'], ['slide-up', 'Subir'], ['slide-down', 'Bajar'],
  ['slide-left', 'Hacia la izquierda'], ['slide-right', 'Hacia la derecha'], ['zoom', 'Encoger'], ['pop', 'Rebote'],
  ['drop', 'Caer'], ['spin', 'Girar'], ['blur', 'Desenfoque'], ['wipe', 'Ocultar'],
  ['typewriter', 'Borrar letra a letra'], ['letters', 'Letra a letra'], ['words', 'Palabra a palabra'],
];
const ANIM_LOOP = [
  ['none', 'Ninguna'], ['pulse', 'Latido'], ['float', 'Flotar'], ['shake', 'Temblor'], ['swing', 'Balanceo'],
  ['blink', 'Parpadeo'], ['wave', 'Ola (letras)'], ['rainbow', 'Arcoíris (letras)'],
];
const PER_CHAR = new Set(['typewriter', 'letters', 'words', 'wave', 'rainbow']);
const TEXT_ANIM_PRESETS = [
  ['Título épico', { in: 'pop', inDur: 0.7, out: 'zoom', outDur: 0.5, loop: 'none' }],
  ['Subtítulo', { in: 'slide-up', inDur: 0.5, out: 'fade', outDur: 0.4, loop: 'none' }],
  ['Máquina de escribir', { in: 'typewriter', inDur: 1.5, out: 'fade', outDur: 0.4, loop: 'none' }],
  ['Letra a letra', { in: 'letters', inDur: 1, out: 'letters', outDur: 0.8, loop: 'none' }],
  ['Ola', { in: 'letters', inDur: 0.8, out: 'fade', outDur: 0.5, loop: 'wave' }],
  ['Neón', { in: 'blur', inDur: 0.8, out: 'fade', outDur: 0.5, loop: 'blink' }],
  ['Arcoíris', { in: 'words', inDur: 0.8, out: 'fade', outDur: 0.5, loop: 'rainbow' }],
  ['Caída', { in: 'drop', inDur: 0.9, out: 'drop', outDur: 0.6, loop: 'none' }],
];

const easeOut = (p) => 1 - (1 - p) ** 3;
const backOut = (p) => { const s = 1.70158; return 1 + (s + 1) * (p - 1) ** 3 + s * (p - 1) ** 2; };
function bounceOut(p) {
  const n = 7.5625, d = 2.75;
  if (p < 1 / d) return n * p * p;
  if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75;
  if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375;
  return n * (p -= 2.625 / d) * p + 0.984375;
}

const hasAnim = (c) => !!c.anim && (c.anim.in !== 'none' || c.anim.out !== 'none' || c.anim.loop !== 'none');

// Estado de animación del clip completo en el tiempo t.
function animState(c, t) {
  const S = { alpha: 1, dx: 0, dy: 0, scale: 1, rot: 0, blur: 0, reveal: 1, chars: null, local: 0 };
  const a = c.anim;
  if (!a) return S;
  const P = Video.project, W = P.width, H = P.height;
  const local = clamp(t - c.start, 0, c.duration);
  S.local = local;
  let inDur = a.in !== 'none' ? a.inDur : 0, outDur = a.out !== 'none' ? a.outDur : 0;
  if (inDur + outDur > c.duration) { const k = c.duration / (inDur + outDur); inDur *= k; outDur *= k; }
  const apply = (type, p, phase) => {
    if (!type || type === 'none') return;
    p = clamp(p, 0, 1);
    if (p >= 1) return;
    const e = easeOut(p), sg = phase === 'in' ? 1 : -1;
    switch (type) {
      case 'fade': S.alpha *= p; break;
      case 'slide-up': S.dy += (1 - e) * H * 0.12 * sg; S.alpha *= Math.min(1, p * 1.5); break;
      case 'slide-down': S.dy -= (1 - e) * H * 0.12 * sg; S.alpha *= Math.min(1, p * 1.5); break;
      case 'slide-left': S.dx += (1 - e) * W * 0.15 * sg; S.alpha *= Math.min(1, p * 1.5); break;
      case 'slide-right': S.dx -= (1 - e) * W * 0.15 * sg; S.alpha *= Math.min(1, p * 1.5); break;
      case 'zoom': S.scale *= Math.max(0.001, e); S.alpha *= Math.min(1, p * 2); break;
      case 'pop': S.scale *= Math.max(0.001, backOut(p)); S.alpha *= Math.min(1, p * 3); break;
      case 'drop':
        if (phase === 'in') { S.dy -= (1 - bounceOut(p)) * H * 0.35; S.alpha *= Math.min(1, p * 4); }
        else { S.dy += (1 - p) * (1 - p) * H * 0.5; S.alpha *= p; }
        break;
      case 'spin': S.rot += (1 - e) * 200 * (phase === 'in' ? -1 : 1); S.scale *= Math.max(0.001, e); S.alpha *= e; break;
      case 'blur': S.blur += (1 - e) * 24; S.alpha *= p; break;
      case 'wipe': S.reveal = Math.min(S.reveal, e); break;
      default: if (PER_CHAR.has(type)) (S.chars ||= []).push({ type, p, phase });
    }
  };
  if (inDur > 0) apply(a.in, local / inDur, 'in');
  if (outDur > 0) apply(a.out, (c.duration - local) / outDur, 'out');
  const lt = local * (a.loopSpeed || 1);
  const sz = c.kind === 'text' ? c.text.size : Math.min(W, H) * 0.05;
  switch (a.loop) {
    case 'pulse': S.scale *= 1 + 0.07 * Math.sin(lt * Math.PI * 2.4); break;
    case 'float': S.dy += Math.sin(lt * Math.PI) * sz * 0.18; break;
    case 'shake': S.dx += Math.sin(lt * 53) * sz * 0.04; S.dy += Math.cos(lt * 41) * sz * 0.04; S.rot += Math.sin(lt * 37) * 1.2; break;
    case 'swing': S.rot += Math.sin(lt * Math.PI * 1.4) * 7; break;
    case 'blink': S.alpha *= 0.6 + 0.4 * Math.cos(lt * Math.PI * 3); break;
    default: break;
  }
  return S;
}

// Estado de una letra (índice i de n; palabra wi de wn).
function charState(c, S, i, n, wi, wn) {
  const cs = { visible: true, alpha: 1, dy: 0, scale: 1, color: null };
  const size = c.text.size;
  for (const ch of S.chars || []) {
    if (ch.type === 'typewriter') {
      if (i >= Math.floor(ch.p * (n + 0.999))) cs.visible = false;
    } else {
      const words = ch.type === 'words';
      const idx = words ? wi : i, total = words ? wn : n, k = words ? 1.5 : Math.min(5, Math.max(1, n / 3));
      const pi = clamp((ch.p * (total + k) - idx) / k, 0, 1);
      const ei = easeOut(pi);
      cs.alpha *= pi;
      cs.dy += (1 - ei) * size * 0.7 * (ch.phase === 'in' ? 1 : -1);
      cs.scale *= 0.7 + 0.3 * ei;
    }
  }
  const lt = S.local * (c.anim.loopSpeed || 1);
  if (c.anim.loop === 'wave') cs.dy += Math.sin(lt * 6 - i * 0.55) * size * 0.16;
  if (c.anim.loop === 'rainbow') cs.color = `hsl(${(i * 28 + lt * 140) % 360},90%,62%)`;
  return cs;
}

// Texto con filtros/efectos de GPU: se dibuja en un lienzo aparte, se procesa y se coloca en el fotograma.
let textFxCanvas = null;
function drawTextWithFx(ctx, c, S, t) {
  textFxCanvas ||= document.createElement('canvas');
  const off = textFxCanvas, octx = off.getContext('2d');
  const T = c.text;
  const m = textMetrics(octx, c);
  const pad = T.size * 0.3, margin = T.size * 0.9;
  const W = (m.w + (pad + margin) * 2) * c.scale, H = (m.h + (pad + margin) * 2) * c.scale;
  const res = Math.min(1, 4096 / Math.max(W, H));
  const ow = Math.max(1, Math.ceil(W * res)), oh = Math.max(1, Math.ceil(H * res));
  if (off.width !== ow || off.height !== oh) { off.width = ow; off.height = oh; }
  octx.setTransform(1, 0, 0, 1, 0, 0);
  octx.clearRect(0, 0, ow, oh);
  octx.setTransform(res, 0, 0, res, ow / 2, oh / 2);
  octx.globalAlpha = 1;
  octx.filter = 'none';
  drawTextContent(octx, c, S);
  const out = FX.process(off, off.width, off.height, fxParams(c), t) || off;
  ctx.drawImage(out, -W / 2, -H / 2, W, H);
}

function drawTextContent(ctx, c, S) {
  const T = c.text;
  const m = textMetrics(ctx, c);
  ctx.scale(c.scale, c.scale);
  const pad = T.size * 0.3;
  if (T.bgOpacity > 0) {
    ctx.save();
    ctx.fillStyle = rgba(T.bg, T.bgOpacity / 100);
    ctx.beginPath();
    ctx.roundRect(-m.w / 2 - pad, -m.h / 2 - pad, m.w + pad * 2, m.h + pad * 2, pad * 0.6);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = T.color;
  ctx.textBaseline = 'top';
  if (T.shadow) {
    ctx.shadowColor = 'rgba(0,0,0,.65)';
    ctx.shadowBlur = T.size * 0.15;
    ctx.shadowOffsetY = T.size * 0.05;
  }
  if (T.strokeWidth > 0) {
    ctx.strokeStyle = T.stroke;
    ctx.lineWidth = T.strokeWidth * 2;
    ctx.lineJoin = 'round';
  }
  const base = (s, x, y) => {
    if (T.strokeWidth > 0) { ctx.strokeText(s, x, y); if (T.shadow) { ctx.save(); ctx.shadowColor = 'transparent'; ctx.fillText(s, x, y); ctx.restore(); return; } }
    ctx.fillText(s, x, y);
  };
  const fk = (T.fxAmount ?? 50) / 100, fc = T.fxColor || T.color, sz = T.size;
  if (T.fx === 'gradient') {
    const g = ctx.createLinearGradient(0, -m.h / 2, 0, m.h / 2);
    g.addColorStop(0, T.color);
    g.addColorStop(clamp(1 - fk * 0.6, 0.2, 1), fc);
    g.addColorStop(1, fc);
    ctx.fillStyle = g;
  }
  const paint = (s, x, y) => {
    const col = ctx.fillStyle;
    switch (T.fx) {
      case 'neon':
        ctx.save();
        ctx.shadowColor = fc; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
        for (const b of [sz * 0.55 * fk, sz * 0.22 * fk]) { ctx.shadowBlur = b; ctx.fillText(s, x, y); }
        ctx.restore();
        base(s, x, y);
        break;
      case 'lift':
        ctx.save();
        ctx.shadowColor = `rgba(0,0,0,${0.35 + 0.4 * fk})`; ctx.shadowBlur = sz * 0.35 * fk; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = sz * 0.12 * fk;
        ctx.fillText(s, x, y);
        ctx.restore();
        base(s, x, y);
        break;
      case 'hollow':
        ctx.save();
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, sz * 0.06 * fk); ctx.lineJoin = 'round';
        ctx.strokeText(s, x, y);
        ctx.restore();
        break;
      case 'splice': {
        const d = sz * 0.06 * fk;
        ctx.save();
        ctx.fillStyle = fc; ctx.shadowColor = 'transparent';
        ctx.fillText(s, x + d, y + d);
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, sz * 0.035); ctx.lineJoin = 'round';
        ctx.strokeText(s, x, y);
        ctx.restore();
        break;
      }
      case 'echo':
        for (let i = 3; i >= 1; i--) {
          const d = sz * 0.07 * fk * i;
          ctx.save();
          ctx.globalAlpha *= 0.2 * (4 - i); ctx.fillStyle = fc; ctx.shadowColor = 'transparent';
          ctx.fillText(s, x + d, y + d);
          ctx.restore();
        }
        base(s, x, y);
        break;
      case 'extrude': {
        const n = Math.max(1, Math.round(sz * 0.12 * fk));
        ctx.save();
        ctx.fillStyle = fc; ctx.shadowColor = 'transparent';
        for (let i = n; i >= 1; i--) ctx.fillText(s, x + i, y + i);
        ctx.restore();
        base(s, x, y);
        break;
      }
      case 'glitch': {
        const d = sz * 0.05 * fk;
        ctx.save();
        ctx.globalAlpha *= 0.85; ctx.shadowColor = 'transparent';
        ctx.fillStyle = '#ff0040'; ctx.fillText(s, x - d, y);
        ctx.fillStyle = '#00e5ff'; ctx.fillText(s, x + d, y);
        ctx.restore();
        base(s, x, y);
        break;
      }
      default: base(s, x, y);
    }
  };
  const lineX = (i) => (T.align === 'center' ? -m.widths[i] / 2 : T.align === 'right' ? m.w / 2 - m.widths[i] : -m.w / 2);
  const perChar = S && (S.chars || PER_CHAR.has(c.anim?.loop));
  if (!perChar) {
    m.lines.forEach((s, i) => paint(s, lineX(i), -m.h / 2 + i * m.lh + T.size * 0.08));
    return;
  }
  // Letra por letra
  const all = m.lines.join('');
  const n = all.length;
  const wordOf = [];
  let wi = 0, inWord = false;
  for (const line of m.lines) {
    for (const ch of line) {
      if (/\s/.test(ch)) { if (inWord) { wi++; inWord = false; } } else inWord = true;
      wordOf.push(wi);
    }
    if (inWord) { wi++; inWord = false; }
  }
  const wn = Math.max(1, wi);
  let gi = 0;
  m.lines.forEach((line, li) => {
    const x0 = lineX(li), y = -m.h / 2 + li * m.lh + T.size * 0.08;
    for (let j = 0; j < line.length; j++, gi++) {
      const ch = line[j];
      if (/\s/.test(ch)) continue;
      const cs = charState(c, S, gi, n, wordOf[gi], wn);
      if (!cs.visible || cs.alpha <= 0.002) continue;
      const xj = x0 + ctx.measureText(line.slice(0, j)).width, cw = ctx.measureText(ch).width;
      ctx.save();
      ctx.globalAlpha *= cs.alpha;
      ctx.translate(xj + cw / 2, y + T.size * 0.5 + cs.dy);
      if (cs.scale !== 1) ctx.scale(cs.scale, cs.scale);
      if (cs.color) ctx.fillStyle = cs.color;
      paint(ch, -cw / 2, -T.size * 0.5);
      ctx.restore();
    }
  });
}

const Video = {
  project: null,
  time: 0,
  playing: false,
  selected: null,
  dirty: false,
  inited: false,
  file: { path: null, name: 'Video sin título.lienzov' },
  hist: [],
  hIndex: -1,
  canvas: null,
  ctx: null,
  mediaRt: new Map(), // mediaId -> {img}
  clipRt: new Map(),  // clipId  -> {el, gain, mediaId}
};

function vInit() {
  if (Video.inited) return;
  Video.inited = true;
  Video.canvas = $('#v-canvas');
  Video.ctx = Video.canvas.getContext('2d');
  VideoUI.init();
  newVideoProject(1920, 1080, 30);
}

function newVideoProject(w = 1920, h = 1080, fps = 30) {
  VEngine.pause();
  for (const id of [...Video.clipRt.keys()]) disposeClipRt(id);
  Video.mediaRt.clear();
  Video.project = {
    width: w, height: h, fps, bg: '#000000',
    tracks: [
      { id: vid('t'), type: 'video', name: 'Video 2', hidden: false, muted: false },
      { id: vid('t'), type: 'video', name: 'Video 1', hidden: false, muted: false },
      { id: vid('t'), type: 'audio', name: 'Audio 1', hidden: false, muted: false },
    ],
    clips: [],
    media: [],
  };
  Video.time = 0;
  Video.selected = null;
  Video.file = { path: null, name: 'Video sin título.lienzov' };
  vHistReset();
  setVideoDirty(false);
  applyVideoCanvasSize();
  VideoUI.refreshAll();
}

function applyVideoCanvasSize() {
  Video.canvas.width = Video.project.width;
  Video.canvas.height = Video.project.height;
  VideoUI.fitStage();
  VEngine.requestRender();
}

function setVideoDirty(v) {
  Video.dirty = v;
  updateTitle();
  window.api?.setDirty(App.dirty || Video.dirty || (typeof Anim !== 'undefined' && Anim.dirty));
}

const findClip = (id) => Video.project?.clips.find((c) => c.id === id) || null;
const findMedia = (id) => Video.project?.media.find((m) => m.id === id) || null;
const findTrack = (id) => Video.project?.tracks.find((t) => t.id === id) || null;
const minClipDur = () => 1 / (Video.project?.fps || 30);

function projectEnd() {
  let end = 0;
  for (const c of Video.project?.clips || []) end = Math.max(end, c.start + c.duration);
  return end;
}

function trackEnd(trackId) {
  let end = 0;
  for (const c of Video.project.clips) if (c.trackId === trackId) end = Math.max(end, c.start + c.duration);
  return end;
}

function fadeFactor(c, t) {
  const local = clamp(t - c.start, 0, c.duration);
  let f = 1;
  if (c.fadeIn > 0) f = Math.min(f, local / c.fadeIn);
  if (c.fadeOut > 0) f = Math.min(f, (c.duration - local) / c.fadeOut);
  return clamp(f, 0, 1);
}

function fmtTime(t, fps = Video.project?.fps || 30) {
  t = Math.max(0, t);
  const m = Math.floor(t / 60), s = Math.floor(t % 60), f = Math.floor((t % 1) * fps + 1e-6);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(f).padStart(2, '0')}`;
}

// ---------- Velocidad: cámara lenta, rápida, al revés, congelado y curvas ----------
// Cada clip relaciona el tiempo de la línea de tiempo con el del archivo original:
//   tiempo_original = in + desplazamiento(local), con local = t - start.

const SPEED_RAMPS = [
  ['none', 'Constante'],
  ['slowIn', 'Entrar en cámara lenta'],
  ['slowOut', 'Salir de cámara lenta'],
  ['bullet', 'Efecto bala (lento en el centro)'],
  ['montage', 'Montaje (rápido, lento, rápido)'],
  ['hero', 'Héroe (lento, rápido, lento)'],
  ['flashIn', 'Arranque rápido'],
];
const sstep = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
// Multiplicador de velocidad a lo largo del clip (u de 0 a 1)
function rampCurve(type, u) {
  switch (type) {
    case 'slowIn': return 1 - 0.7 * sstep(0.2, 0.6, u);
    case 'slowOut': return 0.3 + 0.7 * sstep(0.4, 0.8, u);
    case 'bullet': return 1 - 0.8 * Math.exp(-(((u - 0.5) / 0.16) ** 2));
    case 'montage': return 2 - 1.5 * Math.exp(-(((u - 0.5) / 0.2) ** 2));
    case 'hero': return 0.4 + 1.6 * Math.exp(-(((u - 0.5) / 0.18) ** 2));
    case 'flashIn': return 1 + 1.5 * (1 - sstep(0, 0.35, u));
    default: return 1;
  }
}
// Integral de la curva: tabla precalculada por tipo
const rampTables = new Map();
function rampF(type, u) {
  if (!type || type === 'none') return u;
  let tb = rampTables.get(type);
  if (!tb) {
    const N = 400;
    tb = new Float64Array(N + 1);
    for (let i = 1; i <= N; i++) tb[i] = tb[i - 1] + (rampCurve(type, (i - 0.5) / N)) / N;
    rampTables.set(type, tb);
  }
  if (u <= 0) return u * rampCurve(type, 0);
  if (u >= 1) return tb[400] + (u - 1) * rampCurve(type, 1);
  const x = u * 400, i = Math.floor(x);
  return tb[i] + (tb[Math.min(400, i + 1)] - tb[i]) * (x - i);
}

const hasSpeedFx = (c) => !!(c && (c.freeze || c.reverse || (c.speed && c.speed !== 1) || (c.ramp && c.ramp !== 'none')));
// Segundos del archivo original que recorre el clip completo
function clipSpan(c) {
  if (c.freeze) return 0;
  return (c.speed || 1) * c.duration * rampF(c.ramp, 1);
}
// Velocidad media (segundos de original por segundo de línea de tiempo)
const avgFactor = (c) => (c.freeze ? 0 : (c.speed || 1) * rampF(c.ramp, 1));
// Tiempo en el archivo original que corresponde al instante t
function clipSrcTime(c, t) {
  if (c.freeze) return c.in;
  const local = t - c.start;
  const sp = c.speed || 1;
  const off = !c.ramp || c.ramp === 'none' ? local * sp : sp * c.duration * rampF(c.ramp, local / c.duration);
  return c.reverse ? c.in + clipSpan(c) - off : c.in + off;
}
// Velocidad instantánea (para el reproductor)
function instSpeed(c, t) {
  if (c.freeze) return 0;
  const sp = c.speed || 1;
  return !c.ramp || c.ramp === 'none' ? sp : sp * rampCurve(c.ramp, clamp((t - c.start) / c.duration, 0, 1));
}

// Desplaza los clips de la misma pista que empiezan en "from" o después (para no pisarlos ni separarlos)
function rippleTrack(trackId, from, delta, exceptId) {
  if (Math.abs(delta) < 1e-6) return;
  for (const k of Video.project.clips) {
    if (k.trackId === trackId && k.id !== exceptId && k.start >= from - adjTol()) k.start = Math.max(0, k.start + delta);
  }
}

function applySpeedChange(c, mutate, label) {
  const span = clipSpan(c), oldEnd = c.start + c.duration;
  mutate();
  if (!c.freeze) c.duration = Math.max(minClipDur(), span / avgFactor(c));
  rippleTrack(c.trackId, oldEnd, c.start + c.duration - oldEnd, c.id);
  vCommit(label);
  VideoUI.refreshAll();
  VEngine.syncMedia(true);
  VEngine.requestRender();
}

function setClipSpeed(c, sp) {
  sp = clamp(+sp || 1, 0.1, 8);
  applySpeedChange(c, () => { c.speed = sp; }, sp < 1 ? `Cámara lenta ${sp}×` : sp > 1 ? `Velocidad ${sp}×` : 'Velocidad normal');
}
function setClipRamp(c, ramp) {
  applySpeedChange(c, () => { c.ramp = ramp; }, ramp === 'none' ? 'Velocidad constante' : `Curva: ${(SPEED_RAMPS.find((r) => r[0] === ramp) || [])[1]}`);
}
function toggleReverse(c) {
  c.reverse = !c.reverse;
  vCommit(c.reverse ? 'Al revés' : 'Hacia delante');
  VideoUI.refreshAll();
  VEngine.syncMedia(true);
  VEngine.requestRender();
}

// Selecciona el clip de video/audio para las acciones de velocidad
function speedTarget() {
  const c = selectedOrUnderPlayhead();
  if (!c || (c.kind !== 'video' && c.kind !== 'audio')) { toast('Selecciona un clip de video o de audio'); return null; }
  return c;
}

// Congela el fotograma del cursor durante "hold" segundos (divide el clip y desplaza lo que sigue)
function freezeFrameAtPlayhead(hold = 2) {
  const c = selectedOrUnderPlayhead();
  if (!c || c.kind !== 'video') { toast('Coloca el cursor sobre un clip de video para congelar ese fotograma'); return; }
  const t = Video.time;
  if (t < c.start || t > c.start + c.duration) { toast('El cursor debe estar dentro del clip'); return; }
  const src = clipSrcTime(c, t);
  if (t > c.start + minClipDur() && t < c.start + c.duration - minClipDur()) splitClip(c, t);
  rippleTrack(c.trackId, t, hold, null); // lo que empieza en el cursor se desplaza para dejar sitio
  const f = {
    ...structuredClone(c), id: vid('c'), start: t, duration: hold, in: src, freeze: true,
    speed: 1, ramp: 'none', reverse: false, fadeIn: 0, fadeOut: 0, anim: undefined,
  };
  delete f.trans;
  Video.project.clips.push(f);
  Video.selected = f.id;
  syncRuntime();
  vCommit('Congelar fotograma');
  VideoUI.refreshAll();
  VEngine.syncMedia(true);
  VEngine.requestRender();
}

// ---------- Historial (solo pistas y clips; los medios importados no se deshacen) ----------

function vSnapshot() {
  const P = Video.project;
  return JSON.stringify({ width: P.width, height: P.height, fps: P.fps, bg: P.bg, tracks: P.tracks, clips: P.clips });
}

function vHistReset() {
  Video.hist = [{ label: 'Inicio', snap: vSnapshot() }];
  Video.hIndex = 0;
}

function vCommit(label) {
  Video.hist.splice(Video.hIndex + 1);
  Video.hist.push({ label, snap: vSnapshot() });
  if (Video.hist.length > 150) Video.hist.shift();
  Video.hIndex = Video.hist.length - 1;
  setVideoDirty(true);
}

function vRestore(snap) {
  const s = JSON.parse(snap);
  const P = Video.project;
  const sizeChanged = s.width !== P.width || s.height !== P.height;
  Object.assign(P, s);
  if (!findClip(Video.selected)) Video.selected = null;
  syncRuntime();
  if (sizeChanged) applyVideoCanvasSize();
  VideoUI.refreshAll();
  VEngine.syncMedia(true);
  VEngine.requestRender();
  setVideoDirty(true);
}

function vUndo() { if (Video.hIndex > 0) { Video.hIndex--; vRestore(Video.hist[Video.hIndex].snap); } }
function vRedo() { if (Video.hIndex < Video.hist.length - 1) { Video.hIndex++; vRestore(Video.hist[Video.hIndex].snap); } }

// ---------- Audio ----------

const AudioEng = {
  ctx: null, mix: null, out: null, dest: null,
  ensure() {
    if (this.ctx) return;
    this.ctx = new AudioContext();
    this.mix = this.ctx.createGain();
    // Limitador final: evita la saturación cuando suenan varias pistas a la vez
    this.limiter = this.ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -3;
    this.limiter.knee.value = 0;
    this.limiter.ratio.value = 20;
    this.limiter.attack.value = 0.002;
    this.limiter.release.value = 0.12;
    this.mix.connect(this.limiter);
    this.out = this.ctx.createGain();
    this.limiter.connect(this.out);
    this.out.connect(this.ctx.destination);
    this.dest = this.ctx.createMediaStreamDestination();
    this.limiter.connect(this.dest);
  },
  attach(el) {
    this.ensure();
    const src = this.ctx.createMediaElementSource(el);
    const g = this.ctx.createGain();
    src.connect(g);
    g.connect(this.mix);
    return g;
  },
  resume() {
    this.ensure();
    if (this.ctx.state === 'suspended') this.ctx.resume();
  },
};

// ---------- Recursos en ejecución ----------

function loadMediaImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!url.startsWith('data:') && !url.startsWith('blob:')) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo cargar la imagen'));
    img.src = url;
  });
}

function ensureMediaRt(m) {
  let r = Video.mediaRt.get(m.id);
  if (r) return r;
  r = {};
  if (m.kind === 'image' && m.url) {
    loadMediaImage(m.url).then((img) => { r.img = img; VEngine.requestRender(); }).catch(() => { m.missing = true; VideoUI.renderTimeline(); });
  }
  Video.mediaRt.set(m.id, r);
  return r;
}

function ensureClipRt(c) {
  const m = findMedia(c.mediaId);
  if (!m || !m.url) return null;
  let r = Video.clipRt.get(c.id);
  if (r && r.mediaId === c.mediaId) return r;
  if (r) disposeClipRt(c.id);
  const el = document.createElement(m.kind === 'audio' ? 'audio' : 'video');
  if (!m.url.startsWith('blob:') && !m.url.startsWith('data:')) el.crossOrigin = 'anonymous';
  el.preload = 'auto';
  el.playsInline = true;
  el.src = m.url;
  el.addEventListener('seeked', () => { if (!Video.playing) VEngine.requestRender(); });
  el.addEventListener('loadeddata', () => { VEngine.syncMedia(true); VEngine.requestRender(); });
  el.addEventListener('error', () => { if (!m.missing) { m.missing = true; toast(`No se pudo leer: ${m.name}`); VideoUI.renderTimeline(); } });
  let gain = null;
  try { gain = AudioEng.attach(el); } catch (e) { console.warn(e); }
  r = { el, gain, mediaId: c.mediaId };
  Video.clipRt.set(c.id, r);
  return r;
}

function disposeClipRt(id) {
  const r = Video.clipRt.get(id);
  if (!r) return;
  try { r.el.pause(); } catch (e) { /* nada */ }
  try { r.gain?.disconnect(); } catch (e) { /* nada */ }
  r.el.removeAttribute('src');
  r.el.load();
  Video.clipRt.delete(id);
}

function syncRuntime() {
  const P = Video.project;
  for (const m of P.media) if (m.kind === 'image') ensureMediaRt(m);
  const ids = new Set();
  for (const c of P.clips) {
    if (c.kind === 'video' || c.kind === 'audio') { ensureClipRt(c); ids.add(c.id); }
  }
  for (const id of [...Video.clipRt.keys()]) if (!ids.has(id)) disposeClipRt(id);
}

// ---------- Medios ----------

function waitEvent(el, ev, timeout = 20000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => { cleanup(); reject(new Error('Tiempo de espera agotado')); }, timeout);
    const ok = () => { cleanup(); resolve(); };
    const bad = () => { cleanup(); reject(new Error('Formato no compatible')); };
    const cleanup = () => { clearTimeout(t); el.removeEventListener(ev, ok); el.removeEventListener('error', bad); };
    el.addEventListener(ev, ok);
    el.addEventListener('error', bad);
  });
}

function makeThumb(src, w, h) {
  const s = Math.min(160 / w, 90 / h);
  const c = createCanvas(Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)));
  const x = c.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.drawImage(src, 0, 0, c.width, c.height);
  try { return c.toDataURL('image/jpeg', 0.75); } catch (e) { return null; }
}

async function fixInfiniteDuration(el) {
  if (isFinite(el.duration)) return;
  el.currentTime = 1e7;
  await waitEvent(el, 'timeupdate', 5000).catch(() => {});
  el.currentTime = 0;
}

async function probeMedia(info) {
  const m = {
    id: vid('m'), name: info.name, kind: info.kind, url: info.url, path: info.path || null, data: info.data || null,
    duration: 0, width: 0, height: 0, thumb: null,
  };
  const cors = !info.url.startsWith('blob:') && !info.url.startsWith('data:');
  if (m.kind === 'image') {
    const img = await loadMediaImage(info.url);
    m.width = img.naturalWidth; m.height = img.naturalHeight; m.duration = 5;
    m.thumb = makeThumb(img, m.width, m.height);
  } else if (m.kind === 'video') {
    const v = document.createElement('video');
    if (cors) v.crossOrigin = 'anonymous';
    v.muted = true;
    v.preload = 'auto';
    v.src = info.url;
    await waitEvent(v, 'loadedmetadata');
    await fixInfiniteDuration(v);
    m.duration = v.duration; m.width = v.videoWidth; m.height = v.videoHeight;
    v.currentTime = Math.min(1, m.duration * 0.1);
    await waitEvent(v, 'seeked', 8000).catch(() => {});
    if (m.width) m.thumb = makeThumb(v, m.width, m.height);
    v.removeAttribute('src'); v.load();
    if (!m.width) m.kind = 'audio'; // archivo de video sin imagen
  } else {
    const a = document.createElement('audio');
    if (cors) a.crossOrigin = 'anonymous';
    a.preload = 'metadata';
    a.src = info.url;
    await waitEvent(a, 'loadedmetadata');
    await fixInfiniteDuration(a);
    m.duration = a.duration;
    a.removeAttribute('src'); a.load();
  }
  if (!isFinite(m.duration) || m.duration <= 0) m.duration = 5;
  return m;
}

async function addMediaFiles(list) {
  const added = [];
  UI.setMsg('Importando medios…');
  for (const info of list) {
    if (!info.kind) { toast(`Formato no compatible: ${info.name}`); continue; }
    try {
      const m = await probeMedia(info);
      Video.project.media.push(m);
      if (m.kind === 'image') ensureMediaRt(m);
      if (m.kind === 'audio') computeWaveform(m);
      added.push(m);
    } catch (e) {
      toast(`No se pudo abrir ${info.name}: ${e.message}`, 4000);
    }
  }
  UI.setMsg('');
  if (added.length) { setVideoDirty(true); VideoUI.renderLibrary(); }
  return added;
}

function removeMedia(id) {
  const P = Video.project;
  const used = P.clips.filter((c) => c.mediaId === id);
  if (used.length && !window.confirm(`Este medio se usa en ${used.length} clip(s) de la línea de tiempo. ¿Quitarlo también de ahí?`)) return;
  P.clips = P.clips.filter((c) => c.mediaId !== id);
  P.media = P.media.filter((m) => m.id !== id);
  Video.mediaRt.delete(id);
  syncRuntime();
  if (used.length) vCommit('Quitar medio'); else setVideoDirty(true);
  VideoUI.refreshAll();
  VEngine.requestRender();
}

// ---------- Pistas y clips ----------

function addTrack(type, commit = true) {
  const P = Video.project;
  const n = P.tracks.filter((t) => t.type === type).length + 1;
  const tr = { id: vid('t'), type, name: (type === 'video' ? 'Video ' : 'Audio ') + n, hidden: false, muted: false };
  if (type === 'video') P.tracks.unshift(tr); else P.tracks.push(tr);
  if (commit) { vCommit(type === 'video' ? 'Añadir pista de video' : 'Añadir pista de audio'); VideoUI.renderTimeline(); }
  return tr;
}

function deleteTrack(id) {
  const P = Video.project;
  const clips = P.clips.filter((c) => c.trackId === id);
  if (clips.length && !window.confirm(`La pista tiene ${clips.length} clip(s). ¿Eliminarla junto con sus clips?`)) return;
  P.clips = P.clips.filter((c) => c.trackId !== id);
  P.tracks = P.tracks.filter((t) => t.id !== id);
  syncRuntime();
  vCommit('Eliminar pista');
  VideoUI.refreshAll();
  VEngine.requestRender();
}

function toggleTrack(id, prop) {
  const tr = findTrack(id);
  tr[prop] = !tr[prop];
  vCommit(prop === 'muted' ? (tr.muted ? 'Silenciar pista' : 'Activar sonido de pista') : (tr.hidden ? 'Ocultar pista' : 'Mostrar pista'));
  VideoUI.renderTimeline();
  VEngine.syncMedia(true);
  VEngine.requestRender();
}

function addClipFromMedia(mediaId, trackId = null, start = null) {
  const m = findMedia(mediaId);
  if (!m) return null;
  const P = Video.project;
  const needType = m.kind === 'audio' ? 'audio' : 'video';
  let tr = findTrack(trackId);
  if (!tr || tr.type !== needType) {
    const candidates = P.tracks.filter((t) => t.type === needType);
    tr = needType === 'video' ? candidates[candidates.length - 1] : candidates[0];
    if (!tr) tr = addTrack(needType, false);
  }
  if (start == null) start = trackEnd(tr.id);
  const c = {
    id: vid('c'), trackId: tr.id, mediaId, kind: m.kind, start: Math.max(0, start),
    duration: m.kind === 'image' ? 5 : m.duration, in: 0, ...CLIP_DEFAULTS,
  };
  P.clips.push(c);
  Video.selected = c.id;
  syncRuntime();
  vCommit('Añadir clip');
  VideoUI.refreshAll();
  VEngine.syncMedia(true);
  VEngine.requestRender();
  return c;
}

function addTextClip() {
  const P = Video.project;
  let tr = P.tracks.find((t) => t.type === 'video');
  if (!tr) tr = addTrack('video', false);
  const c = {
    id: vid('c'), trackId: tr.id, mediaId: null, kind: 'text', start: Video.time, duration: 5, in: 0,
    ...CLIP_DEFAULTS, y: Math.round(P.height * 0.32), text: { ...TEXT_DEFAULTS },
    anim: { ...ANIM_NONE, in: 'pop', inDur: 0.6, out: 'fade', outDur: 0.5 },
  };
  P.clips.push(c);
  Video.selected = c.id;
  vCommit('Añadir texto');
  VideoUI.refreshAll();
  VEngine.requestRender();
}

function selectedOrUnderPlayhead() {
  const c = findClip(Video.selected);
  if (c) return c;
  const t = Video.time;
  for (const tr of Video.project.tracks) {
    const hit = Video.project.clips.find((k) => k.trackId === tr.id && t > k.start && t < k.start + k.duration);
    if (hit) return hit;
  }
  return null;
}

// Divide un clip en t y devuelve la segunda parte (respeta velocidad, al revés y curvas).
function splitClip(c, t) {
  const left = t - c.start, total = c.duration;
  const c2 = { ...structuredClone(c), id: vid('c'), start: t, duration: total - left, in: c.in + left, fadeIn: 0 };
  delete c2.trans; // la transición de entrada se queda en la primera mitad
  if (c.anim) { c.anim.out = 'none'; c2.anim.in = 'none'; } // la animación de entrada en la 1.ª mitad y la de salida en la 2.ª
  if ((c.kind === 'video' || c.kind === 'audio')) {
    if (c.freeze) c2.in = c.in;
    else {
      const s = clipSrcTime(c, t), a = clipSrcTime(c, c.start), b = clipSrcTime(c, c.start + total);
      if (c.ramp && c.ramp !== 'none') {
        // con curva: cada mitad pasa a velocidad constante con su media
        c.speed = Math.abs(s - a) / left; c2.speed = Math.abs(b - s) / (total - left);
        c.ramp = c2.ramp = 'none';
      }
      if (c.reverse) { c.in = s; c2.in = b; } // al revés: la 1.ª parte recorre [s, final], la 2.ª [inicio, s]
      else c2.in = s;
    }
  }
  c.duration = left;
  c.fadeOut = 0;
  Video.project.clips.push(c2);
  return c2;
}

function splitAtPlayhead() {
  const c = selectedOrUnderPlayhead();
  const t = Video.time;
  if (!c || t <= c.start + minClipDur() || t >= c.start + c.duration - minClipDur()) {
    toast('Coloca el cursor de reproducción dentro de un clip para dividirlo');
    return;
  }
  const c2 = splitClip(c, t);
  Video.selected = c2.id;
  syncRuntime();
  vCommit('Dividir clip');
  VideoUI.refreshAll();
  VEngine.syncMedia(true);
  VEngine.requestRender();
}

function deleteSelectedClip() {
  const c = findClip(Video.selected);
  if (!c) return;
  Video.project.clips = Video.project.clips.filter((k) => k.id !== c.id);
  Video.selected = null;
  syncRuntime();
  vCommit('Eliminar clip');
  VideoUI.refreshAll();
  VEngine.requestRender();
}

function duplicateSelectedClip() {
  const c = findClip(Video.selected);
  if (!c) return;
  const c2 = { ...structuredClone(c), id: vid('c'), start: c.start + c.duration };
  delete c2.trans;
  Video.project.clips.push(c2);
  Video.selected = c2.id;
  syncRuntime();
  vCommit('Duplicar clip');
  VideoUI.refreshAll();
  VEngine.requestRender();
}

// ---------- Transiciones entre clips ----------
// Una transición se guarda en el clip de la derecha (b.trans = {type, duration}) y une ese clip
// con el que termina justo donde empieza, en la misma pista. Está centrada en el corte:
// el clip A se prolonga d/2 después del corte y el B empieza d/2 antes (si no hay material
// extra en el archivo, se congela el último / primer fotograma).

const TRANSITIONS = [
  ['crossfade', 'Fundido cruzado'], ['black', 'Fundido a negro'], ['white', 'Fundido a blanco'],
  ['wipe-left', 'Barrido a la izquierda'], ['wipe-right', 'Barrido a la derecha'],
  ['wipe-up', 'Barrido hacia arriba'], ['wipe-down', 'Barrido hacia abajo'],
  ['slide-left', 'Deslizar a la izquierda'], ['slide-right', 'Deslizar a la derecha'],
  ['slide-up', 'Deslizar hacia arriba'], ['slide-down', 'Deslizar hacia abajo'],
  ['zoom', 'Zoom'], ['circle', 'Círculo'], ['blur', 'Desenfoque'],
];
const TRANS_DEFAULT_DUR = 1;
const transName = (type) => (TRANSITIONS.find((t) => t[0] === type) || [type, type])[1];

const adjTol = () => 0.5 / (Video.project?.fps || 30);

function prevAdjacent(c) {
  return Video.project.clips.find((k) => k.trackId === c.trackId && k.id !== c.id && Math.abs(k.start + k.duration - c.start) < adjTol()) || null;
}
function nextAdjacent(c) {
  return Video.project.clips.find((k) => k.trackId === c.trackId && k.id !== c.id && Math.abs(c.start + c.duration - k.start) < adjTol()) || null;
}

function transInfo(b) {
  if (!b.trans || b.trans.type === 'none') return null;
  const a = prevAdjacent(b);
  if (!a || a.kind === 'adjust' || b.kind === 'adjust') return null;
  const d = Math.max(minClipDur(), Math.min(b.trans.duration, a.duration, b.duration));
  return { a, b, type: b.trans.type, d, cut: b.start, t0: b.start - d / 2, t1: b.start + d / 2 };
}

function trackTransitions(trackId) {
  const out = [];
  for (const c of Video.project.clips) if (c.trackId === trackId) { const x = transInfo(c); if (x) out.push(x); }
  return out;
}

// Intervalo en que cada clip suena/se ve (incluida la prolongación por transiciones) y su ganancia de audio en t.
function clipWindowsAt(t) {
  const map = new Map();
  for (const c of Video.project.clips) map.set(c.id, { from: c.start, to: c.start + c.duration, mul: 1 });
  for (const c of Video.project.clips) {
    const x = transInfo(c);
    if (!x) continue;
    const wa = map.get(x.a.id), wb = map.get(x.b.id);
    wa.to = Math.max(wa.to, x.t1);
    wb.from = Math.min(wb.from, x.t0);
    if (t >= x.t0 && t < x.t1) {
      const p = (t - x.t0) / x.d;
      wa.mul *= Math.cos((p * Math.PI) / 2);
      wb.mul *= Math.sin((p * Math.PI) / 2);
    }
  }
  return map;
}

function setTransition(bId, type, duration) {
  const b = findClip(bId);
  if (!b) return;
  if (type === 'none') {
    if (!b.trans) return;
    delete b.trans;
    vCommit('Quitar transición');
  } else {
    if (!prevAdjacent(b)) { toast('La transición necesita dos clips pegados en la misma pista'); return; }
    b.trans = { type, duration: duration ?? b.trans?.duration ?? TRANS_DEFAULT_DUR };
    vCommit(`Transición: ${transName(type)}`);
  }
  VideoUI.renderTimeline();
  VideoUI.renderInspector();
  VEngine.syncMedia(true);
  VEngine.requestRender();
}

// Corte (clip de la derecha) más cercano al tiempo t, dentro de maxDist segundos.
function nearestCut(t, maxDist = Infinity, trackId = null) {
  let best = null, bd = maxDist;
  for (const b of Video.project.clips) {
    if (trackId && b.trackId !== trackId) continue;
    if (!prevAdjacent(b)) continue;
    const d = Math.abs(b.start - t);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

function addTransitionAtPlayhead(type = 'crossfade') {
  const sel = findClip(Video.selected);
  let b = null;
  if (sel) {
    const prev = prevAdjacent(sel), next = nextAdjacent(sel);
    const dStart = Math.abs(Video.time - sel.start), dEnd = Math.abs(Video.time - (sel.start + sel.duration));
    if (prev && (!next || dStart <= dEnd)) b = sel;
    else if (next) b = next;
  }
  if (!b) b = nearestCut(Video.time, 2);
  if (!b) { toast('Coloca el cursor cerca del punto donde se juntan dos clips de la misma pista'); return; }
  setTransition(b.id, type);
  Video.selected = b.id;
  VideoUI.renderTimeline();
  VideoUI.renderInspector();
}

// Dibuja una transición con progreso p (0..1). drawA/drawB reciben efectos {alpha, dx, dy, scale, clip, blur}.
function composeTransition(ctx, type, p, W, H, drawA, drawB) {
  const e = p * p * (3 - 2 * p);
  const rect = (x, y, w, h) => (c) => { c.beginPath(); c.rect(x, y, w, h); c.clip(); };
  switch (type) {
    case 'black':
      if (e < 0.5) drawA({ alpha: 1 - e * 2 }); else drawB({ alpha: e * 2 - 1 });
      break;
    case 'white':
      if (e < 0.5) drawA({}); else drawB({});
      ctx.save();
      ctx.globalAlpha = 1 - Math.abs(e * 2 - 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      break;
    case 'wipe-left': drawA({}); drawB({ clip: rect(W * (1 - e), 0, W * e + 1, H) }); break;
    case 'wipe-right': drawA({}); drawB({ clip: rect(0, 0, W * e, H) }); break;
    case 'wipe-up': drawA({}); drawB({ clip: rect(0, H * (1 - e), W, H * e + 1) }); break;
    case 'wipe-down': drawA({}); drawB({ clip: rect(0, 0, W, H * e) }); break;
    case 'slide-left': drawA({ dx: -W * e }); drawB({ dx: W * (1 - e) }); break;
    case 'slide-right': drawA({ dx: W * e }); drawB({ dx: -W * (1 - e) }); break;
    case 'slide-up': drawA({ dy: -H * e }); drawB({ dy: H * (1 - e) }); break;
    case 'slide-down': drawA({ dy: H * e }); drawB({ dy: -H * (1 - e) }); break;
    case 'zoom': drawA({ scale: 1 + e * 0.6 }); drawB({ scale: 1.3 - 0.3 * e, alpha: e }); break;
    case 'circle':
      drawA({});
      drawB({ clip: (c) => { c.beginPath(); c.arc(W / 2, H / 2, Math.max(0.1, (e * Math.hypot(W, H)) / 2), 0, Math.PI * 2); c.clip(); } });
      break;
    case 'blur': drawA({ blur: e * 30 }); drawB({ blur: (1 - e) * 30, alpha: e }); break;
    default: drawA({}); drawB({ alpha: e });
  }
}

// Vista previa de una transición con dos tarjetas "A" y "B" (panel de transiciones).
function drawTransitionPreview(ctx, type, p, W, H) {
  const card = (color, label) => (fx) => {
    ctx.save();
    if (fx.clip) fx.clip(ctx);
    ctx.globalAlpha = fx.alpha ?? 1;
    if (fx.blur > 0.05) ctx.filter = `blur(${(fx.blur * W) / 640}px)`;
    ctx.translate(W / 2 + (fx.dx || 0), H / 2 + (fx.dy || 0));
    const s = fx.scale || 1;
    ctx.scale(s, s);
    const g = ctx.createLinearGradient(-W / 2, -H / 2, W / 2, H / 2);
    g.addColorStop(0, color[0]);
    g.addColorStop(1, color[1]);
    ctx.fillStyle = g;
    ctx.fillRect(-W / 2, -H / 2, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.font = `bold ${Math.round(H * 0.5)}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 2);
    ctx.restore();
  };
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.filter = 'none';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  composeTransition(ctx, type, p, W, H, card(['#2f6fd0', '#1b3f7a'], 'A'), card(['#f08a24', '#b0451a'], 'B'));
}

function drawTransition(ctx, x, t) {
  const P = Video.project;
  const p = clamp((t - x.t0) / x.d, 0, 1);
  composeTransition(ctx, x.type, p, P.width, P.height, (fx) => drawClip(ctx, x.a, t, fx), (fx) => drawClip(ctx, x.b, t, fx));
}

// ---------- Dibujo de un fotograma ----------

function clipSource(c) {
  if (c.kind === 'video') {
    const r = Video.clipRt.get(c.id);
    if (!r || r.el.readyState < 2 || !r.el.videoWidth) return null;
    return { src: r.el, w: r.el.videoWidth, h: r.el.videoHeight };
  }
  if (c.kind === 'image') {
    const r = Video.mediaRt.get(c.mediaId);
    if (!r || !r.img) return null;
    return { src: r.img, w: r.img.naturalWidth, h: r.img.naturalHeight };
  }
  return null;
}

function textMetrics(ctx, c) {
  const T = c.text;
  ctx.font = `${T.italic ? 'italic ' : ''}${T.bold ? 'bold ' : ''}${T.size}px "${T.font}"`;
  const lines = String(T.content).split('\n');
  const lh = T.size * 1.2;
  const widths = lines.map((s) => ctx.measureText(s).width);
  const w = Math.max(1, ...widths), h = lines.length * lh;
  return { lines, lh, widths, w, h };
}

// Rectángulo (centro y tamaño) del clip dentro del fotograma, en píxeles del proyecto.
function clipBox(ctx, c, t = Video.time) {
  const P = Video.project;
  if (c.kind === 'adjust') return { cx: P.width / 2, cy: P.height / 2, w: P.width, h: P.height };
  const tk = c.track ? trackOffset(c, t) : null; // seguimiento de movimiento (video-track.js)
  const cx = P.width / 2 + c.x + (tk ? tk.dx : 0), cy = P.height / 2 + c.y + (tk ? tk.dy : 0);
  if (c.kind === 'sticker') { const d = stickerDims(c); return { cx, cy, w: d.w * c.scale, h: d.h * c.scale }; }
  if (c.kind === 'text') {
    const m = textMetrics(ctx, c);
    const pad = c.text.size * 0.3;
    return { cx, cy, w: (m.w + pad * 2) * c.scale, h: (m.h + pad * 2) * c.scale };
  }
  // Marco: en plantillas, una foto/video puede ocupar un recuadro (y no toda la imagen)
  const FW = c.frame?.w || P.width, FH = c.frame?.h || P.height;
  if (c.kind === 'hole') return { cx, cy, w: FW * c.scale, h: FH * c.scale };
  if (c.kind === 'color') return { cx, cy, w: P.width * c.scale, h: P.height * c.scale };
  const s = clipSource(c);
  if (!s) return null;
  let sx, sy;
  if (c.fit === 'stretch') { sx = FW / s.w; sy = FH / s.h; }
  else { const f = c.fit === 'cover' ? Math.max(FW / s.w, FH / s.h) : Math.min(FW / s.w, FH / s.h); sx = sy = f; }
  return { cx, cy, w: s.w * sx * c.scale, h: s.h * sy * c.scale };
}

// Fondo de color (sólido, degradado o animado)
function drawColorBg(ctx, c, t, box) {
  const b = c.bg || { mode: 'solid', c1: '#000000' };
  const w = box.w, h = box.h;
  const lt = clamp(t - c.start, 0, c.duration);
  if (b.mode === 'solid') ctx.fillStyle = b.c1;
  else if (b.mode === 'radial') {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(w, h) * 0.7);
    g.addColorStop(0, b.c1); g.addColorStop(1, b.c2);
    ctx.fillStyle = g;
  } else {
    const a = (((b.angle ?? 135) + (b.mode === 'animated' ? lt * 25 : 0)) * Math.PI) / 180;
    const dx = (Math.cos(a) * w) / 2, dy = (Math.sin(a) * h) / 2;
    const g = ctx.createLinearGradient(-dx, -dy, dx, dy);
    const mid = b.mode === 'animated' ? 0.5 + Math.sin(lt * 0.8) * 0.2 : 0.5;
    g.addColorStop(0, b.c1);
    g.addColorStop(mid, rgbMix(b.c1, b.c2));
    g.addColorStop(1, b.c2);
    ctx.fillStyle = g;
  }
  ctx.fillRect(-w / 2 - 1, -h / 2 - 1, w + 2, h + 2);
}

function rgbMix(a, b) {
  const x = hexToRgb(a), y = hexToRgb(b);
  return rgbToHex((x.r + y.r) / 2, (x.g + y.g) / 2, (x.b + y.b) / 2);
}

// Hueco de plantilla: muestra dónde va la foto o el video del usuario
function drawHole(ctx, c, box) {
  const w = box.w, h = box.h, r = (c.frame?.r || 0) * c.scale;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(r, w / 2, h / 2));
  const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  g.addColorStop(0, 'rgba(120,130,150,.55)');
  g.addColorStop(1, 'rgba(60,65,80,.55)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.setLineDash([Math.max(8, w / 60), Math.max(6, w / 80)]);
  ctx.lineWidth = Math.max(3, Math.min(w, h) / 120);
  ctx.strokeStyle = 'rgba(255,255,255,.75)';
  ctx.stroke();
  ctx.setLineDash([]);
  const s = Math.min(w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${s * 0.22}px ${typeof EMOJI_FONT !== 'undefined' ? EMOJI_FONT : 'sans-serif'}`;
  ctx.fillStyle = '#fff';
  ctx.fillText('🖼️', 0, -s * 0.1);
  const label = c.hole?.label || 'Tu foto o video';
  ctx.font = `bold ${Math.max(12, Math.min(s * 0.075, (w * 0.85) / (label.length * 0.55)))}px Arial`;
  ctx.fillText(label, 0, s * 0.12);
  ctx.font = `${Math.max(10, s * 0.045)}px Arial`;
  ctx.fillStyle = 'rgba(255,255,255,.8)';
  ctx.fillText('Arrastra aquí una foto o un video', 0, s * 0.21);
  ctx.restore();
}

function filterString(c) {
  const parts = [];
  if (c.brightness !== 100) parts.push(`brightness(${c.brightness}%)`);
  if (c.contrast !== 100) parts.push(`contrast(${c.contrast}%)`);
  if (c.saturation !== 100) parts.push(`saturate(${c.saturation}%)`);
  if (c.grayscale) parts.push(`grayscale(${c.grayscale}%)`);
  if (c.blur) parts.push(`blur(${c.blur}px)`);
  return parts.length ? parts.join(' ') : 'none';
}

function drawClip(ctx, c, t, fx = {}) {
  if (c.effects) {
    const mo = fxMotion(c, t);
    if (mo.dx || mo.dy || mo.scale !== 1 || mo.rot) {
      fx = { ...fx, dx: (fx.dx || 0) + mo.dx, dy: (fx.dy || 0) + mo.dy, scale: (fx.scale || 1) * mo.scale, rotFx: mo.rot };
    }
  }
  const S = c.anim ? animState(c, t) : null;
  const alpha = c.opacity * fadeFactor(c, t) * (fx.alpha ?? 1) * (S ? S.alpha : 1);
  if (alpha <= 0.001) return;
  const box = clipBox(ctx, c, t);
  if (!box) return;
  ctx.save();
  if (fx.clip) fx.clip(ctx);
  ctx.globalAlpha = Math.min(1, alpha);
  let filter = filterString(c);
  const blur = (fx.blur || 0) + (S ? S.blur : 0);
  if (blur > 0.05) filter = (filter === 'none' ? '' : filter + ' ') + `blur(${blur}px)`;
  ctx.filter = filter;
  ctx.translate(box.cx + (fx.dx || 0) + (S ? S.dx : 0), box.cy + (fx.dy || 0) + (S ? S.dy : 0));
  const sc = (fx.scale || 1) * (S ? S.scale : 1);
  if (sc !== 1) ctx.scale(sc, sc);
  const rot = c.rotation + (S ? S.rot : 0) + (fx.rotFx || 0);
  if (rot) ctx.rotate((rot * Math.PI) / 180);
  if (S && S.reveal < 1) {
    ctx.beginPath();
    ctx.rect(-box.w / 2 - 4, -box.h / 2 - 4, (box.w + 8) * S.reveal, box.h + 8);
    ctx.clip();
  }
  if (c.kind === 'color') {
    drawColorBg(ctx, c, t, box);
  } else if (c.kind === 'hole') {
    drawHole(ctx, c, box);
  } else if (c.kind === 'text') {
    if (hasShaderFx(c)) drawTextWithFx(ctx, c, S, t);
    else drawTextContent(ctx, c, S);
  } else if (c.kind === 'sticker') {
    if (hasShaderFx(c)) drawStickerWithFx(ctx, c, t);
    else drawStickerContent(ctx, c, t);
  } else {
    const s = clipSource(c);
    let img = s.src;
    if (hasShaderFx(c)) {
      // Procesa a la resolución con la que se va a dibujar (no más que la original)
      const k = Math.min(1, Math.max(box.w / s.w, box.h / s.h) * (sc || 1));
      const out = FX.process(s.src, s.w * k, s.h * k, fxParams(c), t, c.kind === 'image');
      if (out) img = out;
    }
    if (c.frame) {
      // Recorta la foto/video al recuadro de la plantilla (con esquinas redondeadas si las tiene)
      const fw = c.frame.w * c.scale, fh = c.frame.h * c.scale;
      ctx.beginPath();
      ctx.roundRect(-fw / 2, -fh / 2, fw, fh, Math.min((c.frame.r || 0) * c.scale, fw / 2, fh / 2));
      ctx.clip();
    }
    ctx.drawImage(img, -box.w / 2, -box.h / 2, box.w, box.h);
  }
  ctx.restore();
}

function activeVisualClips(t) {
  const P = Video.project;
  const out = [];
  const vtracks = P.tracks.filter((tr) => tr.type === 'video' && !tr.hidden).reverse(); // de abajo hacia arriba
  for (const tr of vtracks) {
    const clips = P.clips.filter((c) => c.trackId === tr.id && c.kind !== 'audio' && t >= c.start && t < c.start + c.duration)
      .sort((a, b) => a.start - b.start);
    out.push(...clips);
  }
  return out;
}

function renderVideoFrame(ctx, t) {
  const P = Video.project;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.filter = 'none';
  ctx.fillStyle = P.bg;
  ctx.fillRect(0, 0, P.width, P.height);
  const vtracks = P.tracks.filter((tr) => tr.type === 'video' && !tr.hidden).reverse(); // de abajo hacia arriba
  for (const tr of vtracks) {
    const x = trackTransitions(tr.id).find((z) => t >= z.t0 && t < z.t1);
    const clips = P.clips.filter((c) => c.trackId === tr.id && c.kind !== 'audio' && t >= c.start && t < c.start + c.duration &&
      (!x || (c.id !== x.a.id && c.id !== x.b.id))).sort((a, b) => a.start - b.start);
    for (const c of clips) {
      if (c.kind === 'adjust') applyAdjustLayer(ctx, c, t);
      else drawClip(ctx, c, t);
    }
    if (x) drawTransition(ctx, x, t);
  }
}

// ---------- Motor de reproducción ----------

const VEngine = {
  _raf: 0, _rr: 0, _timer: 0, exporting: false, onEnd: null, t0: 0, n0: 0,

  requestRender() {
    if (this._rr || !Video.project) return;
    this._rr = requestAnimationFrame(() => { this._rr = 0; this.render(); });
  },

  render() {
    if (!Video.project || !Video.ctx) return;
    renderVideoFrame(Video.ctx, Video.time);
    VideoUI.updateTime();
    VideoUI.renderSelectionBox();
  },

  play(opts = {}) {
    if (Video.playing || !Video.project) return;
    const end = projectEnd();
    if (end <= 0) { toast('Añade clips a la línea de tiempo para reproducir'); return; }
    if (Video.time >= end - 1e-3) Video.time = 0;
    AudioEng.resume();
    this.exporting = !!opts.exporting;
    this.onEnd = opts.onEnd || null;
    Video.playing = true;
    this.t0 = Video.time;
    this.n0 = performance.now();
    this.syncMedia();
    VideoUI.updatePlayState();
    this.loop();
  },

  loop() {
    if (!Video.playing) return;
    Video.time = this.t0 + (performance.now() - this.n0) / 1000;
    if (this.stopAt != null && Video.time >= this.stopAt) { Video.time = this.stopAt; this.pause(); return; }
    const end = projectEnd();
    if (Video.time >= end) {
      Video.time = end;
      const cb = this.onEnd;
      this.pause();
      if (cb) cb();
      return;
    }
    this.syncMedia();
    this.render();
    VideoUI.followPlayhead();
    if (this.exporting) this._timer = setTimeout(() => this.loop(), 1000 / Video.project.fps / 2);
    else this._raf = requestAnimationFrame(() => this.loop());
  },

  pause() {
    const was = Video.playing;
    Video.playing = false;
    this.stopAt = null;
    cancelAnimationFrame(this._raf);
    clearTimeout(this._timer);
    this.exporting = false;
    this.onEnd = null;
    for (const r of Video.clipRt.values()) if (!r.el.paused) r.el.pause();
    if (was && Video.project) { this.syncMedia(true); this.render(); }
    VideoUI.updatePlayState();
  },

  toggle() { if (Video.playing) this.pause(); else this.play(); },

  // Reproduce solo el tramo de un clip (vista previa de su animación).
  previewClip(c) {
    this.pause();
    this.seek(c.start);
    this.play();
    this.stopAt = c.start + c.duration;
  },

  seek(t) {
    if (!Video.project) return;
    Video.time = Math.max(0, t);
    if (Video.playing) { this.t0 = Video.time; this.n0 = performance.now(); }
    this.syncMedia(true);
    this.render();
    VideoUI.updatePlayhead();
  },

  step(frames) {
    if (Video.playing) this.pause();
    const fps = Video.project.fps;
    this.seek(Math.round(Video.time * fps + frames) / fps);
    VideoUI.followPlayhead();
  },

  syncMedia(force = false) {
    const P = Video.project;
    if (!P) return;
    const t = Video.time;
    const wins = clipWindowsAt(t);
    for (const c of P.clips) {
      if (c.kind !== 'video' && c.kind !== 'audio') continue;
      const r = ensureClipRt(c);
      if (!r) continue;
      const el = r.el;
      const tr = findTrack(c.trackId);
      const w = wins.get(c.id);
      const active = t >= w.from && t < w.to;
      const mdur = findMedia(c.mediaId)?.duration || el.duration || 0;
      const last = Math.max(0, mdur - 0.04);
      const raw = clipSrcTime(c, t);
      const desired = clamp(raw, 0, last);
      // Fotograma fijo: fuera del archivo (prolongación de una transición), congelado o al revés
      // (el navegador no reproduce hacia atrás: se coloca cada fotograma)
      const freeze = raw < 0 || raw > last || c.freeze || c.reverse;
      const rate = clamp(instSpeed(c, t), 0.0625, 16);
      if (active) {
        if (Video.playing && !freeze) {
          if (Math.abs(el.playbackRate - rate) > 0.01) el.playbackRate = rate;
          el.preservesPitch = c.keepPitch !== false;
          if (Math.abs(el.currentTime - desired) > 0.3 * Math.max(1, rate) && !el.seeking) el.currentTime = desired;
          if (el.paused) el.play().catch(() => {});
        } else {
          if (!el.paused) el.pause();
          if (force || Math.abs(el.currentTime - desired) > 0.5 / P.fps) { if (!(Video.playing && el.seeking)) el.currentTime = desired; }
        }
        const audible = !(Video.playing && (c.reverse || c.freeze)) && !(c.freeze);
        if (r.gain) r.gain.gain.value = audible ? (tr && tr.muted ? 0 : 1) * c.volume * fadeFactor(c, t) * w.mul : 0;
      } else {
        if (!el.paused) el.pause();
        if (r.gain) r.gain.gain.value = 0;
        const until = w.from - t;
        const first = clamp(clipSrcTime(c, w.from), 0, last);
        if (until > 0 && until < 2 && Math.abs(el.currentTime - first) > 0.05 && !el.seeking) el.currentTime = first;
      }
    }
  },

  // Coloca todos los medios en el tiempo t y espera a que tengan el fotograma listo.
  async prepareAt(t) {
    this.seek(t);
    const waits = [];
    for (const c of Video.project.clips) {
      const r = Video.clipRt.get(c.id);
      if (!r) continue;
      if (r.el.seeking || r.el.readyState < 2) waits.push(waitEvent(r.el, r.el.seeking ? 'seeked' : 'loadeddata', 8000).catch(() => {}));
    }
    await Promise.all(waits);
    this.render();
  },
};

// Envía la imagen actual del editor de imágenes como clip al editor de video.
async function sendImageToVideo() {
  if (!App.doc) return;
  const data = compositeCanvas().toDataURL('image/png');
  const name = App.file.name.replace(/\.[^.]+$/, '') + '.png';
  UI.setMode('video');
  const [m] = await addMediaFiles([{ name, url: data, data, kind: 'image' }]);
  if (m) {
    addClipFromMedia(m.id, null, null);
    toast('Imagen añadida a la línea de tiempo del video');
  }
}

// ---------- Guardar / abrir proyecto ----------

function videoProjectData() {
  const P = Video.project;
  return {
    app: 'Lienzo', type: 'video', version: 1,
    project: {
      width: P.width, height: P.height, fps: P.fps, bg: P.bg, tracks: P.tracks, clips: P.clips,
      media: P.media.map((m) => ({
        id: m.id, name: m.name, kind: m.kind, path: m.path, data: m.data, duration: m.duration, width: m.width, height: m.height,
        thumb: m.thumb, synth: m.synth, wave: m.wave, wavePps: m.wavePps,
      })),
    },
  };
}

function loadVideoProject(data, path, name) {
  const p = data && data.project;
  if (!p || !Array.isArray(p.tracks) || !Array.isArray(p.clips) || !Array.isArray(p.media)) throw new Error('El archivo de proyecto de video no es válido');
  newVideoProject(p.width, p.height, p.fps);
  const P = Video.project;
  P.bg = p.bg || '#000000';
  P.tracks = p.tracks;
  P.clips = p.clips.map((c) => ({
    ...CLIP_DEFAULTS, ...c,
    text: c.text ? { ...TEXT_DEFAULTS, ...c.text } : undefined,
    anim: c.anim ? { ...ANIM_NONE, ...c.anim } : undefined,
  }));
  P.media = p.media.map((m) => (m.synth
    ? { ...m, url: null, missing: false }
    : { ...m, url: m.path && window.api ? mediaUrlFromPath(m.path) : m.data || null, missing: !(m.path && window.api) && !m.data }));
  const missing = P.media.filter((m) => m.missing);
  setTimeout(() => restoreSynthMedia().catch(reportError), 0);
  syncRuntime();
  vHistReset();
  Video.file = { path, name };
  setVideoDirty(false);
  applyVideoCanvasSize();
  VideoUI.refreshAll();
  VEngine.seek(0);
  toast(missing.length ? `Proyecto abierto. Faltan ${missing.length} medio(s).` : `Proyecto abierto: ${name}`, 3500);
}
