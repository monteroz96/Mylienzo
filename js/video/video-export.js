'use strict';
// Exportación del video: se reproduce el proyecto y se graba el lienzo + la mezcla de audio.

const EXPORT_FORMATS = [
  { id: 'mp4', label: 'MP4 (H.264 + AAC)', ext: 'mp4', types: ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.4d0028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4'] },
  { id: 'webm', label: 'WebM (VP9 + Opus)', ext: 'webm', types: ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'] },
];

function supportedExportFormats() {
  if (typeof MediaRecorder === 'undefined') return [];
  return EXPORT_FORMATS.map((f) => ({ ...f, mime: f.types.find((t) => MediaRecorder.isTypeSupported(t)) })).filter((f) => f.mime);
}

let exportState = null;

// ---------- Exportación fotograma a fotograma (WebCodecs + MP4) ----------

function avcCodecFor(w, h) {
  const px = w * h;
  if (px <= 1280 * 720) return ['avc1.64001f', 'avc1.4d001f', 'avc1.42001f'];
  if (px <= 2048 * 1088) return ['avc1.640028', 'avc1.4d0028', 'avc1.640032'];
  return ['avc1.640033', 'avc1.640034', 'avc1.4d0033'];
}

let offlineSupportCache = null;
async function offlineExportSupported() {
  const P = Video.project;
  if (offlineSupportCache && offlineSupportCache.w === P.width && offlineSupportCache.h === P.height) return offlineSupportCache.ok;
  const r = { ok: false };
  try {
    if (typeof VideoEncoder === 'undefined' || typeof Mp4Muxer === 'undefined') throw new Error('sin WebCodecs');
    for (const codec of avcCodecFor(P.width, P.height)) {
      const s = await VideoEncoder.isConfigSupported({ codec, width: P.width, height: P.height, bitrate: 8e6, framerate: P.fps });
      if (s.supported) { r.videoCodec = codec; break; }
    }
    if (!r.videoCodec) throw new Error('H.264 no disponible');
    if (typeof AudioEncoder !== 'undefined') {
      for (const [codec, mux] of [['mp4a.40.2', 'aac'], ['opus', 'opus']]) {
        const s = await AudioEncoder.isConfigSupported({ codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 });
        if (s.supported) { r.audioCodec = codec; r.audioMux = mux; break; }
      }
    }
    r.ok = true;
  } catch (e) { console.warn('Exportación fotograma a fotograma no disponible:', e.message); }
  offlineSupportCache = { ...r, w: P.width, h: P.height };
  return r.ok;
}

// Mezcla todo el audio del proyecto sin tiempo real (mismas reglas que la reproducción).
const exportAudioCache = new Map();
async function decodeMediaAudio(m, ctx) {
  if (exportAudioCache.has(m.id)) return exportAudioCache.get(m.id);
  let buf = null;
  try {
    const ab = await (await fetch(m.url)).arrayBuffer();
    buf = await ctx.decodeAudioData(ab);
  } catch (e) { buf = null; } // video sin pista de audio
  exportAudioCache.set(m.id, buf);
  return buf;
}

// Desplazamiento en el original (s) desde el inicio del recorrido del clip, para un instante local
function clipOff(c, local) {
  const sp = c.speed || 1;
  return !c.ramp || c.ramp === 'none' ? local * sp : sp * c.duration * rampF(c.ramp, local / c.duration);
}

// Estiramiento de audio que conserva el tono (WSOLA guiado por un mapa de tiempo)
function wsolaTimeMap(seg, outLen, posAt) {
  const N = 2048, H = N / 2, S = 384;
  const len = seg[0].length, ref = seg[0];
  const win = new Float32Array(N);
  for (let k = 0; k < N; k++) win[k] = 0.5 - 0.5 * Math.cos((2 * Math.PI * k) / N);
  const out = seg.map(() => new Float32Array(outLen + N));
  const norm = new Float32Array(outLen + N);
  let prev = -1;
  for (let o = 0; o < outLen; o += H) {
    const target = Math.round(posAt(o));
    let best = target;
    const nat = prev + H;
    if (prev >= 0 && nat + H < len) {
      // busca el fragmento que mejor continúa el anterior (menos cortes audibles)
      let bestC = -Infinity, coarse = target;
      for (let d = -S; d <= S; d += 8) {
        const p = target + d;
        if (p < 0 || p + H >= len) continue;
        let s = 0;
        for (let k = 0; k < H; k += 8) s += ref[nat + k] * ref[p + k];
        if (s > bestC) { bestC = s; coarse = p; }
      }
      bestC = -Infinity; best = coarse;
      for (let p = coarse - 8; p <= coarse + 8; p++) {
        if (p < 0 || p + H >= len) continue;
        let s = 0;
        for (let k = 0; k < H; k += 4) s += ref[nat + k] * ref[p + k];
        if (s > bestC) { bestC = s; best = p; }
      }
    }
    for (let k = 0; k < N; k++) {
      const si = best + k;
      norm[o + k] += win[k];
      if (si < 0 || si >= len) continue;
      for (let c = 0; c < seg.length; c++) out[c][o + k] += seg[c][si] * win[k];
    }
    prev = best;
  }
  for (const a of out) for (let k = 0; k < outLen; k++) a[k] = norm[k] > 0.05 ? a[k] / norm[k] : 0;
  return out.map((a) => a.subarray(0, outLen));
}

// Audio de un clip con velocidad/curva/al revés, ya a la duración que ocupa en la línea de tiempo
function processSpeedAudio(buf, c, ctx) {
  if (c.freeze) return null;
  const sr = buf.sampleRate;
  const span = clipSpan(c);
  const s0 = Math.max(0, Math.floor(c.in * sr)), s1 = Math.min(buf.length, Math.ceil((c.in + span) * sr));
  if (s1 - s0 < 2) return null;
  const nch = Math.min(2, buf.numberOfChannels);
  const seg = [];
  for (let ch = 0; ch < nch; ch++) {
    const a = buf.getChannelData(ch).slice(s0, s1);
    if (c.reverse) a.reverse(); // al revés de verdad
    seg.push(a);
  }
  const outLen = Math.max(1, Math.ceil(c.duration * sr));
  const posAt = (o) => clipOff(c, o / sr) * sr;
  let out;
  const constant1 = (c.speed || 1) === 1 && (!c.ramp || c.ramp === 'none');
  if (constant1) {
    out = seg.map((a) => { const r = new Float32Array(outLen); r.set(a.subarray(0, outLen)); return r; });
  } else if (c.keepPitch !== false) {
    out = wsolaTimeMap(seg, outLen, posAt);
  } else {
    // como una cinta: cambia el tono con la velocidad
    out = seg.map((a) => {
      const r = new Float32Array(outLen);
      for (let k = 0; k < outLen; k++) {
        const p = posAt(k), i = Math.floor(p), f = p - i;
        if (i >= 0 && i + 1 < a.length) r[k] = a[i] * (1 - f) + a[i + 1] * f;
      }
      return r;
    });
  }
  const ab = ctx.createBuffer(2, outLen, sr);
  ab.copyToChannel(out[0], 0);
  ab.copyToChannel(out[1] || out[0], 1);
  return ab;
}

async function renderProjectAudio(end, onStatus) {
  const P = Video.project;
  const SRATE = 48000;
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(end * SRATE)), SRATE);
  const lim = ctx.createDynamicsCompressor();
  lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12;
  lim.connect(ctx.destination);
  const wins0 = clipWindowsAt(0);
  const clips = P.clips.filter((c) => (c.kind === 'audio' || c.kind === 'video') && findMedia(c.mediaId)?.url);
  let i = 0;
  for (const c of clips) {
    onStatus?.(`Preparando el audio… (${++i} de ${clips.length})`);
    const tr = findTrack(c.trackId);
    if (tr?.muted) continue;
    if (c.freeze) continue; // fotograma congelado: sin sonido
    const buf = await decodeMediaAudio(findMedia(c.mediaId), ctx);
    if (!buf) continue;
    const w = wins0.get(c.id);
    const speedy = hasSpeedFx(c);
    let pbuf = buf, from, to, offset;
    if (speedy) {
      onStatus?.(`Ajustando la velocidad del audio… (${i} de ${clips.length})`);
      await new Promise((r) => setTimeout(r, 0));
      pbuf = processSpeedAudio(buf, c, ctx);
      if (!pbuf) continue;
      from = Math.max(w.from, c.start, 0); to = Math.min(w.to, c.start + c.duration, end);
      offset = from - c.start;
    } else {
      from = Math.max(w.from, c.start - c.in, 0); to = Math.min(w.to, c.start - c.in + buf.duration, end);
      offset = Math.max(0, c.in + from - c.start);
    }
    if (to - from < 0.005) continue;
    const src = ctx.createBufferSource();
    src.buffer = pbuf;
    const g = ctx.createGain();
    const n = Math.max(2, Math.ceil((to - from) * 100));
    const curve = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      const t = from + ((to - from) * k) / (n - 1);
      curve[k] = c.volume * fadeFactor(c, t) * clipWindowsAt(t).get(c.id).mul;
    }
    g.gain.setValueCurveAtTime(curve, from, to - from);
    src.connect(g); g.connect(lim);
    src.start(from, offset, to - from);
  }
  onStatus?.('Mezclando el audio…');
  return ctx.startRendering();
}

