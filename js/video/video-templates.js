'use strict';
// Plantillas de video listas para usar, fondos de color y huecos para fotos/videos.

// ---------- Fondos de color ----------
const COLOR_MODES = [['solid', 'Color sólido'], ['linear', 'Degradado'], ['radial', 'Degradado radial'], ['animated', 'Degradado animado']];

function addColorClip() {
  const P = Video.project;
  let tr = P.tracks.find((t) => t.type === 'video' && t.name === 'Fondo');
  if (!tr) {
    tr = { id: vid('t'), type: 'video', name: 'Fondo', hidden: false, muted: false };
    let last = -1;
    P.tracks.forEach((t, i) => { if (t.type === 'video') last = i; });
    P.tracks.splice(last + 1, 0, tr);
  }
  const start = Video.time, end = projectEnd();
  const c = { id: vid('c'), trackId: tr.id, mediaId: null, kind: 'color', start, duration: end > start + 1 ? end - start : 5, in: 0, ...CLIP_DEFAULTS,
    bg: { mode: 'linear', c1: '#3a0ca3', c2: '#f72585', angle: 135 } };
  P.clips.push(c);
  Video.selected = c.id;
  vCommit('Fondo de color');
  VideoUI.refreshAll();
  VEngine.requestRender();
}

// ---------- Huecos (marcadores para la foto o el video del usuario) ----------
function replacePlaceholder(c, mediaId) {
  const m = findMedia(mediaId);
  if (!c || c.kind !== 'hole' || !m) return false;
  if (m.kind === 'audio') { toast('En este hueco va una foto o un video'); return false; }
  c.kind = m.kind;
  c.mediaId = m.id;
  c.in = 0;
  c.fit = 'cover';
  if (m.kind === 'video') c.duration = Math.min(c.duration, m.duration);
  delete c.hole;
  syncRuntime();
  vCommit('Rellenar hueco');
  Video.selected = c.id;
  VideoUI.refreshAll();
  VEngine.syncMedia(true);
  VEngine.requestRender();
  toast('Hueco rellenado. Puedes moverlo o cambiar su tamaño en Propiedades.');
  return true;
}

function holeAt(px, py) {
  const clips = activeVisualClips(Video.time).reverse();
  for (const c of clips) {
    if (c.kind !== 'hole') continue;
    const b = clipBox(Video.ctx, c);
    if (b && Math.abs(px - b.cx) <= b.w / 2 && Math.abs(py - b.cy) <= b.h / 2) return c;
  }
  return null;
}

async function fillHoleFromFile(c) {
  if (window.api) {
    const files = await window.api.openMedia();
    const vis = files.filter((f) => ['video', 'image'].includes(mediaKindFromName(f.name)));
    if (!vis.length) return;
    const added = await addMediaFiles(vis.slice(0, 1).map((f) => ({ name: f.name, path: f.path, url: mediaUrlFromPath(f.path), kind: mediaKindFromName(f.name) })));
    if (added[0]) replacePlaceholder(c, added[0].id);
  } else {
    const inp = el('input', { type: 'file', accept: 'video/*,image/*' });
    inp.onchange = async () => {
      const f = inp.files[0];
      if (!f) return;
      const added = await addMediaFiles([{ name: f.name, url: URL.createObjectURL(f), kind: mediaKindFromName(f.name, f.type) }]);
      if (added[0]) replacePlaceholder(c, added[0].id);
    };
    inp.click();
  }
}

