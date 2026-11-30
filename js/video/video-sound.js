'use strict';
// Música y efectos de sonido generados por síntesis: todo es original, sin derechos de terceros.
// Se generan con OfflineAudioContext, se convierten a WAV y se usan como cualquier audio importado.
// En el proyecto solo se guardan los parámetros; al abrirlo se vuelven a generar (mismo resultado).

const SR = 44100;
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function encodeWav(buffer) {
  const nch = buffer.numberOfChannels, len = buffer.length, sr = buffer.sampleRate;
  const bytes = 44 + len * nch * 2;
  const ab = new ArrayBuffer(bytes);
  const v = new DataView(ab);
  let o = 0;
  const ws = (s) => { for (const ch of s) v.setUint8(o++, ch.charCodeAt(0)); };
  const u32 = (x) => { v.setUint32(o, x, true); o += 4; };
  const u16 = (x) => { v.setUint16(o, x, true); o += 2; };
  ws('RIFF'); u32(bytes - 8); ws('WAVE'); ws('fmt '); u32(16); u16(1); u16(nch); u32(sr); u32(sr * nch * 2); u16(nch * 2); u16(16);
  ws('data'); u32(len * nch * 2);
  const chans = [];
  for (let c = 0; c < nch; c++) chans.push(buffer.getChannelData(c));
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < nch; c++) {
      const s = Math.max(-1, Math.min(1, chans[c][i]));
      v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([ab], { type: 'audio/wav' });
}

// Imagen de la forma de onda (para la línea de tiempo).
function waveformImage(buffer) {
  const dur = buffer.duration;
  const pps = Math.min(50, 30000 / Math.max(dur, 0.01));
  const w = Math.max(1, Math.ceil(dur * pps)), h = 48;
  const d0 = buffer.getChannelData(0);
  const d1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : d0;
  const step = buffer.length / w;
  const vals = new Float32Array(w);
  let peak = 1e-4;
  for (let i = 0; i < w; i++) {
    const s = Math.floor(i * step), e = Math.min(buffer.length, Math.floor((i + 1) * step));
    const inc = Math.max(1, Math.floor((e - s) / 256));
    let m = 0;
    for (let j = s; j < e; j += inc) { const a = Math.max(Math.abs(d0[j]), Math.abs(d1[j])); if (a > m) m = a; }
    vals[i] = m;
    if (m > peak) peak = m;
  }
  const c = createCanvas(w, h);
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(200,255,215,.85)';
  for (let i = 0; i < w; i++) {
    const a = Math.min(1, vals[i] / peak) * (h / 2 - 2);
    x.fillRect(i, h / 2 - a, 1, Math.max(1, a * 2));
  }
  return { wave: c.toDataURL('image/png'), wavePps: pps };
}

// ---------- Instrumentos ----------