// Coloca los videos en el tiempo t y espera a que tengan ese fotograma listo.
async function settleFrame(t) {
  VEngine.seek(t);
  const wins = clipWindowsAt(t);
  const els = [];
  for (const c of Video.project.clips) {
    if (c.kind !== 'video') continue;
    const r = Video.clipRt.get(c.id), w = wins.get(c.id);
    if (r && t >= w.from && t < w.to) els.push(r.el);
  }
  const t0 = performance.now();
  while (els.some((el) => el.seeking || el.readyState < 2) && performance.now() - t0 < 4000) {
    await new Promise((res) => setTimeout(res, 2));
  }
  renderVideoFrame(Video.ctx, t);
}

async function exportVideoOffline() {
  const P = Video.project;
  const end = projectEnd();
  const sup = offlineSupportCache;
  const v = await Dialog.prompt({
    title: 'Exportar video',
    width: 430,
    fields: [
      { type: 'select', key: 'quality', label: 'Calidad', options: [['high', 'Alta'], ['medium', 'Media'], ['low', 'Baja (archivo pequeño)']], value: 'high' },
      { type: 'info', html: `<span class="muted">MP4 (H.264${sup.audioCodec ? ' + ' + (sup.audioMux === 'aac' ? 'AAC' : 'Opus') : ', sin audio'}) · ${P.width} × ${P.height} · ${P.fps} fps · ${fmtTime(end)}.<br>Se procesa fotograma a fotograma: no se pierde ninguno aunque el equipo sea lento.</span>` },
    ],
  });
  if (!v) return;
  const factor = { high: 0.16, medium: 0.08, low: 0.035 }[v.quality];
  const vbr = Math.round(clamp(P.width * P.height * P.fps * factor, 1e6, 60e6));
  const base = Video.file.name.replace(/\.[^.]+$/, '');
  let path = null;
  if (window.api) {
    path = await window.api.saveDialog({ defaultPath: `${base}.mp4`, filters: [{ name: 'Video MP4', extensions: ['mp4'] }] });
    if (!path) return;
  }

  const bar = el('div', { class: 'v-progress-fill' });
  const label = el('div', { class: 'v-progress-label' }, 'Preparando…');
  const cancelBtn = el('button', { class: 'btn' }, 'Cancelar');
  const overlay = el('div', { class: 'dialog-backdrop' },
    el('div', { class: 'dialog', style: 'width:440px' },
      el('header', {}, 'Exportando video'),
      el('div', { class: 'body' }, el('div', { class: 'v-progress' }, bar), label),
      el('footer', {}, cancelBtn)));
  document.body.append(overlay);
  const state = exportState = { cancelled: false };
  cancelBtn.onclick = () => { state.cancelled = true; label.textContent = 'Cancelando…'; };
  const setP = (p, text) => { bar.style.width = (clamp(p, 0, 1) * 100).toFixed(1) + '%'; if (text) label.textContent = text; };

  Video.selected = null;
  VideoUI.renderInspector();
  let res = null, err = null;
  try {
    res = await encodeProjectToMp4({ path, vbr, onProgress: setP, isCancelled: () => state.cancelled });
  } catch (e) {
    if (e.message !== 'cancel') err = e;
  } finally {
    overlay.remove();
    exportState = null;
  }
  if (state.cancelled) { toast('Exportación cancelada. El archivo quedó incompleto.', 3500); return; }
  if (err) { reportError(err); return; }
  if (res.memParts) {
    // Navegador: reconstruye el archivo en memoria y lo descarga
    const size = res.memParts.reduce((m, [d, p]) => Math.max(m, p + d.length), 0);
    const all = new Uint8Array(size);
    for (const [d, p] of res.memParts) all.set(d, p);
    const a = el('a', { href: URL.createObjectURL(new Blob([all], { type: 'video/mp4' })), download: `${base}.mp4` });
    document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  toast(`Video exportado${path ? ': ' + path.split(/[\\/]/).pop() : ''} (${res.frames} fotogramas en ${res.seconds.toFixed(1)} s)`, 5000);
}

// Codifica el proyecto completo a MP4. Sin interfaz (la usa la exportación y las pruebas).
async function encodeProjectToMp4({ path = null, vbr, onProgress = () => {}, isCancelled = () => false }) {
  if (!(await offlineExportSupported())) throw new Error('Este equipo no permite la exportación fotograma a fotograma');
  const P = Video.project;
  const sup = offlineSupportCache;
  const end = projectEnd();
  const setP = onProgress;
  const state = { get cancelled() { return isCancelled(); } };
  VEngine.pause();
  const fps = P.fps, N = Math.max(1, Math.ceil(end * fps - 1e-6));
  let streamId = null, writeChain = Promise.resolve(), err = null;
  const memParts = [];
  const t0 = performance.now();
  try {
    // 1) Audio
    let audioBuf = null;
    if (sup.audioCodec) audioBuf = await renderProjectAudio(end, (s) => setP(0, s));
    if (state.cancelled) throw new Error('cancel');

    // 2) Contenedor MP4 escrito directamente en disco
    if (window.api) streamId = await window.api.streamOpen(path);
    const target = new Mp4Muxer.StreamTarget({
      chunked: true,
      chunkSize: 8 * 1024 * 1024,
      onData: (data, position) => {
        const copy = data.slice();
        if (streamId !== null) writeChain = writeChain.then(() => window.api.streamWriteAt(streamId, copy, position));
        else memParts.push([copy, position]);
      },
    });
    const muxer = new Mp4Muxer.Muxer({
      target,
      video: { codec: 'avc', width: P.width, height: P.height, frameRate: fps },
      audio: audioBuf ? { codec: sup.audioMux, numberOfChannels: 2, sampleRate: 48000 } : undefined,
      fastStart: false,
      firstTimestampBehavior: 'offset',
    });

    // 3) Audio codificado primero; se intercala con el video al escribir
    const audioQueue = [];
    if (audioBuf) {
      const aenc = new AudioEncoder({ output: (chunk, meta) => audioQueue.push([chunk, meta]), error: (e) => { err = e; } });
      aenc.configure({ codec: sup.audioCodec, sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 });
      const L = audioBuf.getChannelData(0), R = audioBuf.getChannelData(1), step = 4800;
      for (let s = 0; s < audioBuf.length; s += step) {
        const n = Math.min(step, audioBuf.length - s);
        const data = new Float32Array(n * 2);
        data.set(L.subarray(s, s + n), 0);
        data.set(R.subarray(s, s + n), n);
        const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((s / 48000) * 1e6), data });
        aenc.encode(ad);
        ad.close();
      }
      await aenc.flush();
      aenc.close();
    }
    let aIdx = 0;
    const flushAudioUntil = (us) => { while (aIdx < audioQueue.length && audioQueue[aIdx][0].timestamp <= us) { const [c, m] = audioQueue[aIdx++]; muxer.addAudioChunk(c, m); } };

    // 4) Video fotograma a fotograma
    const venc = new VideoEncoder({
      output: (chunk, meta) => { flushAudioUntil(chunk.timestamp + 500000); muxer.addVideoChunk(chunk, meta); },
      error: (e) => { err = e; },
    });
    venc.configure({ codec: sup.videoCodec, width: P.width, height: P.height, bitrate: vbr, framerate: fps, latencyMode: 'quality', avc: { format: 'avc' } });
    const frameUs = 1e6 / fps;
    for (let i = 0; i < N; i++) {
      if (state.cancelled || err) break;
      const t = i / fps;
      await settleFrame(t);
      const frame = new VideoFrame(Video.canvas, { timestamp: Math.round(i * frameUs), duration: Math.round(frameUs) });
      venc.encode(frame, { keyFrame: i % (fps * 2) === 0 });
      frame.close();
      while (venc.encodeQueueSize > 6) await new Promise((res) => setTimeout(res, 2));
      if (i % 3 === 0) {
        const el2 = (performance.now() - t0) / 1000;
        const eta = i > 10 ? (el2 / (i + 1)) * (N - i - 1) : null;
        setP((i + 1) / N, `Fotograma ${i + 1} de ${N} · ${fmtTime(t)} / ${fmtTime(end)}${eta != null ? ` · faltan ~${Math.ceil(eta)} s` : ''}`);
      }
    }
    if (state.cancelled) throw new Error('cancel');
    if (err) throw err;
    setP(1, 'Terminando…');
    await venc.flush();
    venc.close();
    flushAudioUntil(Infinity);
    muxer.finalize();
    await writeChain;
  } finally {
    if (streamId !== null) { await writeChain.catch(() => {}); await window.api.streamClose(streamId).catch(() => {}); }
    VEngine.seek(0);
  }
  return { frames: N, seconds: (performance.now() - t0) / 1000, memParts: streamId === null ? memParts : null };
}

