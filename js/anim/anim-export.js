'use strict';
// Animador: exportación a MP4 (fotograma a fotograma), GIF animado, secuencia PNG y envío al editor de video.

let animExportState = null;

function anProgress(title) {
  const bar = el('div', { class: 'v-progress-fill' });
  const label = el('div', { class: 'v-progress-label' }, 'Preparando…');
  const cancel = el('button', { class: 'btn' }, 'Cancelar');
  const back = el('div', { class: 'dialog-backdrop' },
    el('div', { class: 'dialog', style: 'width:440px' }, el('header', {}, title),
      el('div', { class: 'body' }, el('div', { class: 'v-progress' }, bar), label), el('footer', {}, cancel)));
  document.body.append(back);
  const st = { cancelled: false };
  cancel.onclick = () => { st.cancelled = true; label.textContent = 'Cancelando…'; };
  animExportState = st;
  return {
    st,
    set(p, text) { bar.style.width = (clamp(p, 0, 1) * 100).toFixed(1) + '%'; if (text) label.textContent = text; },
    close() { back.remove(); animExportState = null; },
  };
}

const anYield = () => new Promise((r) => setTimeout(r, 0));

// Fotogramas a exportar: [{scene, f}]
function anExportFrames(range) {
  const out = [];
  const scenes = range === 'scene' ? [anScene()] : anP().scenes;
  for (const s of scenes) { const n = anTlLength(s.timeline); for (let f = 0; f < n; f++) out.push({ scene: s, f }); }
  return out;
}

function anBaseName() { return Anim.file.name.replace(/\.[^.]+$/, '') || 'Animación'; }

// ---------- Audio de la película ----------

async function anRenderMovieAudio(frames, sr = 48000) {
  const fps = anP().fps;
  const dur = frames.length / fps;
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(dur * sr)), sr);
  let any = false;
  let base = 0;
  const scenes = [...new Set(frames.map((x) => x.scene))];
  for (const scene of scenes) {
    for (const L of scene.timeline.layers) {
      if (L.type !== 'audio' || !L.visible) continue;
      L.keys.forEach((k, i) => {
        if (!k.sound || k.f >= L.end) return;
        const plan = anSoundPlan(k.sound);
        if (!plan) return;
        const next = L.keys[i + 1];
        const s0 = base + k.f, s1 = base + Math.min(next ? next.f : L.end, L.end);
        const d = Math.min((s1 - s0) / fps, plan.left);
        if (d <= 0.01) return;
        const src = ctx.createBufferSource();
        src.buffer = plan.buffer;
        src.playbackRate.value = plan.rate;
        const g = ctx.createGain();
        g.gain.value = k.sound.vol ?? 1;
        src.connect(g); g.connect(ctx.destination);
        src.start(s0 / fps, plan.at(0), d * plan.rate);
        any = true;
      });
    }
    base += anTlLength(scene.timeline);
  }
  if (!any) return null;
  return ctx.startRendering();
}

// ---------- MP4 ----------

async function anMp4Support(w, h, fps) {
  if (typeof VideoEncoder === 'undefined' || typeof Mp4Muxer === 'undefined') return null;
  const r = {};
  for (const codec of avcCodecFor(w, h)) {
    try { const s = await VideoEncoder.isConfigSupported({ codec, width: w, height: h, bitrate: 8e6, framerate: fps }); if (s.supported) { r.video = codec; break; } } catch (e) { /* siguiente */ }
  }
  if (!r.video) return null;
  if (typeof AudioEncoder !== 'undefined') {
    for (const [codec, mux] of [['mp4a.40.2', 'aac'], ['opus', 'opus']]) {
      try { const s = await AudioEncoder.isConfigSupported({ codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 }); if (s.supported) { r.audio = codec; r.audioMux = mux; break; } } catch (e) { /* siguiente */ }
    }
  }
  return r;
}

