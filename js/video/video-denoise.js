'use strict';
// Reducción de ruido de fondo (puerta espectral).
// 1) Aprende el «perfil» del ruido (zumbido, ventilador, aire, calle) en los tramos más silenciosos.
// 2) Banda por banda, baja lo que no supera ese perfil y deja intacto lo que está claramente por encima (la voz).
// 3) Suaviza la ganancia en el tiempo y en la frecuencia para que no queden «burbujas» ni sonido metálico.
// Funciones puras sobre Float32Array: sirven en el editor de video y en scripts de Node.

const dnClamp = (v, a, b) => Math.min(b, Math.max(a, v));
const DENOISE_PRESETS = {
  suave: { name: 'Suave', reduce: 12, over: 2 },
  media: { name: 'Media (recomendada)', reduce: 18, over: 3 },
  fuerte: { name: 'Fuerte', reduce: 26, over: 4.5 },
};

function dnMakeFft(N) {
  const bits = Math.round(Math.log2(N)), rev = new Uint32Array(N);
  for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
  const cs = new Float64Array(N / 2), sn = new Float64Array(N / 2);
  for (let i = 0; i < N / 2; i++) { cs[i] = Math.cos((-2 * Math.PI * i) / N); sn[i] = Math.sin((-2 * Math.PI * i) / N); }
  return (re, im, inverse) => {
    for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let size = 2; size <= N; size <<= 1) {
      const half = size >> 1, step = N / size;
      for (let s = 0; s < N; s += size) {
        for (let k = 0; k < half; k++) {
          const wr = cs[k * step], wi = inverse ? -sn[k * step] : sn[k * step];
          const a = s + k, b = a + half;
          const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        }
      }
    }
    if (inverse) for (let i = 0; i < N; i++) { re[i] /= N; im[i] /= N; }
  };
}