async function exportVideo() {
  if (exportState) return;
  const P = Video.project;
  const end = projectEnd();
  if (end <= 0) { toast('La línea de tiempo está vacía'); return; }
  const formats = supportedExportFormats();
  if (!formats.length) { toast('Este sistema no permite grabar video'); return; }
  const holes = P.clips.filter((c) => c.kind === 'hole').length;
  if (holes && !window.confirm(`Quedan ${holes} hueco(s) de plantilla sin rellenar con tu foto o video; se verán como recuadros grises. ¿Exportar de todos modos?`)) return;
  const missing = P.media.filter((m) => m.missing && P.clips.some((c) => c.mediaId === m.id));
  if (missing.length && !window.confirm(`Faltan ${missing.length} medio(s) usados en la línea de tiempo. ¿Exportar de todos modos?`)) return;

  // Exportación fotograma a fotograma (exacta, no depende de la velocidad del equipo)
  if (await offlineExportSupported()) return exportVideoOffline();

  const v = await Dialog.prompt({
    title: 'Exportar video',
    width: 420,
    fields: [
      { type: 'select', key: 'fmt', label: 'Formato', options: formats.map((f) => [f.id, f.label]), value: formats[0].id },
      { type: 'select', key: 'quality', label: 'Calidad', options: [['high', 'Alta'], ['medium', 'Media'], ['low', 'Baja (archivo pequeño)']], value: 'high' },
      { type: 'check', key: 'listen', label: 'Escuchar el audio mientras se exporta', value: false },
      { type: 'info', html: `<span class="muted">${P.width} × ${P.height} · ${P.fps} fps · duración ${fmtTime(end)}.<br>La exportación tarda lo mismo que dura el video.</span>` },
    ],
  });
  if (!v) return;
  const fmt = formats.find((f) => f.id === v.fmt);
  const factor = { high: 0.16, medium: 0.08, low: 0.035 }[v.quality];
  const vbr = Math.round(clamp(P.width * P.height * P.fps * factor, 1e6, 60e6));
  const base = Video.file.name.replace(/\.[^.]+$/, '');

  let streamId = null, path = null;
  if (window.api) {
    path = await window.api.saveDialog({ defaultPath: `${base}.${fmt.ext}`, filters: [{ name: fmt.label, extensions: [fmt.ext] }] });
    if (!path) return;
    streamId = await window.api.streamOpen(path);
  }

  // Ventana de progreso
  const bar = el('div', { class: 'v-progress-fill' });
  const label = el('div', { class: 'v-progress-label' }, 'Preparando…');
  const cancelBtn = el('button', { class: 'btn' }, 'Cancelar');
  const overlay = el('div', { class: 'dialog-backdrop' },
    el('div', { class: 'dialog', style: 'width:420px' },
      el('header', {}, 'Exportando video'),
      el('div', { class: 'body' }, el('div', { class: 'v-progress' }, bar), label),
      el('footer', {}, cancelBtn)));
  document.body.append(overlay);

  const state = exportState = { cancelled: false };
  let rec = null;
  cancelBtn.onclick = () => { state.cancelled = true; VEngine.pause(); try { if (rec && rec.state !== 'inactive') rec.stop(); } catch (e) { /* nada */ } };

  Video.selected = null;
  VideoUI.renderInspector();
  VEngine.pause();
  AudioEng.ensure();
  AudioEng.resume();
  const prevGain = AudioEng.out.gain.value;
  AudioEng.out.gain.value = v.listen ? 1 : 0;

  const chunks = [];
  let chain = Promise.resolve();
  let writeError = null;
  try {
    await VEngine.prepareAt(0);
    if (state.cancelled) return;
    const vstream = Video.canvas.captureStream(P.fps);
    const stream = new MediaStream([...vstream.getVideoTracks(), ...AudioEng.dest.stream.getAudioTracks()]);
    rec = new MediaRecorder(stream, { mimeType: fmt.mime, videoBitsPerSecond: vbr, audioBitsPerSecond: 192000 });
    rec.ondataavailable = (e) => {
      if (!e.data || !e.data.size) return;
      chain = chain.then(async () => {
        if (streamId !== null) await window.api.streamWrite(streamId, new Uint8Array(await e.data.arrayBuffer()));
        else chunks.push(e.data);
      }).catch((err) => { writeError = err; });
    };
    const stopped = new Promise((r) => { rec.onstop = r; });
    const timer = setInterval(() => {
      const p = clamp(Video.time / end, 0, 1);
      bar.style.width = (p * 100).toFixed(1) + '%';
      label.textContent = `${fmtTime(Video.time)} / ${fmtTime(end)}  (${Math.round(p * 100)}%)`;
    }, 200);
    rec.start(1000);
    VEngine.play({ exporting: true, onEnd: () => setTimeout(() => { if (rec.state !== 'inactive') rec.stop(); }, 250) });
    await stopped;
    clearInterval(timer);
    label.textContent = 'Terminando…';
    await chain;
    vstream.getTracks().forEach((t) => t.stop());
  } catch (err) {
    writeError = err;
  } finally {
    AudioEng.out.gain.value = prevGain;
    if (streamId !== null) await window.api.streamClose(streamId).catch(() => {});
    overlay.remove();
    exportState = null;
    VEngine.pause();
    VEngine.seek(0);
  }

  if (writeError) { reportError(writeError); return; }
  if (state.cancelled) { toast('Exportación cancelada. El archivo quedó incompleto.', 3500); return; }
  if (streamId === null) {
    const blob = new Blob(chunks, { type: fmt.mime.split(';')[0] });
    const a = el('a', { href: URL.createObjectURL(blob), download: `${base}.${fmt.ext}` });
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  toast(`Video exportado${path ? ': ' + path.split(/[\\/]/).pop() : ''}`, 4000);
}
