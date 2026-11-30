'use strict';
// Interfaz del editor de video: medios, vista previa, propiedades y línea de tiempo.

const V_HEAD = 132; // ancho de la cabecera de pistas en la línea de tiempo

const VideoUI = {
  pps: 60, // píxeles por segundo
  snapping: true,

  init() {
    this.scroll = $('#v-scroll');
    this.content = $('#v-content');
    this.buildTransport();
    this.bindLibrary();
    this.bindTimeline();
    this.bindStage();
    new ResizeObserver(() => { this.fitStage(); this.renderTimeline(); }).observe($('#video'));
  },

  onShow() {
    this.fitStage();
    this.refreshAll();
    VEngine.requestRender();
    this.refreshStatus();
  },

  refreshAll() {
    this.renderLibrary();
    this.renderTimeline();
    this.renderInspector();
    this.updateTime();
    this.refreshStatus();
  },

  refreshStatus() {
    if (UI.mode !== 'video' || !Video.project) return;
    const P = Video.project;
    $('#st-zoom').textContent = `${P.width} × ${P.height} · ${P.fps} fps`;
    $('#st-size').textContent = `Duración: ${fmtTime(projectEnd())}`;
    $('#st-pos').textContent = '';
  },

  // ---------- Menús ----------
  menus() {
    const has = () => projectEnd() > 0;
    const sel = () => !!findClip(Video.selected);
    return [
      { label: 'Archivo', items: [
        { label: 'Nuevo proyecto de video…', accel: 'Ctrl+N', action: () => this.newProjectDialog() },
        { label: 'Nuevo desde plantilla…', accel: 'Ctrl+Shift+N', action: templatesDialog },
        { label: 'Abrir proyecto de video…', accel: 'Ctrl+O', action: () => this.openProject() },
        '-',
        { label: 'Importar medios…', accel: 'Ctrl+I', action: () => this.importMedia() },
        '-',
        { label: 'Guardar proyecto', accel: 'Ctrl+S', action: () => this.saveProject(false) },
        { label: 'Guardar proyecto como…', accel: 'Ctrl+Shift+S', action: () => this.saveProject(true) },
        '-',
        { label: 'Exportar video…', accel: 'Ctrl+M', action: () => exportVideo(), enabled: has },
        { label: 'Exportar subtítulos (.srt)…', action: exportSrt, enabled: () => subtitleClips().length > 0 },
        '-',
        { label: 'Salir', accel: 'Ctrl+Q', action: () => (window.api ? window.api.quit() : window.close()) },
      ] },
      { label: 'Editar', items: [
        { label: 'Deshacer', accel: 'Ctrl+Z', action: vUndo, enabled: () => Video.hIndex > 0 },
        { label: 'Rehacer', accel: 'Ctrl+Y', alt: ['Ctrl+Shift+Z'], action: vRedo, enabled: () => Video.hIndex < Video.hist.length - 1 },
        '-',
        { label: 'Dividir en el cursor', accel: 'S', alt: ['Ctrl+B'], action: splitAtPlayhead, enabled: has },
        { label: 'Añadir transición en el corte', accel: 'Ctrl+T', action: () => addTransitionAtPlayhead(), enabled: has },
        { label: 'Duplicar clip', accel: 'Ctrl+D', action: duplicateSelectedClip, enabled: sel },
        '-',
        { label: 'Cámara lenta (0,5×)', accel: 'Ctrl+Shift+ArrowDown', alt: ['Ctrl+Shift+Down'], action: () => { const c = speedTarget(); if (c) setClipSpeed(c, 0.5); }, enabled: has },
        { label: 'Más rápido (2×)', accel: 'Ctrl+Shift+ArrowUp', action: () => { const c = speedTarget(); if (c) setClipSpeed(c, 2); }, enabled: has },
        { label: 'Velocidad normal (1×)', action: () => { const c = speedTarget(); if (c) applySpeedChange(c, () => { c.speed = 1; c.ramp = 'none'; c.reverse = false; }, 'Velocidad normal'); }, enabled: has },
        { label: 'Reproducir al revés', action: () => { const c = speedTarget(); if (c) toggleReverse(c); }, enabled: has },
        { label: 'Congelar fotograma (2 s)', accel: 'F', action: () => freezeFrameAtPlayhead(2), enabled: has },
        { label: 'Reducir ruido de fondo…', action: () => { const c = speedTarget(); if (c) return denoiseClipDialog(c); }, enabled: has },
        { label: 'Eliminar clip', accel: 'Delete', alt: ['Backspace'], action: deleteSelectedClip, enabled: sel },
      ] },
      { label: 'Reproducción', items: [
        { label: 'Reproducir / pausar', accel: 'Space', action: () => VEngine.toggle() },
        { label: 'Ir al inicio', accel: 'Home', action: () => { VEngine.seek(0); this.followPlayhead(); } },
        { label: 'Ir al final', accel: 'End', action: () => { VEngine.pause(); VEngine.seek(projectEnd()); this.followPlayhead(); } },
        '-',
        { label: 'Fotograma anterior', accel: 'ArrowLeft', action: () => VEngine.step(-1) },
        { label: 'Fotograma siguiente', accel: 'ArrowRight', action: () => VEngine.step(1) },
        { label: 'Retroceder 1 segundo', accel: 'Shift+ArrowLeft', action: () => VEngine.step(-Video.project.fps) },
        { label: 'Avanzar 1 segundo', accel: 'Shift+ArrowRight', action: () => VEngine.step(Video.project.fps) },
      ] },
      { label: 'Proyecto', items: [
        { label: 'Añadir texto', accel: 'T', action: addTextClip },
        { label: 'Grabar voz…', accel: 'R', action: () => Voice.open() },
        { label: 'Añadir capa de ajuste', action: () => addAdjustClip() },
        { label: 'Añadir fondo de color', action: addColorClip },
        { label: 'Stickers y emojis', action: () => this.setLibraryTab('stickers') },
        { label: 'Filtros y efectos', action: () => this.setLibraryTab('fx') },
        { label: 'Subtítulos automáticos…', accel: 'Ctrl+Shift+T', action: () => subtitlesDialog(), enabled: has },
        { label: 'Generar música…', action: () => this.musicDialog() },
        { label: 'Añadir pista de video', action: () => addTrack('video') },
        { label: 'Añadir pista de audio', action: () => addTrack('audio') },
        '-',
        { label: 'Ajustes del proyecto…', action: () => this.projectSettingsDialog() },
      ] },
      { label: 'Ver', items: [
        { label: 'Acercar línea de tiempo', accel: 'Ctrl++', alt: ['Ctrl+=', 'Ctrl+Shift++'], action: () => this.setZoom(this.pps * 1.5) },
        { label: 'Alejar línea de tiempo', accel: 'Ctrl+-', action: () => this.setZoom(this.pps / 1.5) },
        { label: 'Ajustar línea de tiempo', accel: 'Ctrl+0', action: () => this.zoomToFit() },
        '-',
        { label: 'Herramientas de desarrollo', accel: 'F12', action: () => window.api?.toggleDevTools() },
      ] },
      { label: 'Ayuda', items: [
        { label: 'Atajos de teclado', accel: 'F1', action: () => this.shortcutsDialog() },
      ] },
    ];
  },

  // ---------- Transporte y vista previa ----------
  buildTransport() {
    const bar = $('#v-transport');
    const b = (html, title, fn, id) => {
      const e = el('button', { class: 'v-tbtn', title, tabindex: '-1', id, html });
      e.addEventListener('click', () => { e.blur(); fn(); });
      return e;
    };
    bar.append(
      b('⏮', 'Ir al inicio (Inicio)', () => { VEngine.seek(0); this.followPlayhead(); }),
      b('◀︎❙', 'Fotograma anterior (←)', () => VEngine.step(-1)),
      b('▶', 'Reproducir / pausar (Espacio)', () => VEngine.toggle(), 'v-play'),
      b('❙▶︎', 'Fotograma siguiente (→)', () => VEngine.step(1)),
      b('⏭', 'Ir al final (Fin)', () => { VEngine.pause(); VEngine.seek(projectEnd()); this.followPlayhead(); }),
      el('span', { id: 'v-time', class: 'v-time' }, '00:00.00 / 00:00.00'),
    );
  },

  updatePlayState() {
    const p = $('#v-play');
    if (p) p.textContent = Video.playing ? '❚❚' : '▶';
  },

  updateTime() {
    const t = $('#v-time');
    if (t && Video.project) t.textContent = `${fmtTime(Video.time)} / ${fmtTime(projectEnd())}`;
    this.updatePlayhead();
  },

  fitStage() {
    if (!Video.project || !Video.canvas) return;
    const st = $('#v-stage');
    const r = st.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const s = Math.min((r.width - 16) / Video.project.width, (r.height - 16) / Video.project.height);
    this.stageScale = Math.max(0.01, s);
    Video.canvas.style.width = Math.round(Video.project.width * this.stageScale) + 'px';
    Video.canvas.style.height = Math.round(Video.project.height * this.stageScale) + 'px';
    this.renderSelectionBox();
  },

  renderSelectionBox() {
    const box = $('#v-selbox');
    const c = findClip(Video.selected);
    if (!c || c.kind === 'audio' || Video.playing || !(Video.time >= c.start && Video.time < c.start + c.duration)) { box.style.display = 'none'; return; }
    const b = clipBox(Video.ctx, c);
    if (!b) { box.style.display = 'none'; return; }
    const cr = Video.canvas.getBoundingClientRect(), sr = $('#v-stage').getBoundingClientRect();
    const s = this.stageScale;
    box.style.display = 'block';
    box.style.left = cr.left - sr.left + (b.cx - b.w / 2) * s + 'px';
    box.style.top = cr.top - sr.top + (b.cy - b.h / 2) * s + 'px';
    box.style.width = b.w * s + 'px';
    box.style.height = b.h * s + 'px';
    box.style.transform = c.rotation ? `rotate(${c.rotation}deg)` : '';
  },

  bindStage() {
    const cv = $('#v-canvas');
    const stage = $('#v-stage');
    stage.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('text/x-vsticker') || e.dataTransfer.types.includes('text/x-vmedia')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    stage.addEventListener('drop', (e) => {
      const mid = e.dataTransfer.getData('text/x-vmedia');
      if (mid && Video.project) {
        // Medio de la biblioteca soltado en la vista previa: rellena el hueco que haya debajo o se añade en el cursor
        e.preventDefault();
        e.stopPropagation();
        const r = cv.getBoundingClientRect();
        const hole = holeAt((e.clientX - r.left) / this.stageScale, (e.clientY - r.top) / this.stageScale);
        if (hole) replacePlaceholder(hole, mid);
        else addClipFromMedia(mid, null, Video.time);
        return;
      }
      const stk = e.dataTransfer.getData('text/x-vsticker');
      if (!stk || !Video.project) return;
      e.preventDefault();
      e.stopPropagation();
      const r = cv.getBoundingClientRect();
      const pos = stk.startsWith('particles') ? null : {
        x: clamp((e.clientX - r.left) / this.stageScale, 0, Video.project.width) - Video.project.width / 2,
        y: clamp((e.clientY - r.top) / this.stageScale, 0, Video.project.height) - Video.project.height / 2,
      };
      runAction({ action: () => addStickerClip(stk, Video.time, null, pos) });
    });
    cv.addEventListener('pointerdown', (e) => {
      if (!Video.project || e.button !== 0) return;
      const r = cv.getBoundingClientRect();
      const px = (e.clientX - r.left) / this.stageScale, py = (e.clientY - r.top) / this.stageScale;
      // Elegir un punto (seguimiento de movimiento)
      if (this._pickPoint) { const f = this._pickPoint; this._pickPoint = null; this._pickDone?.(); f({ x: px, y: py }); return; }
      // Selecciona el clip visible más alto bajo el puntero
      const clips = activeVisualClips(Video.time).reverse();
      let hit = null;
      for (const c of clips) {
        if (c.kind === 'adjust' || c.kind === 'color' || c.sticker?.type === 'particles') continue;
        const b = clipBox(Video.ctx, c);
        if (b && Math.abs(px - b.cx) <= b.w / 2 && Math.abs(py - b.cy) <= b.h / 2) { hit = c; break; }
      }
      if (!hit) { Video.selected = null; this.renderTimeline(); this.renderInspector(); this.renderSelectionBox(); return; }
      if (Video.selected !== hit.id) { Video.selected = hit.id; this.renderTimeline(); this.renderInspector(); }
      if (Video.playing) return;
      cv.setPointerCapture(e.pointerId);
      const ox = hit.x, oy = hit.y, sx = e.clientX, sy = e.clientY;
      let moved = false;
      const mv = (ev) => {
        const dx = (ev.clientX - sx) / this.stageScale, dy = (ev.clientY - sy) / this.stageScale;
        if (!moved && Math.hypot(dx, dy) * this.stageScale < 3) return;
        moved = true;
        hit.x = Math.round(ox + dx);
        hit.y = Math.round(oy + dy);
        VEngine.requestRender();
      };
      const up = () => {
        cv.removeEventListener('pointermove', mv);
        cv.removeEventListener('pointerup', up);
        if (moved) { vCommit('Mover en el encuadre'); this.renderInspector(); }
      };
      cv.addEventListener('pointermove', mv);
      cv.addEventListener('pointerup', up);
    });
  },

  // ---------- Biblioteca de medios ----------
  bindLibrary() {
    $('#v-import').addEventListener('click', () => runAction({ action: () => this.importMedia() }));
    $('#v-add-text').addEventListener('click', () => runAction({ action: addTextClip }));
    $('#v-templates').addEventListener('click', () => runAction({ action: templatesDialog }));
    $('#v-add-color').addEventListener('click', () => runAction({ action: addColorClip }));
    for (const b of document.querySelectorAll('.v-libtab')) b.addEventListener('click', () => this.setLibraryTab(b.dataset.tab));
    this.buildTransitionsPane();
    this.buildSoundsPane();
  },

  async importMedia() {
    if (window.api) {
      const files = await window.api.openMedia();
      if (!files.length) return;
      await addMediaFiles(files.map((f) => ({ name: f.name, path: f.path, url: mediaUrlFromPath(f.path), kind: mediaKindFromName(f.name) })));
    } else {
      const inp = el('input', { type: 'file', multiple: true, accept: 'video/*,audio/*,image/*' });
      inp.onchange = () => this.dropFiles([...inp.files]);
      inp.click();
    }
  },

  async dropFiles(files, e) {
    const infos = files.map((f) => {
      const p = window.api?.pathForFile(f);
      return { name: f.name, path: p || null, url: p ? mediaUrlFromPath(p) : URL.createObjectURL(f), kind: mediaKindFromName(f.name, f.type) };
    });
    const added = await addMediaFiles(infos);
    // Si se soltaron sobre una pista, se colocan allí en secuencia
    const lane = e?.target?.closest?.('.v-lane');
    if (lane && added.length) {
      let t = this.timeFromX(e.clientX, lane);
      for (const m of added) { const c = addClipFromMedia(m.id, lane.dataset.track, t); if (c) t = c.start + c.duration; }
    } else if (added.length) {
      toast(added.length === 1 ? `Importado: ${added[0].name}` : `Importados ${added.length} medios`);
    }
  },

  renderLibrary() {
    const list = $('#v-media-list');
    list.innerHTML = '';
    const media = Video.project?.media || [];
    if (!media.length) {
      list.append(el('div', { class: 'v-empty' }, 'Importa videos, audios o imágenes, o arrástralos aquí. Después arrástralos a la línea de tiempo (o doble clic).'));
      return;
    }
    for (const m of media) {
      const icon = m.thumb
        ? el('div', { class: 'v-mthumb', style: `background-image:url("${m.thumb}")` })
        : m.wave
          ? el('div', { class: 'v-mthumb v-micon v-mwave', style: `background-image:url("${m.wave}")` }, m.synth ? (m.synth.type === 'music' ? '🎵' : SFX.find((s) => s.id === m.synth.id)?.icon || '♪') : '♪')
          : el('div', { class: 'v-mthumb v-micon' }, m.kind === 'audio' ? '♪' : '?');
      const rm = el('button', { class: 'v-mremove', title: 'Quitar de la biblioteca', tabindex: '-1' }, '×');
      const item = el('div', { class: 'v-media' + (m.missing ? ' missing' : ''), draggable: 'true', title: `${m.name}\nDoble clic: añadir a la línea de tiempo` },
        icon,
        el('div', { class: 'v-mname' }, m.name),
        el('div', { class: 'v-mmeta' }, m.kind === 'image' ? `Imagen ${m.width}×${m.height}` : `${m.kind === 'audio' ? 'Audio' : 'Video'} · ${fmtTime(m.duration)}`),
        rm);
      item.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-vmedia', m.id); e.dataTransfer.effectAllowed = 'copy'; });
      item.addEventListener('dblclick', () => addClipFromMedia(m.id));
      rm.addEventListener('click', (e) => { e.stopPropagation(); removeMedia(m.id); });
      list.append(item);
    }
  },

  // ---------- Línea de tiempo ----------
  timeFromX(clientX, laneEl) {
    const r = (laneEl || this.content.querySelector('.v-lane, .v-ruler')).getBoundingClientRect();
    return Math.max(0, (clientX - r.left) / this.pps);
  },

  setZoom(pps, keepTime = Video.time) {
    const old = this.pps;
    this.pps = clamp(pps, 2, 600);
    $('#v-zoom').value = Math.round(Math.log2(this.pps) * 100);
    const viewX = keepTime * old - this.scroll.scrollLeft;
    this.renderTimeline();
    this.scroll.scrollLeft = Math.max(0, keepTime * this.pps - viewX);
  },

  zoomToFit() {
    const w = this.scroll.clientWidth - V_HEAD - 40;
    this.setZoom(w / Math.max(5, projectEnd()));
    this.scroll.scrollLeft = 0;
  },

  rulerStep() {
    const steps = [1 / 30, 0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
    return steps.find((s) => s * this.pps >= 70) || 600;
  },

  renderTimeline() {
    if (!Video.project || !this.content) return;
    const P = Video.project;
    const pps = this.pps;
    const visible = Math.max(0, this.scroll.clientWidth - V_HEAD);
    const end = Math.max(projectEnd() + 30, visible / pps);
    const W = Math.ceil(end * pps);
    const c = this.content;
    c.innerHTML = '';
    c.style.width = V_HEAD + W + 'px';

    // Regla
    const ruler = el('div', { class: 'v-ruler', style: `width:${W}px` });
    const step = this.rulerStep();
    const sub = step / 5;
    for (let t = 0, i = 0; t <= end; i++, t = i * sub) {
      const major = i % 5 === 0;
      ruler.append(el('div', { class: 'v-tick' + (major ? ' major' : ''), style: `left:${t * pps}px` }));
      if (major) ruler.append(el('div', { class: 'v-tlabel', style: `left:${t * pps + 3}px` }, step < 1 ? fmtTime(t) : fmtTime(t).slice(0, 5)));
    }
    c.append(el('div', { class: 'v-row v-ruler-row' }, el('div', { class: 'v-head v-corner' }, 'Pistas'), ruler));

    // Pistas
    for (const tr of P.tracks) {
      const head = el('div', { class: 'v-head' });
      const name = el('div', { class: 'v-tname', title: tr.name }, (tr.type === 'video' ? '🎞 ' : '🔊 ') + tr.name);
      const btns = el('div', { class: 'v-tbtns' });
      if (tr.type === 'video') {
        const eye = el('button', { class: 'v-mini' + (tr.hidden ? ' off' : ''), title: tr.hidden ? 'Mostrar pista' : 'Ocultar pista', tabindex: '-1' }, tr.hidden ? '◌' : '👁');
        eye.onclick = () => toggleTrack(tr.id, 'hidden');
        btns.append(eye);
      }
      const mute = el('button', { class: 'v-mini' + (tr.muted ? ' off' : ''), title: tr.muted ? 'Activar sonido' : 'Silenciar pista', tabindex: '-1' }, tr.muted ? '🔇' : '🔈');
      mute.onclick = () => toggleTrack(tr.id, 'muted');
      const del = el('button', { class: 'v-mini', title: 'Eliminar pista', tabindex: '-1' }, '✕');
      del.onclick = () => deleteTrack(tr.id);
      btns.append(mute, del);
      head.append(name, btns);

      const lane = el('div', { class: `v-lane ${tr.type}`, 'data-track': tr.id, style: `width:${W}px` });
      const trackClips = P.clips.filter((x) => x.trackId === tr.id);
      for (const k of trackClips) lane.append(this.clipEl(k));
      // Transiciones (o botón "+" en cada corte entre clips pegados)
      for (const b of trackClips) {
        if (!prevAdjacent(b)) continue;
        const x = transInfo(b);
        if (x) {
          lane.append(el('div', {
            class: 'v-trans' + (b.id === Video.selected ? ' selected' : ''), 'data-clip': b.id,
            style: `left:${x.t0 * pps}px;width:${Math.max(14, x.d * pps)}px`,
            title: `${transName(x.type)} · ${x.d.toFixed(2)} s\nClic: editar · Arrastra otra transición encima para cambiarla`,
          }, el('span', {}, '⧓')));
        } else {
          lane.append(el('button', { class: 'v-cut-add', 'data-clip': b.id, tabindex: '-1', style: `left:${b.start * pps - 9}px`, title: 'Añadir transición (fundido cruzado)' }, '+'));
        }
      }
      c.append(el('div', { class: 'v-row' + (tr.hidden ? ' hidden-track' : '') }, head, lane));
    }
    c.append(el('div', { id: 'v-playhead' }, el('div', { class: 'v-phead' })));
    this.updatePlayhead();
    this.refreshStatus();
  },

  clipEl(c) {
    const pps = this.pps;
    const m = findMedia(c.mediaId);
    const fxNames = [c.look && LOOKS[c.look.id]?.name, ...(c.effects || []).map((e) => EFFECTS[e.id]?.name)].filter(Boolean).join(', ');
    const label = c.kind === 'adjust'
      ? `✧ Capa de ajuste${fxNames ? ': ' + fxNames : ''}`
      : c.kind === 'sticker' ? `${hasFx(c) ? '◈ ' : ''}★ ${stickerName(c.sticker)}`
      : c.kind === 'hole' ? `🖼️ Hueco: ${c.hole?.label || 'tu foto o video'}`
      : c.kind === 'color' ? '▣ Fondo de color'
      : (c.freeze ? '❄ ' : hasSpeedFx(c) ? `⏱ ${c.reverse ? '◀ ' : ''}${c.ramp && c.ramp !== 'none' ? '~' : (c.speed || 1) + '× '}` : '') +
        (hasAnim(c) ? '✦ ' : '') + (hasFx(c) || (c.text?.fx && c.text.fx !== 'none') ? '◈ ' : '') + (c.kind === 'text' ? 'T  ' + String(c.text.content).split('\n')[0] : (c.kind === 'audio' ? '♪ ' : '') + (m ? m.name : '(medio)'));
    const d = el('div', {
      class: `v-clip k-${c.kind}${c.id === Video.selected ? ' selected' : ''}${m && m.missing ? ' missing' : ''}`,
      'data-clip': c.id,
      style: `left:${c.start * pps}px;width:${Math.max(3, c.duration * pps)}px`,
      title: `${label}\nInicio ${fmtTime(c.start)} · Duración ${fmtTime(c.duration)}`,
    });
    if (m && m.thumb && c.kind !== 'audio') d.style.backgroundImage = `url("${m.thumb}")`;
    if (m && m.wave && c.kind === 'audio' && !c.freeze) {
      const k = avgFactor(c) || 1; // la onda se estira o encoge con la velocidad
      d.style.backgroundImage = `url("${m.wave}")`;
      d.style.backgroundSize = `${(m.duration / k) * pps}px 70%`;
      d.style.backgroundPosition = `${(-c.in / k) * pps}px 80%`;
      d.style.backgroundRepeat = 'no-repeat';
    }
    if (c.fadeIn > 0) d.append(el('div', { class: 'v-fade in', style: `width:${c.fadeIn * pps}px` }));
    if (c.fadeOut > 0) d.append(el('div', { class: 'v-fade out', style: `width:${c.fadeOut * pps}px` }));
    d.append(el('div', { class: 'v-clabel' }, label), el('div', { class: 'v-handle l' }), el('div', { class: 'v-handle r' }));
    return d;
  },

  updatePlayhead() {
    const ph = $('#v-playhead');
    if (ph) ph.style.left = V_HEAD + Video.time * this.pps + 'px';
  },

  followPlayhead() {
    const x = Video.time * this.pps;
    const s = this.scroll;
    const viewW = s.clientWidth - V_HEAD;
    if (x < s.scrollLeft || x > s.scrollLeft + viewW - 20) s.scrollLeft = Math.max(0, x - viewW * 0.2);
  },

  snapPoints(excludeId) {
    const pts = [0, Video.time];
    for (const c of Video.project.clips) if (c.id !== excludeId) pts.push(c.start, c.start + c.duration);
    return pts;
  },

  snap(t, pts) {
    if (!this.snapping) return null;
    const th = 8 / this.pps;
    let best = null;
    for (const p of pts) if (Math.abs(p - t) < th && (best === null || Math.abs(p - t) < Math.abs(best - t))) best = p;
    return best;
  },

  bindTimeline() {
    const s = this.scroll;
    s.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !Video.project || e.target.closest('.v-head')) return;
      const tEl = e.target.closest('.v-trans, .v-cut-add');
      if (tEl) {
        e.preventDefault();
        const b = findClip(tEl.dataset.clip);
        if (!b) return;
        Video.selected = b.id;
        if (tEl.classList.contains('v-cut-add')) setTransition(b.id, 'crossfade', TRANS_DEFAULT_DUR);
        else { this.renderTimeline(); this.renderInspector(); }
        VEngine.seek(Math.max(0, b.start - Math.min(b.trans?.duration || 1, 2) / 2 - 0.3));
        this.highlightTransSection();
        return;
      }
      const clipEl = e.target.closest('.v-clip');
      if (clipEl) { this.startClipDrag(e, clipEl); return; }
      const lane = e.target.closest('.v-lane, .v-ruler');
      if (!lane) return;
      if (lane.classList.contains('v-lane') && Video.selected) { Video.selected = null; this.renderTimeline(); this.renderInspector(); }
      const wasPlaying = Video.playing;
      if (wasPlaying) VEngine.pause();
      VEngine.seek(this.timeFromX(e.clientX, lane));
      s.setPointerCapture(e.pointerId);
      const mv = (ev) => VEngine.seek(this.timeFromX(ev.clientX, lane));
      const up = () => { s.removeEventListener('pointermove', mv); s.removeEventListener('pointerup', up); if (wasPlaying) VEngine.play(); };
      s.addEventListener('pointermove', mv);
      s.addEventListener('pointerup', up);
    });
    s.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const lane = this.content.querySelector('.v-ruler');
      this.setZoom(this.pps * Math.exp(-e.deltaY * 0.002), this.timeFromX(e.clientX, lane));
    }, { passive: false });
    s.addEventListener('dragover', (e) => {
      const types = e.dataTransfer.types;
      if (['text/x-vmedia', 'text/x-vtrans', 'text/x-vsfx', 'text/x-vfx', 'text/x-vsticker'].some((x) => types.includes(x)) && e.target.closest('.v-lane')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }
    });
    s.addEventListener('drop', (e) => {
      const lane = e.target.closest('.v-lane');
      const stk = e.dataTransfer.getData('text/x-vsticker');
      if (stk && lane) {
        e.preventDefault();
        e.stopPropagation();
        const t = this.timeFromX(e.clientX, lane);
        runAction({ action: () => addStickerClip(stk, t, lane.dataset.track) });
        return;
      }
      const fxp = e.dataTransfer.getData('text/x-vfx');
      if (fxp && lane) {
        e.preventDefault();
        e.stopPropagation();
        const target = findClip(e.target.closest('.v-clip')?.dataset.clip);
        if (!fxTarget(target)) VEngine.seek(this.timeFromX(e.clientX, lane));
        runAction({ action: () => applyFxPayload(fxp, fxTarget(target) ? target : null) });
        return;
      }
      const sfx = e.dataTransfer.getData('text/x-vsfx');
      if (sfx && lane) {
        e.preventDefault();
        e.stopPropagation();
        const t = this.timeFromX(e.clientX, lane);
        runAction({ action: () => addSynthToTimeline({ type: 'sfx', id: sfx }, t, lane.dataset.track) });
        return;
      }
      const ttype = e.dataTransfer.getData('text/x-vtrans');
      if (ttype && lane) {
        e.preventDefault();
        e.stopPropagation();
        const b = nearestCut(this.timeFromX(e.clientX, lane), 40 / this.pps, lane.dataset.track);
        if (!b) { toast('Suelta la transición sobre el punto donde se juntan dos clips'); return; }
        Video.selected = b.id;
        setTransition(b.id, ttype);
        return;
      }
      const id = e.dataTransfer.getData('text/x-vmedia');
      const holeEl = e.target.closest('.v-clip.k-hole');
      if (id && holeEl) {
        e.preventDefault();
        e.stopPropagation();
        replacePlaceholder(findClip(holeEl.dataset.clip), id);
        return;
      }
      if (!id || !lane) return;
      e.preventDefault();
      e.stopPropagation();
      let t = this.timeFromX(e.clientX, lane);
      const sn = this.snap(t, this.snapPoints(null));
      if (sn !== null) t = sn;
      addClipFromMedia(id, lane.dataset.track, t);
    });
    $('#v-zoom').addEventListener('input', (e) => this.setZoom(2 ** (e.target.value / 100)));
    $('#v-snap').addEventListener('change', (e) => { this.snapping = e.target.checked; e.target.blur(); });
    const tb = (id, fn) => $(id).addEventListener('click', (e) => { e.currentTarget.blur(); runAction({ action: fn }); });
    tb('#v-btn-split', splitAtPlayhead);
    tb('#v-btn-dup', duplicateSelectedClip);
    tb('#v-btn-del', deleteSelectedClip);
    tb('#v-btn-vtrack', () => addTrack('video'));
    tb('#v-btn-atrack', () => addTrack('audio'));
    tb('#v-btn-fit', () => this.zoomToFit());
    tb('#v-btn-export', () => exportVideo());
    tb('#v-btn-voice', () => Voice.open());
  },

  startClipDrag(e, clipEl) {
    const c = findClip(clipEl.dataset.clip);
    if (!c) return;
    if (Video.selected !== c.id) { Video.selected = c.id; this.renderInspector(); }
    for (const x of this.content.querySelectorAll('.v-clip.selected')) x.classList.remove('selected');
    clipEl.classList.add('selected');
    this.renderSelectionBox();
    const r = clipEl.getBoundingClientRect();
    const off = e.clientX - r.left;
    const edge = Math.min(8, r.width / 3);
    const mode = off < edge ? 'trimL' : off > r.width - edge ? 'trimR' : 'move';
    const orig = { start: c.start, duration: c.duration, in: c.in, trackId: c.trackId };
    const m = findMedia(c.mediaId);
    const hasSource = c.kind === 'video' || c.kind === 'audio';
    const kf = hasSource ? avgFactor(c) : 0; // segundos de original por segundo de línea de tiempo
    const span0 = orig.duration * kf;
    const pts = this.snapPoints(c.id);
    const sx = e.clientX, sy = e.clientY;
    const minD = minClipDur();
    let changed = false, started = false;
    e.preventDefault();

    const move = (ev) => {
      if (!started) {
        if (Math.abs(ev.clientX - sx) < 3 && Math.abs(ev.clientY - sy) < 3) return;
        started = true;
      }
      const dt = (ev.clientX - sx) / this.pps;
      if (mode === 'move') {
        let ns = Math.max(0, orig.start + dt);
        const s1 = this.snap(ns, pts), s2 = this.snap(ns + orig.duration, pts);
        if (s1 !== null) ns = s1; else if (s2 !== null) ns = Math.max(0, s2 - orig.duration);
        c.start = ns;
        const lane = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.v-lane');
        if (lane) {
          const tr = findTrack(lane.dataset.track);
          if (tr && (tr.type === 'audio') === (c.kind === 'audio')) c.trackId = tr.id;
        }
      } else if (mode === 'trimL') {
        let d = dt;
        const sn = this.snap(orig.start + d, pts);
        if (sn !== null) d = sn - orig.start;
        let lo = -orig.start;
        if (hasSource && kf > 0) lo = Math.max(lo, c.reverse ? (m ? -(m.duration - orig.in - span0) / kf : lo) : -orig.in / kf);
        d = Math.max(d, lo);
        d = Math.min(d, orig.duration - minD);
        c.start = orig.start + d;
        c.duration = orig.duration - d;
        if (hasSource && kf > 0 && !c.reverse) c.in = orig.in + d * kf;
      } else {
        let ne = orig.start + orig.duration + dt;
        const sn = this.snap(ne, pts);
        if (sn !== null) ne = sn;
        let dur = Math.max(minD, ne - orig.start);
        if (hasSource && m && kf > 0) dur = Math.min(dur, c.reverse ? (orig.in + span0) / kf : (m.duration - orig.in) / kf);
        c.duration = dur;
        if (hasSource && kf > 0 && c.reverse) c.in = orig.in + (orig.duration - dur) * kf;
      }
      changed = c.start !== orig.start || c.duration !== orig.duration || c.trackId !== orig.trackId;
      const elNow = this.content.querySelector(`.v-clip[data-clip="${c.id}"]`);
      if (elNow && elNow.parentElement.dataset.track === c.trackId) {
        elNow.style.left = c.start * this.pps + 'px';
        elNow.style.width = Math.max(3, c.duration * this.pps) + 'px';
      } else {
        this.renderTimeline();
      }
      UI.setMsg(`Inicio ${fmtTime(c.start)} · Duración ${fmtTime(c.duration)}`);
      VEngine.syncMedia(true);
      VEngine.requestRender();
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      UI.setMsg('');
      if (changed) vCommit(mode === 'move' ? 'Mover clip' : 'Recortar clip');
      this.renderTimeline();
      this.renderInspector();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  },

  // ---------- Propiedades ----------
  renderInspector() {
    const box = $('#v-props');
    if (!box) return;
    box.innerHTML = '';
    const c = findClip(Video.selected);
    if (!c) {
      const P = Video.project;
      if (!P) return;
      box.append(
        el('div', { class: 'v-sec' },
          el('div', { class: 'v-sec-title' }, 'Proyecto'),
          el('div', { class: 'v-info' }, `${P.width} × ${P.height} px · ${P.fps} fps`),
          el('div', { class: 'v-info' }, `Duración: ${fmtTime(projectEnd())}`),
          el('button', { class: 'btn', onclick: () => this.projectSettingsDialog() }, 'Ajustes del proyecto…'),
          el('button', { class: 'btn primary', onclick: () => templatesDialog() }, '✦ Empezar con una plantilla')),
        el('div', { class: 'v-sec' },
          el('div', { class: 'v-sec-title' }, 'Cómo empezar'),
          el('div', { class: 'v-help', html: '1. <b>Importa</b> videos, música o imágenes, o crea música y efectos en la pestaña <b>Sonidos</b>.<br>2. <b>Arrástralos</b> a una pista.<br>3. Selecciona un clip para cambiar sus propiedades.<br>4. <b>S</b> divide el clip en el cursor, <b>Supr</b> lo elimina.<br>5. Arrastra los bordes de un clip para recortarlo.<br>6. Pon <b>transiciones</b> con el botón <b>+</b> que aparece entre dos clips pegados, o arrastrándolas desde la pestaña Transiciones.<br>7. <b>Archivo → Exportar video</b>.' })),
      );
      return;
    }
    const m = findMedia(c.mediaId);
    const hasSource = c.kind === 'video' || c.kind === 'audio';
    const visual = c.kind !== 'audio';
    const title = c.kind === 'text' ? 'Texto' : c.kind === 'adjust' ? '✧ Capa de ajuste' : c.kind === 'sticker' ? `★ Sticker: ${stickerName(c.sticker)}`
      : c.kind === 'hole' ? `🖼️ Hueco: ${c.hole?.label || ''}` : c.kind === 'color' ? '▣ Fondo de color' : m ? m.name : 'Clip';
    box.append(el('div', { class: 'v-clip-title' }, title));

    const sec = (t) => { const s = el('div', { class: 'v-sec' }, el('div', { class: 'v-sec-title' }, t)); box.append(s); return s; };
    const commit = () => vCommit('Propiedades del clip');
    const live = (timing) => {
      if (timing) this.renderTimeline();
      VEngine.syncMedia(true);
      VEngine.requestRender();
    };
    const num = (s, label, obj, key, o = {}) => {
      const f = o.factor || 1;
      const row = el('div', { class: 'v-field' }, el('label', {}, label));
      const ctl = el('div', { class: 'v-ctl' });
      let r = null;
      const n = el('input', { type: 'number', min: o.min, max: o.max, step: o.step || 1 });
      n.value = +(obj[key] * f).toFixed(o.dec ?? 2);
      const setV = (v) => {
        v = clamp(v, o.min ?? -Infinity, o.max ?? Infinity);
        obj[key] = v / f;
        if (o.after) o.after();
        live(o.timing);
      };
      if (o.range !== false && o.min != null && o.max != null) {
        r = el('input', { type: 'range', min: o.min, max: o.max, step: o.step || 1 });
        r.value = obj[key] * f;
        r.oninput = () => { n.value = r.value; setV(+r.value); };
        r.onchange = commit;
        ctl.append(r);
      }
      n.oninput = () => { const v = parseFloat(n.value); if (!isNaN(v)) { if (r) r.value = v; setV(v); } };
      n.onchange = () => { n.value = +(obj[key] * f).toFixed(o.dec ?? 2); commit(); };
      ctl.append(n);
      if (o.unit) ctl.append(el('span', { class: 'unit' }, o.unit));
      row.append(ctl);
      s.append(row);
    };
    const sel = (s, label, obj, key, options) => {
      const e = el('select', {}, options.map(([v, t]) => el('option', { value: v }, t)));
      e.value = obj[key];
      e.onchange = () => { obj[key] = e.value; live(false); commit(); };
      s.append(el('div', { class: 'v-field' }, el('label', {}, label), el('div', { class: 'v-ctl' }, e)));
    };
    const color = (s, label, obj, key) => {
      const e = el('input', { type: 'color' });
      e.value = obj[key];
      e.oninput = () => { obj[key] = e.value; live(false); };
      e.onchange = commit;
      s.append(el('div', { class: 'v-field' }, el('label', {}, label), el('div', { class: 'v-ctl' }, e)));
    };
    const check = (s, label, obj, key) => {
      const e = el('input', { type: 'checkbox' });
      e.checked = !!obj[key];
      e.onchange = () => { obj[key] = e.checked; live(false); commit(); };
      s.append(el('div', { class: 'v-field' }, el('span'), el('label', { class: 'check-label' }, e, label)));
    };

    if (c.kind === 'text') {
      const s = sec('Texto');
      const ta = el('textarea', { rows: 3 });
      ta.value = c.text.content;
      ta.oninput = () => { c.text.content = ta.value; live(false); const lbl = this.content.querySelector(`.v-clip[data-clip="${c.id}"] .v-clabel`); if (lbl) lbl.textContent = (hasAnim(c) ? '✦ ' : '') + 'T  ' + ta.value.split('\n')[0]; };
      ta.onchange = commit;
      s.append(ta);
      sel(s, 'Fuente', c.text, 'font', FONTS.map((f) => [f, f]));
      num(s, 'Tamaño', c.text, 'size', { min: 8, max: 400, unit: 'px', dec: 0 });
      color(s, 'Color', c.text, 'color');
      check(s, 'Negrita', c.text, 'bold');
      check(s, 'Cursiva', c.text, 'italic');
      sel(s, 'Alineación', c.text, 'align', [['left', 'Izquierda'], ['center', 'Centro'], ['right', 'Derecha']]);
      color(s, 'Fondo', c.text, 'bg');
      num(s, 'Opac. fondo', c.text, 'bgOpacity', { min: 0, max: 100, unit: '%', dec: 0 });
      check(s, 'Sombra', c.text, 'shadow');
      color(s, 'Contorno', c.text, 'stroke');
      num(s, 'Grosor contorno', c.text, 'strokeWidth', { min: 0, max: 20, step: 0.5, unit: 'px', dec: 1 });
      const tfx = el('select', {}, Object.entries(TEXT_FX).map(([k, d]) => el('option', { value: k }, d.name)));
      tfx.value = c.text.fx || 'none';
      tfx.onchange = () => setTextFx(c, tfx.value);
      s.append(el('div', { class: 'v-field' }, el('label', {}, 'Efecto'), el('div', { class: 'v-ctl' }, tfx)));
      if (c.text.fx && c.text.fx !== 'none') {
        if (!['hollow', 'glitch', 'lift'].includes(c.text.fx)) color(s, 'Color efecto', c.text, 'fxColor');
        num(s, 'Intensidad', c.text, 'fxAmount', { min: 0, max: 100, unit: '%', dec: 0 });
      }
      if (c.sub) {
        const ab = el('button', { class: 'btn', tabindex: '-1' }, 'Aplicar este estilo a todos los subtítulos');
        ab.onclick = () => applySubtitleStyleToAll(c);
        s.append(el('div', { class: 'v-info' }, 'Subtítulo automático: corrige el texto arriba si alguna palabra no se reconoció bien.'), ab);
      }
    }

    if (c.kind === 'hole') {
      const hs = sec('Hueco para tu foto o video');
      hs.append(el('div', { class: 'v-info' }, 'Arrastra una foto o un video de la biblioteca sobre este hueco (en la línea de tiempo o en la vista previa), o elige un archivo. Se conservan la posición, el tamaño, la animación y los efectos.'));
      const pick = el('button', { class: 'btn primary', tabindex: '-1' }, '📂 Elegir foto o video…');
      pick.onclick = () => runAction({ action: () => fillHoleFromFile(c) });
      hs.append(pick);
      const vis = Video.project.media.filter((m2) => m2.kind === 'video' || m2.kind === 'image');
      if (vis.length) {
        const ms = el('select', {}, [['', 'Usar uno de la biblioteca…'], ...vis.map((m2) => [m2.id, m2.name])].map(([v, t]) => el('option', { value: v }, t)));
        ms.onchange = () => { if (ms.value) replacePlaceholder(c, ms.value); };
        hs.append(ms);
      }
    }

    if (c.kind === 'color') {
      const cs = sec('Fondo');
      sel(cs, 'Tipo', c.bg, 'mode', COLOR_MODES);
      cs.querySelector('select').addEventListener('change', () => this.renderInspector());
      color(cs, c.bg.mode === 'solid' ? 'Color' : 'Color 1', c.bg, 'c1');
      if (c.bg.mode !== 'solid') color(cs, 'Color 2', c.bg, 'c2');
      if (c.bg.mode === 'linear' || c.bg.mode === 'animated') num(cs, 'Ángulo', c.bg, 'angle', { min: 0, max: 360, unit: '°', dec: 0 });
    }

    if (c.kind === 'sticker') {
      const st = c.sticker;
      const ss = sec('Sticker');
      if (st.type === 'emoji' || (st.type === 'particles' && st.id !== 'confetti')) {
        const es = el('select', {}, EMOJIS.map(([ch, name]) => el('option', { value: ch }, `${ch}  ${name}`)));
        es.value = st.char;
        es.onchange = () => { st.char = es.value; live(false); commit(); this.renderTimeline(); };
        ss.append(el('div', { class: 'v-field' }, el('label', {}, 'Emoji'), el('div', { class: 'v-ctl' }, es)));
      }
      if (st.type === 'emoji') sel(ss, 'Movimiento', st, 'motion', [['auto', 'Automático'], ...EMOJI_MOTIONS]);
      if (st.type === 'shape') {
        if (st.text != null) {
          const ti = el('input', { type: 'text' });
          ti.value = st.text;
          ti.oninput = () => { st.text = ti.value; live(false); };
          ti.onchange = commit;
          ss.append(el('div', { class: 'v-field' }, el('label', {}, 'Texto'), el('div', { class: 'v-ctl' }, ti)));
        }
        if (st.color) color(ss, 'Color', st, 'color');
        if (st.color2) color(ss, 'Color 2', st, 'color2');
      }
      if (st.type === 'particles') num(ss, 'Cantidad', st, 'density', { min: 20, max: 300, factor: 100, unit: '%', dec: 0 });
      num(ss, st.type === 'particles' ? 'Tamaño' : 'Tamaño base', st, 'size', st.type === 'particles' ? { min: 30, max: 300, unit: '%', dec: 0 } : { min: 20, max: 1500, unit: 'px', dec: 0 });
      num(ss, 'Velocidad', st, 'speed', { min: 0.2, max: 3, step: 0.1, unit: '×', dec: 1 });
      ss.append(el('div', { class: 'v-info' }, st.type === 'particles' ? 'Ocupa toda la imagen. Alarga el clip para que dure más.' : 'Arrástralo en la vista previa para colocarlo.'));
    }

    if (fxTarget(c)) {
      const fs = sec(c.kind === 'adjust' ? 'Capa de ajuste: filtro y efectos' : 'Filtro y efectos');
      if (c.kind === 'adjust') fs.append(el('div', { class: 'v-info' }, 'Afecta a todo lo que hay en las pistas de debajo mientras dura. Alárgala o acórtala en la línea de tiempo.'));
      const lookSel = el('select', {}, [['none', 'Ninguno'], ...Object.entries(LOOKS).map(([k, L]) => [k, L.name])].map(([v, t]) => el('option', { value: v }, t)));
      lookSel.value = c.look?.id || 'none';
      lookSel.onchange = () => applyLook(c, lookSel.value, c.look?.amount ?? 100);
      fs.append(el('div', { class: 'v-field' }, el('label', {}, 'Filtro'), el('div', { class: 'v-ctl' }, lookSel)));
      if (c.look) num(fs, 'Intensidad', c.look, 'amount', { min: 0, max: 100, unit: '%', dec: 0 });
      for (const e of c.effects || []) {
        const d = EFFECTS[e.id];
        if (!d) continue;
        const row = el('div', { class: 'v-fxrow' });
        const rm = el('button', { class: 'v-mini', title: 'Quitar efecto', tabindex: '-1' }, '✕');
        rm.onclick = () => removeEffect(c, e.id);
        row.append(el('span', { class: 'v-fxname' }, `${d.icon} ${d.name}`), rm);
        fs.append(row);
        if (!d.fixed) num(fs, 'Intensidad', e, 'amount', { min: 0, max: 100, unit: '%', dec: 0 });
      }
      const addSel = el('select', {}, [['', '+ Añadir efecto…'], ...Object.entries(EFFECTS).filter(([k]) => !(c.effects || []).some((e) => e.id === k)).map(([k, E]) => [k, `${E.icon} ${E.name}`])].map(([v, t]) => el('option', { value: v }, t)));
      addSel.onchange = () => { if (addSel.value) addEffect(c, addSel.value); };
      fs.append(el('div', { class: 'v-field' }, el('label', {}, 'Efectos'), el('div', { class: 'v-ctl' }, addSel)));
      if (hasFx(c)) {
        const clr = el('button', { class: 'btn', tabindex: '-1' }, 'Quitar filtro y efectos');
        clr.onclick = () => { c.look = undefined; c.effects = undefined; vCommit('Quitar efectos'); this.renderInspector(); this.renderTimeline(); VEngine.requestRender(); };
        fs.append(clr);
      }
    }

    if (visual && c.kind !== 'adjust' && c.sticker?.type !== 'particles') {
      const an = sec('Animación');
      const isText = c.kind === 'text';
      const ensure = () => { if (!c.anim) c.anim = { ...ANIM_NONE }; return c.anim; };
      const A = c.anim || { ...ANIM_NONE };
      if (isText) {
        const chips = el('div', { class: 'v-chips' });
        for (const [name, preset] of TEXT_ANIM_PRESETS) {
          const b = el('button', { class: 'v-chip', tabindex: '-1' }, name);
          b.onclick = () => {
            c.anim = { ...ANIM_NONE, ...preset };
            vCommit(`Animación: ${name}`);
            this.renderInspector();
            this.renderTimeline();
            VEngine.previewClip(c);
          };
          chips.append(b);
        }
        an.append(chips);
      }
      const opts = (list) => list.filter(([v]) => isText || !PER_CHAR.has(v));
      const animSel = (label, key, list) => {
        const e = el('select', {}, opts(list).map(([v, t]) => el('option', { value: v }, t)));
        e.value = A[key];
        e.onchange = () => { ensure()[key] = e.value; commit(); this.renderInspector(); this.renderTimeline(); VEngine.requestRender(); };
        an.append(el('div', { class: 'v-field' }, el('label', {}, label), el('div', { class: 'v-ctl' }, e)));
      };
      animSel('Entrada', 'in', ANIM_IN);
      if (A.in !== 'none') num(an, 'Duración', ensure(), 'inDur', { min: 0.1, max: 5, step: 0.05, unit: 's' });
      animSel('Salida', 'out', ANIM_OUT);
      if (A.out !== 'none') num(an, 'Duración', ensure(), 'outDur', { min: 0.1, max: 5, step: 0.05, unit: 's' });
      animSel('Continua', 'loop', ANIM_LOOP);
      if (A.loop !== 'none') num(an, 'Velocidad', ensure(), 'loopSpeed', { min: 0.2, max: 3, step: 0.1, unit: '×', dec: 1 });
      const pv = el('button', { class: 'btn', tabindex: '-1' }, '▶ Ver animación');
      pv.onclick = () => VEngine.previewClip(c);
      an.append(pv);
    }

    const prevC = c.kind === 'adjust' ? null : prevAdjacent(c), nextC = c.kind === 'adjust' ? null : nextAdjacent(c);
    const ts = c.kind === 'adjust' ? el('div') : sec('Transiciones entre clips');
    ts.id = 'v-trans-sec';
    if (!prevC && !nextC && c.kind !== 'adjust') {
      ts.append(el('div', { class: 'v-info' }, 'Pega este clip a otro en la misma pista (el imán ayuda) para poner una transición entre ellos.'));
    }
    const transRow = (label, b) => {
      const a = prevAdjacent(b);
      const s = el('select', {}, [['none', 'Ninguna'], ...TRANSITIONS].map(([v, t]) => el('option', { value: v }, t)));
      s.value = b.trans?.type || 'none';
      s.onchange = () => { setTransition(b.id, s.value); };
      ts.append(el('div', { class: 'v-field' }, el('label', {}, label), el('div', { class: 'v-ctl' }, s)));
      if (b.trans) {
        const maxD = +Math.min(a.duration, b.duration).toFixed(2);
        num(ts, 'Duración', b.trans, 'duration', { min: 0.1, max: Math.max(0.1, maxD), step: 0.05, unit: 's', timing: true });
      }
    };
    if (prevC) transRow('Entrada', c);
    if (nextC) transRow('Salida', nextC);

    if (hasSource) {
      const vs = sec('Velocidad');
      if (c.freeze) {
        vs.append(el('div', { class: 'v-info' }, `❄ Fotograma congelado (segundo ${c.in.toFixed(2)} del original). Cambia su duración en la línea de tiempo.`));
      } else {
        const chips = el('div', { class: 'v-chips' });
        for (const sp of [0.25, 0.5, 0.75, 1, 1.5, 2, 4]) {
          const b = el('button', { class: 'v-chip' + (Math.abs((c.speed || 1) - sp) < 0.001 ? ' on' : ''), tabindex: '-1' }, `${sp}×`);
          b.onclick = () => setClipSpeed(c, sp);
          chips.append(b);
        }
        vs.append(chips);
        const row = el('div', { class: 'v-field' }, el('label', {}, 'Velocidad'));
        const rng = el('input', { type: 'range', min: -332, max: 300, step: 1 }); // escala logarítmica 0,1× – 8×
        const nin = el('input', { type: 'number', min: 0.1, max: 8, step: 0.05 });
        rng.value = Math.round(Math.log2(c.speed || 1) * 100);
        nin.value = +(c.speed || 1).toFixed(2);
        rng.oninput = () => { nin.value = +(2 ** (rng.value / 100)).toFixed(2); };
        rng.onchange = () => setClipSpeed(c, +(2 ** (rng.value / 100)).toFixed(2));
        nin.onchange = () => setClipSpeed(c, parseFloat(nin.value));
        row.append(el('div', { class: 'v-ctl' }, rng, nin, el('span', { class: 'unit' }, '×')));
        vs.append(row);
        const rs = el('select', {}, SPEED_RAMPS.map(([v, t]) => el('option', { value: v }, t)));
        rs.value = c.ramp || 'none';
        rs.onchange = () => setClipRamp(c, rs.value);
        vs.append(el('div', { class: 'v-field' }, el('label', {}, 'Curva'), el('div', { class: 'v-ctl' }, rs)));
        const rev = el('input', { type: 'checkbox' });
        rev.checked = !!c.reverse;
        rev.onchange = () => toggleReverse(c);
        vs.append(el('div', { class: 'v-field' }, el('span'), el('label', { class: 'check-label' }, rev, 'Reproducir al revés')));
        const kp = el('input', { type: 'checkbox' });
        kp.checked = c.keepPitch !== false;
        kp.onchange = () => { c.keepPitch = kp.checked; commit(); VEngine.syncMedia(true); };
        vs.append(el('div', { class: 'v-field' }, el('span'), el('label', { class: 'check-label' }, kp, 'Mantener el tono de la voz')));
        vs.append(el('div', { class: 'v-info' }, `Usa ${clipSpan(c).toFixed(2)} s del original en ${c.duration.toFixed(2)} s de video.${c.reverse ? ' Al revés el sonido se oye en la exportación (en la vista previa va en silencio).' : ''}`));
      }
      if (c.kind === 'video') {
        const fz = el('button', { class: 'btn', tabindex: '-1' }, '❄ Congelar fotograma en el cursor (2 s)');
        fz.onclick = () => runAction({ action: () => freezeFrameAtPlayhead(2) });
        vs.append(fz);
      }
      if (hasSpeedFx(c) && !c.freeze) {
        const rb = el('button', { class: 'btn', tabindex: '-1' }, 'Velocidad normal');
        rb.onclick = () => applySpeedChange(c, () => { c.speed = 1; c.ramp = 'none'; c.reverse = false; }, 'Velocidad normal');
        vs.append(rb);
      }
    }

    const st = sec('Tiempo');
    num(st, 'Inicio', c, 'start', { min: 0, step: 0.01, unit: 's', range: false, timing: true });
    const kfc = hasSource ? avgFactor(c) : 0;
    const maxDur = hasSource && m && kfc > 0 ? (c.reverse ? c.in + clipSpan(c) : m.duration - c.in) / kfc : 3600;
    num(st, 'Duración', c, 'duration', { min: minClipDur(), max: +maxDur.toFixed(3), step: 0.01, unit: 's', range: false, timing: true });
    if (hasSource) st.append(el('div', { class: 'v-info' }, `Desde el segundo ${c.in.toFixed(2)} del archivo original`));

    const tr = sec('Fundidos del clip');
    num(tr, 'Fundido entrada', c, 'fadeIn', { min: 0, max: Math.min(10, +(c.duration).toFixed(2)), step: 0.05, unit: 's', timing: true });
    num(tr, 'Fundido salida', c, 'fadeOut', { min: 0, max: Math.min(10, +(c.duration).toFixed(2)), step: 0.05, unit: 's', timing: true });

    if (hasSource) {
      const a = sec('Audio');
      num(a, 'Volumen', c, 'volume', { min: 0, max: 200, factor: 100, unit: '%', dec: 0 });
      if (!m?.synth) {
        const nb = el('button', { class: 'btn', tabindex: '-1' }, '🔇 Reducir ruido de fondo…');
        nb.onclick = () => runAction({ action: () => denoiseClipDialog(c) });
        a.append(nb);
        const sb = el('button', { class: 'btn', tabindex: '-1' }, '💬 Generar subtítulos de este clip');
        sb.onclick = () => runAction({ action: () => subtitlesDialog(c) });
        a.append(sb);
        const nSubs = Video.project.clips.filter((k) => k.sub && k.sub.source === c.id).length;
        if (nSubs) a.append(el('div', { class: 'v-info' }, `Este clip tiene ${nSubs} subtítulos.`));
      }
    }

    if (c.kind === 'adjust') {
      const v = sec('Mezcla');
      num(v, 'Opacidad', c, 'opacity', { min: 0, max: 100, factor: 100, unit: '%', dec: 0 });
      const col = sec('Color');
      num(col, 'Brillo', c, 'brightness', { min: 0, max: 200, unit: '%', dec: 0 });
      num(col, 'Contraste', c, 'contrast', { min: 0, max: 200, unit: '%', dec: 0 });
      num(col, 'Saturación', c, 'saturation', { min: 0, max: 300, unit: '%', dec: 0 });
      num(col, 'Blanco y negro', c, 'grayscale', { min: 0, max: 100, unit: '%', dec: 0 });
      num(col, 'Desenfoque', c, 'blur', { min: 0, max: 40, step: 0.5, unit: 'px', dec: 1 });
    } else if (visual) {
      const v = sec('Encuadre');
      if (c.kind === 'video' || c.kind === 'image') sel(v, 'Ajuste', c, 'fit', [['contain', 'Encajar'], ['cover', 'Rellenar'], ['stretch', 'Estirar']]);
      num(v, 'Opacidad', c, 'opacity', { min: 0, max: 100, factor: 100, unit: '%', dec: 0 });
      num(v, 'Escala', c, 'scale', { min: 5, max: 400, factor: 100, unit: '%', dec: 0 });
      num(v, 'Posición X', c, 'x', { min: -Video.project.width, max: Video.project.width, unit: 'px', dec: 0 });
      num(v, 'Posición Y', c, 'y', { min: -Video.project.height, max: Video.project.height, unit: 'px', dec: 0 });
      num(v, 'Rotación', c, 'rotation', { min: -180, max: 180, unit: '°', dec: 0 });
      v.append(el('button', { class: 'btn v-reset', onclick: () => { Object.assign(c, { x: 0, y: c.kind === 'text' ? c.y : 0, scale: 1, rotation: 0 }); live(false); commit(); this.renderInspector(); } }, 'Centrar y restablecer'));
      if (['text', 'sticker', 'image'].includes(c.kind)) {
        const tk = sec('Seguimiento de movimiento');
        if (c.track?.pts?.length) {
          const p = c.track.pts;
          tk.append(el('div', { class: 'v-info' }, `Pegado a un punto del video entre ${p[0][0].toFixed(1)} s y ${p[p.length - 1][0].toFixed(1)} s. Moverlo ajusta su posición respecto al punto.`));
          tk.append(el('button', { class: 'btn', tabindex: '-1', onclick: () => runAction({ action: () => trackClipDialog(c) }) }, '🎯 Volver a seguir otro punto…'),
            el('button', { class: 'btn', tabindex: '-1', onclick: () => { delete c.track; commit(); VEngine.requestRender(); this.renderInspector(); } }, 'Quitar el seguimiento'));
        } else {
          tk.append(el('div', { class: 'v-info' }, 'Pega este elemento a algo que se mueve en un video (una cara, una pelota, un coche): coloca el cursor en el momento deseado y elige el punto.'));
          tk.append(el('button', { class: 'btn', tabindex: '-1', onclick: () => runAction({ action: () => trackClipDialog(c) }) }, '🎯 Seguir un punto del video…'));
        }
      }

      if (c.kind !== 'text' && c.kind !== 'sticker') {
        const col = sec('Color');
        num(col, 'Brillo', c, 'brightness', { min: 0, max: 200, unit: '%', dec: 0 });
        num(col, 'Contraste', c, 'contrast', { min: 0, max: 200, unit: '%', dec: 0 });
        num(col, 'Saturación', c, 'saturation', { min: 0, max: 300, unit: '%', dec: 0 });
        num(col, 'Blanco y negro', c, 'grayscale', { min: 0, max: 100, unit: '%', dec: 0 });
        num(col, 'Desenfoque', c, 'blur', { min: 0, max: 40, step: 0.5, unit: 'px', dec: 1 });
      }
    }
    const del = el('button', { class: 'btn v-danger', onclick: deleteSelectedClip }, 'Eliminar clip');
    box.append(el('div', { class: 'v-sec' }, del));
  },

  highlightTransSection() {
    const s = $('#v-trans-sec');
    if (!s) return;
    s.scrollIntoView({ block: 'nearest' });
    s.classList.add('flash');
    setTimeout(() => s.classList.remove('flash'), 900);
  },

  // ---------- Panel de transiciones ----------
  buildTransitionsPane() {
    const box = $('#v-trans-list');
    box.innerHTML = '';
    for (const [type, name] of TRANSITIONS) {
      const cv = createCanvas(128, 72);
      const tile = el('div', { class: 'v-ttile', draggable: 'true', title: `${name}\nArrastra entre dos clips · doble clic: aplicar en el corte más cercano` }, cv, el('div', { class: 'v-mname' }, name));
      const ctx = cv.getContext('2d');
      const draw = (p) => drawTransitionPreview(ctx, type, p, cv.width, cv.height);
      draw(0.5);
      let raf = 0, t0 = 0;
      const loop = (now) => {
        const p = ((now - t0) / 1400) % 1.4;
        draw(clamp(p, 0, 1));
        raf = requestAnimationFrame(loop);
      };
      tile.addEventListener('mouseenter', () => { t0 = performance.now(); raf = requestAnimationFrame(loop); });
      tile.addEventListener('mouseleave', () => { cancelAnimationFrame(raf); draw(0.5); });
      tile.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-vtrans', type); e.dataTransfer.effectAllowed = 'copy'; });
      tile.addEventListener('dblclick', () => runAction({ action: () => addTransitionAtPlayhead(type) }));
      box.append(tile);
    }
  },

  setLibraryTab(tab) {
    for (const b of document.querySelectorAll('.v-libtab')) b.classList.toggle('active', b.dataset.tab === tab);
    $('#v-media-pane').classList.toggle('hidden', tab !== 'media');
    $('#v-trans-pane').classList.toggle('hidden', tab !== 'trans');
    $('#v-sound-pane').classList.toggle('hidden', tab !== 'sound');
    $('#v-fx-pane').classList.toggle('hidden', tab !== 'fx');
    $('#v-stk-pane').classList.toggle('hidden', tab !== 'stickers');
    if (tab !== 'sound') stopPreview();
    if (tab === 'fx' && !this.fxBuilt) { this.fxBuilt = true; this.buildFxPane(); }
    if (tab === 'stickers' && !this.stkBuilt) { this.stkBuilt = true; this.buildStickersPane(); }
  },

  // ---------- Panel de stickers ----------
  buildStickersPane() {
    const box = $('#v-stk-list');
    box.innerHTML = '';
    box.append(el('div', { class: 'v-empty' }, 'Arrastra un sticker a la vista previa (donde quieras que aparezca) o a la línea de tiempo. Doble clic: añadirlo en el cursor.'));
    const tile = (payload, name, w, h, cls) => {
      const cv = createCanvas(w, h);
      const t = el('div', { class: cls, draggable: 'true', title: `${name}\nArrastra a la vista previa o a la línea de tiempo · doble clic: añadir` }, cv);
      if (cls.startsWith('v-ttile')) t.append(el('div', { class: 'v-mname' }, name));
      const still = payload.startsWith('particles') ? 1.2 : payload.startsWith('shape') ? 2.2 : 0.35;
      stickerPreview(cv, payload, still);
      let raf = 0, t0 = 0;
      const loop = (now) => { stickerPreview(cv, payload, (now - t0) / 1000); raf = requestAnimationFrame(loop); };
      t.addEventListener('mouseenter', () => { t0 = performance.now(); raf = requestAnimationFrame(loop); });
      t.addEventListener('mouseleave', () => { cancelAnimationFrame(raf); stickerPreview(cv, payload, still); });
      t.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-vsticker', payload); e.dataTransfer.effectAllowed = 'copy'; });
      t.addEventListener('dblclick', () => runAction({ action: () => addStickerClip(payload) }));
      return t;
    };
    box.append(el('div', { class: 'v-sound-title' }, 'Emojis animados'));
    const eg = el('div', { class: 'v-emoji-grid' });
    for (const [ch, name] of EMOJIS) eg.append(tile(`emoji:${ch}`, name, 72, 72, 'v-etile'));
    box.append(eg, el('div', { class: 'v-sound-title' }, 'Stickers'));
    const sg = el('div', { class: 'v-trans-grid' });
    for (const [id, d] of Object.entries(STICKERS)) sg.append(tile(`shape:${id}`, d.name, 128, 72, 'v-ttile'));
    box.append(sg, el('div', { class: 'v-sound-title' }, 'Lluvia y explosiones'));
    const pg = el('div', { class: 'v-trans-grid' });
    for (const [id, d] of Object.entries(PARTICLES)) pg.append(tile(`particles:${id}`, d.name, 128, 72, 'v-ttile v-dark'));
    box.append(pg);
  },

  // ---------- Panel de filtros y efectos ----------
  buildFxPane() {
    const box = $('#v-fx-list');
    box.innerHTML = '';
    const adj = el('button', { class: 'btn v-voice-big', tabindex: '-1', title: 'Una capa que aplica filtros y efectos a todo lo que hay debajo' }, '✧ Añadir capa de ajuste');
    adj.onclick = () => runAction({ action: () => addAdjustClip() });
    box.append(
      el('div', { class: 'v-empty' }, 'Arrastra un filtro o efecto sobre un clip (también sobre textos), o selecciona el clip y haz doble clic. Sin clip seleccionado se crea una capa de ajuste que afecta a todo.'),
      adj,
      el('div', { class: 'v-sound-title' }, 'Efectos de texto'));
    const tgrid = el('div', { class: 'v-trans-grid' });
    for (const [id, d] of Object.entries(TEXT_FX)) {
      if (id === 'none') continue;
      const cv = createCanvas(128, 72);
      textFxPreview(cv, id);
      const t = el('div', { class: 'v-ttile', draggable: 'true', title: `${d.name}\nArrastra sobre un texto · doble clic: aplicar al texto seleccionado` }, cv, el('div', { class: 'v-mname' }, d.name));
      t.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-vfx', `tfx:${id}`); e.dataTransfer.effectAllowed = 'copy'; });
      t.addEventListener('dblclick', () => runAction({ action: () => applyFxPayload(`tfx:${id}`) }));
      tgrid.append(t);
    }
    box.append(tgrid, el('div', { class: 'v-sound-title' }, 'Filtros'));
    const tile = (payload, name, clipLike, animated) => {
      const cv = createCanvas(128, 72);
      const t = el('div', { class: 'v-ttile', draggable: 'true', title: `${name}\nArrastra sobre un clip · doble clic: aplicar` }, cv, el('div', { class: 'v-mname' }, name));
      fxPreview(cv, clipLike, 1.2);
      if (animated) {
        let raf = 0, t0 = 0;
        const loop = (now) => { fxPreview(cv, clipLike, (now - t0) / 1000 + 1.2); raf = requestAnimationFrame(loop); };
        t.addEventListener('mouseenter', () => { t0 = performance.now(); raf = requestAnimationFrame(loop); });
        t.addEventListener('mouseleave', () => { cancelAnimationFrame(raf); fxPreview(cv, clipLike, 1.2); });
      }
      t.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-vfx', payload); e.dataTransfer.effectAllowed = 'copy'; });
      t.addEventListener('dblclick', () => runAction({ action: () => applyFxPayload(payload) }));
      return t;
    };
    const looks = el('div', { class: 'v-trans-grid' });
    for (const [id, L] of Object.entries(LOOKS)) looks.append(tile(`look:${id}`, L.name, { look: { id, amount: 100 } }, false));
    box.append(looks, el('div', { class: 'v-sound-title' }, 'Efectos'));
    const effs = el('div', { class: 'v-trans-grid' });
    for (const [id, E] of Object.entries(EFFECTS)) effs.append(tile(`fx:${id}`, E.name, { effects: [{ id, amount: E.def }] }, true));
    box.append(effs);
  },

  // ---------- Panel de sonidos ----------
  buildSoundsPane() {
    const box = $('#v-sound-list');
    box.innerHTML = '';
    const voiceBtn = el('button', { class: 'btn primary v-voice-big', tabindex: '-1' }, '🎙 Grabar voz');
    voiceBtn.onclick = () => runAction({ action: () => Voice.open() });
    box.append(
      el('div', { class: 'v-sound-title' }, 'Voz'),
      el('div', { class: 'v-empty' }, 'Graba una narración con el micrófono mientras se reproduce el video. Se coloca en el cursor, en una pista "Voz".'),
      voiceBtn,
    );
    box.append(
      el('div', { class: 'v-sound-title' }, 'Música'),
      el('div', { class: 'v-empty' }, 'Música original generada al momento: elige un estilo, escúchala y añádela. Sin derechos de autor.'),
    );
    const styles = el('div', { class: 'v-sgrid' });
    for (const [id, S] of Object.entries(MUSIC_STYLES)) {
      const t = el('button', { class: 'v-stile v-music', tabindex: '-1', title: `${S.name} · ${S.bpm} BPM` }, el('span', { class: 'v-sicon' }, S.icon), el('span', {}, S.name));
      t.addEventListener('click', () => this.musicDialog(id));
      styles.append(t);
    }
    box.append(styles);
    box.append(el('div', { class: 'v-sound-title' }, 'Efectos de sonido'),
      el('div', { class: 'v-empty' }, '▶ para escuchar · arrastra a una pista o doble clic para añadirlo en el cursor.'));
    const grid = el('div', { class: 'v-sgrid v-sfxlist' });
    for (const s of SFX) {
      const play = el('button', { class: 'v-splay', title: 'Escuchar', tabindex: '-1' }, '▶');
      const t = el('div', { class: 'v-stile', draggable: 'true', title: `${s.name}\nDoble clic: añadir en el cursor` }, el('span', { class: 'v-sicon' }, s.icon), el('span', { class: 'v-sname' }, s.name), play);
      play.addEventListener('click', async (e) => {
        e.stopPropagation();
        try { const { url } = await synthAudio({ type: 'sfx', id: s.id }); playPreview(url); } catch (err) { reportError(err); }
      });
      t.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-vsfx', s.id); e.dataTransfer.effectAllowed = 'copy'; });
      t.addEventListener('dblclick', () => runAction({ action: () => addSynthToTimeline({ type: 'sfx', id: s.id }) }));
      grid.append(t);
    }
    box.append(grid);
  },

  musicDialog(style = 'alegre') {
    const S = MUSIC_STYLES[style];
    const defDur = Math.min(300, Math.max(30, Math.ceil(projectEnd())));
    const params = (v) => ({ type: 'music', style: v.style, bpm: clamp(Math.round(v.bpm), 50, 180), key: +v.key, duration: clamp(Math.round(v.duration), 5, 600), seed: clamp(Math.round(v.seed), 1, 99999) });
    let previewing = false;
    Dialog.open({
      title: 'Generar música',
      width: 420,
      fields: [
        { type: 'select', key: 'style', label: 'Estilo', options: Object.entries(MUSIC_STYLES).map(([k, s]) => [k, `${s.icon} ${s.name}`]), value: style },
        { type: 'number', key: 'bpm', label: 'Tempo', min: 50, max: 180, value: S.bpm, unit: 'BPM' },
        { type: 'select', key: 'key', label: 'Tonalidad', options: NOTE_NAMES.map((n, i) => [String(i), n]), value: String(Math.floor(Math.random() * 12)) },
        { type: 'number', key: 'duration', label: 'Duración', min: 5, max: 600, value: defDur, unit: 's' },
        { type: 'number', key: 'seed', label: 'Variación', min: 1, max: 99999, value: 1 + Math.floor(Math.random() * 9999) },
        { type: 'button', label: '🎲 Otra variación', onClick: (v, set) => { set('seed', 1 + Math.floor(Math.random() * 9999)); } },
        { type: 'button', label: '▶ Escuchar', onClick: async (v, set, btn) => {
          if (previewing) { stopPreview(); previewing = false; btn.textContent = '▶ Escuchar'; return; }
          btn.textContent = 'Generando…';
          try {
            const p = params(v);
            const { url } = await synthAudio({ ...p, duration: Math.min(p.duration, 20) });
            if (!Dialog.isOpen) return;
            playPreview(url);
            previewing = true;
            btn.textContent = '■ Parar';
            previewAudio.onended = () => { previewing = false; btn.textContent = '▶ Escuchar'; };
          } catch (e) { reportError(e); btn.textContent = '▶ Escuchar'; }
        } },
        { type: 'check', key: 'add', label: 'Añadir a la línea de tiempo desde el segundo 0', value: true },
        { type: 'info', html: '<span class="muted">La vista previa reproduce los primeros 20 s. La música termina con un fundido.</span>' },
      ],
      okText: 'Crear música',
      onInput: (k, v, set) => { if (k === 'style') set('bpm', MUSIC_STYLES[v.style].bpm); },
      onOk: (v) => {
        stopPreview();
        const p = params(v);
        runAction({ action: async () => {
          if (v.add) await addSynthToTimeline(p, 0);
          else { await getSynthMedia(p); this.setLibraryTab('media'); }
          toast('Música creada');
        } });
      },
      onCancel: () => stopPreview(),
    });
  },

  // ---------- Diálogos ----------
  newProjectDialog() {
    if (Video.dirty && !window.confirm('Hay cambios sin guardar en el proyecto de video.\n¿Quieres descartarlos?')) return;
    this.projectSettingsDialog(true);
  },

  projectSettingsDialog(isNew = false) {
    const P = Video.project;
    const presets = [['1920x1080', 'Full HD 1920 × 1080 (16:9)'], ['1280x720', 'HD 1280 × 720 (16:9)'], ['3840x2160', '4K 3840 × 2160 (16:9)'],
      ['1080x1920', 'Vertical 1080 × 1920 (9:16)'], ['1080x1080', 'Cuadrado 1080 × 1080 (1:1)'], ['1080x1350', 'Retrato 1080 × 1350 (4:5)']];
    const cur = `${P.width}x${P.height}`;
    const opts = presets.some((p) => p[0] === cur) ? presets : [[cur, `Actual ${P.width} × ${P.height}`], ...presets];
    Dialog.open({
      title: isNew ? 'Nuevo proyecto de video' : 'Ajustes del proyecto',
      fields: [
        { type: 'select', key: 'size', label: 'Resolución', options: opts, value: isNew ? '1920x1080' : cur },
        { type: 'select', key: 'fps', label: 'Fotogramas/s', options: [['24', '24'], ['25', '25'], ['30', '30'], ['50', '50'], ['60', '60']], value: String(isNew ? 30 : P.fps) },
        { type: 'text', key: 'bg', label: 'Color de fondo', value: isNew ? '#000000' : P.bg },
      ],
      onOk: (v) => {
        const [w, h] = v.size.split('x').map(Number);
        const fps = +v.fps;
        const bg = /^#[0-9a-f]{6}$/i.test(v.bg.trim()) ? v.bg.trim() : '#000000';
        if (isNew) { newVideoProject(w, h, fps); Video.project.bg = bg; vHistReset(); return; }
        P.width = w; P.height = h; P.fps = fps; P.bg = bg;
        applyVideoCanvasSize();
        vCommit('Ajustes del proyecto');
        this.refreshAll();
      },
    });
  },

  async openProject() {
    if (Video.dirty && !window.confirm('Hay cambios sin guardar en el proyecto de video.\n¿Quieres descartarlos?')) return;
    if (window.api) {
      const r = await window.api.openFile({ videoProject: true });
      if (r) loadVideoProject(JSON.parse(r.text), r.path, r.name);
    } else {
      const inp = el('input', { type: 'file', accept: '.lienzov' });
      inp.onchange = async () => { const f = inp.files[0]; if (f) loadVideoProject(JSON.parse(await f.text()), null, f.name); };
      inp.click();
    }
  },

  async saveProject(as) {
    const unsaved = Video.project.media.filter((m) => !m.path && !m.data && !m.synth);
    if (unsaved.length) toast(`${unsaved.length} medio(s) no se guardarán en el proyecto (se abrieron sin ruta de archivo).`, 4000);
    const data = JSON.stringify(videoProjectData());
    let path = Video.file.path;
    if (window.api) {
      if (as || !path) {
        path = await window.api.saveDialog({ defaultPath: Video.file.name, filters: [{ name: 'Proyecto de video Lienzo', extensions: ['lienzov'] }] });
        if (!path) return;
      }
      await window.api.writeFile(path, data, 'utf8');
    } else {
      downloadData(Video.file.name, data, 'utf8', 'lienzov');
    }
    Video.file = { path, name: path ? path.split(/[\\/]/).pop() : Video.file.name };
    setVideoDirty(false);
    toast(`Proyecto guardado: ${Video.file.name}`);
  },

  shortcutsDialog() {
    Dialog.info('Atajos del editor de video', `
      <table>
        <tr><td><kbd>Espacio</kbd></td><td>Reproducir / pausar</td></tr>
        <tr><td><kbd>←</kbd> <kbd>→</kbd></td><td>Fotograma anterior / siguiente (con <kbd>Mayús</kbd>: 1 segundo)</td></tr>
        <tr><td><kbd>Inicio</kbd> / <kbd>Fin</kbd></td><td>Ir al principio / al final</td></tr>
        <tr><td><kbd>S</kbd></td><td>Dividir el clip en el cursor</td></tr>
        <tr><td><kbd>Supr</kbd></td><td>Eliminar el clip seleccionado</td></tr>
        <tr><td><kbd>Ctrl+D</kbd></td><td>Duplicar el clip seleccionado</td></tr>
        <tr><td><kbd>Ctrl+T</kbd></td><td>Añadir una transición en el corte más cercano</td></tr>
        <tr><td><kbd>T</kbd></td><td>Añadir un texto en el cursor</td></tr>
        <tr><td><kbd>R</kbd></td><td>Grabar voz con el micrófono (en la ventana: <kbd>Espacio</kbd> graba/detiene, <kbd>Esc</kbd> cancela)</td></tr>
        <tr><td><kbd>Ctrl+I</kbd></td><td>Importar medios</td></tr>
        <tr><td><kbd>Ctrl+M</kbd></td><td>Exportar video</td></tr>
        <tr><td><kbd>Ctrl</kbd> + rueda</td><td>Zoom de la línea de tiempo</td></tr>
        <tr><td>Arrastrar en la vista previa</td><td>Mover el clip seleccionado en el encuadre</td></tr>
        <tr><td>Bordes de un clip</td><td>Arrastrar para recortar</td></tr>
      </table>`);
  },
};