// chs: [Float32Array] (1 o 2 canales, misma longitud). Devuelve {channels, noiseDb, profileFrames}.
// opts: {reduce: dB que se baja el ruido, over: margen sobre el perfil, onProgress(0..1)}
async function denoiseChannels(chs, sr, opts = {}) {
  const reduce = opts.reduce ?? 16, over = opts.over ?? 2, onProgress = opts.onProgress || (() => {});
  const N = sr > 32000 ? 2048 : 1024, H = N / 4, K = N / 2 + 1;
  const len = chs[0].length, two = chs.length > 1;
  const fft = dnMakeFft(N);
  const win = new Float64Array(N);
  for (let i = 0; i < N; i++) win[i] = Math.sqrt(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)); // raíz de Hann
  const nF = Math.max(1, Math.ceil((len + N) / H));
  const re = new Float64Array(N), im = new Float64Array(N);
  const L = chs[0], R = two ? chs[1] : null;
  // Un FFT complejo para los dos canales: izquierdo en la parte real y derecho en la imaginaria
  const load = (f) => {
    const o = f * H - N;
    for (let i = 0; i < N; i++) {
      const s = o + i;
      const inside = s >= 0 && s < len;
      re[i] = inside ? L[s] * win[i] : 0;
      im[i] = inside && two ? R[s] * win[i] : 0;
    }
    fft(re, im, false);
  };
  // Potencia media de los dos canales en cada banda
  const power = (out) => {
    for (let k = 0; k < K; k++) {
      const j = (N - k) % N;
      const lr = (re[k] + re[j]) / 2, li = (im[k] - im[j]) / 2;
      if (!two) { out[k] = re[k] * re[k] + im[k] * im[k]; continue; }
      const rr = (im[k] + im[j]) / 2, ri = (re[j] - re[k]) / 2;
      out[k] = (lr * lr + li * li + rr * rr + ri * ri) / 2;
    }
  };
  const yieldNow = () => new Promise((r) => setTimeout(r, 0));

  // 1) Perfil de ruido: la media de la cuarta parte de fotogramas más silenciosos (dentro del audio)
  const P = new Float32Array(nF * K), energy = new Float64Array(nF);
  const tmp = new Float64Array(K);
  for (let f = 0; f < nF; f++) {
    load(f); power(tmp);
    let e = 0;
    for (let k = 0; k < K; k++) { P[f * K + k] = tmp[k]; e += tmp[k]; }
    energy[f] = e;
    if (f % 400 === 0) { onProgress(0.4 * (f / nF)); await yieldNow(); }
  }
  const inner = [];
  for (let f = 0; f < nF; f++) { const o = f * H - N; if (o >= 0 && o + N <= len && energy[f] > 1e-14) inner.push(f); }
  const pool = inner.length >= 8 ? inner : Array.from({ length: nF }, (_, i) => i);
  pool.sort((a, b) => energy[a] - energy[b]);
  const nq = Math.max(4, Math.round(pool.length * (opts.profile ?? 0.25)));
  const noise = new Float64Array(K);
  for (let q = 0; q < nq; q++) { const f = pool[q]; for (let k = 0; k < K; k++) noise[k] += P[f * K + k]; }
  for (let k = 0; k < K; k++) noise[k] /= nq;
  let nE = 0, wE = 0;
  for (let k = 0; k < K; k++) nE += noise[k];
  for (let k = 0; k < K; k++) wE += win[k] * win[k];
  const noiseDb = 10 * Math.log10(Math.max(1e-20, nE / (N * N / 2) / (wE / K)));

  // 2) Ganancias por banda (resta espectral con suelo) + suavizado en tiempo y frecuencia
  const floor = Math.pow(10, -reduce / 20);
  const G = new Float32Array(nF * K);
  const prev = new Float64Array(K).fill(1), g = new Float64Array(K), gs = new Float64Array(K);
  // Potencia suavizada en el tiempo: el ruido fluctúa de un fotograma a otro y sus picos no deben pasar por voz.
  // Sube rápido (inicio de las palabras) y baja suave.
  for (let k = 0; k < K; k++) {
    let ps = P[k];
    for (let f = 1; f < nF; f++) {
      const i = f * K + k, p0 = P[i];
      ps = Math.max(p0 * 0.35 + ps * 0.65, Math.min(p0, ps * 4));
      P[i] = ps;
    }
  }
  await yieldNow();
  // Seguimiento del ruido (estadística de mínimos): en cada banda, el mínimo de los últimos ~2 s.
  // Así se adapta al ruido que sube y baja (compresores, ventiladores, tráfico) en vez de usar un único perfil.
  const Wn = Math.max(8, Math.round((2 * sr) / H));
  const M = new Float32Array(nF * K);
  {
    const col = new Float64Array(nF), pre = new Float64Array(nF), suf = new Float64Array(nF);
    for (let k = 0; k < K; k++) {
      for (let f = 0; f < nF; f++) col[f] = P[f * K + k];
      for (let f = 0; f < nF; f++) pre[f] = f % Wn === 0 ? col[f] : Math.min(pre[f - 1], col[f]);
      for (let f = nF - 1; f >= 0; f--) suf[f] = f === nF - 1 || (f + 1) % Wn === 0 ? col[f] : Math.min(suf[f + 1], col[f]);
      for (let f = 0; f < nF; f++) {
        const a = dnClamp(f - (Wn >> 1), 0, Math.max(0, nF - Wn)), b = Math.min(nF - 1, a + Wn - 1);
        M[f * K + k] = Math.min(suf[a], pre[b]);
      }
    }
  }
  await yieldNow();
  for (let f = 0; f < nF; f++) {
    for (let k = 0; k < K; k++) {
      const p = P[f * K + k];
      // ruido en este momento: el mínimo reciente (corregido, porque el mínimo queda por debajo de la media),
      // nunca menos que el perfil global ni más de 10 dB por encima de él (para no comerse la voz)
      const nk = Math.min(noise[k] * 10, Math.max(noise[k], M[f * K + k] * 1.8));
      const s = p > 0 ? 1 - (over * nk) / p : 0;
      g[k] = Math.max(floor, Math.sqrt(Math.max(0, s)));
    }
    // frecuencia: dos pasadas [¼ ½ ¼]
    for (let pass = 0; pass < 2; pass++) {
      for (let k = 0; k < K; k++) gs[k] = 0.25 * g[Math.max(0, k - 1)] + 0.5 * g[k] + 0.25 * g[Math.min(K - 1, k + 1)];
      g.set(gs);
    }
    // tiempo: sube rápido (no corta el inicio de las palabras) y baja despacio (sin burbujas)
    for (let k = 0; k < K; k++) {
      const v = g[k] > prev[k] ? prev[k] + (g[k] - prev[k]) * 0.7 : prev[k] * 0.75 + g[k] * 0.25;
      prev[k] = v;
      G[f * K + k] = v;
    }
    if (f % 1000 === 0) { onProgress(0.4 + 0.1 * (f / nF)); await yieldNow(); }
  }

  // 3) Reconstrucción por suma solapada
  const outL = new Float32Array(len), outR = two ? new Float32Array(len) : null;
  const norm = new Float32Array(len);
  for (let f = 0; f < nF; f++) {
    load(f);
    for (let k = 0; k < K; k++) {
      const v = G[f * K + k];
      re[k] *= v; im[k] *= v;
      if (k > 0 && k < N / 2) { re[N - k] *= v; im[N - k] *= v; }
    }
    fft(re, im, true);
    const o = f * H - N;
    for (let i = 0; i < N; i++) {
      const s = o + i;
      if (s < 0 || s >= len) continue;
      outL[s] += re[i] * win[i];
      if (two) outR[s] += im[i] * win[i];
      norm[s] += win[i] * win[i];
    }
    if (f % 400 === 0) { onProgress(0.5 + 0.5 * (f / nF)); await yieldNow(); }
  }
  for (let s = 0; s < len; s++) {
    const n = norm[s] > 1e-6 ? norm[s] : 1;
    outL[s] /= n; if (two) outR[s] /= n;
  }
  onProgress(1);
  return { channels: two ? [outL, outR] : [outL], noiseDb, profileFrames: nq, debug: opts.debug ? { G, P, M, noise, K, H, N } : undefined };
}