// Codifica la animación a MP4. Devuelve {frames, memParts?}
async function anEncodeMp4({ path, range = 'all', quality = 'high', scale = 1, onProgress = () => {}, isCancelled = () => false }) {
  const P = anP();
  const W = Math.max(2, Math.round((P.width * scale) / 2) * 2), H = Math.max(2, Math.round((P.height * scale) / 2) * 2);
  const fps = P.fps;
  const sup = await anMp4Support(W, H, fps);
  if (!sup) throw new Error('Este equipo no permite codificar video H.264');
  const frames = anExportFrames(range);
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d', { alpha: false });
  const factor = { high: 0.16, medium: 0.08, low: 0.035 }[quality] || 0.12;
  const vbr = Math.round(clamp(W * H * fps * factor, 1e6, 60e6));
  let streamId = null, writeChain = Promise.resolve(), err = null;
  const memParts = [];
  try {
    onProgress(0, 'Preparando el audio…');
    const audioBuf = sup.audio ? await anRenderMovieAudio(frames) : null;
    if (isCancelled()) throw new Error('cancel');
    if (path && window.api) streamId = await window.api.streamOpen(path);
    const target = new Mp4Muxer.StreamTarget({
      chunked: true, chunkSize: 8 * 1024 * 1024,
      onData: (data, position) => {
        const copy = data.slice();
        if (streamId !== null) writeChain = writeChain.then(() => window.api.streamWriteAt(streamId, copy, position));
        else memParts.push([copy, position]);
      },
    });
    const muxer = new Mp4Muxer.Muxer({
      target, video: { codec: 'avc', width: W, height: H, frameRate: fps },
      audio: audioBuf ? { codec: sup.audioMux, numberOfChannels: 2, sampleRate: 48000 } : undefined,
      fastStart: false, firstTimestampBehavior: 'offset',
    });
    const audioQueue = [];
    if (audioBuf) {
      const aenc = new AudioEncoder({ output: (c, m) => audioQueue.push([c, m]), error: (e) => { err = e; } });
      aenc.configure({ codec: sup.audio, sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 });
      const L = audioBuf.getChannelData(0), R = audioBuf.getChannelData(1), step = 4800;
      for (let s = 0; s < audioBuf.length; s += step) {
        const n = Math.min(step, audioBuf.length - s);
        const data = new Float32Array(n * 2);
        data.set(L.subarray(s, s + n), 0); data.set(R.subarray(s, s + n), n);
        const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((s / 48000) * 1e6), data });
        aenc.encode(ad); ad.close();
      }
      await aenc.flush(); aenc.close();
    }
    let aIdx = 0;
    const flushAudio = (us) => { while (aIdx < audioQueue.length && audioQueue[aIdx][0].timestamp <= us) { const [c, m] = audioQueue[aIdx++]; muxer.addAudioChunk(c, m); } };
    const venc = new VideoEncoder({ output: (chunk, meta) => { flushAudio(chunk.timestamp + 500000); muxer.addVideoChunk(chunk, meta); }, error: (e) => { err = e; } });
    venc.configure({ codec: sup.video, width: W, height: H, bitrate: vbr, framerate: fps, latencyMode: 'quality', avc: { format: 'avc' } });
    const frameUs = 1e6 / fps;
    for (let i = 0; i < frames.length; i++) {
      if (isCancelled() || err) break;
      anRenderOutput(ctx, frames[i].scene, frames[i].f);
      const vf = new VideoFrame(canvas, { timestamp: Math.round(i * frameUs), duration: Math.round(frameUs) });
      venc.encode(vf, { keyFrame: i % (fps * 2) === 0 });
      vf.close();
      while (venc.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 2));
      if (i % 4 === 0) { onProgress((i + 1) / frames.length, `Fotograma ${i + 1} de ${frames.length}`); await anYield(); }
    }
    if (isCancelled()) throw new Error('cancel');
    if (err) throw err;
    onProgress(1, 'Terminando…');
    await venc.flush(); venc.close();
    flushAudio(Infinity);
    muxer.finalize();
    await writeChain;
  } finally {
    if (streamId !== null) { await writeChain.catch(() => {}); await window.api.streamClose(streamId).catch(() => {}); }
  }
  return { frames: frames.length, memParts: streamId === null ? memParts : null, w: W, h: H };
}

