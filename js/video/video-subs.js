'use strict';
// Subtítulos automáticos: reconoce la voz de un clip (Whisper, en el propio equipo) y crea clips de texto sincronizados.

const STT_MODELS = {
  standard: { id: 'onnx-community/whisper-base_timestamped', name: 'Estándar', size: '140 MB' },
  precise: { id: 'onnx-community/whisper-small_timestamped', name: 'Alta precisión', size: '510 MB' },
};
const STT_LANGS = [
  ['spanish', 'Español'], ['english', 'Inglés'], ['portuguese', 'Portugués'], ['french', 'Francés'],
  ['italian', 'Italiano'], ['german', 'Alemán'], ['', 'Detectar automáticamente'],
];
const SUB_STYLES = {
  classic: { name: 'Clásico (fondo oscuro)', sizeK: 0.045, yK: 0.38, text: { font: 'Arial', bold: true, color: '#ffffff', bg: '#000000', bgOpacity: 60, shadow: false, strokeWidth: 0 } },
  outline: { name: 'Contorno negro', sizeK: 0.05, yK: 0.38, text: { font: 'Arial', bold: true, color: '#ffffff', bgOpacity: 0, stroke: '#000000', strokeWidth: 4, shadow: true } },
  yellow: { name: 'Amarillo', sizeK: 0.05, yK: 0.38, text: { font: 'Verdana', bold: true, color: '#ffd400', bgOpacity: 0, stroke: '#000000', strokeWidth: 4, shadow: true } },
  social: { name: 'Redes sociales (grande, al centro)', sizeK: 0.08, yK: 0.12, maxChars: 16, upper: true, anim: { in: 'pop', inDur: 0.25, out: 'none' },
    text: { font: 'Arial Black', bold: false, color: '#ffffff', bgOpacity: 0, stroke: '#000000', strokeWidth: 7, shadow: true } },
};
const SUB_OPTS = { model: 'standard', language: 'spanish', style: 'classic', maxChars: 0, replace: true };

const sttAvailable = () => !!window.api?.sttTranscribe;

// Audio del tramo usado del clip, en mono a 16 kHz (lo que espera Whisper).
async function clipAudio16k(c) {
  const m = findMedia(c.mediaId);
  if (!m || !m.url) throw new Error('No se encuentra el archivo de audio del clip');
  const ab = await (await fetch(m.url)).arrayBuffer();
  const buf = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(ab);
  const sr = buf.sampleRate;
  const s = Math.max(0, Math.floor(c.in * sr)), e = Math.min(buf.length, Math.floor((c.in + c.duration) * sr));
  const a = buf.getChannelData(0), b = buf.numberOfChannels > 1 ? buf.getChannelData(1) : null;
  const out = new Float32Array(Math.max(0, e - s));
  for (let i = 0; i < out.length; i++) out[i] = b ? (a[s + i] + b[s + i]) / 2 : a[s + i];
  return out;
}

