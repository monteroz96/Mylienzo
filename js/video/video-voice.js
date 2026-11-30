'use strict';
// Grabación de voz con el micrófono (narración sobre el video).

const VOICE_OPTS = { playVideo: true, listen: false, countdown: true, clean: true, trim: true, normalize: true, autoSubs: false, deviceId: '' };

const Voice = {
  st: null, // estado mientras el panel está abierto

  get active() { return !!this.st; },

  async open() {
    if (this.st || exportState) return;
    if (!navigator.mediaDevices?.getUserMedia) { toast('Este sistema no permite usar el micrófono'); return; }
    VEngine.pause();
    stopPreview();
    this.st = { phase: 'idle' };
    this.buildPanel();
    await this.openStream();
  },

  buildPanel() {
    const o = VOICE_OPTS;
    const check = (key, label, onChange) => {
      const c = el('input', { type: 'checkbox' });
      c.checked = o[key];
      c.onchange = () => { o[key] = c.checked; onChange?.(); };
      return el('label', { class: 'check-label' }, c, label);
    };
    const devSel = el('select', { class: 'v-voice-dev' }, el('option', { value: '' }, 'Micrófono predeterminado'));
    devSel.onchange = () => { o.deviceId = devSel.value; this.openStream(); };
    const meterFill = el('div', { class: 'v-meter-fill' });
    const meterPeak = el('div', { class: 'v-meter-peak' });
    const status = el('div', { class: 'v-voice-status' }, 'Preparando micrófono…');
    const sub = el('div', { class: 'v-voice-sub' }, `Empieza en ${fmtTime(Video.time)} (posición del cursor)`);
    const recBtn = el('button', { class: 'btn primary v-rec-btn' }, '● Grabar');
    const cancelBtn = el('button', { class: 'btn' }, 'Cerrar');
    recBtn.onclick = () => this.toggle();
    cancelBtn.onclick = () => this.cancel();
    const panel = el('div', { class: 'dialog v-voice', style: 'width:430px' },
      el('header', {}, '🎙 Grabar voz'),
      el('div', { class: 'body' },
        el('div', { class: 'field' }, el('label', {}, 'Micrófono'), el('div', { class: 'ctl' }, devSel)),
        el('div', { class: 'field' }, el('label', {}, 'Nivel'), el('div', { class: 'ctl' }, el('div', { class: 'v-meter' }, meterFill, meterPeak))),
        status, sub,
        el('div', { class: 'v-voice-opts' },
          check('playVideo', 'Reproducir el video mientras grabo (para narrar sobre la imagen)'),
          check('listen', 'Oír el audio del proyecto mientras grabo (usa auriculares para evitar eco)'),
          check('countdown', 'Cuenta atrás de 3 segundos'),
          check('clean', 'Reducir ruido y eco del micrófono', () => this.openStream()),
          check('trim', 'Recortar el silencio al inicio y al final'),
          check('normalize', 'Ajustar el volumen automáticamente'),
          window.api?.sttTranscribe ? check('autoSubs', 'Crear subtítulos automáticamente al terminar') : null,
        ),
      ),
      el('footer', {}, cancelBtn, recBtn));
    const back = el('div', { class: 'dialog-backdrop v-voice-back' }, panel);
    document.body.append(back);
    Object.assign(this.st, { back, devSel, meterFill, meterPeak, status, sub, recBtn, cancelBtn });
  },

  async openStream() {
    const st = this.st;
    if (!st || st.phase === 'recording' || st.phase === 'countdown') return;
    this.closeStream();
    const o = VOICE_OPTS;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: o.deviceId ? { exact: o.deviceId } : undefined,
          echoCancellation: o.clean, noiseSuppression: o.clean, autoGainControl: o.clean, channelCount: 1,
        },
      });
      if (this.st !== st) { stream.getTracks().forEach((t) => t.stop()); return; }
      st.stream = stream;
      // Medidor de nivel
      st.meterCtx = new AudioContext();
      const src = st.meterCtx.createMediaStreamSource(stream);
      st.analyser = st.meterCtx.createAnalyser();
      st.analyser.fftSize = 1024;
      src.connect(st.analyser);
      st.peakHold = 0;
      const data = new Float32Array(st.analyser.fftSize);
      const draw = () => {
        if (this.st !== st || !st.analyser) return;
        st.analyser.getFloatTimeDomainData(data);
        let peak = 0, sum = 0;
        for (const v of data) { const a = Math.abs(v); if (a > peak) peak = a; sum += v * v; }
        const rms = Math.sqrt(sum / data.length);
        const lvl = (db) => clamp((db + 60) / 60, 0, 1);
        const r = lvl(20 * Math.log10(rms + 1e-8));
        st.peakHold = Math.max(lvl(20 * Math.log10(peak + 1e-8)), st.peakHold - 0.01);
        st.meterFill.style.width = (r * 100).toFixed(1) + '%';
        st.meterFill.style.background = peak > 0.95 ? '#ff5252' : peak > 0.7 ? '#ffc107' : '#4caf50';
        st.meterPeak.style.left = (st.peakHold * 100).toFixed(1) + '%';
        st.raf = requestAnimationFrame(draw);
      };
      draw();
      // Lista de micrófonos (los nombres aparecen tras dar permiso)
      const devs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
      st.devSel.innerHTML = '';
      st.devSel.append(el('option', { value: '' }, 'Micrófono predeterminado'));
      devs.filter((d) => d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications')
        .forEach((d, i) => st.devSel.append(el('option', { value: d.deviceId }, d.label || `Micrófono ${i + 1}`)));
      st.devSel.value = o.deviceId;
      if (st.devSel.value !== o.deviceId) { st.devSel.value = ''; o.deviceId = ''; }
      st.status.textContent = 'Listo. Habla para ver el nivel y pulsa Grabar (o Espacio).';
      st.status.className = 'v-voice-status';
      st.recBtn.disabled = false;
    } catch (e) {
      console.error(e);
      st.recBtn.disabled = true;
      st.status.className = 'v-voice-status error';
      st.status.textContent = e.name === 'NotFoundError' || e.name === 'OverconstrainedError'
        ? 'No se encontró ningún micrófono. Conecta uno y vuelve a abrir esta ventana.'
        : 'No se pudo usar el micrófono. En Windows revisa Configuración → Privacidad y seguridad → Micrófono, y permite el acceso a las aplicaciones de escritorio.';
    }
  },

  closeStream() {
    const st = this.st;
    if (!st) return;
    cancelAnimationFrame(st.raf);
    st.stream?.getTracks().forEach((t) => t.stop());
    st.meterCtx?.close().catch(() => {});
    st.stream = st.meterCtx = st.analyser = null;
  },

  toggle() {
    const st = this.st;
    if (!st) return;
    if (st.phase === 'idle') this.start();
    else if (st.phase === 'countdown') this.abortCountdown();
    else if (st.phase === 'recording') this.stop();
  },

  start() {
    const st = this.st;
    if (!st.stream) return;
    st.cancelled = false;
    st.recBtn.textContent = '■ Detener';
    st.recBtn.classList.add('recording');
    st.cancelBtn.textContent = 'Cancelar';
    if (!VOICE_OPTS.countdown) { this.beginRecording(); return; }
    st.phase = 'countdown';
    let n = 3;
    const tick = () => {
      if (this.st !== st || st.phase !== 'countdown') return;
      if (n === 0) { this.beginRecording(); return; }
      st.status.className = 'v-voice-status big';
      st.status.textContent = String(n--);
      st.cdTimer = setTimeout(tick, 1000);
    };
    tick();
  },

  abortCountdown() {
    const st = this.st;
    clearTimeout(st.cdTimer);
    st.phase = 'idle';
    st.recBtn.textContent = '● Grabar';
    st.recBtn.classList.remove('recording');
    st.cancelBtn.textContent = 'Cerrar';
    st.status.className = 'v-voice-status';
    st.status.textContent = 'Listo. Pulsa Grabar (o Espacio).';
  },

  beginRecording() {
    const st = this.st;
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
    st.chunks = [];
    st.rec = new MediaRecorder(st.stream, mime ? { mimeType: mime, audioBitsPerSecond: 160000 } : undefined);
    st.rec.ondataavailable = (e) => { if (e.data.size) st.chunks.push(e.data); };
    st.stopped = new Promise((r) => { st.rec.onstop = r; });
    st.rec.onstart = () => {
      st.startAt = Video.time;
      st.t0 = performance.now();
      if (VOICE_OPTS.playVideo && projectEnd() > Video.time + 0.05) {
        AudioEng.ensure();
        st.prevGain = AudioEng.out.gain.value;
        AudioEng.out.gain.value = VOICE_OPTS.listen ? 1 : 0;
        VEngine.play();
      }
    };
    st.phase = 'recording';
    st.status.className = 'v-voice-status rec';
    st.rec.start(250);
    st.timer = setInterval(() => {
      if (st.t0) st.status.textContent = `● Grabando  ${fmtTime((performance.now() - st.t0) / 1000)}`;
    }, 100);
  },

  async stop(save = true) {
    const st = this.st;
    if (!st || st.phase !== 'recording') return;
    st.phase = 'processing';
    clearInterval(st.timer);
    VEngine.pause();
    if (st.prevGain != null) AudioEng.out.gain.value = st.prevGain;
    st.rec.stop();
    await st.stopped;
    if (!save) return;
    st.status.className = 'v-voice-status';
    st.status.textContent = 'Procesando grabación…';
    st.recBtn.disabled = true;
    try {
      const clip = await this.addRecording(new Blob(st.chunks, { type: st.rec.mimeType || 'audio/webm' }), st.startAt);
      this.close();
      if (clip && VOICE_OPTS.autoSubs) generateSubtitles([clip], SUB_OPTS);
    } catch (e) {
      reportError(e);
      st.phase = 'idle';
      st.recBtn.disabled = false;
      st.recBtn.textContent = '● Grabar';
      st.recBtn.classList.remove('recording');
      st.status.textContent = 'No se pudo procesar la grabación. Inténtalo de nuevo.';
    }
  },

  async cancel() {
    const st = this.st;
    if (!st) return;
    if (st.phase === 'countdown') { this.abortCountdown(); return; }
    if (st.phase === 'recording') { await this.stop(false); toast('Grabación descartada'); }
    if (st.phase === 'processing' && st.recBtn.disabled) return;
    this.close();
  },

  close() {
    const st = this.st;
    if (!st) return;
    clearTimeout(st.cdTimer);
    clearInterval(st.timer);
    this.closeStream();
    st.back.remove();
    this.st = null;
  },

  async addRecording(blob, startAt) {
    if (blob.size < 200) throw new Error('La grabación está vacía');
    const buf = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await blob.arrayBuffer());
    if (VOICE_OPTS.normalize) normalizeBuffer(buf, 0.9);
    // Silencio al inicio y al final (no se borra: se recorta el clip, se puede volver a alargar)
    let lead = 0, tail = buf.duration;
    if (VOICE_OPTS.trim) {
      const d = buf.getChannelData(0), sr = buf.sampleRate, win = Math.floor(sr * 0.02);
      let peak = 0;
      for (let i = 0; i < d.length; i += 4) peak = Math.max(peak, Math.abs(d[i]));
      const th = Math.max(0.01, peak * 0.06);
      const loud = (i) => { for (let j = i; j < Math.min(d.length, i + win); j++) if (Math.abs(d[j]) > th) return true; return false; };
      let s = 0, e = d.length - win;
      while (s < d.length && !loud(s)) s += win;
      while (e > s && !loud(e)) e -= win;
      if (e > s) {
        lead = Math.max(0, s / sr - 0.15);
        tail = Math.min(buf.duration, (e + win) / sr + 0.25);
      }
    }
    const wav = encodeWav(buf);
    const n = Video.project.media.filter((m) => /^Voz \d+/.test(m.name)).length + 1;
    const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '').replace(/(\d{8})(\d{6})/, '$1-$2');
    const name = `Voz ${n} ${stamp}.wav`;
    let info;
    if (window.api?.saveRecording) {
      const dir = Video.file.path ? Video.file.path.replace(/[\\/][^\\/]+$/, '') + '\\Grabaciones' : null;
      const p = await window.api.saveRecording(new Uint8Array(await wav.arrayBuffer()), dir, name);
      info = { name: p.split(/[\\/]/).pop(), path: p, url: mediaUrlFromPath(p), kind: 'audio' };
    } else {
      info = { name, url: URL.createObjectURL(wav), kind: 'audio' };
    }
    const [m] = await addMediaFiles([info]);
    if (!m) throw new Error('No se pudo añadir la grabación');
    const dur = Math.max(minClipDur(), tail - lead);
    const tr = this.voiceTrack(startAt + lead, dur);
    const c = addClipFromMedia(m.id, tr.id, startAt + lead);
    if (c) {
      c.in = lead;
      c.duration = Math.min(dur, m.duration - lead);
      vCommit('Grabar voz');
      VideoUI.refreshAll();
    }
    toast(info.path ? `Voz grabada y guardada en ${info.path.replace(/[\\/][^\\/]+$/, '')}` : 'Voz grabada', 4500);
    return c;
  },

  // Pista "Voz" libre en ese intervalo (o una nueva)
  voiceTrack(start, dur) {
    const P = Video.project;
    const free = (tr) => !P.clips.some((c) => c.trackId === tr.id && c.start < start + dur && c.start + c.duration > start);
    let tr = P.tracks.find((t) => t.type === 'audio' && /^Voz/.test(t.name) && free(t));
    if (!tr) {
      const n = P.tracks.filter((t) => /^Voz/.test(t.name)).length + 1;
      tr = { id: vid('t'), type: 'audio', name: `Voz ${n}`, hidden: false, muted: false };
      const firstAudio = P.tracks.findIndex((t) => t.type === 'audio');
      P.tracks.splice(firstAudio < 0 ? P.tracks.length : firstAudio, 0, tr);
    }
    return tr;
  },
};