class SynthKit {
  constructor(ctx, rng, reverb = 0.25) {
    this.ctx = ctx;
    this.rng = rng;
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const nd = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) nd[i] = rng() * 2 - 1;
    this.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    this.master.connect(comp);
    comp.connect(ctx.destination);
    this.dry = ctx.createGain();
    this.dry.connect(this.master);
    // Reverberación con respuesta al impulso generada
    const rl = Math.ceil(ctx.sampleRate * 2.6);
    const ir = ctx.createBuffer(2, rl, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < rl; i++) d[i] = (rng() * 2 - 1) * Math.pow(1 - i / rl, 3.2);
    }
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    this.revSend = ctx.createGain();
    const revOut = ctx.createGain();
    revOut.gain.value = reverb;
    this.revSend.connect(conv);
    conv.connect(revOut);
    revOut.connect(this.master);
  }

  out(node, rev = 0.2, pan = 0) {
    let n = node;
    if (pan) { const p = this.ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); n.connect(p); n = p; }
    n.connect(this.dry);
    if (rev > 0) {
      // Envíos de reverberación compartidos (muchos menos nodos que uno por nota)
      const key = Math.round(rev * 20) / 20;
      this.sends ||= new Map();
      let g = this.sends.get(key);
      if (!g) { g = this.ctx.createGain(); g.gain.value = key; g.connect(this.revSend); this.sends.set(key, g); }
      n.connect(g);
    }
  }

  // Reproduce una muestra pregenerada (percusión), mucho más rápido que sintetizarla cada vez.
  play(name, t, gain = 1, rev = 0.1, pan = 0) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.samples[name];
    const g = this.ctx.createGain();
    g.gain.value = gain;
    s.connect(g);
    this.out(g, rev, pan);
    s.start(t);
  }

  osc(type, freq, t, o = {}) {
    const { dur = 0.3, vol = 0.3, attack = 0.005, release = 0.08, decay = null, detune = 0, filter = null, q = 1, rev = 0.2, pan = 0, freqEnd = null, glide = null } = o;
    const c = this.ctx;
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t + (glide ?? dur));
    if (detune) osc.detune.value = detune;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    let end;
    if (decay != null) {
      g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
      end = t + attack + decay + 0.02;
    } else {
      g.gain.setValueAtTime(vol, Math.max(t + attack, t + dur - release));
      g.gain.linearRampToValueAtTime(0, t + dur);
      end = t + dur + 0.02;
    }
    let n = osc;
    if (filter) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; f.Q.value = q; osc.connect(f); n = f; }
    n.connect(g);
    this.out(g, rev, pan);
    osc.start(t);
    osc.stop(end);
  }

  noise(t, o = {}) {
    const { dur = 0.1, vol = 0.3, type = 'highpass', freq = 1000, q = 0.7, attack = 0.001, decay = 0.1, rev = 0.1, pan = 0, freqEnd = null } = o;
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    s.connect(f); f.connect(g);
    this.out(g, rev, pan);
    s.start(t, this.rng() * 1.5);
    s.stop(t + attack + decay + 0.02);
  }

  // Percusión
  kick(t, vol = 0.9) {
    if (this.samples) return this.play('kick', t, vol / 0.9, 0);
    this.osc('sine', 150, t, { vol, attack: 0.002, decay: 0.4, freqEnd: 45, glide: 0.12, rev: 0 });
    this.noise(t, { vol: vol * 0.2, freq: 3000, decay: 0.01, rev: 0 });
  }
  snare(t, vol = 0.45) {
    if (this.samples) return this.play('snare', t, vol / 0.45, 0.15);
    this.noise(t, { vol, freq: 1800, decay: 0.16, rev: 0.15 });
    this.osc('triangle', 190, t, { vol: vol * 0.6, decay: 0.08, rev: 0.1 });
  }
  clap(t, vol = 0.45) {
    if (this.samples) return this.play('clap', t, vol / 0.45, 0.25);
    for (const k of [0, 0.011, 0.022]) this.noise(t + k, { vol: vol * 0.7, type: 'bandpass', freq: 1400, q: 1.2, decay: k === 0.022 ? 0.18 : 0.02, rev: 0.25 });
  }
  hat(t, vol = 0.15, open = false) {
    if (this.samples) return this.play(open ? 'ohat' : 'hat', t, vol / 0.15, 0.05);
    this.noise(t, { vol, freq: 8000, decay: open ? 0.25 : 0.04, rev: 0.05, pan: (this.rng() - 0.5) * 0.4 });
  }
  crash(t, vol = 0.22) {
    if (this.samples) return this.play('crash', t, vol / 0.22, 0.3);
    this.noise(t, { vol, freq: 5000, decay: 1.8, rev: 0.3 });
  }
  taiko(t, vol = 0.9) {
    if (this.samples) return this.play('taiko', t, vol / 0.9, 0.35);
    this.osc('sine', 95, t, { vol, attack: 0.003, decay: 0.7, freqEnd: 52, glide: 0.25, rev: 0.35 });
    this.noise(t, { vol: vol * 0.5, type: 'lowpass', freq: 500, decay: 0.18, rev: 0.3 });
  }
  // Tonales
  bass(m, t, dur, vol = 0.3, type = 'sawtooth', cutoff = 500) {
    this.osc(type, mtof(m), t, { dur, vol, attack: 0.01, release: 0.05, filter: cutoff, q: 2, rev: 0.02 });
  }
  pad(notes, t, dur, vol = 0.05, cutoff = 1500, attack = 0.6) {
    for (const m of notes) for (const det of [-8, 8]) {
      this.osc('sawtooth', mtof(m), t, { dur, vol, attack, release: Math.min(1.2, dur * 0.4), filter: cutoff, q: 0.5, detune: det, rev: 0.5, pan: det < 0 ? -0.3 : 0.3 });
    }
  }
  piano(m, t, vol = 0.2, decay = 1.4) {
    this.osc('triangle', mtof(m), t, { vol, attack: 0.004, decay, rev: 0.3 });
    this.osc('sine', mtof(m) * 2, t, { vol: vol * 0.35, attack: 0.004, decay: decay * 0.5, rev: 0.3 });
  }
  pluck(m, t, vol = 0.16, decay = 0.35) {
    this.osc('square', mtof(m), t, { vol, attack: 0.003, decay, filter: 2200, q: 1, rev: 0.25 });
  }
  bell(m, t, vol = 0.1, decay = 2) {
    this.osc('sine', mtof(m), t, { vol, attack: 0.002, decay, rev: 0.45 });
    this.osc('sine', mtof(m) * 2.76, t, { vol: vol * 0.4, attack: 0.002, decay: decay * 0.4, rev: 0.45 });
  }
  lead(m, t, dur, vol = 0.1) {
    this.osc('square', mtof(m), t, { dur, vol, attack: 0.02, release: 0.1, filter: 2800, rev: 0.35 });
    this.osc('sawtooth', mtof(m), t, { dur, vol: vol * 0.5, attack: 0.02, release: 0.1, filter: 1800, detune: 7, rev: 0.35 });
  }
  riser(t, dur, vol = 0.15) {
    this.noise(t, { dur, vol, type: 'bandpass', freq: 300, freqEnd: 6000, q: 1.5, attack: dur, decay: 0.15, rev: 0.4 });
  }
  crackle(t0, dur, vol = 0.05) {
    const n = Math.floor(dur * 7);
    for (let i = 0; i < n; i++) {
      this.noise(t0 + this.rng() * dur, { vol: vol * (0.3 + this.rng()), freq: 2000 + this.rng() * 4000, decay: 0.002 + this.rng() * 0.004, rev: 0 });
    }
    this.noise(t0, { vol: vol * 0.25, type: 'bandpass', freq: 5000, attack: 0.5, decay: dur, rev: 0 });
  }
}

