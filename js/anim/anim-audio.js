'use strict';
// Animador: reproducción (imagen y sonido), importación de sonidos y sincronía labial.

const AnimPlayer = {
  actx: null, out: null, nodes: [], raf: 0, all: false,

  ensureCtx() {
    if (!this.actx) {
      this.actx = new AudioContext();
      this.out = this.actx.createGain();
      this.out.connect(this.actx.destination);
    }
    if (this.actx.state === 'suspended') this.actx.resume().catch(() => {});
    return this.actx;
  },

  toggle(all = false) { if (Anim.playing) this.stop(); else this.play(all); },

  play(all = false) {
    if (anInRig() || animExportState) return;
    const P = anP();
    this.all = all && !anTop();
    this.prevCam = Anim.camView;
    if (this.all) {
      Anim.camView = true;
      this.total = anMovieLength();
      let g = 0;
      for (const s of P.scenes) { if (s.id === Anim.sceneId) break; g += anTlLength(s.timeline); }
      this.g0 = this.all && this.startFromBeginning ? 0 : g + Anim.frame;
    } else {
      this.total = anTlLength(anTimeline());
      this.g0 = Anim.frame;
    }
    if (this.g0 >= this.total - 1) this.g0 = 0;
    Anim.playing = true;
    this.startAt(this.g0);
    AnimUI.refreshTransport();
    const loop = () => {
      if (!Anim.playing) return;
      const t = this.actx ? this.actx.currentTime - this.a0 : (performance.now() - this.p0) / 1000;
      let g = this.g0 + Math.floor(t * P.fps + 1e-6);
      if (g >= this.total) {
        if (Anim.loop) { this.g0 = 0; this.startAt(0); g = 0; }
        else { this.showFrame(this.total - 1); this.stop(); return; }
      }
      this.showFrame(g);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  },

  startAt(g) {
    this.stopAudio();
    const ctx = this.ensureCtx();
    this.a0 = ctx.currentTime + 0.03;
    this.p0 = performance.now() + 30;
    this.g0 = g;
    if (anTop()) return; // dentro de un símbolo no hay sonido
    const fps = anP().fps;
    if (this.all) {
      let base = 0;
      for (const s of anP().scenes) {
        this.scheduleScene(s, base, g);
        base += anTlLength(s.timeline);
      }
    } else {
      this.scheduleScene(anScene(), 0, g);
    }
    void fps;
  },

  // Programa los sonidos de una escena que empieza en el fotograma global `base`; reproducción desde `g`.
  scheduleScene(scene, base, g) {
    const fps = anP().fps, ctx = this.actx;
    for (const L of scene.timeline.layers) {
      if (L.type !== 'audio' || !L.visible) continue;
      L.keys.forEach((k, i) => {
        if (!k.sound || k.f >= L.end) return;
        const plan = anSoundPlan(k.sound);
        if (!plan) return;
        const next = L.keys[i + 1];
        const s0 = base + k.f, s1 = base + Math.min(next ? next.f : L.end, L.end);
        if (g >= s1) return;
        const from = Math.max(g, s0);
        const t = (from - s0) / fps;
        const dur = Math.min((s1 - from) / fps, plan.left - t);
        if (dur <= 0.01) return;
        const src = ctx.createBufferSource();
        src.buffer = plan.buffer;
        src.playbackRate.value = plan.rate;
        const gn = ctx.createGain();
        gn.gain.value = k.sound.vol ?? 1;
        src.connect(gn); gn.connect(this.out);
        src.start(this.a0 + (from - g) / fps, plan.at(t), dur * plan.rate);
        this.nodes.push(src);
      });
    }
  },

  showFrame(g) {
    if (this.all) {
      const { scene, f } = anSceneAt(g);
      if (scene.id !== Anim.sceneId) { Anim.sceneId = scene.id; Anim.layerId = scene.timeline.layers[0]?.id; AnimTimeline.renderLayers(); AnimUI.renderCrumbs(); }
      Anim.frame = f;
    } else Anim.frame = g;
    AnimView.render();
    AnimTimeline.render();
  },

  stopAudio() {
    for (const n of this.nodes) { try { n.stop(); } catch (e) { /* ya parado */ } }
    this.nodes = [];
  },

  stop() {
    if (!Anim.playing) return;
    Anim.playing = false;
    cancelAnimationFrame(this.raf);
    this.stopAudio();
    if (this.all) Anim.camView = this.prevCam;
    AnimUI.refreshAll();
  },

};

// ---------- Sonidos ----------

function anComputePeaks(buffer, perSec = 200) {
  const n = Math.max(1, Math.ceil(buffer.duration * perSec));
  const peaks = new Float32Array(n);
  const ch = [];
  for (let c = 0; c < Math.min(2, buffer.numberOfChannels); c++) ch.push(buffer.getChannelData(c));
  const step = buffer.length / n;
  let max = 0;
  for (let i = 0; i < n; i++) {
    const s0 = Math.floor(i * step), s1 = Math.min(buffer.length, Math.floor((i + 1) * step));
    let m = 0;
    for (const d of ch) for (let s = s0; s < s1; s += 4) { const v = Math.abs(d[s]); if (v > m) m = v; }
    peaks[i] = m;
    if (m > max) max = m;
  }
  if (max > 0) for (let i = 0; i < n; i++) peaks[i] = Math.min(1, peaks[i] / max);
  return peaks;
}

async function anDecodeSound(url) {
  const ab = await (await fetch(url)).arrayBuffer();
  return AnimPlayer.ensureCtx().decodeAudioData(ab);
}

// info: {name, url, path, data}
async function anAddSoundAsset(info) {
  const buffer = await anDecodeSound(info.url);
  const a = { id: anId('a'), type: 'sound', name: info.name, path: info.path || null, duration: buffer.duration };
  anP().assets.push(a);
  Anim.rt.set(a.id, { url: info.url, data: info.data || null, buffer, peaks: anComputePeaks(buffer) });
  return a;
}

// ---------- Velocidad de los sonidos ----------
// k.sound.speed: cada segundo de la línea de tiempo recorre `speed` segundos del audio (0,25× a 4×).
// k.sound.keepPitch (por defecto sí): conserva el tono de la voz; si no, cambia como una cinta.
// k.sound.offset sigue contándose en segundos del audio original.
const AN_SOUND_SPEEDS = [0.75, 1, 1.1, 1.25, 1.5, 2];
function anSoundSpeed(snd) { return clamp(+snd?.speed || 1, 0.25, 4); }

// Versión estirada (con el mismo tono) de un sonido; se guarda en caché por velocidad.
function anStretchedBuffer(r, sp) {
  r.stretch = r.stretch || new Map();
  const key = sp.toFixed(3);
  let b = r.stretch.get(key);
  if (b) return b;
  const src = r.buffer, nch = Math.min(2, src.numberOfChannels);
  const seg = [];
  for (let c = 0; c < nch; c++) seg.push(src.getChannelData(c));
  const outLen = Math.max(1, Math.ceil(src.length / sp));
  const out = wsolaTimeMap(seg, outLen, (o) => o * sp);
  b = new AudioBuffer({ length: outLen, numberOfChannels: nch, sampleRate: src.sampleRate });
  out.forEach((a, c) => b.copyToChannel(a, c));
  r.stretch.set(key, b);
  return b;
}

// Cómo reproducir un sonido: {buffer, rate, at(t), left}
//   t = segundos desde que empieza el sonido en la línea de tiempo; at(t) = posición en `buffer`;
//   rate = playbackRate; left = segundos de línea de tiempo que dura el sonido desde su inicio.
function anSoundPlan(snd) {
  const r = Anim.rt.get(snd?.asset);
  if (!r?.buffer) return null;
  const sp = anSoundSpeed(snd), off = snd.offset || 0, total = r.buffer.duration;
  if (Math.abs(sp - 1) < 1e-3) return { buffer: r.buffer, rate: 1, at: (t) => off + t, left: total - off };
  if (snd.keepPitch === false) return { buffer: r.buffer, rate: sp, at: (t) => off + t * sp, left: (total - off) / sp };
  return { buffer: anStretchedBuffer(r, sp), rate: 1, at: (t) => off / sp + t, left: (total - off) / sp };
}

// Fotogramas que ocupa un sonido completo (desde su inicio) a su velocidad
function anSoundFrames(snd) {
  const a = anFindAsset(snd.asset);
  return Math.ceil(((a?.duration || 0) - (snd.offset || 0)) / anSoundSpeed(snd) * anP().fps);
}

// Coloca un sonido en una capa de audio a partir del fotograma f (alarga la capa lo necesario).
function anPlaceSound(assetId, f = Anim.frame) {
  const tl = anScene().timeline;
  let L = anLayer(tl);
  if (!L || L.type !== 'audio') L = tl.layers.find((l) => l.type === 'audio' && !l.keys.some((k) => k.sound));
  if (!L) {
    L = anNewLayer('Audio ' + (tl.layers.filter((l) => l.type === 'audio').length + 1), 'audio');
    tl.layers.push(L);
  }
  const a = anFindAsset(assetId);
  const frames = Math.ceil((a?.duration || 1) * anP().fps);
  if (L.end < f + frames) L.end = f + frames;
  const k = anKeyAt(L, f) || anInsertKey(L, f, true, tl);
  k.sound = { asset: assetId, vol: 1, offset: 0 };
  Anim.layerId = L.id;
  return L;
}

// ---------- Sincronía labial ----------

const AN_VISEMES = [
  ['rest', 'Reposo (boca cerrada)'], ['mbp', 'M, B, P (labios juntos)'], ['a', 'A'], ['e', 'E'], ['i', 'I'],
  ['o', 'O'], ['u', 'U'], ['fv', 'F, V'], ['other', 'Otras consonantes (L, D, T, S, N…)'],
];

function anCharViseme(ch, lang) {
  if ('aáàâä'.includes(ch)) return 'a';
  if ('eéèêë'.includes(ch)) return 'e';
  if ('iíìîïy'.includes(ch)) return 'i';
  if ('oóòôö'.includes(ch)) return 'o';
  if ('uúùûüw'.includes(ch)) return 'u';
  if ('mbp'.includes(ch)) return 'mbp';
  if (ch === 'v') return lang === 'spanish' ? 'mbp' : 'fv';
  if (ch === 'f') return 'fv';
  if (ch === 'h') return null;
  if (/[a-zñç]/.test(ch)) return 'other';
  return null;
}

// Palabras con tiempos -> lista de segmentos {s, e, v}
function anWordsToSegments(chunks, lang) {
  const segs = [];
  for (const ch of chunks) {
    const s = ch.timestamp?.[0], e0 = ch.timestamp?.[1];
    if (s == null) continue;
    const e = e0 ?? s + 0.3;
    const word = String(ch.text || '').toLowerCase().trim();
    const letters = [];
    for (let i = 0; i < word.length; i++) {
      const c = word[i];
      // "qu" y "gu" delante de e/i: la u no suena
      if (c === 'u' && (word[i - 1] === 'q' || word[i - 1] === 'g') && 'eéií'.includes(word[i + 1] || '')) continue;
      const v = anCharViseme(c, lang);
      if (v) letters.push(v);
    }
    if (!letters.length) continue;
    const weight = letters.map((v) => ('aeiou'.includes(v) ? 2 : 1));
    const total = weight.reduce((a, b) => a + b, 0);
    let t = s;
    letters.forEach((v, i) => { const d = ((e - s) * weight[i]) / total; segs.push({ s: t, e: t + d, v }); t += d; });
  }
  return segs;
}

// Por volumen: abre más la boca cuanto más fuerte suena.
function anVolumeVisemes(buffer, offset, frames, fps) {
  const sr = buffer.sampleRate, d0 = buffer.getChannelData(0), d1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const rms = new Float32Array(frames), zcr = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    const s0 = Math.floor((offset + f / fps) * sr), s1 = Math.min(buffer.length, Math.floor((offset + (f + 1) / fps) * sr));
    let sum = 0, z = 0, prev = 0, n = 0;
    for (let s = Math.max(0, s0); s < s1; s++) {
      const v = d1 ? (d0[s] + d1[s]) / 2 : d0[s];
      sum += v * v; n++;
      if ((v >= 0) !== (prev >= 0)) z++;
      prev = v;
    }
    rms[f] = n ? Math.sqrt(sum / n) : 0;
    zcr[f] = n ? z / n : 0;
  }
  const sorted = [...rms].sort((a, b) => a - b);
  const ref = sorted[Math.floor(sorted.length * 0.95)] || 1;
  const out = [];
  for (let f = 0; f < frames; f++) {
    const lv = rms[f] / ref;
    if (lv < 0.12) out.push('rest');
    else if (zcr[f] > 0.22) out.push('other');
    else if (lv > 0.7) out.push(zcr[f] < 0.05 ? 'o' : 'a');
    else if (lv > 0.4) out.push('e');
    else out.push(f % 2 ? 'mbp' : 'u');
  }
  return out;
}