function anMemPartsBlob(parts, type) {
  const size = parts.reduce((m, [d, p]) => Math.max(m, p + d.length), 0);
  const all = new Uint8Array(size);
  for (const [d, p] of parts) all.set(d, p);
  return new Blob([all], { type });
}

function anDownloadBlob(blob, name) {
  const a = el('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
}

function anRangeField() {
  return { type: 'select', key: 'range', label: 'Qué exportar', options: [['all', anP().scenes.length > 1 ? `Toda la película (${anP().scenes.length} escenas)` : 'Toda la película'], ['scene', `Solo la escena actual (${anScene().name})`]], value: 'all' };
}

async function anExportMp4Dialog() {
  if (animExportState) return;
  AnimPlayer.stop();
  const P = anP();
  const v = await Dialog.prompt({
    title: 'Exportar video MP4', width: 440,
    fields: [
      anRangeField(),
      { type: 'select', key: 'quality', label: 'Calidad', options: [['high', 'Alta'], ['medium', 'Media'], ['low', 'Baja (archivo pequeño)']], value: 'high' },
      { type: 'select', key: 'scale', label: 'Tamaño', options: [['1', `${P.width} × ${P.height} (original)`], ['0.5', `${Math.round(P.width / 2)} × ${Math.round(P.height / 2)} (mitad)`], ['2', `${P.width * 2} × ${P.height * 2} (doble)`]], value: '1' },
      { type: 'info', html: `<span class="muted">${P.fps} fotogramas por segundo · ${anMovieLength()} fotogramas en total (${(anMovieLength() / P.fps).toFixed(2)} s). Se codifica fotograma a fotograma con la cámara y el sonido.</span>` },
    ],
  });
  if (!v) return;
  let path = null;
  if (window.api) { path = await window.api.saveDialog({ defaultPath: anBaseName() + '.mp4', filters: [{ name: 'Video MP4', extensions: ['mp4'] }] }); if (!path) return; }
  const pr = anProgress('Exportando video');
  let res = null;
  try {
    res = await anEncodeMp4({ path, range: v.range, quality: v.quality, scale: +v.scale, onProgress: (p, t) => pr.set(p, t), isCancelled: () => pr.st.cancelled });
  } catch (e) {
    if (e.message !== 'cancel') reportError(e);
  } finally { pr.close(); }
  if (pr.st.cancelled) { toast('Exportación cancelada'); return; }
  if (!res) return;
  if (res.memParts) anDownloadBlob(anMemPartsBlob(res.memParts, 'video/mp4'), anBaseName() + '.mp4');
  toast(`Video exportado (${res.frames} fotogramas)${path ? ': ' + path.split(/[\\/]/).pop() : ''}`, 5000);
}

// ---------- GIF ----------

function anMedianCut(samples, n, maxColors) {
  // samples: Uint8Array rgb consecutivos
  let boxes = [{ idx: Array.from({ length: n }, (_, i) => i) }];
  const range = (b) => {
    let r0 = 255, r1 = 0, g0 = 255, g1 = 0, b0 = 255, b1 = 0;
    for (const i of b.idx) { const r = samples[i * 3], g = samples[i * 3 + 1], bb = samples[i * 3 + 2]; if (r < r0) r0 = r; if (r > r1) r1 = r; if (g < g0) g0 = g; if (g > g1) g1 = g; if (bb < b0) b0 = bb; if (bb > b1) b1 = bb; }
    const dr = r1 - r0, dg = g1 - g0, db = b1 - b0;
    b.ch = dr >= dg && dr >= db ? 0 : dg >= db ? 1 : 2; b.size = Math.max(dr, dg, db);
  };
  boxes.forEach(range);
  while (boxes.length < maxColors) {
    let best = null;
    for (const b of boxes) if (b.idx.length > 1 && b.size > 0 && (!best || b.size * Math.sqrt(b.idx.length) > best.size * Math.sqrt(best.idx.length))) best = b;
    if (!best) break;
    const ch = best.ch;
    best.idx.sort((a, b) => samples[a * 3 + ch] - samples[b * 3 + ch]);
    const mid = best.idx.length >> 1;
    const nb = { idx: best.idx.slice(mid) };
    best.idx = best.idx.slice(0, mid);
    range(best); range(nb);
    boxes.push(nb);
  }
  return boxes.map((b) => {
    let r = 0, g = 0, bb = 0;
    for (const i of b.idx) { r += samples[i * 3]; g += samples[i * 3 + 1]; bb += samples[i * 3 + 2]; }
    const k = b.idx.length || 1;
    return [Math.round(r / k), Math.round(g / k), Math.round(bb / k)];
  });
}

function anQuantize(img, transparent) {
  const d = img.data, npx = img.width * img.height;
  const maxS = 24000, step = Math.max(1, Math.floor(npx / maxS));
  const samples = new Uint8Array(Math.ceil(npx / step) * 3);
  let n = 0;
  for (let i = 0; i < npx; i += step) {
    if (transparent && d[i * 4 + 3] < 128) continue;
    samples[n * 3] = d[i * 4]; samples[n * 3 + 1] = d[i * 4 + 1]; samples[n * 3 + 2] = d[i * 4 + 2]; n++;
  }
  const pal = n ? anMedianCut(samples, n, transparent ? 255 : 256) : [[0, 0, 0]];
  const tIndex = transparent ? pal.length : -1;
  if (transparent) pal.push([0, 0, 0]);
  const cache = new Int16Array(32768).fill(-1);
  const idx = new Uint8Array(npx);
  const nColors = transparent ? pal.length - 1 : pal.length;
  for (let i = 0; i < npx; i++) {
    if (transparent && d[i * 4 + 3] < 128) { idx[i] = tIndex; continue; }
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let c = cache[key];
    if (c < 0) {
      let bd = Infinity;
      for (let k = 0; k < nColors; k++) { const p = pal[k]; const dd = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2; if (dd < bd) { bd = dd; c = k; } }
      cache[key] = c;
    }
    idx[i] = c;
  }
  return { pal, idx, tIndex };
}

function anLzw(indices, minCode) {
  const out = [];
  const clear = 1 << minCode, eoi = clear + 1;
  let codeSize = minCode + 1, next = eoi + 1;
  let table = new Map();
  let cur = 0, shift = 0;
  const emit = (code) => { cur |= code << shift; shift += codeSize; while (shift >= 8) { out.push(cur & 255); cur >>>= 8; shift -= 8; } };
  emit(clear);
  let ib = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (ib << 8) | k;
    const code = table.get(key);
    if (code === undefined) {
      emit(ib);
      if (next === 4096) { emit(clear); next = eoi + 1; codeSize = minCode + 1; table = new Map(); }
      else { if (next >= (1 << codeSize)) codeSize++; table.set(key, next++); }
      ib = k;
    } else ib = code;
  }
  emit(ib);
  emit(eoi);
  if (shift > 0) out.push(cur & 255);
  return out;
}