async function renderOffline(dur, fn, seed = 1, reverb = 0.25, samples = null) {
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(dur * SR)), SR);
  const k = new SynthKit(ctx, mulberry32(seed), reverb);
  k.samples = samples;
  fn(k, ctx);
  return ctx.startRendering();
}

// Muestras de percusión (sin reverberación; la pone la mezcla final).
let drumSamples = null;
async function getDrumSamples() {
  if (drumSamples) return drumSamples;
  const mk = (dur, fn) => renderOffline(dur, fn, 99, 0);
  const [kick, snare, clap, hat, ohat, crash, taiko] = await Promise.all([
    mk(0.5, (k) => k.kick(0)), mk(0.3, (k) => k.snare(0)), mk(0.3, (k) => k.clap(0)),
    mk(0.1, (k) => k.hat(0)), mk(0.35, (k) => k.hat(0, 0.15, true)), mk(2, (k) => k.crash(0)), mk(0.9, (k) => k.taiko(0)),
  ]);
  drumSamples = { kick, snare, clap, hat, ohat, crash, taiko };
  return drumSamples;
}

// Iguala el volumen: lleva el pico al nivel indicado.
function normalizeBuffer(buffer, target = 0.89) {
  let peak = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; }
  }
  if (peak < 1e-5) return buffer;
  const g = target / peak;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] *= g;
  }
  return buffer;
}

// ---------- Música ----------

const NOTE_NAMES = ['Do', 'Do#', 'Re', 'Mi♭', 'Mi', 'Fa', 'Fa#', 'Sol', 'La♭', 'La', 'Si♭', 'Si'];

const MUSIC_STYLES = {
  alegre: { name: 'Alegre', icon: '☀', bpm: 118, mode: 'major', prog: [0, 4, 5, 3], drums: 'pop', bass: 'eighths', chords: 'piano-stabs', melody: 'pluck' },
  relajado: { name: 'Relajado (lo-fi)', icon: '☕', bpm: 80, mode: 'major', prog: [1, 4, 0, 5], sevenths: true, drums: 'lofi', bass: 'roots', chords: 'piano-soft', melody: 'bell-sparse', crackle: true },
  epico: { name: 'Épico', icon: '⚔', bpm: 88, mode: 'minor', prog: [0, 5, 2, 6], drums: 'epic', bass: 'roots-long', chords: 'strings', melody: 'lead-slow', risers: true },
  electronica: { name: 'Electrónica', icon: '⚡', bpm: 124, mode: 'minor', prog: [0, 5, 2, 6], drums: 'four', bass: 'offbeat', chords: 'pad', melody: 'arp', risers: true },
  corporativo: { name: 'Corporativo', icon: '💼', bpm: 108, mode: 'major', prog: [0, 3, 5, 4], drums: 'soft', bass: 'roots', chords: 'piano-arp', melody: null, extraPad: true },
  suspenso: { name: 'Suspenso', icon: '🕯', bpm: 70, mode: 'minor', prog: [0, 0, 5, 4], drums: 'heartbeat', bass: 'drone', chords: 'pad-dark', melody: 'bell-sparse' },
  infantil: { name: 'Infantil', icon: '🎈', bpm: 122, mode: 'major', prog: [0, 3, 4, 0], drums: 'claps', bass: 'bouncy', chords: 'pluck-stabs', melody: 'bell' },
  ambiente: { name: 'Ambiental', icon: '🌙', bpm: 72, mode: 'major', prog: [0, 3, 5, 3], sevenths: true, drums: null, bass: 'roots-long', chords: 'pad', melody: 'bell-sparse' },
};