// Quita cambios de un solo fotograma para que la boca no tiemble.
function anSmoothVisemes(v, minRun = 2) {
  const out = v.slice();
  let i = 0;
  while (i < out.length) {
    let j = i;
    while (j < out.length && out[j] === out[i]) j++;
    if (j - i < minRun && i > 0) for (let k = i; k < j; k++) out[k] = out[i - 1];
    i = j;
  }
  return out;
}

// El sonido tal como suena en la línea de tiempo (con su velocidad), en mono a `sr`
async function anSoundRender(plan, dur, sr = 16000) {
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(dur * sr)), sr);
  const src = off.createBufferSource();
  src.buffer = plan.buffer;
  src.playbackRate.value = plan.rate;
  src.connect(off.destination);
  src.start(0, plan.at(0), dur * plan.rate);
  return off.startRendering();
}

// Objetivos posibles: instancia de símbolo seleccionada o pieza-símbolo de un personaje seleccionado.
function anLipTargets() {
  const out = [];
  for (const it of anSelected()) {
    if (it.el.kind === 'symbol') { const s = anFindSymbol(it.el.ref); if (s) out.push({ label: `Símbolo «${s.name}»`, elId: it.el.id, sym: s }); }
    if (it.el.kind === 'rig') {
      const rig = anFindRig(it.el.ref);
      for (const p of rig?.parts || []) if (p.sym) { const s = anFindSymbol(p.sym); if (s) out.push({ label: `Personaje «${rig.name}» · pieza «${p.name}»`, elId: it.el.id, sym: s, partId: p.id }); }
    }
  }
  return out;
}