// ---------- Piezas para construir plantillas ----------
const tpl = {
  clip(kind, start, dur, extra) {
    return { id: vid('c'), trackId: null, mediaId: null, kind, start, duration: dur, in: 0, ...CLIP_DEFAULTS, ...extra };
  },
  text(content, start, dur, o = {}) {
    return tpl.clip('text', start, dur, {
      x: o.x || 0, y: o.y || 0,
      text: {
        ...TEXT_DEFAULTS, content, size: o.size || 80, color: o.color || '#ffffff', font: o.font || 'Arial Black', bold: o.bold ?? false,
        align: o.align || 'center', fx: o.fx || 'none', fxColor: o.fxColor || '#ff2bd6', fxAmount: o.fxAmount ?? 50,
        bg: o.bg || '#000000', bgOpacity: o.bgOpacity || 0, stroke: o.stroke || '#000000', strokeWidth: o.strokeWidth || 0, shadow: !!o.shadow,
      },
      anim: { ...ANIM_NONE, ...(o.anim || { in: 'fade', inDur: 0.4, out: 'fade', outDur: 0.4 }) },
      effects: o.effects, look: o.look ? { id: o.look, amount: 100 } : undefined,
    });
  },
  sticker(payload, start, dur, o = {}) {
    const [type, ...rest] = payload.split(':');
    const id = rest.join(':');
    const def = type === 'shape' ? STICKERS[id] : null;
    return tpl.clip('sticker', start, dur, {
      x: o.x || 0, y: o.y || 0,
      sticker: {
        type, id: type === 'emoji' ? 'emoji' : id, char: type === 'emoji' ? id : o.char || (type === 'particles' ? PARTICLES[id].char || null : null),
        size: o.size || (type === 'particles' ? 100 : 260), motion: o.motion || 'auto', speed: o.speed || 1, density: o.density || 1,
        color: o.color || def?.color, color2: o.color2 || def?.color2, text: o.text ?? def?.text,
      },
      anim: type === 'particles' ? undefined : { ...ANIM_NONE, in: 'pop', inDur: 0.35, out: 'zoom', outDur: 0.3, ...(o.anim || {}) },
    });
  },
  color(start, dur, bg) { return tpl.clip('color', start, dur, { bg: { mode: 'linear', angle: 135, ...bg } }); },
  hole(label, start, dur, o = {}) {
    return tpl.clip('hole', start, dur, {
      hole: { label }, frame: o.frame || null, fit: 'cover', x: o.x || 0, y: o.y || 0,
      effects: o.effects, anim: o.anim ? { ...ANIM_NONE, ...o.anim } : undefined, trans: o.trans,
    });
  },
  adjust(start, dur, o = {}) {
    return tpl.clip('adjust', start, dur, { look: o.look ? { id: o.look, amount: o.amount ?? 100 } : undefined, effects: o.effects, opacity: o.opacity ?? 1 });
  },
};
const POP = { in: 'pop', inDur: 0.5, out: 'zoom', outDur: 0.35 };
const kb = (a = 60) => [{ id: 'kenburns', amount: a }];