async function renderMusic(p) {
  const S = MUSIC_STYLES[p.style] || MUSIC_STYLES.alegre;
  const duration = clamp(p.duration, 3, 600);
  const samples = await getDrumSamples();
  return renderOffline(duration, (k) => {
    const rng = k.rng;
    const beat = 60 / p.bpm, bar = beat * 4;
    const scale = S.mode === 'major' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10];
    const root = 48 + (p.key || 0);
    const deg = (d, oct = 0) => { const o = Math.floor(d / 7), i = ((d % 7) + 7) % 7; return root + scale[i] + 12 * (o + oct); };
    const chordOf = (d) => (S.sevenths ? [0, 2, 4, 6] : [0, 2, 4]).map((x) => deg(d + x));
    const fadeStart = Math.max(0, duration - 2.5);
    k.master.gain.setValueAtTime(0.0001, 0);
    k.master.gain.linearRampToValueAtTime(0.9, Math.min(1, duration / 4));
    k.master.gain.setValueAtTime(0.9, fadeStart);
    k.master.gain.linearRampToValueAtTime(0.0001, duration);
    const intro = S.drums ? 2 : 0;
    const makeMotif = () => {
      const notes = [];
      for (let s = 0; s < 8; s++) if (rng() < (s % 2 === 0 ? 0.6 : 0.3)) notes.push({ s, idx: Math.floor(rng() * 3), oct: rng() < 0.25 ? 1 : 0 });
      if (!notes.length) notes.push({ s: 0, idx: 0, oct: 0 });
      return notes;
    };
    const motA = makeMotif(), motB = makeMotif();
    const nBars = Math.ceil(duration / bar);
    for (let b = 0; b < nBars; b++) {
      const t0 = b * bar;
      const ch = chordOf(S.prog[b % S.prog.length]);
      const rootNote = ch[0] - 12;
      const section = Math.floor(b / 8) % 2;
      const last = b === nBars - 1;
      const at = (beats) => t0 + beats * beat;

      // Acordes
      switch (S.chords) {
        case 'piano-stabs': for (const x of [0, 1.5, 2, 3.5]) ch.forEach((m) => k.piano(m + 12, at(x), 0.09, 0.5)); break;
        case 'piano-soft':
          ch.forEach((m, i) => k.piano(m + 12, at(0) + i * 0.03, 0.11, 2.4));
          ch.forEach((m, i) => k.piano(m + 12, at(2.5) + i * 0.03, 0.06, 1.6));
          break;
        case 'strings': k.pad(ch.map((m) => m + 12), t0, bar + 0.3, 0.035, 2400, 1.0); k.pad([ch[0]], t0, bar + 0.3, 0.04, 900, 1.0); break;
        case 'pad': k.pad(ch.map((m) => m + 12), t0, bar + 0.2, 0.035, 1700, 0.4); break;
        case 'pad-dark': k.pad(ch, t0, bar + 0.4, 0.045, 700, 1.5); break;
        case 'piano-arp': {
          const pat = [0, 1, 2, 1, 0, 1, 2, 3];
          pat.forEach((i, s) => k.piano(ch[i % ch.length] + 12 + (i === 3 ? 12 : 0), at(s / 2), 0.1, 0.9));
          break;
        }
        case 'pluck-stabs': for (const x of [0, 1, 2, 3]) ch.forEach((m) => k.pluck(m + 12, at(x) + (x % 2 ? beat / 2 : 0), 0.05, 0.25)); break;
        default: break;
      }
      if (S.extraPad || (section === 1 && S.chords !== 'pad' && S.chords !== 'strings' && S.chords !== 'pad-dark')) {
        k.pad(ch.map((m) => m + 12), t0, bar + 0.2, 0.02, 1400, 0.8);
      }

      // Bajo
      switch (S.bass) {
        case 'eighths': for (let i = 0; i < 8; i++) k.bass(rootNote, at(i / 2), beat * 0.45, 0.2, 'sawtooth', 450); break;
        case 'roots': k.bass(rootNote, at(0), beat * 1.8, 0.25, 'triangle', 600); k.bass(rootNote, at(2), beat * 1.8, 0.22, 'triangle', 600); break;
        case 'roots-long': k.bass(rootNote, t0, bar, 0.25, 'sawtooth', 300); break;
        case 'offbeat': for (let i = 0; i < 4; i++) k.bass(rootNote, at(i + 0.5), beat * 0.4, 0.22, 'sawtooth', 700); break;
        case 'drone': k.bass(rootNote - 12, t0, bar + 0.1, 0.3, 'triangle', 300); break;
        case 'bouncy': for (let i = 0; i < 4; i++) k.bass(i % 2 ? deg(S.prog[b % S.prog.length] + 4, -1) : rootNote, at(i), beat * 0.4, 0.25, 'triangle', 900); break;
        default: break;
      }

      // Batería
      if (S.drums && b >= intro && !last) {
        const fill = b % 8 === 7;
        switch (S.drums) {
          case 'pop':
            k.kick(at(0)); k.kick(at(2));
            k.snare(at(1)); k.snare(at(3));
            for (let i = 0; i < 8; i++) k.hat(at(i / 2), i % 2 ? 0.08 : 0.13);
            if (fill) for (let i = 0; i < 4; i++) k.snare(at(3 + i / 4), 0.25);
            break;
          case 'lofi':
            k.kick(at(0), 0.7); k.kick(at(2.5), 0.6);
            k.snare(at(1), 0.3); k.snare(at(3), 0.3);
            for (let i = 0; i < 8; i++) k.hat(at(i / 2) + (i % 2 ? beat * 0.12 : 0), 0.07);
            break;
          case 'epic':
            k.taiko(at(0)); k.taiko(at(2), 0.7); k.taiko(at(3), 0.5); k.taiko(at(3.5), 0.5);
            if (section === 1) { k.taiko(at(1), 0.6); k.taiko(at(1.5), 0.4); }
            if (b % 8 === 0) k.crash(at(0));
            break;
          case 'four':
            for (let i = 0; i < 4; i++) { k.kick(at(i)); k.hat(at(i + 0.5), 0.12, true); }
            k.clap(at(1)); k.clap(at(3));
            for (let i = 0; i < 16; i++) k.hat(at(i / 4), 0.04);
            if (b % 8 === 0) k.crash(at(0), 0.15);
            break;
          case 'soft':
            k.kick(at(0), 0.6); k.kick(at(2), 0.5);
            k.clap(at(1), 0.25); k.clap(at(3), 0.25);
            for (let i = 0; i < 8; i++) k.hat(at(i / 2), 0.06);
            break;
          case 'heartbeat':
            for (const x of [0, 2]) { k.kick(at(x), 0.5); k.kick(at(x + 0.3), 0.35); }
            break;
          case 'claps':
            k.kick(at(0), 0.6); k.kick(at(2), 0.6);
            k.clap(at(1), 0.35); k.clap(at(3), 0.35);
            for (let i = 0; i < 8; i++) k.hat(at(i / 2), 0.06);
            break;
          default: break;
        }
      }
      if (S.risers && b % 8 === 7 && !last) k.riser(t0, bar, 0.12);

      // Melodía
      if (S.melody && b >= Math.max(intro, 1) && !last) {
        const mot = section === 0 ? motA : motB;
        switch (S.melody) {
          case 'pluck': for (const n of mot) k.pluck(ch[n.idx] + 24 + 12 * n.oct, at(n.s / 2), 0.11, 0.3); break;
          case 'bell': for (const n of mot) k.bell(ch[n.idx] + 24 + 12 * n.oct, at(n.s / 2), 0.07, 1.0); break;
          case 'bell-sparse': for (const n of mot) if (n.s % 4 === 0) k.bell(ch[n.idx] + 24 + 12 * n.oct, at(n.s / 2), 0.06, 2.5); break;
          case 'lead-slow': if (section === 1 || b >= 4) for (const n of mot) if (n.s % 4 === 0) k.lead(ch[n.idx] + 24, at(n.s / 2), beat * 2, 0.06); break;
          case 'arp': if (b >= intro + 2) for (let i = 0; i < 16; i++) k.pluck(ch[[0, 1, 2, 1][i % 4]] + 24, at(i / 4), 0.05, 0.14); break;
          default: break;
        }
      }
      if (last) ch.forEach((m) => k.piano(m + 12, t0, 0.1, 3));
    }
    if (S.crackle) k.crackle(0, duration, 0.05);
  }, p.seed || 1, 0.25, samples);
}