class AnGifWriter {
  constructor(w, h, loop = 0) {
    this.w = w; this.h = h; this.parts = [];
    const head = [];
    const s = (str) => { for (const ch of str) head.push(ch.charCodeAt(0)); };
    const u16 = (v) => head.push(v & 255, (v >> 8) & 255);
    s('GIF89a'); u16(w); u16(h); head.push(0, 0, 0);
    head.push(0x21, 0xff, 0x0b); s('NETSCAPE2.0'); head.push(3, 1); u16(loop); head.push(0);
    this.parts.push(new Uint8Array(head));
  }
  addFrame(q, delayCs, transparent) {
    const b = [];
    const u16 = (v) => b.push(v & 255, (v >> 8) & 255);
    let bits = 1;
    while ((1 << bits) < q.pal.length) bits++;
    const size = 1 << bits;
    b.push(0x21, 0xf9, 4, (transparent ? 2 << 2 : 1 << 2) | (transparent ? 1 : 0)); u16(delayCs); b.push(transparent ? q.tIndex : 0, 0);
    b.push(0x2c); u16(0); u16(0); u16(this.w); u16(this.h); b.push(0x80 | (bits - 1));
    for (let i = 0; i < size; i++) { const p = q.pal[i] || [0, 0, 0]; b.push(p[0], p[1], p[2]); }
    const minCode = Math.max(2, bits);
    b.push(minCode);
    const data = anLzw(q.idx, minCode);
    for (let i = 0; i < data.length; i += 255) { const n = Math.min(255, data.length - i); b.push(n); for (let j = 0; j < n; j++) b.push(data[i + j]); }
    b.push(0);
    this.parts.push(new Uint8Array(b));
  }
  finish() { this.parts.push(new Uint8Array([0x3b])); return new Blob(this.parts, { type: 'image/gif' }); }
}