// ---------- Plantillas ----------
const TEMPLATES = {
  intro: {
    name: 'Intro de YouTube', desc: 'Título con neón sobre fondo animado', w: 1920, h: 1080, dur: 6, preview: 2.2,
    build: () => ({
      tracks: [
        ['Textos', [
          tpl.text('TU CANAL', 0.3, 5.4, { size: 210, y: -40, anim: { in: 'pop', inDur: 0.6, out: 'zoom', outDur: 0.4 }, fx: 'neon', fxColor: '#00e5ff', fxAmount: 60 }),
          tpl.text('Nuevo video cada semana', 1.0, 4.7, { size: 64, y: 130, font: 'Arial', bold: true, anim: { in: 'slide-up', inDur: 0.5, out: 'fade', outDur: 0.4 } }),
        ]],
        ['Stickers', [
          tpl.sticker('shape:sparkles', 0.6, 5, { x: -560, y: -250, size: 280 }),
          tpl.sticker('shape:sparkles', 1.0, 4.6, { x: 580, y: 230, size: 220 }),
        ]],
        ['Fondo', [tpl.color(0, 6, { mode: 'animated', c1: '#3a0ca3', c2: '#f72585' })]],
      ],
      music: { style: 'electronica', bpm: 124, key: 9, seed: 11 },
      sfx: [['whoosh', 0.1]],
    }),
  },
  outro: {
    name: 'Final: suscríbete', desc: 'Dos videos recomendados y botón de suscripción', w: 1920, h: 1080, dur: 8, preview: 2.5,
    build: () => ({
      tracks: [
        ['Textos', [tpl.text('¡Gracias por ver!', 0.2, 7.8, { size: 110, y: -390, anim: { in: 'slide-down', inDur: 0.5, out: 'fade', outDur: 0.4 }, fx: 'lift' })]],
        ['Stickers', [tpl.sticker('shape:subscribe', 1, 6.5, { y: 400, size: 230 })]],
        ['Videos', [
          tpl.hole('Video recomendado 1', 0.3, 7.7, { frame: { w: 760, h: 428, r: 18 }, x: -430, y: 20, anim: POP }),
          tpl.hole('Video recomendado 2', 0.5, 7.5, { frame: { w: 760, h: 428, r: 18 }, x: 430, y: 20, anim: POP }),
        ]],
        ['Fondo', [tpl.color(0, 8, { mode: 'linear', c1: '#0f2027', c2: '#2c5364' })]],
      ],
      music: { style: 'relajado', bpm: 80, key: 2, seed: 4 },
    }),
  },
  story: {
    name: 'Historia de Instagram', desc: '3 fotos verticales con textos y transiciones', w: 1080, h: 1920, dur: 10, preview: 1.6,
    build: () => {
      const d = 10 / 3;
      return {
        tracks: [
          ['Textos', [
            tpl.text('Mi día', 0.3, d - 0.4, { size: 150, y: -640, fx: 'lift', anim: POP }),
            tpl.text('Momentos', d + 0.3, d - 0.4, { size: 140, y: -640, fx: 'lift', anim: POP }),
            tpl.text('¡Hasta pronto!', 2 * d + 0.3, d - 0.4, { size: 120, y: 620, fx: 'lift', anim: POP }),
          ]],
          ['Stickers', [
            tpl.sticker('emoji:☀️', 0.6, d - 0.8, { x: 330, y: -800, size: 220 }),
            tpl.sticker('emoji:❤️', d + 0.6, d - 0.8, { x: -330, y: 560, size: 240 }),
            tpl.sticker('emoji:🎉', 2 * d + 0.6, d - 0.8, { x: 0, y: -620, size: 260 }),
          ]],
          ['Ajuste', [tpl.adjust(0, 10, { look: 'warm', amount: 60 })]],
          ['Fotos', [
            tpl.hole('Foto 1', 0, d, { effects: kb(60) }),
            tpl.hole('Foto 2', d, d, { effects: kb(60), trans: { type: 'slide-left', duration: 0.6 } }),
            tpl.hole('Foto 3', 2 * d, d, { effects: kb(60), trans: { type: 'zoom', duration: 0.6 } }),
          ]],
        ],
        music: { style: 'alegre', bpm: 118, key: 4, seed: 21 },
      };
    },
  },
  promo: {
    name: 'Oferta / Promoción', desc: 'Producto, descuento y confeti (cuadrado)', w: 1080, h: 1080, dur: 6, preview: 2.4,
    build: () => ({
      tracks: [
        ['Textos', [tpl.text('GRAN OFERTA', 0.1, 5.9, { size: 108, y: -410, anim: POP, effects: [{ id: 'glitch', amount: 35 }], strokeWidth: 3 })]],
        ['Stickers', [
          tpl.sticker('shape:boom', 1.2, 4.8, { x: 290, y: -230, size: 300, text: '-50%' }),
          tpl.sticker('shape:badge', 1.6, 4.4, { x: -330, y: 360, size: 230, text: 'SOLO HOY' }),
          tpl.sticker('particles:confetti', 2, 4),
        ]],
        ['Producto', [tpl.hole('Tu producto', 0.4, 5.6, { frame: { w: 600, h: 600, r: 30 }, y: 60, anim: POP })]],
        ['Fondo', [tpl.color(0, 6, { mode: 'linear', c1: '#ff512f', c2: '#f09819' })]],
      ],
      music: { style: 'electronica', bpm: 128, key: 0, seed: 3 },
      sfx: [['whoosh', 0], ['impact', 1.2]],
    }),
  },
  birthday: {
    name: 'Feliz cumpleaños', desc: 'Foto redonda, nombre en 3D y confeti', w: 1920, h: 1080, dur: 8, preview: 3,
    build: () => ({
      tracks: [
        ['Textos', [
          tpl.text('¡Feliz cumpleaños!', 0.4, 7.4, { size: 100, x: 320, y: -130, anim: { in: 'letters', inDur: 1.2, out: 'fade', outDur: 0.5, loop: 'rainbow' } }),
          tpl.text('NOMBRE', 1.4, 6.4, { size: 160, x: 330, y: 90, color: '#ffeb3b', fx: 'extrude', fxColor: '#c2185b', fxAmount: 60, anim: POP }),
        ]],
        ['Stickers', [
          tpl.sticker('particles:confetti', 0.8, 7.2),
          tpl.sticker('particles:float', 2, 6, { char: '🎈' }),
        ]],
        ['Foto', [tpl.hole('Foto del cumpleañero', 0.2, 7.8, { frame: { w: 620, h: 620, r: 310 }, x: -480, y: 20, anim: POP })]],
        ['Fondo', [tpl.color(0, 8, { mode: 'animated', c1: '#f857a6', c2: '#ff5858' })]],
      ],
      music: { style: 'infantil', bpm: 122, key: 7, seed: 8 },
    }),
  },
  tutorial: {
    name: 'Tutorial paso a paso', desc: 'Portada, grabación de pantalla y pasos', w: 1920, h: 1080, dur: 12, preview: 5.5,
    build: () => ({
      tracks: [
        ['Textos', [
          tpl.text('Cómo hacer…', 0.2, 2.6, { size: 130, y: -40, anim: { in: 'typewriter', inDur: 1.2, out: 'fade', outDur: 0.3 } }),
          tpl.text('Tutorial paso a paso', 1.2, 1.6, { size: 54, y: 100, font: 'Arial', bold: true }),
          tpl.text('Paso 1: abre la aplicación', 3.6, 4, { size: 52, x: -520, y: 420, font: 'Arial', bold: true, bg: '#000000', bgOpacity: 70, anim: { in: 'slide-right', inDur: 0.4, out: 'fade', outDur: 0.3 } }),
          tpl.text('Paso 2: haz clic en el botón', 7.8, 4, { size: 52, x: -500, y: 420, font: 'Arial', bold: true, bg: '#000000', bgOpacity: 70, anim: { in: 'slide-right', inDur: 0.4, out: 'fade', outDur: 0.3 } }),
        ]],
        ['Stickers', [
          tpl.sticker('shape:cursor', 5, 2.5, { x: 200, y: -60, size: 200 }),
          tpl.sticker('shape:arrow', 9, 2.5, { x: -150, y: -220, size: 260 }),
        ]],
        ['Video', [
          tpl.color(0, 3, { mode: 'linear', c1: '#141e30', c2: '#243b55' }),
          tpl.hole('Tu grabación de pantalla', 3, 9, { trans: { type: 'crossfade', duration: 0.6 } }),
        ]],
      ],
      music: { style: 'corporativo', bpm: 108, key: 5, seed: 6 },
    }),
  },
  quote: {
    name: 'Frase inspiradora', desc: 'Foto con zoom lento y texto escrito a máquina', w: 1080, h: 1350, dur: 8, preview: 4,
    build: () => ({
      tracks: [
        ['Textos', [
          tpl.text('“Haz de cada día\nuna obra de arte.”', 0.4, 7.4, { size: 84, y: -40, font: 'Georgia', bold: true, anim: { in: 'typewriter', inDur: 2.2, out: 'fade', outDur: 0.6 }, shadow: true }),
          tpl.text('— Tu nombre', 2.8, 5, { size: 48, y: 200, font: 'Georgia', anim: { in: 'fade', inDur: 0.8, out: 'fade', outDur: 0.6 } }),
        ]],
        ['Ajuste', [tpl.adjust(0, 8, { look: 'dramatic', amount: 70, effects: [{ id: 'vignette', amount: 60 }] })]],
        ['Foto', [tpl.hole('Foto de fondo', 0, 8, { effects: kb(70) })]],
      ],
      music: { style: 'ambiente', bpm: 72, key: 2, seed: 9 },
    }),
  },
  event: {
    name: 'Anuncio de evento', desc: 'Título brillante, fecha y lugar', w: 1920, h: 1080, dur: 8, preview: 3,
    build: () => ({
      tracks: [
        ['Textos', [
          tpl.text('GRAN EVENTO', 0.3, 7.5, { size: 170, y: -150, anim: POP, fx: 'neon', fxColor: '#ffd600', fxAmount: 55 }),
          tpl.text('SÁBADO 15 · 20:00 H', 1.0, 6.8, { size: 72, y: 40, anim: { in: 'slide-up', inDur: 0.5, out: 'fade', outDur: 0.4 } }),
          tpl.text('Lugar del evento', 1.6, 6.2, { size: 56, x: 70, y: 230, font: 'Arial', bold: true, anim: { in: 'slide-left', inDur: 0.5, out: 'fade', outDur: 0.4 } }),
        ]],
        ['Stickers', [tpl.sticker('shape:pin', 1.6, 6.2, { x: -260, y: 225, size: 140 })]],
        ['Ajuste', [tpl.adjust(0, 8, { effects: [{ id: 'leak', amount: 45 }] })]],
        ['Fondo', [tpl.color(0, 8, { mode: 'animated', c1: '#000428', c2: '#004e92' })]],
      ],
      music: { style: 'epico', bpm: 88, key: 2, seed: 14 },
      sfx: [['whoosh', 0.15]],
    }),
  },
  travel: {
    name: 'Álbum de viaje', desc: '5 fotos con zoom lento, fundidos y estilo vintage', w: 1920, h: 1080, dur: 15, preview: 1.5,
    build: () => ({
      tracks: [
        ['Textos', [
          tpl.text('Mi viaje', 0.3, 2.6, { size: 170, y: -40, fx: 'lift', fxAmount: 70, anim: { in: 'fade', inDur: 0.8, out: 'fade', outDur: 0.5 } }),
          tpl.text('Verano', 0.8, 2.1, { size: 64, y: 100, font: 'Georgia', bold: true }),
        ]],
        ['Ajuste', [tpl.adjust(0, 15, { look: 'vintage', amount: 60, effects: [{ id: 'grain', amount: 25 }] })]],
        ['Fotos', [0, 1, 2, 3, 4].map((i) => tpl.hole(`Foto ${i + 1}`, i * 3, 3, { effects: kb(i % 2 ? 40 : 70), trans: i ? { type: 'crossfade', duration: 0.8 } : undefined }))],
      ],
      music: { style: 'relajado', bpm: 80, key: 9, seed: 33 },
    }),
  },
  product: {
    name: 'Presentación de producto', desc: 'Producto, ventajas con ✔ y llamada a la acción', w: 1920, h: 1080, dur: 10, preview: 5,
    build: () => {
      const dark = '#1a237e';
      const feat = (t, i) => tpl.text(t, 1.5 + i * 0.8, 8.5 - i * 0.8, { size: 62, x: 520, y: -110 + i * 120, color: dark, font: 'Arial', bold: true, anim: { in: 'slide-left', inDur: 0.45, out: 'fade', outDur: 0.4 } });
      return {
        tracks: [
          ['Textos', [
            tpl.text('NOMBRE DEL PRODUCTO', 0.5, 9.5, { size: 78, x: 430, y: -300, color: dark, anim: { in: 'slide-left', inDur: 0.5, out: 'fade', outDur: 0.4 } }),
            feat('Rápido', 0), feat('Fácil de usar', 1), feat('Precio increíble', 2),
            tpl.text('¡Disponible ya!', 4.5, 5.5, { size: 80, x: 430, y: 320, bg: '#ff3d00', bgOpacity: 100, anim: { ...POP, loop: 'pulse' } }),
          ]],
          ['Stickers', [0, 1, 2].map((i) => tpl.sticker('shape:check', 1.5 + i * 0.8, 8.5 - i * 0.8, { x: 230, y: -110 + i * 120, size: 100 }))],
          ['Producto', [tpl.hole('Tu producto', 0.2, 9.8, { frame: { w: 760, h: 760, r: 24 }, x: -450, y: 20, anim: POP, effects: kb(30) })]],
          ['Fondo', [tpl.color(0, 10, { mode: 'linear', c1: '#e0eafc', c2: '#cfdef3' })]],
        ],
        music: { style: 'corporativo', bpm: 110, key: 0, seed: 2 },
      };
    },
  },
  countdown: {
    name: 'Cuenta atrás 3, 2, 1', desc: 'Números de neón y confeti al final', w: 1920, h: 1080, dur: 4.5, preview: 0.5,
    build: () => ({
      tracks: [
        ['Textos', [
          ...['3', '2', '1'].map((n, i) => tpl.text(n, i, 1, { size: 420, anim: { in: 'pop', inDur: 0.3, out: 'zoom', outDur: 0.25 }, fx: 'neon', fxColor: '#00e5ff', fxAmount: 70 })),
          tpl.text('¡YA!', 3, 1.5, { size: 300, anim: { in: 'pop', inDur: 0.3, out: 'fade', outDur: 0.3 }, fx: 'neon', fxColor: '#ffd600', fxAmount: 70 }),
        ]],
        ['Stickers', [tpl.sticker('particles:confetti', 3, 1.5, { density: 1.5 })]],
        ['Fondo', [tpl.color(0, 4.5, { mode: 'radial', c1: '#414345', c2: '#232526' })]],
      ],
      sfx: [['pop', 0], ['pop', 1], ['pop', 2], ['success', 3]],
    }),
  },
};