// ---------- Efectos de sonido ----------

const SFX = [
  { id: 'whoosh', name: 'Whoosh', icon: '💨', dur: 1, fn: (k) => k.noise(0.02, { dur: 0.75, vol: 0.55, type: 'bandpass', freq: 300, freqEnd: 3500, q: 1.2, attack: 0.45, decay: 0.35, rev: 0.2 }) },
  { id: 'pop', name: 'Pop', icon: '🫧', dur: 0.4, fn: (k) => { k.osc('sine', 300, 0, { vol: 0.6, decay: 0.12, freqEnd: 1000, glide: 0.06, rev: 0.05 }); k.noise(0, { vol: 0.2, freq: 3000, decay: 0.01 }); } },
  { id: 'click', name: 'Clic', icon: '🖱', dur: 0.2, fn: (k) => { k.noise(0, { vol: 0.5, freq: 3000, decay: 0.015, rev: 0 }); k.osc('square', 2000, 0, { vol: 0.08, decay: 0.02, rev: 0 }); } },
  { id: 'ding', name: 'Ding', icon: '🔔', dur: 2.6, fn: (k) => k.bell(84, 0, 0.35, 2.2) },
  { id: 'notify', name: 'Notificación', icon: '📳', dur: 1.5, fn: (k) => { k.bell(81, 0, 0.3, 0.6); k.bell(88, 0.15, 0.3, 1); } },
  { id: 'success', name: 'Éxito', icon: '🏆', dur: 2, fn: (k) => { [72, 76, 79, 84].forEach((m, i) => k.piano(m, i * 0.08, 0.3, 0.9)); k.bell(96, 0.32, 0.15, 1.4); } },
  { id: 'error', name: 'Error', icon: '❌', dur: 0.7, fn: (k) => { k.osc('square', 220, 0, { dur: 0.15, vol: 0.15, filter: 1200, rev: 0.05 }); k.osc('square', 185, 0.18, { dur: 0.32, vol: 0.15, filter: 1200, rev: 0.05 }); } },
  { id: 'coin', name: 'Moneda', icon: '🪙', dur: 0.7, fn: (k) => { k.osc('square', 988, 0, { dur: 0.08, vol: 0.13, rev: 0.1 }); k.osc('square', 1319, 0.08, { vol: 0.13, decay: 0.4, rev: 0.15 }); } },
  { id: 'laser', name: 'Láser', icon: '🔫', dur: 0.5, fn: (k) => k.osc('sawtooth', 1800, 0, { dur: 0.35, vol: 0.25, decay: 0.35, freqEnd: 120, glide: 0.33, filter: 4000, rev: 0.15 }) },
  { id: 'impact', name: 'Impacto', icon: '💥', dur: 2.4, fn: (k) => { k.osc('sine', 90, 0, { vol: 0.95, decay: 1.2, freqEnd: 30, glide: 1, rev: 0.4 }); k.noise(0, { vol: 0.6, type: 'lowpass', freq: 800, decay: 0.4, rev: 0.4 }); } },
  { id: 'explosion', name: 'Explosión', icon: '🧨', dur: 3.2, fn: (k) => { k.noise(0, { dur: 2.2, vol: 0.95, type: 'lowpass', freq: 1500, freqEnd: 150, decay: 2.2, rev: 0.35 }); k.osc('sine', 60, 0, { vol: 0.7, decay: 1.8, freqEnd: 25, glide: 1.5, rev: 0.2 }); k.crackle(0.1, 1.5, 0.2); } },
  { id: 'riser', name: 'Subida', icon: '📈', dur: 3.1, fn: (k) => { k.riser(0, 2.8, 0.35); k.osc('sawtooth', 200, 0, { dur: 2.9, vol: 0.06, attack: 2.6, release: 0.2, freqEnd: 1600, glide: 2.8, filter: 3000, rev: 0.3 }); } },
  { id: 'downer', name: 'Bajada', icon: '📉', dur: 2.5, fn: (k) => { k.noise(0, { dur: 2, vol: 0.35, type: 'bandpass', freq: 5000, freqEnd: 200, q: 1.5, attack: 0.02, decay: 2, rev: 0.4 }); k.osc('sawtooth', 1600, 0, { vol: 0.06, decay: 2, freqEnd: 80, glide: 2, filter: 3000, rev: 0.3 }); } },
  { id: 'heartbeat', name: 'Latido', icon: '❤', dur: 1.9, fn: (k) => { k.kick(0, 0.8); k.kick(0.22, 0.6); k.kick(0.9, 0.8); k.kick(1.12, 0.6); } },
  { id: 'typing', name: 'Teclado', icon: '⌨', dur: 2.5, fn: (k) => { for (let i = 0; i < 18; i++) { const t = (i / 18) * 2.2 + k.rng() * 0.05; k.noise(t, { vol: 0.3 + k.rng() * 0.2, freq: 2500, decay: 0.02, rev: 0.02 }); k.noise(t, { vol: 0.25, type: 'bandpass', freq: 600, decay: 0.03, rev: 0 }); } } },
  { id: 'applause', name: 'Aplausos', icon: '👏', dur: 3.8, fn: (k) => { for (let i = 0; i < 260; i++) { const t = 0.05 + k.rng() * 3.2; const env = Math.sin((Math.PI * t) / 3.3) ** 0.6; k.noise(t, { vol: (0.06 + k.rng() * 0.07) * env, type: 'bandpass', freq: 1000 + k.rng() * 1500, q: 1, decay: 0.03, rev: 0.2, pan: k.rng() * 1.6 - 0.8 }); } } },
  { id: 'drumroll', name: 'Redoble', icon: '🥁', dur: 3.8, fn: (k) => { for (let t = 0; t < 2; t += 0.045) k.snare(t, 0.06 + (t / 2) * 0.32); k.crash(2.05, 0.35); k.kick(2.05, 0.9); } },
  { id: 'glitch', name: 'Glitch', icon: '📺', dur: 0.9, fn: (k) => { let t = 0; for (let i = 0; i < 14; i++) { const d = 0.02 + k.rng() * 0.04; if (k.rng() < 0.5) k.osc('square', 200 + k.rng() * 2800, t, { dur: d, vol: 0.12, release: 0.005, rev: 0 }); else k.noise(t, { vol: 0.3, freq: 500 + k.rng() * 4000, decay: d, rev: 0 }); t += d + k.rng() * 0.02; } } },
  { id: 'camera', name: 'Cámara', icon: '📷', dur: 0.5, fn: (k) => { k.noise(0, { vol: 0.6, freq: 4000, decay: 0.01, rev: 0.05 }); k.noise(0.09, { vol: 0.5, freq: 3000, decay: 0.012, rev: 0.05 }); k.noise(0.01, { vol: 0.2, type: 'bandpass', freq: 1500, decay: 0.12, rev: 0.05 }); } },
  { id: 'bubbles', name: 'Burbujas', icon: '🫧', dur: 1.6, fn: (k) => { for (let i = 0; i < 8; i++) { const f = 300 + k.rng() * 500; k.osc('sine', f, k.rng() * 1.2, { vol: 0.25, decay: 0.08, freqEnd: f * 2.5, glide: 0.06, rev: 0.15 }); } } },
  { id: 'clock', name: 'Tic-tac', icon: '⏱', dur: 4.2, fn: (k) => { for (let i = 0; i < 8; i++) { k.osc('sine', i % 2 ? 1500 : 1900, i * 0.5, { vol: 0.25, decay: 0.03, rev: 0.1 }); k.noise(i * 0.5, { vol: 0.15, type: 'bandpass', freq: 2500, decay: 0.02, rev: 0.05 }); } } },
  { id: 'magic', name: 'Magia', icon: '✨', dur: 2.6, fn: (k) => { const pent = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93]; for (let i = 0; i < 12; i++) k.bell(pent[Math.floor(k.rng() * pent.length)] + 12, i * 0.1 + k.rng() * 0.03, 0.08, 1.2); } },
];