async function anExportGifDialog() {
  if (animExportState) return;
  AnimPlayer.stop();
  const P = anP();
  const fpsOpts = [...new Set([Math.min(P.fps, 50), 25, 15, 12, 10].filter((f) => f <= P.fps))];
  const v = await Dialog.prompt({
    title: 'Exportar GIF animado', width: 440,
    fields: [
      anRangeField(),
      { type: 'select', key: 'width', label: 'Ancho', options: [...new Set([Math.min(P.width, 480), Math.min(P.width, 640), Math.min(P.width, 800), P.width])].map((w) => [String(w), `${w} × ${Math.round((P.height * w) / P.width)} px`]), value: String(Math.min(P.width, 640)) },
      { type: 'select', key: 'fps', label: 'Fotogramas/s', options: fpsOpts.map((f) => [String(f), `${f} fps`]), value: String(fpsOpts[0]) },
      { type: 'check', key: 'transparent', label: 'Fondo transparente', value: false },
      { type: 'check', key: 'loop', label: 'Repetir sin fin', value: true },
      { type: 'info', html: '<span class="muted">El GIF no lleva sonido y usa como máximo 256 colores por fotograma.</span>' },
    ],
  });
  if (!v) return;
  const W = +v.width, H = Math.max(1, Math.round((P.height * W) / P.width));
  let path = null;
  if (window.api) { path = await window.api.saveDialog({ defaultPath: anBaseName() + '.gif', filters: [{ name: 'GIF animado', extensions: ['gif'] }] }); if (!path) return; }
  const pr = anProgress('Exportando GIF');
  try {
    const all = anExportFrames(v.range);
    const gfps = +v.fps;
    const count = Math.max(1, Math.round((all.length * gfps) / P.fps));
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const gif = new AnGifWriter(W, H, v.loop ? 0 : -1);
    if (!v.loop) gif.parts[0] = gif.parts[0].slice(0, 13);
    for (let i = 0; i < count; i++) {
      if (pr.st.cancelled) throw new Error('cancel');
      const fr = all[Math.min(all.length - 1, Math.floor((i * P.fps) / gfps))];
      anRenderOutput(ctx, fr.scene, fr.f, { transparent: v.transparent });
      const q = anQuantize(ctx.getImageData(0, 0, W, H), v.transparent);
      const delay = Math.round(((i + 1) * 100) / gfps) - Math.round((i * 100) / gfps);
      gif.addFrame(q, Math.max(2, delay), v.transparent);
      pr.set((i + 1) / count, `Fotograma ${i + 1} de ${count}`);
      if (i % 2 === 0) await anYield();
    }
    const blob = gif.finish();
    if (path) await window.api.writeFile(path, new Uint8Array(await blob.arrayBuffer()), 'binary');
    else anDownloadBlob(blob, anBaseName() + '.gif');
    toast(`GIF exportado: ${count} fotogramas, ${(blob.size / 1e6).toFixed(1)} MB`, 5000);
  } catch (e) {
    if (e.message === 'cancel') toast('Exportación cancelada'); else reportError(e);
  } finally { pr.close(); }
}

// ---------- Secuencia PNG ----------