// Crea un proyecto (sin música) a partir de una plantilla
function buildTemplateProject(id) {
  const T = TEMPLATES[id];
  const spec = T.build();
  const tracks = [], clips = [];
  for (const [name, list] of spec.tracks) {
    const tr = { id: vid('t'), type: 'video', name, hidden: false, muted: false };
    tracks.push(tr);
    for (const c of list) { c.trackId = tr.id; clips.push(c); }
  }
  tracks.push({ id: vid('t'), type: 'audio', name: 'Música', hidden: false, muted: false });
  tracks.push({ id: vid('t'), type: 'audio', name: 'Efectos', hidden: false, muted: false });
  return { project: { width: T.w, height: T.h, fps: 30, bg: '#000000', tracks, clips, media: [] }, spec };
}

async function applyTemplate(id) {
  if (Video.dirty && !window.confirm('Hay cambios sin guardar en el proyecto de video.\n¿Quieres descartarlos y empezar con la plantilla?')) return;
  const T = TEMPLATES[id];
  const { project, spec } = buildTemplateProject(id);
  newVideoProject(T.w, T.h, 30);
  Object.assign(Video.project, { bg: project.bg, tracks: project.tracks, clips: project.clips });
  Video.file = { path: null, name: `${T.name}.lienzov` };
  applyVideoCanvasSize();
  VideoUI.refreshAll();
  VEngine.seek(T.preview || 1);
  const musicTrack = project.tracks.find((t) => t.name === 'Música');
  const sfxTrack = project.tracks.find((t) => t.name === 'Efectos');
  try {
    if (spec.music) await addSynthToTimeline({ type: 'music', ...spec.music, duration: T.dur }, 0, musicTrack.id);
    for (const [sid, t] of spec.sfx || []) {
      const c = await addSynthToTimeline({ type: 'sfx', id: sid }, t, sfxTrack.id);
      if (c && c.trackId !== sfxTrack.id) { c.trackId = sfxTrack.id; }
    }
  } catch (e) { console.error(e); }
  vHistReset();
  Video.selected = null;
  setVideoDirty(true);
  VideoUI.refreshAll();
  VEngine.seek(T.preview || 1);
  const holes = Video.project.clips.filter((c) => c.kind === 'hole').length;
  toast(holes ? `Plantilla lista. Arrastra tus fotos o videos sobre los ${holes} hueco(s) y cambia los textos.` : 'Plantilla lista. Haz clic en los textos para cambiarlos.', 6000);
}