function anLipSounds() {
  const tl = anScene().timeline;
  const out = [];
  for (const L of tl.layers) {
    if (L.type !== 'audio') continue;
    L.keys.forEach((k, i) => {
      if (!k.sound || k.f >= L.end) return;
      const a = anFindAsset(k.sound.asset);
      const next = L.keys[i + 1];
      out.push({ label: `${L.name} · ${a?.name || 'sonido'} (desde el fotograma ${k.f + 1})`, layer: L, key: k, end: Math.min(next ? next.f : L.end, L.end) });
    });
  }
  return out;
}

async function anLipSyncDialog() {
  if (anTop()) { toast('La sincronía labial se hace en la escena'); return; }
  const targets = anLipTargets();
  if (!targets.length) {
    Dialog.info('Sincronía labial', '<p>Selecciona primero la <b>boca</b>: una instancia de un símbolo cuyos fotogramas sean las formas de la boca, o un personaje que tenga una pieza-símbolo (por ejemplo «Boca»).</p><p class="muted">Consejo: el personaje de ejemplo (Insertar › Nuevo personaje › De ejemplo) ya trae una boca preparada.</p>');
    return;
  }
  const sounds = anLipSounds();
  if (!sounds.length) { Dialog.info('Sincronía labial', '<p>Añade primero un sonido con voz a una <b>capa de audio</b> de la escena (Archivo › Importar sonido…, y arrástralo al escenario o a la línea de tiempo).</p>'); return; }
  const stt = typeof sttAvailable === 'function' && sttAvailable();
  const t0 = targets[0];
  const symLen = anTlLength(t0.sym.timeline);
  const labelFrame = (sym, name) => { for (const L of sym.timeline.layers) { const k = L.keys.find((x) => x.label === name); if (k) return k.f + 1; } return null; };
  const fields = [
    { type: 'select', key: 'target', label: 'Boca', options: targets.map((t, i) => [String(i), t.label]), value: '0' },
    { type: 'select', key: 'sound', label: 'Voz', options: sounds.map((s, i) => [String(i), s.label]), value: '0' },
    { type: 'select', key: 'method', label: 'Método', options: [...(stt ? [['voice', 'Reconocer las palabras (más preciso)']] : []), ['volume', 'Según el volumen (rápido)']], value: stt ? 'voice' : 'volume' },
    { type: 'select', key: 'lang', label: 'Idioma', options: STT_LANGS.filter(([v]) => v), value: 'spanish' },
    { type: 'info', html: '<span class="muted">Fotograma del símbolo de la boca que corresponde a cada sonido:</span>' },
    ...AN_VISEMES.map(([id, name], i) => ({ type: 'number', key: 'v_' + id, label: name, min: 1, max: symLen, value: labelFrame(t0.sym, id) || Math.min(i + 1, symLen) })),
  ];
  const v = await Dialog.prompt({ title: 'Sincronía labial', width: 470, fields });
  if (!v) return;
  const target = targets[+v.target], snd = sounds[+v.sound];
  const map = {};
  for (const [id] of AN_VISEMES) map[id] = clamp((v['v_' + id] | 0) - 1, 0, anTlLength(target.sym.timeline) - 1);
  const plan = anSoundPlan(snd.key.sound);
  if (!plan) { toast('El sonido no está cargado'); return; }
  const fps = anP().fps;
  const frames = Math.min(snd.end - snd.key.f, Math.ceil(plan.left * fps));
  if (frames < 2) { toast('El sonido es demasiado corto'); return; }
  const heard = await anSoundRender(plan, frames / fps);
  let vis;
  if (v.method === 'voice') {
    const panel = sttProgressPanel();
    panel.back.querySelector('header').textContent = '👄 Sincronía labial';
    let cancelled = false;
    panel.cancel.onclick = () => { cancelled = true; window.api.sttCancel(); };
    const off = window.api.onSttProgress((m) => { if (m.type === 'progress') panel.download(m); else if (m.status === 'transcribing') panel.set('Reconociendo la voz…', 100); });
    try {
      panel.set('Preparando el audio…', 0);
      const audio = heard.getChannelData(0);
      const model = STT_MODELS.standard;
      panel.set('Reconociendo la voz…', 100);
      const res = await window.api.sttTranscribe(audio, model.id, v.lang, true);
      if (cancelled) return;
      const segs = anWordsToSegments(res.chunks || [], v.lang);
      if (!segs.length) { toast('No se reconocieron palabras; se usará el volumen', 3500); vis = anVolumeVisemes(heard, 0, frames, fps); }
      else {
        vis = [];
        for (let f = 0; f < frames; f++) {
          const t = (f + 0.5) / fps;
          const sg = segs.find((s) => t >= s.s && t < s.e);
          vis.push(sg ? sg.v : 'rest');
        }
      }
    } catch (e) {
      if (!cancelled) reportError(e);
      return;
    } finally { off(); panel.close(); }
  } else {
    vis = anVolumeVisemes(heard, 0, frames, fps);
  }
  vis = anSmoothVisemes(vis, 2);
  const n = anApplyVisemes(target, snd.key.f, vis, map);
  anCommit('Sincronía labial');
  AnimUI.refreshAll();
  toast(`Sincronía labial lista: ${n} cambios de boca en ${frames} fotogramas`, 4000);
}

function anApplyVisemes(target, f0, vis, map) {
  const tl = anScene().timeline;
  const found = anFindSelected(target.elId, tl, f0) || anFindSelected(target.elId, tl, Anim.frame);
  if (!found) { toast('La boca no está en ese tramo de la línea de tiempo'); return 0; }
  const L = found.layer;
  const end = f0 + vis.length;
  if (L.end < end + 1) L.end = end + 1;
  const setAt = (f, vId) => {
    const k = anEnsureKey(L, f, tl);
    const e = k.elements.find((x) => x.id === target.elId);
    if (!e) return;
    if (target.partId) { e.sw = { ...(e.sw || {}) }; e.sw[target.partId] = map[vId]; }
    else { e.loop = 'single'; e.first = map[vId]; }
  };
  let n = 0;
  for (let i = 0; i < vis.length; i++) if (i === 0 || vis[i] !== vis[i - 1]) { setAt(f0 + i, vis[i]); n++; }
  // fotogramas clave que ya existían dentro del tramo
  for (const k of L.keys) if (k.f > f0 && k.f < end) { const i = k.f - f0; setAt(k.f, vis[i]); }
  setAt(end, 'rest');
  return n;
}