const anCrcTable = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function anCrc32(bytes) { let c = 0xffffffff; for (let i = 0; i < bytes.length; i++) c = anCrcTable[(c ^ bytes[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

// ZIP sin compresión (para descargar la secuencia en el navegador)
function anZip(files) {
  const parts = [], central = [];
  let offset = 0;
  const enc = new TextEncoder();
  for (const f of files) {
    const name = enc.encode(f.name), crc = anCrc32(f.data), n = f.data.length;
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint32(14, crc, true); h.setUint32(18, n, true); h.setUint32(22, n, true); h.setUint16(26, name.length, true);
    parts.push(new Uint8Array(h.buffer), name, f.data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint32(16, crc, true); c.setUint32(20, n, true); c.setUint32(24, n, true); c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), name);
    offset += 30 + name.length + n;
  }
  const csize = central.reduce((s, p) => s + p.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/zip' });
}

async function anExportPngDialog() {
  if (animExportState) return;
  AnimPlayer.stop();
  const P = anP();
  const v = await Dialog.prompt({
    title: 'Exportar secuencia PNG', width: 440,
    fields: [
      anRangeField(),
      { type: 'select', key: 'scale', label: 'Tamaño', options: [['1', `${P.width} × ${P.height}`], ['0.5', `${Math.round(P.width / 2)} × ${Math.round(P.height / 2)}`]], value: '1' },
      { type: 'check', key: 'transparent', label: 'Fondo transparente (canal alfa)', value: true },
      { type: 'info', html: `<span class="muted">Se guarda un PNG por fotograma (nombre_00001.png, nombre_00002.png…)${window.api ? ' en la carpeta que elijas' : ' dentro de un archivo ZIP'}.</span>` },
    ],
  });
  if (!v) return;
  let path = null;
  if (window.api) { path = await window.api.saveDialog({ defaultPath: anBaseName() + '.png', filters: [{ name: 'Secuencia PNG (nombre base)', extensions: ['png'] }] }); if (!path) return; }
  const pr = anProgress('Exportando PNG');
  try {
    const frames = anExportFrames(v.range);
    const W = Math.round(P.width * +v.scale), H = Math.round(P.height * +v.scale);
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');
    const files = [];
    const base = path ? path.replace(/\.png$/i, '') : anBaseName();
    for (let i = 0; i < frames.length; i++) {
      if (pr.st.cancelled) throw new Error('cancel');
      anRenderOutput(ctx, frames[i].scene, frames[i].f, { transparent: v.transparent });
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
      const data = new Uint8Array(await blob.arrayBuffer());
      const name = `${base}_${String(i + 1).padStart(5, '0')}.png`;
      if (path) await window.api.writeFile(name, data, 'binary');
      else files.push({ name: name.split(/[\\/]/).pop(), data });
      pr.set((i + 1) / frames.length, `Fotograma ${i + 1} de ${frames.length}`);
    }
    if (!path) anDownloadBlob(anZip(files), anBaseName() + '_png.zip');
    toast(`Se guardaron ${frames.length} imágenes PNG`, 5000);
  } catch (e) {
    if (e.message === 'cancel') toast('Exportación cancelada'); else reportError(e);
  } finally { pr.close(); }
}

// ---------- Enviar al editor de video ----------

async function anSendToVideo() {
  if (animExportState) return;
  AnimPlayer.stop();
  let path = null;
  if (window.api) {
    toast('Elige dónde guardar el video de la animación para usarlo en el editor de video', 4000);
    path = await window.api.saveDialog({ defaultPath: anBaseName() + '.mp4', filters: [{ name: 'Video MP4', extensions: ['mp4'] }] });
    if (!path) return;
  }
  const pr = anProgress('Preparando la animación para el editor de video');
  let res = null;
  try {
    res = await anEncodeMp4({ path, range: 'all', quality: 'high', onProgress: (p, t) => pr.set(p, t), isCancelled: () => pr.st.cancelled });
  } catch (e) { if (e.message !== 'cancel') reportError(e); } finally { pr.close(); }
  if (!res) return;
  const name = anBaseName() + '.mp4';
  const info = path
    ? { name: path.split(/[\\/]/).pop(), path, url: mediaUrlFromPath(path), kind: 'video' }
    : { name, url: URL.createObjectURL(anMemPartsBlob(res.memParts, 'video/mp4')), kind: 'video' };
  UI.setMode('video');
  const [m] = await addMediaFiles([info]);
  if (m) { addClipFromMedia(m.id, null, null); toast('Animación añadida a la línea de tiempo del video', 4000); }
}