// Dibuja un fotograma de un proyecto que no es el actual (para las vistas previas)
let tplRenderCanvas = null;
function renderProjectFrame(proj, t, target) {
  tplRenderCanvas ||= document.createElement('canvas');
  const rc = tplRenderCanvas;
  const k = Math.min(1, 960 / Math.max(proj.width, proj.height));
  if (rc.width !== proj.width || rc.height !== proj.height) { rc.width = proj.width; rc.height = proj.height; }
  const saved = Video.project;
  Video.project = proj;
  try { renderVideoFrame(rc.getContext('2d'), t); } finally { Video.project = saved; }
  const x = target.getContext('2d');
  x.fillStyle = '#111';
  x.fillRect(0, 0, target.width, target.height);
  const s = Math.min(target.width / proj.width, target.height / proj.height);
  const w = proj.width * s, h = proj.height * s;
  x.imageSmoothingQuality = 'high';
  x.drawImage(rc, (target.width - w) / 2, (target.height - h) / 2, w, h);
  return k;
}

function templatesDialog() {
  const back = el('div', { class: 'dialog-backdrop' });
  const grid = el('div', { class: 'v-tpl-grid' });
  const close = () => { for (const s of stops) s(); back.remove(); };
  const stops = [];
  for (const [id, T] of Object.entries(TEMPLATES)) {
    const { project } = buildTemplateProject(id);
    const cv = createCanvas(320, 180);
    renderProjectFrame(project, T.preview, cv);
    const fmt = T.w === T.h ? 'Cuadrado' : T.h > T.w ? 'Vertical' : 'Horizontal';
    const card = el('div', { class: 'v-tpl-card', title: 'Clic para usar esta plantilla' },
      cv,
      el('div', { class: 'v-tpl-name' }, T.name),
      el('div', { class: 'v-tpl-desc' }, T.desc),
      el('div', { class: 'v-tpl-meta' }, `${fmt} · ${T.w}×${T.h} · ${T.dur} s`));
    let raf = 0, t0 = 0, last = 0;
    const loop = (now) => {
      if (now - last > 66) { last = now; renderProjectFrame(project, ((now - t0) / 1000) % T.dur, cv); } // ~15 fps basta para la miniatura
      raf = requestAnimationFrame(loop);
    };
    card.addEventListener('mouseenter', () => { t0 = performance.now(); raf = requestAnimationFrame(loop); });
    card.addEventListener('mouseleave', () => { cancelAnimationFrame(raf); renderProjectFrame(project, T.preview, cv); });
    stops.push(() => cancelAnimationFrame(raf));
    card.addEventListener('click', () => { close(); runAction({ action: () => applyTemplate(id) }); });
    grid.append(card);
  }
  const cancel = el('button', { class: 'btn' }, 'Cerrar');
  cancel.onclick = close;
  back.append(el('div', { class: 'dialog v-tpl-dialog' },
    el('header', {}, '✦ Plantillas de video'),
    el('div', { class: 'body' }, el('div', { class: 'v-info' }, 'Pasa el ratón por encima para ver la plantilla en movimiento. Al elegir una, sustituye los huecos 🖼️ por tus fotos o videos y cambia los textos.'), grid),
    el('footer', {}, cancel)));
  back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });
  back.tabIndex = -1;
  back.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  document.body.append(back);
  back.focus();
}