function wrapTwoLines(text, max) {
  if (text.length <= max) return text;
  const mid = text.length / 2;
  let best = -1;
  for (let i = 0; i < text.length; i++) if (text[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  return best < 0 ? text : text.slice(0, best) + '\n' + text.slice(best + 1);
}

// Palabras con tiempo -> frases cortas de subtítulo.
function buildCues(chunks, maxChars) {
  // Si solo hay frases (sin tiempos por palabra), se reparten por número de letras.
  const words = [];
  for (const ch of chunks) {
    const [s, e0] = ch.timestamp;
    const e = e0 ?? s + 0.4;
    const parts = ch.text.trim().split(/\s+/).filter(Boolean);
    if (parts.length <= 1) { if (parts[0]) words.push({ text: parts[0], s, e }); continue; }
    const total = parts.reduce((n, p) => n + p.length + 1, 0);
    let t = s;
    for (const p of parts) { const d = ((e - s) * (p.length + 1)) / total; words.push({ text: p, s: t, e: t + d }); t += d; }
  }
  const cues = [];
  const textOf = (ws) => ws.map((x) => x.text).join(' ');
  const toCue = (ws) => ({ start: ws[0].s, end: ws[ws.length - 1].e, text: textOf(ws) });
  let cur = [];
  for (const w of words) {
    if (cur.length) {
      const text = textOf(cur), last = cur[cur.length - 1];
      const sentence = /[.!?…]$/.test(last.text), comma = /[,;:]$/.test(last.text);
      const tooLong = text.length + 1 + w.text.length > maxChars * 2 || w.e - cur[0].s > 6;
      if (w.s - last.e > 0.7 || (sentence && text.length > maxChars * 0.4) || (comma && text.length > maxChars * 0.9)) {
        cues.push(toCue(cur));
        cur = [];
      } else if (tooLong) {
        // Mejor cortar en la última coma que a mitad de frase
        let k = -1;
        for (let i = cur.length - 2; i >= 1; i--) if (/[,;:]$/.test(cur[i].text)) { k = i; break; }
        if (k >= 0) { cues.push(toCue(cur.slice(0, k + 1))); cur = cur.slice(k + 1); }
        else { cues.push(toCue(cur)); cur = []; }
      }
    }
    cur.push(w);
  }
  if (cur.length) cues.push(toCue(cur));
  cues.forEach((c, i) => {
    c.text = wrapTwoLines(c.text, maxChars);
    c.end = Math.max(c.end + 0.15, c.start + 0.9);
    const next = cues[i + 1];
    if (next) c.end = Math.min(c.end, next.start - 0.02);
  });
  return cues.filter((c) => c.end > c.start);
}

function subtitleTrack() {
  const P = Video.project;
  let tr = P.tracks.find((t) => t.type === 'video' && t.name === 'Subtítulos');
  if (!tr) {
    tr = { id: vid('t'), type: 'video', name: 'Subtítulos', hidden: false, muted: false };
    P.tracks.unshift(tr);
  }
  return tr;
}

function autoMaxChars(styleId) {
  const P = Video.project, S = SUB_STYLES[styleId];
  if (S.maxChars) return S.maxChars;
  const size = Math.min(P.width, P.height) * S.sizeK;
  return clamp(Math.round((P.width * 0.85) / (size * 0.58)), 16, 42);
}

function addSubtitleClips(cues, src, opts) {
  const P = Video.project;
  const S = SUB_STYLES[opts.style] || SUB_STYLES.classic;
  const tr = subtitleTrack();
  if (opts.replace) P.clips = P.clips.filter((c) => !(c.sub && c.sub.source === src.id));
  const size = Math.round(Math.min(P.width, P.height) * S.sizeK);
  let n = 0;
  for (const cue of cues) {
    if (cue.start >= src.duration) continue;
    const start = src.start + cue.start, dur = Math.min(cue.end, src.duration) - cue.start;
    if (dur < 0.1) continue;
    P.clips.push({
      id: vid('c'), trackId: tr.id, mediaId: null, kind: 'text', start, duration: dur, in: 0, ...CLIP_DEFAULTS,
      y: Math.round(P.height * S.yK),
      text: { ...TEXT_DEFAULTS, ...S.text, size, align: 'center', content: S.upper ? cue.text.toUpperCase() : cue.text },
      anim: { ...ANIM_NONE, in: 'fade', inDur: 0.1, out: 'fade', outDur: 0.1, ...(S.anim || {}) },
      sub: { source: src.id, style: opts.style },
    });
    n++;
  }
  return n;
}

// Ventana de progreso con cancelación
function sttProgressPanel() {
  const label = el('div', { class: 'v-progress-label' }, 'Preparando…');
  const bar = el('div', { class: 'v-progress-fill' });
  const cancel = el('button', { class: 'btn' }, 'Cancelar');
  const back = el('div', { class: 'dialog-backdrop' },
    el('div', { class: 'dialog', style: 'width:440px' },
      el('header', {}, '💬 Subtítulos automáticos'),
      el('div', { class: 'body' }, el('div', { class: 'v-progress' }, bar), label,
        el('div', { class: 'v-info' }, 'El reconocimiento de voz se hace en este equipo; el audio no se envía a ningún sitio.')),
      el('footer', {}, cancel)));
  document.body.append(back);
  const files = new Map();
  return {
    back, cancel,
    set(text, pct) { label.textContent = text; if (pct != null) bar.style.width = clamp(pct, 0, 100) + '%'; },
    download(m) {
      if (!m.file || !m.total) return;
      files.set(m.file, { loaded: m.loaded ?? (m.status === 'done' ? m.total : 0), total: m.total });
      let l = 0, t = 0;
      for (const f of files.values()) { l += f.loaded; t += f.total; }
      if (t > 5e6) this.set(`Descargando el modelo de voz (solo la primera vez)… ${(l / 1e6).toFixed(0)} / ${(t / 1e6).toFixed(0)} MB`, (l / t) * 100);
    },
    close() { back.remove(); },
  };
}

let sttRunning = false;

// Genera subtítulos para una lista de clips con audio.
async function generateSubtitles(clips, opts = SUB_OPTS) {
  if (!sttAvailable()) { toast('Los subtítulos automáticos están disponibles en la app de escritorio'); return; }
  if (sttRunning) return;
  clips = clips.filter((c) => c && (c.kind === 'audio' || c.kind === 'video'));
  if (!clips.length) { toast('No hay clips con voz para transcribir'); return; }
  sttRunning = true;
  VEngine.pause();
  const panel = sttProgressPanel();
  let cancelled = false;
  panel.cancel.onclick = () => { cancelled = true; panel.set('Cancelando…'); window.api.sttCancel(); };
  const off = window.api.onSttProgress((m) => {
    if (m.type === 'progress') panel.download(m);
    else if (m.status === 'transcribing') panel.set('Reconociendo la voz…', 100);
  });
  const model = STT_MODELS[opts.model] || STT_MODELS.standard;
  const maxChars = opts.maxChars > 0 ? opts.maxChars : autoMaxChars(opts.style);
  let total = 0;
  try {
    for (let i = 0; i < clips.length && !cancelled; i++) {
      const c = clips[i];
      const label = clips.length > 1 ? ` (${i + 1} de ${clips.length})` : '';
      panel.set(`Preparando el audio${label}…`, 0);
      const audio = await clipAudio16k(c);
      if (audio.length < 16000 * 0.3) continue;
      panel.set(`Reconociendo la voz${label}…`, 100);
      const res = await window.api.sttTranscribe(audio, model.id, opts.language || null, true);
      if (cancelled) break;
      const cues = buildCues(res.chunks || [], maxChars);
      total += addSubtitleClips(cues, c, opts);
    }
    if (!cancelled) {
      if (total) {
        vCommit('Subtítulos automáticos');
        VideoUI.refreshAll();
        VEngine.requestRender();
        toast(`Se crearon ${total} subtítulos. Revísalos: haz clic en uno para corregir el texto.`, 5000);
      } else {
        toast('No se reconoció ninguna frase en el audio', 4000);
      }
    } else {
      toast('Subtítulos cancelados');
    }
  } catch (e) {
    if (!cancelled) reportError(e);
  } finally {
    off();
    panel.close();
    sttRunning = false;
  }
}

async function subtitlesDialog(preselect = null) {
  if (!sttAvailable()) { toast('Los subtítulos automáticos están disponibles en la app de escritorio'); return; }
  const P = Video.project;
  const sel = preselect || findClip(Video.selected);
  const hasAudio = (c) => c.kind === 'audio' || c.kind === 'video';
  const voiceClips = P.clips.filter((c) => c.kind === 'audio' && /^Voz/.test(findTrack(c.trackId)?.name || ''));
  const sources = [];
  if (sel && hasAudio(sel)) sources.push(['selected', `Clip seleccionado: ${findMedia(sel.mediaId)?.name || 'clip'}`]);
  if (voiceClips.length) sources.push(['voice', `Todas las grabaciones de voz (${voiceClips.length})`]);
  const allAudio = P.clips.filter((c) => c.kind === 'audio' && !findMedia(c.mediaId)?.synth);
  if (allAudio.length) sources.push(['audio', `Todos los clips de audio (${allAudio.length})`]);
  if (!sources.length) { toast('Graba tu voz o importa un audio con voz, y selecciónalo para crear subtítulos'); return; }
  const cached = {};
  for (const [k, m] of Object.entries(STT_MODELS)) cached[k] = await window.api.sttModelCached(m.id);
  const v = await Dialog.prompt({
    title: 'Subtítulos automáticos',
    width: 460,
    okText: 'Generar subtítulos',
    fields: [
      { type: 'select', key: 'source', label: 'Audio', options: sources, value: sources[0][0] },
      { type: 'select', key: 'language', label: 'Idioma', options: STT_LANGS, value: SUB_OPTS.language },
      { type: 'select', key: 'model', label: 'Precisión', options: Object.entries(STT_MODELS).map(([k, m]) => [k, `${m.name} ${cached[k] ? '(ya descargado)' : `(descarga de ${m.size} la primera vez)`}`]), value: SUB_OPTS.model },
      { type: 'select', key: 'style', label: 'Estilo', options: Object.entries(SUB_STYLES).map(([k, s]) => [k, s.name]), value: SUB_OPTS.style },
      { type: 'number', key: 'maxChars', label: 'Letras por línea', min: 0, max: 80, value: SUB_OPTS.maxChars, unit: '0 = automático' },
      { type: 'check', key: 'replace', label: 'Reemplazar los subtítulos anteriores de ese audio', value: SUB_OPTS.replace },
      { type: 'info', html: '<span class="muted">La voz se reconoce en este equipo con Whisper (código abierto); el audio no sale de tu ordenador. La primera vez se descarga el modelo elegido desde Hugging Face y queda guardado.</span>' },
    ],
  });
  if (!v) return;
  Object.assign(SUB_OPTS, { language: v.language, model: v.model, style: v.style, maxChars: Math.round(v.maxChars) || 0, replace: v.replace });
  const clips = v.source === 'selected' ? [sel] : v.source === 'voice' ? voiceClips : allAudio;
  await generateSubtitles(clips, SUB_OPTS);
}

// Aplica el aspecto de un subtítulo a todos los demás.
function applySubtitleStyleToAll(c) {
  const P = Video.project;
  let n = 0;
  for (const k of P.clips) {
    if (!k.sub || k.id === c.id) continue;
    k.text = { ...c.text, content: k.text.content };
    k.anim = c.anim ? { ...c.anim } : undefined;
    Object.assign(k, { x: c.x, y: c.y, scale: c.scale, rotation: c.rotation, opacity: c.opacity });
    n++;
  }
  vCommit('Estilo de subtítulos');
  VideoUI.refreshAll();
  VEngine.requestRender();
  toast(`Estilo aplicado a ${n} subtítulos`);
}

// ---------- Exportar .srt ----------
function srtTime(t) {
  const ms = Math.round(t * 1000);
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000), r = ms % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(r).padStart(3, '0')}`;
}

const subtitleClips = () => (Video.project?.clips || []).filter((c) => c.kind === 'text' && (c.sub || findTrack(c.trackId)?.name === 'Subtítulos')).sort((a, b) => a.start - b.start);

async function exportSrt() {
  const subs = subtitleClips();
  if (!subs.length) { toast('No hay subtítulos en el proyecto'); return; }
  const srt = subs.map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.start + c.duration)}\n${c.text.content}\n`).join('\n');
  const base = Video.file.name.replace(/\.[^.]+$/, '');
  if (window.api) {
    const p = await window.api.saveDialog({ defaultPath: `${base}.srt`, filters: [{ name: 'Subtítulos SRT', extensions: ['srt'] }] });
    if (!p) return;
    await window.api.writeFile(p, '﻿' + srt, 'utf8');
    toast(`Subtítulos guardados: ${p.split(/[\\/]/).pop()}`);
  } else {
    downloadData(`${base}.srt`, srt, 'utf8', 'srt');
  }
}