function renderSfx(id) {
  const i = SFX.findIndex((s) => s.id === id);
  const def = SFX[i];
  if (!def) return Promise.reject(new Error('Efecto desconocido'));
  return renderOffline(def.dur, (k) => def.fn(k), i + 1, 0.3);
}

async function renderSynth(synth) {
  const buf = synth.type === 'music' ? await renderMusic(synth) : await renderSfx(synth.id);
  return normalizeBuffer(buf, synth.type === 'music' ? 0.85 : 0.89);
}

const synthCache = new Map(); // clave JSON -> {buffer, url}

async function synthAudio(synth) {
  const key = JSON.stringify(synth);
  let r = synthCache.get(key);
  if (!r) {
    const buffer = await renderSynth(synth);
    r = { buffer, url: URL.createObjectURL(encodeWav(buffer)) };
    synthCache.set(key, r);
  }
  return r;
}

function synthName(synth) {
  if (synth.type === 'sfx') return (SFX.find((s) => s.id === synth.id)?.name || 'Efecto') + '.wav';
  const S = MUSIC_STYLES[synth.style];
  return `Música ${S ? S.name : ''} · ${NOTE_NAMES[synth.key || 0]} ${synth.bpm} BPM #${synth.seed}.wav`;
}

// Devuelve el medio de la biblioteca para ese sonido (lo genera si hace falta).
async function getSynthMedia(synth) {
  const key = JSON.stringify(synth);
  const P = Video.project;
  let m = P.media.find((x) => x.synth && JSON.stringify(x.synth) === key);
  if (m && m.url) return m;
  UI.setMsg(synth.type === 'music' ? 'Generando música…' : 'Generando sonido…');
  if (synth.type === 'music' && !synthCache.has(key)) toast('Generando música… puede tardar unos segundos', 6000);
  try {
    const { buffer, url } = await synthAudio(synth);
    const w = waveformImage(buffer);
    if (m) {
      Object.assign(m, { url, missing: false, ...w });
    } else {
      m = { id: vid('m'), name: synthName(synth), kind: 'audio', url, path: null, data: null, duration: buffer.duration, width: 0, height: 0, thumb: null, synth, ...w };
      P.media.push(m);
      setVideoDirty(true);
    }
  } finally {
    UI.setMsg('');
  }
  VideoUI.renderLibrary();
  return m;
}