// AudioBuffer → AudioBuffer sin ruido
async function denoiseAudioBuffer(buf, opts = {}) {
  const chs = [];
  for (let c = 0; c < Math.min(2, buf.numberOfChannels); c++) chs.push(buf.getChannelData(c));
  const r = await denoiseChannels(chs, buf.sampleRate, opts);
  const out = new AudioBuffer({ length: buf.length, numberOfChannels: r.channels.length, sampleRate: buf.sampleRate });
  r.channels.forEach((a, c) => out.copyToChannel(a, c));
  return { buffer: out, noiseDb: r.noiseDb };
}

// ---------- Editor de video: «Reducir ruido de fondo…» ----------
// No toca el archivo original: crea una copia limpia (WAV) y la usa en el clip.
//  - Clip de audio: pasa a usar la copia limpia.
//  - Clip de video: su sonido se silencia y la voz limpia va a una pista de audio, alineada con el video.

async function denoiseClipDialog(c) {
  const m = findMedia(c?.mediaId);
  if (!m || (c.kind !== 'audio' && c.kind !== 'video')) { toast('Selecciona un clip de audio o de video'); return; }
  const buf = await decodeMediaAudio(m, new OfflineAudioContext(1, 1, 48000));
  if (!buf) { toast('Este clip no tiene sonido'); return; }
  let player = null;
  const stopPreview = () => { try { player?.stop(); } catch (e) { /* ya parado */ } player = null; };
  // Fragmento de prueba: 6 s desde donde empieza el clip
  const excerpt = () => {
    const sr = buf.sampleRate, s0 = Math.floor(clamp(c.in || 0, 0, Math.max(0, buf.duration - 1)) * sr), n = Math.min(buf.length - s0, sr * 6);
    const b = new AudioBuffer({ length: Math.max(1, n), numberOfChannels: Math.min(2, buf.numberOfChannels), sampleRate: sr });
    for (let ch = 0; ch < b.numberOfChannels; ch++) b.copyToChannel(buf.getChannelData(ch).subarray(s0, s0 + n), ch);
    return b;
  };
  const play = (b) => { stopPreview(); AudioEng.resume(); const src = AudioEng.ctx.createBufferSource(); src.buffer = b; src.connect(AudioEng.ctx.destination); src.start(); player = src; };
  const v = await Dialog.prompt({
    title: '🔇 Reducir ruido de fondo',
    width: 470,
    fields: [
      { type: 'info', html: '<p>Quita el ruido constante de fondo (ventilador, aire acondicionado, zumbido, calle) y deja la voz igual.</p><p class="muted">Aprende cómo suena el ruido en las pausas, así que funciona mejor si la grabación tiene algún silencio. El archivo original no se modifica: se crea una copia limpia.</p>' },
      { type: 'select', key: 'preset', label: 'Intensidad', options: Object.entries(DENOISE_PRESETS).map(([k, p]) => [k, p.name]), value: 'media' },
      { type: 'button', label: '▶ Escuchar original (6 s)', onClick: () => play(excerpt()) },
      { type: 'button', label: '▶ Escuchar sin ruido (6 s)', onClick: async (vals, _set, b) => {
        b.disabled = true;
        try { const r = await denoiseAudioBuffer(excerpt(), DENOISE_PRESETS[vals.preset]); play(r.buffer); } finally { b.disabled = false; }
      } },
      { type: 'button', label: '■ Parar', onClick: () => stopPreview() },
    ],
  });
  stopPreview();
  if (!v) return;
  const preset = DENOISE_PRESETS[v.preset] || DENOISE_PRESETS.media;
  let r;
  try {
    r = await denoiseAudioBuffer(buf, { ...preset, onProgress: (p) => UI.setMsg(`Reduciendo el ruido… ${Math.round(p * 100)} %`) });
  } finally { UI.setMsg(''); }
  const wav = encodeWav(r.buffer);
  const base = (m.name || 'Audio').replace(/\.[^.]+$/, '');
  const name = `${base} (sin ruido).wav`;
  let info;
  if (window.api?.saveRecording) {
    const dir = m.path ? m.path.replace(/[\/][^\/]+$/, '') : Video.file?.path ? Video.file.path.replace(/[\/][^\/]+$/, '') : null;
    const p = await window.api.saveRecording(new Uint8Array(await wav.arrayBuffer()), dir, name);
    info = { name: p.split(/[\\/]/).pop(), path: p, url: mediaUrlFromPath(p), kind: 'audio' };
  } else {
    info = { name, url: URL.createObjectURL(wav), kind: 'audio' };
  }
  const [m2] = await addMediaFiles([info]);
  if (!m2) throw new Error('No se pudo añadir el audio limpio');
  const TIMING = ['in', 'duration', 'speed', 'ramp', 'reverse', 'keepPitch', 'volume', 'fadeIn', 'fadeOut'];
  let where;
  if (c.kind === 'audio') {
    c.mediaId = m2.id;
    where = 'El clip ya usa el audio limpio.';
  } else {
    const tr = Voice.voiceTrack(c.start, c.duration);
    const a = addClipFromMedia(m2.id, tr.id, c.start);
    if (!a) throw new Error('No se pudo colocar el audio limpio');
    for (const key of TIMING) if (c[key] !== undefined) a[key] = structuredClone(c[key]);
    // el sonido de un video puede ser más corto que su imagen
    if (!hasSpeedFx(a)) a.duration = Math.max(minClipDur(), Math.min(a.duration, m2.duration - (a.in || 0)));
    c.volume = 0;
    where = `El sonido del video se silenció y la voz limpia está en la pista «${tr.name}».`;
  }
  vCommit('Reducir ruido');
  VideoUI.refreshAll();
  VEngine.syncMedia(true);
  toast(`Ruido reducido (${preset.name.toLowerCase()}). ${where}${info.path ? ' Copia guardada en ' + info.path.replace(/[\/][^\/]+$/, '') : ''}`, 6000);
}

if (typeof module !== 'undefined') module.exports = { denoiseChannels, DENOISE_PRESETS };