// Vuelve a generar los sonidos sintetizados de un proyecto abierto.
async function restoreSynthMedia() {
  const list = Video.project.media.filter((m) => m.synth && !m.url);
  for (const m of list) {
    try { await getSynthMedia(m.synth); } catch (e) { m.missing = true; console.error(e); }
  }
  if (list.length) {
    syncRuntime();
    VideoUI.refreshAll();
    VEngine.syncMedia(true);
    VEngine.requestRender();
  }
}

// Forma de onda de un audio importado (en segundo plano).
async function computeWaveform(m) {
  try {
    const res = await fetch(m.url);
    const buf = await res.arrayBuffer();
    if (buf.byteLength > 80 * 1024 * 1024) return;
    const audio = await new OfflineAudioContext(1, 1, SR).decodeAudioData(buf);
    Object.assign(m, waveformImage(audio));
    VideoUI.renderTimeline();
  } catch (e) { /* sin forma de onda */ }
}

// Pista de audio libre en [start, start+dur) (crea una si no hay).
function freeAudioTrack(start, dur) {
  const P = Video.project;
  for (const tr of P.tracks.filter((t) => t.type === 'audio')) {
    const busy = P.clips.some((c) => c.trackId === tr.id && c.start < start + dur && c.start + c.duration > start);
    if (!busy) return tr;
  }
  return addTrack('audio', false);
}

async function addSynthToTimeline(synth, start = Video.time, trackId = null) {
  const m = await getSynthMedia(synth);
  let tr = findTrack(trackId);
  if (!tr || tr.type !== 'audio') tr = freeAudioTrack(start, m.duration);
  const c = addClipFromMedia(m.id, tr.id, start);
  if (c && synth.type === 'music') {
    c.fadeOut = Math.min(2, c.duration / 4);
    c.volume = 0.6; // música de fondo, por debajo de voces y efectos
    vCommit('Música');
    VideoUI.renderTimeline();
    VideoUI.renderInspector();
  }
  return c;
}

// Reproductor de vista previa (fuera de la línea de tiempo)
let previewAudio = null;
function playPreview(url) {
  stopPreview();
  previewAudio = new Audio(url);
  previewAudio.play().catch(() => {});
}
function stopPreview() {
  if (previewAudio) { previewAudio.pause(); previewAudio = null; }
}
