'use strict';
// Animador: interfaz (herramientas, opciones, paneles, menús, atajos, archivos).

function anInit() {
  if (Anim.inited) return;
  Anim.inited = true;
  anNewProject(1920, 1080, 30);
  AnimUI.init();
}

const anSec = (title, ...children) => el('div', { class: 'v-sec' }, title ? el('div', { class: 'v-sec-title' }, title) : null, ...children);
const anField = (label, ...ctl) => el('div', { class: 'v-field' }, el('label', {}, label), el('div', { class: 'v-ctl' }, ...ctl));
function anNumInput(value, { min, max, step = 1, unit = '' } = {}, onChange) {
  const n = el('input', { type: 'number', min, max, step });
  n.value = Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
  n.onchange = () => { let v = parseFloat(n.value); if (!Number.isFinite(v)) return; if (min != null) v = Math.max(min, v); if (max != null) v = Math.min(max, v); onChange(v); };
  n.onkeydown = (e) => e.stopPropagation();
  return unit ? [n, el('span', { class: 'unit' }, unit)] : [n];
}
function anSelect(options, value, onChange) {
  const s = el('select', {}, options.map(([v, t]) => el('option', { value: v }, t)));
  s.value = value;
  s.onchange = () => { onChange(s.value); s.blur(); };
  return s;
}
function anCheck(label, value, onChange) {
  const c = el('input', { type: 'checkbox' });
  c.checked = !!value;
  c.onchange = () => onChange(c.checked);
  return el('label', { class: 'a-check' }, c, label);
}
const anBtn = (label, onClick, cls = 'btn', title) => { const b = el('button', { class: cls, title }, label); b.onclick = () => runAction({ action: onClick }); return b; };

const AnimUI = {
  side: 'props',
  showMesh: true,
  frameClip: null,

  init() {
    AnimView.init();
    AnimTimeline.init();
    this.buildTimelineBar();
    $('#a-tl-frames').addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('text/x-lienzo-lib')) e.preventDefault(); });
    $('#a-tl-frames').addEventListener('drop', (e) => {
      const id = e.dataTransfer.getData('text/x-lienzo-lib');
      if (!id || !id.startsWith('sound:')) return;
      e.preventDefault();
      const h = AnimTimeline.hit(e);
      runAction({ action: () => { anPlaceSound(id.slice(6), h.f || 0); anCommit('Añadir sonido'); this.refreshAll(); } });
    });
  },

  onShow() {
    AnimView.resize();
    this.refreshAll();
    setTimeout(() => { AnimView.resize(); AnimTimeline.render(); }, 0);
  },

  refreshAll() {
    if (!Anim.inited) return;
    this.buildTools();
    this.buildOptions();
    this.renderSide();
    AnimTimeline.renderLayers();
    AnimTimeline.render();
    AnimView.requestRender();
    this.refreshStatus();
    updateTitle();
  },

  refreshPanels() { this.renderSide(); this.buildOptions(); this.refreshStatus(); AnimView.requestRender(); },

  refreshStatus() {
    const P = anP();
    $('#st-size').textContent = `${P.width} × ${P.height} px · ${P.fps} fps`;
    this.refreshZoom();
    const t = anTop();
    $('#st-msg').textContent = t ? (t.type === 'rig' ? 'Editando personaje · Esc para volver' : 'Editando símbolo · Esc para volver') : '';
  },
  refreshZoom() { $('#st-zoom').textContent = Math.round(AnimView.zoom * 100) + '%'; const z = $('#a-zoom-label'); if (z) z.textContent = Math.round(AnimView.zoom * 100) + '%'; },
  setPos(p) { $('#st-pos').textContent = p ? `${Math.round(p.x)}, ${Math.round(p.y)}` : ''; },

  // ---------- Herramientas ----------

  mode() { return anInRig() ? 'rig' : 'stage'; },

  setTool(id) {
    const t = AN_TOOLS.find((x) => x.id === id);
    if (!t || !t.modes.includes(this.mode())) return;
    AnimView.tool = id;
    if (anInRig() && id !== 'pose' && Object.values(Anim.testPose).some(Boolean)) Anim.testPose = {};
    this.buildTools();
    this.buildOptions();
    this.renderHint();
    AnimView.updateCursor();
    AnimView.requestRender();
  },

  buildTools() {
    const box = $('#a-tools');
    box.innerHTML = '';
    if (!AN_TOOLS.find((t) => t.id === AnimView.tool)?.modes.includes(this.mode())) AnimView.tool = 'select';
    for (const t of AN_TOOLS) {
      if (!t.modes.includes(this.mode())) continue;
      const b = el('button', { class: 'tool a-tool' + (AnimView.tool === t.id ? ' active' : ''), title: `${t.name} (${t.key}) · Alt+clic: ayuda`, tabindex: '-1' }, t.icon);
      b.onclick = (e) => { if (e.altKey) { showToolHelp(t, true); return; } this.setTool(t.id); };
      box.append(b);
    }
    const col = el('input', { type: 'color', class: 'a-color', title: 'Color del pincel y las formas', tabindex: '-1' });
    col.value = AN_OPTS.brush.color;
    col.oninput = () => { AN_OPTS.brush.color = col.value; AN_OPTS.shape.color = col.value; };
    box.append(el('div', { class: 'tool-sep' }), col);
    this.renderHint();
  },

  renderHint() {
    const hints = {
      stage: {
        select: 'Clic para seleccionar · arrastra para mover · asas para escalar y girar · doble clic en un símbolo o personaje para editarlo',
        brush: 'Dibuja en el fotograma actual de la capa. Para animar a mano: F7 (fotograma clave vacío) y vuelve a dibujar con el papel cebolla activado.',
        eraser: 'Borra el dibujo del fotograma actual',
        shape: 'Arrastra para dibujar la forma (Mayús: proporcional)',
        pose: 'Arrastra un hueso: el brazo o la pierna se acomoda solo (cinemática inversa). Alt: gira solo ese hueso. Arrastra la cadera para mover al personaje.',
        path: 'Dibuja la trayectoria que seguirá el objeto de la capa actual durante su interpolación',
        camera: 'Arrastra para mover la cámara · rueda para acercar o alejar',
      },
      rig: {
        select: 'Clic en una pieza para moverla, girarla o escalarla · arrastra las articulaciones de los huesos para ajustarlas',
        bone: 'Arrastra para crear un hueso. Empieza en la punta de otro hueso para encadenarlos (hombro → codo → mano).',
        lasso: 'Rodea con el lazo una parte de la imagen (un brazo, la cabeza…) para convertirla en una pieza aparte',
        brush: 'Pinta sobre la pieza seleccionada, o en vacío para crear una pieza nueva',
        eraser: 'Borra de la pieza seleccionada',
        pose: 'Prueba cómo se mueve el personaje (no se guarda)',
      },
    };
    const h = $('#a-hint');
    const text = hints[this.mode()]?.[AnimView.tool] || '';
    h.textContent = text;
    h.classList.toggle('hidden', !text);
  },

  buildOptions() {
    const bar = $('#a-options');
    bar.innerHTML = '';
    bar.append(this.crumbsEl());
    const t = AnimView.tool;
    const range = (o, key, min, max, label, unit = '') => {
      const r = el('input', { type: 'range', min, max, tabindex: '-1' });
      const n = el('span', { class: 'a-optval' }, o[key] + unit);
      r.value = o[key];
      r.oninput = () => { o[key] = +r.value; n.textContent = r.value + unit; AnimView.requestRender(); };
      return el('label', { class: 'opt' }, label, r, n);
    };
    const opts = el('div', { class: 'a-opts' });
    if (t === 'brush') this.brushOptions(opts, range);
    else if (t === 'eraser') opts.append(range(AN_OPTS.eraser, 'size', 1, 300, 'Tamaño', ' px'));
    else if (t === 'shape') {
      opts.append(el('label', { class: 'opt' }, 'Forma', anSelect([['rect', 'Rectángulo'], ['ellipse', 'Elipse'], ['line', 'Línea']], AN_OPTS.shape.shape, (v) => { AN_OPTS.shape.shape = v; })),
        anCheck('Relleno', AN_OPTS.shape.fill, (v) => { AN_OPTS.shape.fill = v; }), range(AN_OPTS.shape, 'width', 1, 60, 'Grosor', ' px'));
    } else if (t === 'pose') opts.append(anCheck('Cinemática inversa (IK)', AN_OPTS.pose.ik, (v) => { AN_OPTS.pose.ik = v; }), el('span', { class: 'opt-hint' }, 'Alt: girar un solo hueso'));
    else if (t === 'camera' && !anTop()) {
      const cam = anSceneCamera(anScene(), Anim.frame) || anDefaultCam();
      opts.append(el('label', { class: 'opt' }, 'Zoom', ...anNumInput(cam.zoom * 100, { min: 5, max: 4000, unit: '%' }, (v) => this.setCam({ zoom: v / 100 }))),
        el('label', { class: 'opt' }, 'Giro', ...anNumInput(cam.rot, { min: -3600, max: 3600, unit: '°' }, (v) => this.setCam({ rot: v }))),
        anBtn('Centrar', () => this.setCam({ ...anDefaultCam() })));
    }
    bar.append(opts);
    const right = el('div', { class: 'a-opts-right' });
    if (!anInRig()) {
      right.append(
        anCheck('Papel cebolla', Anim.onion.on, (v) => { Anim.onion.on = v; this.buildTimelineBar(); AnimView.requestRender(); }),
        anCheck('Vista de cámara', Anim.camView, (v) => { Anim.camView = v; AnimView.requestRender(); }),
      );
    } else {
      right.append(anCheck('Ver malla', this.showMesh, (v) => { this.showMesh = v; AnimView.requestRender(); }));
    }
    const zl = el('span', { id: 'a-zoom-label', class: 'a-zoomlabel' }, Math.round(AnimView.zoom * 100) + '%');
    right.append(anBtn('−', () => AnimView.setZoom(AnimView.zoom / 1.25), 'btn a-mini'), zl, anBtn('+', () => AnimView.setZoom(AnimView.zoom * 1.25), 'btn a-mini'), anBtn('Ajustar', () => AnimView.fit(), 'btn a-mini'));
    bar.append(right);
  },

  crumbsEl() {
    const box = el('div', { class: 'a-crumbs', id: 'a-crumbs' });
    const sc = anScene();
    const go = (n) => { while (Anim.ctx.length > n) this.exitContext(true); this.refreshAll(); };
    const first = el('button', { class: 'a-crumb' + (Anim.ctx.length ? '' : ' cur') }, '🎬 ' + sc.name);
    first.onclick = () => go(0);
    box.append(first);
    Anim.ctx.forEach((c, i) => {
      const name = c.type === 'symbol' ? '◈ ' + (anFindSymbol(c.id)?.name || '?') : '🦴 ' + (anFindRig(c.id)?.name || '?');
      const b = el('button', { class: 'a-crumb' + (i === Anim.ctx.length - 1 ? ' cur' : '') }, name);
      b.onclick = () => go(i + 1);
      box.append(el('span', { class: 'a-crumb-sep' }, '›'), b);
    });
    return box;
  },
  renderCrumbs() { const c = $('#a-crumbs'); if (c) c.replaceWith(this.crumbsEl()); },

  // ---------- Barra de la línea de tiempo ----------

  buildTimelineBar() {
    const bar = $('#a-tl-bar');
    bar.innerHTML = '';
    const tb = (label, title, fn, cls = 'v-tbtn') => { const b = el('button', { class: cls, title, tabindex: '-1' }, label); b.onclick = () => runAction({ action: fn }); return b; };
    const left = el('div', { class: 'a-tl-left-btns' },
      tb('+ Capa', 'Nueva capa', () => this.addLayer('normal')),
      tb('〰', 'Nueva capa guía de movimiento', () => this.addLayer('guide')),
      tb('🔊', 'Nueva capa de audio', () => this.addLayer('audio')),
      tb('◐', 'Nueva capa de máscara (recorta la capa de debajo)', () => this.addLayer('mask')),
      tb('💡', 'Nueva capa de luces', () => this.addLayer('light')),
      tb('✨', 'Nueva capa de partículas (fuego, humo, lluvia, nieve…)', () => this.particlesDialog()),
      tb('🎥', 'Añadir cámara', () => { this.ensureCameraLayer(); anCommit('Añadir cámara'); this.refreshAll(); }),
      tb('🗑', 'Eliminar capa', () => this.deleteLayer()));
    const play = tb('▶', 'Reproducir / detener (Intro)', () => AnimPlayer.toggle(false), 'v-tbtn a-play');
    play.id = 'a-play';
    const transport = el('div', { class: 'a-transport' },
      tb('⏮', 'Primer fotograma (Inicio)', () => this.seek(0)),
      tb('◀', 'Fotograma anterior (,)', () => this.step(-1)),
      play,
      tb('▶|', 'Fotograma siguiente (.)', () => this.step(1)),
      tb('⏭', 'Último fotograma (Fin)', () => this.seek(anTlLength(anTimeline()) - 1)),
      tb('🔁', 'Repetir en bucle', () => { Anim.loop = !Anim.loop; this.buildTimelineBar(); }, 'v-tbtn' + (Anim.loop ? ' on' : '')),
      el('span', { class: 'a-frameinfo', id: 'a-frameinfo' }),
      el('button', { class: 'v-tbtn a-fps', title: 'Fotogramas por segundo (Ctrl+J para cambiar)', tabindex: '-1', onclick: () => this.docDialog() }, `${anP().fps} fps`));
    const onion = el('div', { class: 'a-onion' + (Anim.onion.on ? ' on' : '') },
      tb('🧅', 'Papel cebolla: ver los fotogramas vecinos', () => { Anim.onion.on = !Anim.onion.on; this.buildTimelineBar(); this.buildOptions(); AnimView.requestRender(); }, 'v-tbtn' + (Anim.onion.on ? ' on' : '')),
      el('label', { class: 'opt', title: 'Fotogramas anteriores (rojo)' }, '◀', ...anNumInput(Anim.onion.before, { min: 0, max: 10 }, (v) => { Anim.onion.before = v | 0; AnimView.requestRender(); })),
      el('label', { class: 'opt', title: 'Fotogramas siguientes (verde)' }, '▶', ...anNumInput(Anim.onion.after, { min: 0, max: 10 }, (v) => { Anim.onion.after = v | 0; AnimView.requestRender(); })));
    const zoom = el('input', { type: 'range', id: 'a-tl-zoom', min: 5, max: 40, value: AnimTimeline.cw, title: 'Ancho de los fotogramas', tabindex: '-1' });
    zoom.oninput = () => AnimTimeline.setCellWidth(+zoom.value);
    bar.append(left, transport, onion, el('label', { class: 'opt a-tlz' }, '↔', zoom));
    this.refreshTransport();
  },

  refreshTransport() {
    const info = $('#a-frameinfo');
    if (!info) return;
    const fps = anP().fps;
    const len = anInRig() ? 1 : anTlLength(anTimeline());
    info.textContent = `Fotograma ${Anim.frame + 1} / ${len} · ${(Anim.frame / fps).toFixed(2)} s de ${(len / fps).toFixed(2)} s`;
    const p = $('#a-play');
    if (p) p.textContent = Anim.playing ? '⏸' : '▶';
  },

  seek(f) {
    if (anInRig()) return;
    if (Anim.playing) AnimPlayer.stop();
    Anim.frame = Math.max(0, f | 0);
    Anim.sel = Anim.sel.filter((id) => anFindSelected(id));
    AnimTimeline.render();
    AnimView.requestRender();
    this.renderSide();
    if (AnimView.tool === 'camera') this.buildOptions();
  },
  step(d) { this.seek(clamp(Anim.frame + d, 0, Math.max(anTlLength(anTimeline()) - 1, Anim.frame + d))); },

  // ---------- Capas ----------

  addLayer(type) {
    if (anInRig()) return;
    if (type === 'mask' || type === 'light' || type === 'particles') return this.addFxLayer(type);
    const tl = anTimeline();
    if (type === 'audio' && anTop()) { toast('Las capas de audio van en la escena'); return; }
    const count = tl.layers.filter((l) => l.type === type).length + 1;
    const name = { normal: 'Capa ', guide: 'Guía ', audio: 'Audio ' }[type] + (type === 'normal' ? tl.layers.filter((l) => l.type === 'normal').length + 1 : count);
    const L = anNewLayer(name, type, anTlLength(tl));
    if (type === 'guide') L.color = '#9b59ff';
    const cur = anLayer(tl);
    const idx = type === 'audio' ? tl.layers.length : Math.max(0, tl.layers.indexOf(cur));
    tl.layers.splice(idx, 0, L);
    if (type === 'guide' && cur && cur.type === 'normal') cur.guide = L.id;
    Anim.layerId = L.id;
    anCommit('Nueva capa');
    this.refreshAll();
    if (type === 'guide') toast('Dibuja la trayectoria con la herramienta Trayectoria (G). La capa de debajo la seguirá en su interpolación.', 4500);
  },

  deleteLayer() {
    const tl = anTimeline();
    const L = anLayer(tl);
    if (!L) return;
    if (tl.layers.filter((l) => l.type !== 'camera').length <= 1 && L.type !== 'camera') { toast('Tiene que quedar al menos una capa'); return; }
    tl.layers = tl.layers.filter((l) => l !== L);
    for (const x of tl.layers) if (x.guide === L.id) x.guide = null;
    Anim.layerId = tl.layers[0]?.id;
    Anim.sel = Anim.sel.filter((id) => anFindSelected(id));
    anCommit('Eliminar capa');
    this.refreshAll();
  },

  duplicateLayer() {
    const tl = anTimeline();
    const L = anLayer(tl);
    if (!L || L.type === 'camera') return;
    const c = anDeep(L);
    c.id = anId('l');
    c.name = L.name + ' copia';
    const ids = new Map();
    for (const k of c.keys) for (const e of k.elements || []) { if (!ids.has(e.id)) ids.set(e.id, anId('e')); e.id = ids.get(e.id); }
    tl.layers.splice(tl.layers.indexOf(L), 0, c);
    Anim.layerId = c.id;
    anCommit('Duplicar capa');
    this.refreshAll();
  },

  ensureCameraLayer() {
    const tl = anScene().timeline;
    let L = tl.layers.find((l) => l.type === 'camera');
    if (!L) {
      L = anNewLayer('Cámara', 'camera', anTlLength(tl));
      L.color = '#ff9f1a';
      L.keys[0].cam = anDefaultCam();
      tl.layers.unshift(L);
    }
    if (Anim.frame >= L.end) L.end = Anim.frame + 1;
    return L;
  },

  async cameraFollowDialog() {
    if (anTop()) return;
    const id = Anim.sel[0];
    const tl = anScene().timeline;
    const found = id && anFindSelected(id, tl, Anim.frame);
    if (!found) { toast('Selecciona en el escenario el elemento que debe seguir la cámara'); return; }
    const total = anTlLength(tl);
    const cur = anSceneCamera(anScene(), Anim.frame);
    const z = Math.round((cur?.zoom || 1) * 100);
    const v = await Dialog.prompt({
      title: 'Cámara que sigue a la selección', width: 430,
      fields: [
        { type: 'number', key: 'from', label: 'Desde el fotograma', min: 1, max: total, value: Anim.frame + 1 },
        { type: 'number', key: 'to', label: 'Hasta el fotograma', min: 1, max: total, value: Math.max(Anim.frame + 1, found.layer.end) },
        { type: 'number', key: 'z0', label: 'Zoom al empezar', min: 5, max: 4000, value: z, unit: '%' },
        { type: 'number', key: 'z1', label: 'Zoom al terminar', min: 5, max: 4000, value: z, unit: '%' },
        { type: 'range', key: 'smooth', label: 'Suavidad', min: 0, max: 98, value: 85, unit: '%' },
        { type: 'number', key: 'lead', label: 'Adelantarse', min: -2000, max: 2000, value: 150, unit: 'px hacia donde mira' },
        { type: 'check', key: 'limit', label: 'No salir de la imagen de fondo', value: true },
        { type: 'info', html: '<span class="muted">Crea fotogramas clave de cámara en ese tramo (los que hubiera se reemplazan). Ctrl+Intro para verlo con la cámara.</span>' },
      ],
    });
    if (!v) return;
    const f0 = Math.max(0, (v.from | 0) - 1), f1 = Math.max(f0 + 1, (v.to | 0) - 1);
    anCameraFollow(id, f0, f1, { zoom0: v.z0 / 100, zoom1: v.z1 / 100, smooth: v.smooth / 100, lead: v.lead, up: 0.1, limit: v.limit, step: 4 });
    anCommit('Cámara que sigue');
    this.refreshAll();
    toast('Cámara creada. Pulsa Ctrl+Intro o activa «Vista de cámara» para verla.', 4500);
  },

  cameraFitAll() {
    const tl = anScene().timeline;
    const b = anBackgroundBounds(tl, Anim.frame) || anTimelineBounds(tl, Anim.frame, 0);
    if (!b) { toast('No hay nada que encuadrar'); return; }
    anSetCamKey(Anim.frame, anCamFit(b));
    anCommit('Cámara: encuadrar todo');
    this.refreshAll();
  },

  setCam(patch) {
    if (anTop()) return;
    const L = this.ensureCameraLayer();
    const k = anEnsureKey(L, Anim.frame, anScene().timeline);
    k.cam = { ...(k.cam || anDefaultCam()), ...patch };
    anCommit('Cámara');
    this.refreshAll();
  },

  targetLayer() {
    const tl = anTimeline();
    let L = anLayer(tl);
    if (!L || L.type !== 'normal' || L.locked) {
      L = tl.layers.find((l) => l.type === 'normal' && !l.locked);
      if (!L) { L = anNewLayer('Capa ' + (tl.layers.length + 1), 'normal', anTlLength(tl)); tl.layers.unshift(L); }
    }
    if (Anim.frame >= L.end) L.end = Anim.frame + 1;
    Anim.layerId = L.id;
    return L;
  },

  // ---------- Fotogramas ----------

  insertFrame() {
    const L = anLayer();
    if (!L || L.locked) return;
    anInsertFrames(L, Anim.frame);
    anCommit('Insertar fotograma');
    this.refreshAll();
  },
  insertFrameAll(n = 1) {
    for (const L of anTimeline().layers) if (!L.locked) anInsertFrames(L, Anim.frame, n);
    anCommit('Insertar fotogramas');
    this.refreshAll();
  },
  removeFrame() {
    const L = anLayer();
    if (!L || L.locked) return;
    if (anRemoveFrame(L, Anim.frame)) { anCommit('Quitar fotograma'); Anim.frame = Math.min(Anim.frame, anTlLength(anTimeline()) - 1); this.refreshAll(); }
  },
  insertKeyframe(blank) {
    const L = anLayer();
    if (!L || L.locked) return;
    let f = Anim.frame;
    if (anKeyAt(L, f)) f++;
    anInsertKey(L, f, blank);
    Anim.frame = f;
    if (blank) Anim.sel = [];
    anCommit(blank ? 'Fotograma clave vacío' : 'Fotograma clave');
    this.refreshAll();
  },
  clearKeyframe() {
    const L = anLayer();
    if (!L || L.locked) return;
    if (anClearKey(L, Anim.frame)) { anCommit('Borrar fotograma clave'); this.refreshAll(); }
  },
  createTween() {
    const L = anLayer();
    if (!L || L.locked) return;
    if (L.type === 'audio' || L.type === 'guide') { toast('Las interpolaciones son para capas con objetos o para la cámara'); return; }
    const span = anSpanOf(L, Anim.frame);
    if (!span) { toast('No hay fotogramas aquí. Usa F5 para añadir fotogramas.'); return; }
    if (!span.next) {
      if (span.end - span.start < 2) { toast('Añade fotogramas (F5) y un fotograma clave al final (F6) para interpolar', 4000); return; }
      anInsertKey(L, span.end - 1, false);
      toast('Se añadió un fotograma clave al final. Cambia ahí la posición o la pose.', 4000);
    }
    span.key.tween = true;
    anCommit('Crear interpolación');
    this.refreshAll();
  },
  removeTween() {
    const span = anSpanOf(anLayer(), Anim.frame);
    if (!span) return;
    span.key.tween = false;
    anCommit('Quitar interpolación');
    this.refreshAll();
  },
  copyFrame() {
    const L = anLayer();
    const st = L && anLayerState(L, Anim.frame, anTimeline());
    if (!st) { toast('El fotograma está vacío'); return; }
    this.frameClip = { layerId: L.id, type: L.type, elements: anDeep(st.elements), cam: st.cam ? { ...st.cam } : null, path: st.key.path ? anDeep(st.key.path) : null, sound: st.key.sound ? { ...st.key.sound } : null };
    toast('Fotograma copiado');
  },
  pasteFrame() {
    const c = this.frameClip, L = anLayer();
    if (!c || !L || L.locked) return;
    if (c.type !== L.type) { toast('Pega el fotograma en una capa del mismo tipo'); return; }
    const k = anKeyAt(L, Anim.frame) || anInsertKey(L, Anim.frame, true);
    const sameLayer = c.layerId === L.id;
    k.elements = anDeep(c.elements).map((e) => (sameLayer ? e : { ...e, id: anId('e') }));
    if (c.cam) k.cam = { ...c.cam };
    if (c.path) k.path = anDeep(c.path);
    if (c.sound) k.sound = { ...c.sound };
    anCommit('Pegar fotograma');
    this.refreshAll();
  },
  async labelKey() {
    const k = anKeyAt(anLayer(), Anim.frame);
    if (!k) return;
    const v = await Dialog.prompt({ title: 'Etiqueta del fotograma', fields: [{ type: 'text', key: 'l', label: 'Etiqueta', value: k.label || '' }] });
    if (!v) return;
    k.label = v.l.trim();
    anCommit('Etiqueta');
    this.refreshAll();
  },

  // ---------- Elementos ----------

  editSel(label, fn) {
    if (!Anim.sel.length) return;
    if (anEditElements(Anim.sel, fn)) { anCommit(label); this.refreshAll(); }
  },
  deleteSel() {
    if (anInRig()) return this.deleteRigSel();
    const ids = new Set(Anim.sel);
    if (!ids.size) return;
    const tl = anTimeline();
    for (const it of anSelected()) {
      if (it.layer.locked) continue;
      const k = anEnsureKey(it.layer, Anim.frame, tl);
      k.elements = k.elements.filter((e) => !ids.has(e.id));
    }
    Anim.sel = [];
    anCommit('Eliminar');
    this.refreshAll();
  },
  copySel(cut = false) {
    const items = anSelected();
    if (!items.length) return;
    this.clip = items.map((it) => anDeep(it.el));
    if (cut) this.deleteSel();
    else toast(`${items.length} elemento(s) copiado(s)`);
  },
  paste(inPlace = false) {
    if (!this.clip || anInRig()) return;
    const L = this.targetLayer();
    const k = anEnsureKey(L, Anim.frame);
    const news = this.clip.map((e) => ({ ...anDeep(e), id: anId('e'), x: e.x + (inPlace ? 0 : 20), y: e.y + (inPlace ? 0 : 20) }));
    k.elements.push(...news);
    Anim.sel = news.map((e) => e.id);
    anCommit('Pegar');
    this.refreshAll();
  },
  duplicateSel() { if (!Anim.sel.length) return; this.copySel(); this.paste(false); },
  selectAll() {
    if (anInRig()) return;
    Anim.sel = anVisibleElements().map((it) => it.el.id);
    this.refreshAll();
  },
  arrange(dir) {
    for (const it of anSelected()) {
      const k = anEnsureKey(it.layer, Anim.frame);
      const i = k.elements.findIndex((e) => e.id === it.el.id);
      if (i < 0) continue;
      const [e] = k.elements.splice(i, 1);
      if (dir === 'front') k.elements.push(e);
      else if (dir === 'back') k.elements.unshift(e);
      else if (dir === 'up') k.elements.splice(Math.min(k.elements.length, i + 1), 0, e);
      else k.elements.splice(Math.max(0, i - 1), 0, e);
    }
    anCommit('Organizar');
    this.refreshAll();
  },
  nudge(dx, dy) {
    if (anInRig()) {
      const part = anCurRig()?.parts.find((p) => p.id === Anim.rigSel.part);
      if (!part) return;
      part.m = AM.mul(AM.tr(dx, dy), part.m);
    } else if (!anEditElements(Anim.sel, (e) => { e.x += dx; e.y += dy; })) return;
    clearTimeout(this._nudgeT);
    this._nudgeT = setTimeout(() => anCommit('Mover'), 400);
    AnimView.requestRender();
    AnimTimeline.render();
  },
  async convertToSymbol() {
    if (!Anim.sel.length) { toast('Selecciona primero lo que quieres convertir en símbolo'); return; }
    const v = await Dialog.prompt({ title: 'Convertir en símbolo', fields: [{ type: 'text', key: 'name', label: 'Nombre', value: 'Símbolo ' + (anP().symbols.length + 1) }, { type: 'info', html: '<span class="muted">Un símbolo tiene su propia línea de tiempo y se puede usar muchas veces (por ejemplo, un ciclo de caminar o unos ojos que parpadean).</span>' }] });
    if (!v) return;
    const s = anConvertToSymbol(v.name.trim() || 'Símbolo');
    if (s) { anCommit('Convertir en símbolo'); this.refreshAll(); toast('Símbolo creado. Doble clic para editar su animación.'); }
  },
  async newSymbol() {
    const v = await Dialog.prompt({ title: 'Nuevo símbolo', fields: [{ type: 'text', key: 'name', label: 'Nombre', value: 'Símbolo ' + (anP().symbols.length + 1) }] });
    if (!v) return;
    const sym = { id: anId('y'), name: v.name.trim() || 'Símbolo', timeline: { layers: [anNewLayer('Capa 1')] } };
    anP().symbols.push(sym);
    anCommit('Nuevo símbolo');
    this.enterSymbol(sym.id);
  },
  flipSel(h) { this.editSel(h ? 'Voltear horizontal' : 'Voltear vertical', (e) => { if (h) e.sx = -(e.sx ?? 1); else e.sy = -(e.sy ?? 1); }); },
  resetTransform() { this.editSel('Restablecer transformación', (e) => { e.rot = 0; e.sx = Math.sign(e.sx || 1); e.sy = Math.sign(e.sy || 1); }); },
  resetPose() { this.editSel('Restablecer pose', (e) => { if (e.kind === 'rig') e.pose = {}; }); },

  placeLibraryItem(ref, p) {
    const [type, id] = ref.split(':');
    if (type === 'sound') {
      if (anTop()) { toast('Los sonidos van en la escena'); return; }
      anPlaceSound(id, Anim.frame);
      anCommit('Añadir sonido');
      this.refreshAll();
      return;
    }
    if (anInRig()) {
      const rig = anCurRig();
      if (type === 'image') { const a = anFindAsset(id); rig.parts.push({ id: anId('p'), name: a.name, asset: id, bone: null, m: AM.tr(p.x - a.w / 2, p.y - a.h / 2), mesh: null }); }
      else if (type === 'symbol') { const s = anFindSymbol(id); rig.parts.push({ id: anId('p'), name: s.name, sym: id, asset: null, bone: null, m: AM.tr(p.x, p.y), mesh: null }); }
      else { toast('Un personaje no puede ir dentro de otro'); return; }
      Anim.rigSel.part = rig.parts[rig.parts.length - 1].id;
      anCommit('Añadir pieza');
      this.refreshAll();
      return;
    }
    if (type === 'symbol' && anTop()?.type === 'symbol' && anTop().id === id) { toast('Un símbolo no puede contenerse a sí mismo'); return; }
    const L = this.targetLayer();
    const k = anEnsureKey(L, Anim.frame);
    let e;
    if (type === 'image') { const a = anFindAsset(id); e = anNewElement('image', id, { px: a.w / 2, py: a.h / 2, x: p.x, y: p.y }); }
    else if (type === 'symbol') e = anNewElement('symbol', id, { x: p.x, y: p.y, loop: 'loop', first: 0 });
    else if (type === 'rig') e = anNewElement('rig', id, { x: p.x, y: p.y, pose: {} });
    if (!e) return;
    k.elements.push(e);
    Anim.sel = [e.id];
    if (AnimView.tool !== 'select' && AnimView.tool !== 'pose') this.setTool(type === 'rig' ? 'pose' : 'select');
    anCommit('Añadir al escenario');
    this.refreshAll();
  },
  stageCenter() { return anTop() ? { x: 0, y: 0 } : { x: anP().width / 2, y: anP().height / 2 }; },

  // ---------- Contextos (símbolos y personajes) ----------

  enterSymbol(id) {
    const s = anFindSymbol(id);
    if (!s) return;
    AnimPlayer.stop();
    if (Anim.ctx.some((c) => c.id === id)) { toast('Ya estás dentro de ese símbolo'); return; }
    Anim.ctx.push({ type: 'symbol', id, frame: Anim.frame, layerId: Anim.layerId, sel: Anim.sel, view: { z: AnimView.zoom, x: AnimView.panX, y: AnimView.panY } });
    Anim.frame = 0;
    Anim.layerId = s.timeline.layers[0]?.id;
    Anim.sel = [];
    this.side = 'props';
    this.refreshAll();
    const b = anTimelineBounds(s.timeline, 0, 0);
    if (b) { const pad = Math.max(b.x2 - b.x1, b.y2 - b.y1) * 0.6; AnimView.fitBounds({ x1: b.x1 - pad, y1: b.y1 - pad, x2: b.x2 + pad, y2: b.y2 + pad }); }
  },
  enterRig(id, placeOnExit = false) {
    if (!anFindRig(id)) return;
    AnimPlayer.stop();
    Anim.ctx.push({ type: 'rig', id, frame: Anim.frame, layerId: Anim.layerId, sel: Anim.sel, placeOnExit, view: { z: AnimView.zoom, x: AnimView.panX, y: AnimView.panY } });
    Anim.testPose = {};
    Anim.rigSel = { part: null, bone: null };
    if (!['select', 'bone', 'lasso', 'brush', 'eraser', 'pose', 'hand', 'zoom'].includes(AnimView.tool)) AnimView.tool = 'select';
    this.refreshAll();
    const rig = anFindRig(id);
    if (rig.parts.length) AnimView.fitBounds(anRigBounds(rig, {}));
  },
  exitContext(silent = false) {
    const t = Anim.ctx.pop();
    if (!t) return;
    Anim.frame = t.frame;
    Anim.layerId = t.layerId;
    Anim.sel = (t.sel || []).filter((id) => anFindSelected(id));
    Anim.testPose = {};
    if (t.view) { AnimView.zoom = t.view.z; AnimView.panX = t.view.x; AnimView.panY = t.view.y; }
    if (t.type === 'rig' && t.placeOnExit) {
      const rig = anFindRig(t.id);
      if (rig && rig.parts.length) {
        const L = this.targetLayer();
        const k = anEnsureKey(L, Anim.frame);
        const b = anRigBounds(rig, {});
        const c = this.stageCenter();
        let s = 1;
        if (b && !anTop()) s = Math.min(1, (anP().height * 0.8) / Math.max(1, b.y2 - b.y1), (anP().width * 0.8) / Math.max(1, b.x2 - b.x1));
        const e = anNewElement('rig', rig.id, { x: c.x - (b ? ((b.x1 + b.x2) / 2) * s : 0), y: c.y - (b ? ((b.y1 + b.y2) / 2) * s : 0), sx: s, sy: s, pose: {} });
        k.elements.push(e);
        Anim.sel = [e.id];
        anCommit('Colocar personaje');
        if (!silent) toast('Personaje colocado. Usa la herramienta Huesos (K) para posarlo y F6 para crear fotogramas clave.', 5000);
      }
    }
    if (!silent) this.refreshAll();
  },
  escape() {
    if (AnimView.drag) { AnimView.drag = null; Anim.paint = null; AnimView.requestRender(); return; }
    if (Anim.playing) { AnimPlayer.stop(); return; }
    if (Anim.sel.length && !anInRig()) { Anim.sel = []; this.refreshAll(); return; }
    if (Anim.ctx.length) this.exitContext();
  },
  editSelected() {
    const it = anSelected()[0];
    if (!it) return;
    if (it.el.kind === 'symbol') this.enterSymbol(it.el.ref);
    else if (it.el.kind === 'rig') this.enterRig(it.el.ref);
  },

  // ---------- Panel lateral ----------

  renderSide() {
    const tabs = $('#a-tabs'), panel = $('#a-panel');
    tabs.innerHTML = '';
    panel.innerHTML = '';
    if (anInRig()) {
      tabs.append(el('button', { class: 'a-tab active' }, 'Personaje'));
      this.renderRigPanel(panel);
      return;
    }
    for (const [id, name] of [['props', 'Propiedades'], ['library', 'Biblioteca'], ['scenes', 'Escenas'], ['poses', 'Poses']]) {
      const b = el('button', { class: 'a-tab' + (this.side === id ? ' active' : ''), tabindex: '-1' }, name);
      b.onclick = () => { this.side = id; this.renderSide(); };
      tabs.append(b);
    }
    if (this.side === 'library') this.renderLibrary(panel);
    else if (this.side === 'scenes') this.renderScenes(panel);
    else if (this.side === 'poses') this.renderPoses(panel);
    else this.renderProps(panel);
  },

  renderProps(panel) {
    const tl = anTimeline();
    const L = anLayer(tl);
    const sel = anSelected();
    if (sel.length === 1) panel.append(sel[0].el.kind === 'light' ? this.lightProps(sel[0]) : sel[0].el.kind === 'emitter' ? this.emitterProps(sel[0]) : this.elementProps(sel[0]));
    else if (sel.length > 1) {
      panel.append(anSec(`${sel.length} elementos seleccionados`,
        el('div', { class: 'a-btnrow' }, anBtn('Convertir en símbolo (F8)', () => this.convertToSymbol()), anBtn('Eliminar', () => this.deleteSel())),
        el('div', { class: 'a-btnrow' }, anBtn('⇋ Voltear', () => this.flipSel(true)), anBtn('⇵ Voltear', () => this.flipSel(false)))));
    }
    if (L) { panel.append(this.frameProps(L, tl)); for (const s of this.layerFxProps(L, tl)) panel.append(s); }
    if (!sel.length) panel.append(this.docProps());
  },

  elementProps(it) {
    const e = it.el;
    const kindName = { image: 'Imagen', drawing: 'Dibujo', symbol: 'Símbolo', rig: 'Personaje' }[e.kind];
    const ref = e.kind === 'symbol' ? anFindSymbol(e.ref)?.name : e.kind === 'rig' ? anFindRig(e.ref)?.name : e.kind === 'image' ? anFindAsset(e.ref)?.name : '';
    const set = (label, fn) => this.editSel(label, fn);
    const sec = anSec(`${kindName}${ref ? ' · ' + ref : ''}`,
      anField('X', ...anNumInput(e.x, {}, (v) => set('Posición', (x) => { x.x = v; }))),
      anField('Y', ...anNumInput(e.y, {}, (v) => set('Posición', (x) => { x.y = v; }))),
      anField('Giro', ...anNumInput(e.rot, { unit: '°' }, (v) => set('Giro', (x) => { x.rot = v; }))),
      anField('Escala X', ...anNumInput((e.sx ?? 1) * 100, { unit: '%' }, (v) => set('Escala', (x) => { x.sx = v / 100; }))),
      anField('Escala Y', ...anNumInput((e.sy ?? 1) * 100, { unit: '%' }, (v) => set('Escala', (x) => { x.sy = v / 100; }))),
      anField('Opacidad', ...anNumInput((e.alpha ?? 1) * 100, { min: 0, max: 100, unit: '%' }, (v) => set('Opacidad', (x) => { x.alpha = v / 100; }))));
    const col = el('input', { type: 'color' });
    col.value = e.tint?.c || '#ff0000';
    col.onchange = () => set('Tinte', (x) => { x.tint = { c: col.value, a: x.tint?.a || 0.5 }; });
    sec.append(anField('Tinte', col, ...anNumInput((e.tint?.a || 0) * 100, { min: 0, max: 100, unit: '%' }, (v) => set('Tinte', (x) => { x.tint = { c: col.value, a: v / 100 }; }))));
    if (e.kind === 'symbol') {
      const s = anFindSymbol(e.ref);
      sec.append(anField('Reproducción', anSelect([['loop', 'En bucle'], ['once', 'Una vez'], ['single', 'Fotograma fijo']], e.loop || 'loop', (v) => set('Reproducción', (x) => { x.loop = v; }))),
        anField(e.loop === 'single' ? 'Fotograma' : 'Empieza en', ...anNumInput((e.first || 0) + 1, { min: 1, max: s ? anTlLength(s.timeline) : 1 }, (v) => set('Fotograma del símbolo', (x) => { x.first = v - 1; }))),
        el('div', { class: 'a-btnrow' }, anBtn('✎ Editar símbolo', () => this.enterSymbol(e.ref)), anBtn('👄 Sincronía labial…', () => anLipSyncDialog())));
    }
    if (e.kind === 'rig') {
      const rig = anFindRig(e.ref);
      sec.append(el('div', { class: 'a-btnrow' }, anBtn('🦴 Posar (K)', () => this.setTool('pose')), anBtn('✎ Editar personaje', () => this.enterRig(e.ref)), anBtn('Pose inicial', () => this.resetPose())));
      for (const p of rig?.parts || []) {
        if (!p.sym) continue;
        const s = anFindSymbol(p.sym);
        const n = s ? anTlLength(s.timeline) : 1;
        sec.append(anField(p.name, ...anNumInput(((e.sw || {})[p.id] ?? 0) + 1, { min: 1, max: n }, (v) => set('Cambiar ' + p.name, (x) => { x.sw = { ...(x.sw || {}), [p.id]: v - 1 }; })), el('span', { class: 'unit' }, `de ${n}`)));
      }
      if (rig?.parts.some((p) => p.sym)) sec.append(el('div', { class: 'a-btnrow' }, anBtn('👄 Sincronía labial…', () => anLipSyncDialog())));
    }
    sec.append(el('div', { class: 'a-btnrow' }, anBtn('⇋', () => this.flipSel(true), 'btn', 'Voltear horizontal'), anBtn('⇵', () => this.flipSel(false), 'btn', 'Voltear vertical'),
      anBtn('⤒', () => this.arrange('front'), 'btn', 'Traer al frente'), anBtn('⤓', () => this.arrange('back'), 'btn', 'Enviar al fondo'), anBtn('🗑', () => this.deleteSel(), 'btn', 'Eliminar')));
    if (e.kind === 'image' || e.kind === 'drawing') {
      sec.append(el('div', { class: 'a-btnrow' }, anBtn('✂ Quitar el fondo…', () => this.removeBackgroundDialog(), 'btn a-mini', 'Borra el color de fondo que toca los bordes'), anBtn('✂ Separar en piezas', () => this.splitIslands(), 'btn a-mini', 'Cada zona separada de la imagen pasa a ser una pieza')));
      const c = { ...AN_CLOTH_DEF, ...(e.cloth || {}) };
      const setC = (label, key, v) => set(label, (x) => { x.cloth = { ...AN_CLOTH_DEF, ...(x.cloth || {}), [key]: v }; });
      sec.append(anCheck('〰 Tela (ondea con el viento y el movimiento)', c.on, (v) => setC(v ? 'Convertir en tela' : 'Quitar tela', 'on', v)));
      if (c.on) {
        sec.append(anField('Sujeta por', anSelect([['top', 'Arriba (cortina, capa)'], ['left', 'Izquierda (bandera)'], ['right', 'Derecha'], ['corners', 'Esquinas de arriba']], c.pin, (v) => setC('Sujeción de la tela', 'pin', v))),
          anField('Viento', ...anNumInput(c.wind, { min: -10000, max: 10000, unit: 'px/s²' }, (v) => setC('Viento', 'wind', v))),
          anField('Ráfagas', ...anNumInput(c.gust * 100, { min: 0, max: 200, unit: '%' }, (v) => setC('Ráfagas', 'gust', v / 100))),
          anField('Peso', ...anNumInput(c.grav * 100, { min: 0, max: 400, unit: '%' }, (v) => setC('Peso de la tela', 'grav', v / 100))),
          anField('Rigidez', ...anNumInput(c.stiff * 100, { min: 10, max: 100, unit: '%' }, (v) => setC('Rigidez de la tela', 'stiff', v / 100))),
          anField('Detalle', ...anNumInput(c.cols, { min: 2, max: 30 }, (v) => set('Detalle de la tela', (x) => { x.cloth = { ...AN_CLOTH_DEF, ...(x.cloth || {}), cols: v | 0, rows: Math.max(2, Math.round((v | 0) * 0.8)) }; }))),
          el('div', { class: 'v-info' }, 'Se ve al reproducir: el lado sujeto sigue al objeto y el resto cuelga y ondea. Combínalo con «Relacionar con» para que una capa o bandera siga a un personaje.'));
      }
    }
    if (it.layer.locked) sec.append(el('div', { class: 'v-info' }, 'La capa está bloqueada.'));
    return sec;
  },

  frameProps(L, tl) {
    const span = anSpanOf(L, Anim.frame);
    const isKey = !!anKeyAt(L, Anim.frame);
    const sec = anSec(`Capa «${L.name}» · fotograma ${Anim.frame + 1}${isKey ? ' (clave)' : ''}`);
    if (!span) {
      sec.append(el('div', { class: 'v-info' }, Anim.frame >= L.end ? 'Aquí la capa no tiene fotogramas. F5 añade fotogramas, F6 un fotograma clave.' : 'Fotograma vacío.'));
      return sec;
    }
    const k = span.key;
    const commit = (label) => { anCommit(label); this.refreshAll(); };
    if (L.type === 'audio') {
      const sounds = anP().assets.filter((a) => a.type === 'sound');
      sec.append(anField('Sonido', anSelect([['', '(ninguno)'], ...sounds.map((a) => [a.id, a.name])], k.sound?.asset || '', (v) => {
        k.sound = v ? { asset: v, vol: k.sound?.vol ?? 1, offset: 0 } : null;
        if (v) { const a = anFindAsset(v); L.end = Math.max(L.end, k.f + Math.ceil(a.duration * anP().fps)); }
        commit('Sonido');
      })));
      if (k.sound) {
        sec.append(anField('Volumen', ...anNumInput((k.sound.vol ?? 1) * 100, { min: 0, max: 300, unit: '%' }, (v) => { k.sound.vol = v / 100; commit('Volumen'); })),
          anField('Empieza en', ...anNumInput(k.sound.offset || 0, { min: 0, step: 0.05, unit: 's del audio' }, (v) => { k.sound.offset = v; commit('Inicio del sonido'); })));
        // Velocidad: si la capa terminaba justo donde acababa el sonido, se ajusta a la nueva duración
        const setSpeed = (sp) => {
          sp = clamp(+sp || 1, 0.25, 4);
          if (Math.abs(sp - anSoundSpeed(k.sound)) < 1e-3) return;
          const fitted = !span.next && L.end === k.f + anSoundFrames(k.sound);
          k.sound.speed = sp;
          if (Math.abs(sp - 1) < 1e-3) delete k.sound.speed;
          if (fitted) L.end = k.f + anSoundFrames(k.sound);
          try { anSoundPlan(k.sound); } catch (e) { reportError(e); }
          commit(sp > 1 ? `Sonido más rápido (${sp}×)` : sp < 1 ? `Sonido más lento (${sp}×)` : 'Velocidad normal del sonido');
        };
        const cur = anSoundSpeed(k.sound);
        const chips = el('div', { class: 'v-chips' });
        for (const sp of AN_SOUND_SPEEDS) {
          const b = el('button', { class: 'v-chip' + (Math.abs(cur - sp) < 1e-3 ? ' on' : ''), tabindex: '-1' }, `${String(sp).replace('.', ',')}×`);
          b.onclick = () => setSpeed(sp);
          chips.append(b);
        }
        sec.append(anField('Velocidad', ...anNumInput(cur, { min: 0.25, max: 4, step: 0.05, unit: '×' }, (v) => setSpeed(v))), chips);
        const kp = el('input', { type: 'checkbox' });
        kp.checked = k.sound.keepPitch !== false;
        kp.onchange = () => { if (kp.checked) delete k.sound.keepPitch; else k.sound.keepPitch = false; commit(kp.checked ? 'Mantener el tono' : 'Tono según la velocidad'); };
        sec.append(el('div', { class: 'v-field' }, el('span'), el('label', { class: 'check-label' }, kp, 'Mantener el tono de la voz')));
        const a = anFindAsset(k.sound.asset);
        if (a) sec.append(el('div', { class: 'v-info' }, `Dura ${(((a.duration - (k.sound.offset || 0)) / cur)).toFixed(2)} s en la línea de tiempo (${anSoundFrames(k.sound)} fotogramas).`));
        sec.append(el('div', { class: 'a-btnrow' }, anBtn('Ajustar la capa a la duración', () => { if (!span.next) L.end = k.f + anSoundFrames(k.sound); commit('Duración'); }), anBtn('👄 Sincronía labial…', () => anLipSyncDialog())));
      }
      return sec;
    }
    if (L.type === 'guide') {
      sec.append(el('div', { class: 'v-info' }, k.path ? 'Trayectoria de movimiento. Las capas vinculadas la siguen durante sus interpolaciones.' : 'Dibuja la trayectoria con la herramienta Trayectoria (G).'));
      if (k.path) sec.append(el('div', { class: 'a-btnrow' }, anBtn('Borrar trayectoria', () => { k.path = null; commit('Borrar trayectoria'); })));
      return sec;
    }
    if (L.type === 'camera') {
      const st = anLayerState(L, Anim.frame, tl);
      const cam = st?.cam || anDefaultCam();
      sec.append(anField('X', ...anNumInput(cam.x, {}, (v) => this.setCam({ x: v }))), anField('Y', ...anNumInput(cam.y, {}, (v) => this.setCam({ y: v }))),
        anField('Zoom', ...anNumInput(cam.zoom * 100, { min: 5, max: 4000, unit: '%' }, (v) => this.setCam({ zoom: v / 100 }))),
        anField('Giro', ...anNumInput(cam.rot, { unit: '°' }, (v) => this.setCam({ rot: v }))),
        el('div', { class: 'a-btnrow' }, anBtn('Encuadrar todo el fondo', () => this.cameraFitAll()), anBtn('Seguir a la selección…', () => this.cameraFollowDialog())));
    }
    // Interpolación
    const tw = anCheck('Interpolación clásica', k.tween, (v) => { if (v) this.createTween(); else this.removeTween(); });
    sec.append(tw);
    if (k.tween) {
      if (!span.next) sec.append(el('div', { class: 'v-info a-warn' }, 'Falta un fotograma clave al final del tramo (F6).'));
      sec.append(anField('Suavizado', anSelect(AN_EASES, k.ease || 'linear', (v) => { k.ease = v; commit('Suavizado'); })));
      if (k.ease === 'custom') sec.append(this.bezierEditor(k));
      else sec.append(this.easePreview(k));
      if (L.type === 'normal') {
        sec.append(anField('Giro', anSelect([['auto', 'Automático (el más corto)'], ['cw', 'Horario'], ['ccw', 'Antihorario'], ['none', 'Exacto (valores)']], k.rotate || 'auto', (v) => { k.rotate = v; commit('Giro'); })));
        if (k.rotate === 'cw' || k.rotate === 'ccw') sec.append(anField('Vueltas extra', ...anNumInput(k.spin || 0, { min: 0, max: 100 }, (v) => { k.spin = v | 0; commit('Vueltas'); })));
      }
    }
    if (L.type === 'normal') {
      const guides = tl.layers.filter((g) => g.type === 'guide');
      if (guides.length) {
        sec.append(anField('Trayectoria', anSelect([['', '(ninguna)'], ...guides.map((g) => [g.id, g.name])], L.guide || '', (v) => { L.guide = v || null; commit('Vincular trayectoria'); })));
        if (L.guide && k.tween) sec.append(anCheck('Orientar a la trayectoria', k.orient, (v) => { k.orient = v; commit('Orientar'); }));
      }
    }
    sec.append(el('div', { class: 'a-btnrow' },
      anBtn('F5 +fotograma', () => this.insertFrame(), 'btn a-mini'), anBtn('F6 clave', () => this.insertKeyframe(false), 'btn a-mini'), anBtn('F7 vacío', () => this.insertKeyframe(true), 'btn a-mini')));
    return sec;
  },

  easePreview(k) {
    const c = createCanvas(220, 70);
    const x = c.getContext('2d');
    x.fillStyle = '#1b1c1f'; x.fillRect(0, 0, 220, 70);
    x.strokeStyle = '#3a3c42'; x.strokeRect(0.5, 0.5, 219, 69);
    x.strokeStyle = '#9b6eff'; x.lineWidth = 2; x.beginPath();
    for (let i = 0; i <= 100; i++) { const p = i / 100, v = anEase(k.ease, p, k.bez); const px = 8 + p * 204, py = 62 - v * 54; if (i) x.lineTo(px, py); else x.moveTo(px, py); }
    x.stroke();
    c.className = 'a-ease';
    return c;
  },

  bezierEditor(k) {
    const S = 200, pad = 14;
    const c = createCanvas(S + pad * 2, S + pad * 2);
    c.className = 'a-ease';
    k.bez = k.bez || [0.25, 0.1, 0.25, 1];
    const toC = (x, y) => ({ x: pad + x * S, y: pad + (1 - y) * S });
    const draw = () => {
      const x = c.getContext('2d'), b = k.bez;
      x.fillStyle = '#1b1c1f'; x.fillRect(0, 0, c.width, c.height);
      x.strokeStyle = '#3a3c42'; x.strokeRect(pad + 0.5, pad + 0.5, S, S);
      const p0 = toC(0, 0), p1 = toC(b[0], b[1]), p2 = toC(b[2], b[3]), p3 = toC(1, 1);
      x.strokeStyle = '#6a6e76'; x.lineWidth = 1;
      x.beginPath(); x.moveTo(p0.x, p0.y); x.lineTo(p1.x, p1.y); x.moveTo(p3.x, p3.y); x.lineTo(p2.x, p2.y); x.stroke();
      x.strokeStyle = '#9b6eff'; x.lineWidth = 2.5;
      x.beginPath(); x.moveTo(p0.x, p0.y); x.bezierCurveTo(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y); x.stroke();
      for (const p of [p1, p2]) { x.fillStyle = '#fff'; x.beginPath(); x.arc(p.x, p.y, 5, 0, 7); x.fill(); }
    };
    draw();
    let which = -1;
    c.onpointerdown = (e) => {
      const r = c.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      const p1 = toC(k.bez[0], k.bez[1]), p2 = toC(k.bez[2], k.bez[3]);
      which = Math.hypot(mx - p1.x, my - p1.y) < Math.hypot(mx - p2.x, my - p2.y) ? 0 : 2;
      c.setPointerCapture(e.pointerId);
    };
    c.onpointermove = (e) => {
      if (which < 0) return;
      const r = c.getBoundingClientRect();
      k.bez[which] = clamp((e.clientX - r.left - pad) / S, 0, 1);
      k.bez[which + 1] = clamp(1 - (e.clientY - r.top - pad) / S, -0.6, 1.6);
      draw();
      AnimView.requestRender();
    };
    c.onpointerup = () => { if (which >= 0) { which = -1; anCommit('Curva de suavizado'); } };
    return el('div', {}, c, el('div', { class: 'v-info' }, 'Arrastra los puntos blancos para dar forma a la aceleración.'));
  },

  docProps() {
    const P = anP();
    const bg = el('input', { type: 'color' });
    bg.value = P.bg;
    bg.onchange = () => { P.bg = bg.value; anCommit('Color de fondo'); AnimView.requestRender(); };
    const total = anMovieLength();
    return anSec('Documento',
      anField('Tamaño', el('span', {}, `${P.width} × ${P.height} px`)),
      anField('Velocidad', el('span', {}, `${P.fps} fotogramas por segundo`)),
      anField('Duración', el('span', {}, `${total} fotogramas · ${(total / P.fps).toFixed(2)} s`)),
      anField('Fondo', bg),
      el('div', { class: 'a-btnrow' }, anBtn('Ajustes del documento… (Ctrl+J)', () => this.docDialog())),
      el('div', { class: 'v-help a-quick' },
        el('b', {}, 'Cómo animar: '), 'pon un objeto o personaje en el fotograma 1, pulsa F5 hasta el fotograma final, F6 para crear allí un fotograma clave, cambia la posición o la pose y elige «Interpolación clásica». Lienzo genera los fotogramas de en medio.'));
  },

  // ---------- Biblioteca ----------

  thumb(kind, id) {
    const c = createCanvas(56, 42);
    const x = c.getContext('2d');
    let b = null, draw = null;
    if (kind === 'image') { const a = anFindAsset(id); const r = Anim.rt.get(id); if (r?.canvas) { b = { x1: 0, y1: 0, x2: a.w, y2: a.h }; draw = (m) => { AM.set(x, m); x.drawImage(r.canvas, 0, 0); }; } }
    else if (kind === 'symbol') { const s = anFindSymbol(id); b = s && anTimelineBounds(s.timeline, 0, 0); draw = (m) => anDrawTimeline(x, s.timeline, 0, {}, m, 1, 1); }
    else if (kind === 'rig') { const r = anFindRig(id); b = r && anRigBounds(r, {}); draw = (m) => anDrawRig(x, r, {}, m, 1, {}); }
    if (b && draw) {
      const s = Math.min(52 / Math.max(1, b.x2 - b.x1), 38 / Math.max(1, b.y2 - b.y1));
      try { draw(AM.chain(AM.tr(28, 21), AM.sc(s), AM.tr(-(b.x1 + b.x2) / 2, -(b.y1 + b.y2) / 2))); } catch (e) { /* miniatura */ }
    }
    x.setTransform(1, 0, 0, 1, 0, 0);
    if (kind === 'sound') { x.font = '22px Segoe UI Emoji'; x.textAlign = 'center'; x.fillText('🔊', 28, 30); }
    c.className = 'a-thumb';
    return c;
  },

  renderLibrary(panel) {
    const P = anP();
    panel.append(el('div', { class: 'a-btnrow a-libtools' },
      anBtn('+ Importar…', () => this.importFiles(false), 'btn primary'),
      anBtn('+ Símbolo', () => this.newSymbol()),
      anBtn('+ Personaje', (ev) => this.newRigMenu(ev))));
    const used = this.usedRefs();
    const row = (kind, id, name, meta, opts = {}) => {
      const r = el('div', { class: 'a-libitem', draggable: 'true', title: 'Arrástralo al escenario' }, this.thumb(kind, id),
        el('div', { class: 'a-libtext' }, el('div', { class: 'a-libname' }, name), el('div', { class: 'a-libmeta' }, meta)));
      r.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-lienzo-lib', `${kind}:${id}`); e.dataTransfer.effectAllowed = 'copy'; });
      const acts = el('div', { class: 'a-libacts' });
      acts.append(anBtn('＋', () => this.placeLibraryItem(`${kind}:${id}`, this.stageCenter()), 'icon-btn', kind === 'sound' ? 'Añadir en el fotograma actual' : 'Añadir al escenario'));
      if (opts.edit) acts.append(anBtn('✎', opts.edit, 'icon-btn', 'Editar'));
      if (opts.rename) acts.append(anBtn('Aa', opts.rename, 'icon-btn', 'Renombrar'));
      if (opts.dup) acts.append(anBtn('⧉', opts.dup, 'icon-btn', 'Duplicar'));
      acts.append(anBtn('🗑', () => this.deleteLibraryItem(kind, id, used), 'icon-btn', 'Eliminar'));
      r.append(acts);
      r.ondblclick = () => opts.edit?.();
      return r;
    };
    const group = (title, items) => { if (!items.length) return; panel.append(el('div', { class: 'a-libgroup' }, title), ...items); };
    group('Personajes', P.rigs.map((r) => row('rig', r.id, r.name, `${r.bones.length} huesos · ${r.parts.length} piezas`, { edit: () => this.enterRig(r.id), rename: () => this.renameItem(r, 'personaje'), dup: () => this.duplicateRig(r) })));
    group('Símbolos', P.symbols.map((s) => row('symbol', s.id, s.name, `${anTlLength(s.timeline)} fotogramas`, { edit: () => this.enterSymbol(s.id), rename: () => this.renameItem(s, 'símbolo'), dup: () => this.duplicateSymbol(s) })));
    group('Imágenes', P.assets.filter((a) => a.type === 'image' && !a.internal).map((a) => row('image', a.id, a.name, `${a.w} × ${a.h} px`, { rename: () => this.renameItem(a, 'imagen') })));
    group('Sonidos', P.assets.filter((a) => a.type === 'sound').map((a) => row('sound', a.id, a.name, `${a.duration.toFixed(2)} s · ${Math.ceil(a.duration * P.fps)} fotogramas`, { rename: () => this.renameItem(a, 'sonido') })));
    if (!P.rigs.length && !P.symbols.length && !P.assets.some((a) => !a.internal)) {
      panel.append(el('div', { class: 'v-empty' }, 'La biblioteca está vacía. Importa imágenes o sonidos, crea un personaje con huesos o prueba el personaje de ejemplo (+ Personaje › De ejemplo).'));
    }
  },

  usedRefs() {
    const used = new Set();
    const walk = (tl) => { for (const L of tl.layers) for (const k of L.keys) { for (const e of k.elements || []) used.add(e.ref); if (k.sound) used.add(k.sound.asset); } };
    for (const s of anP().scenes) walk(s.timeline);
    for (const s of anP().symbols) walk(s.timeline);
    for (const r of anP().rigs) for (const p of r.parts) { if (p.asset) used.add(p.asset); if (p.sym) used.add(p.sym); }
    return used;
  },

  async renameItem(obj, what) {
    const v = await Dialog.prompt({ title: 'Renombrar ' + what, fields: [{ type: 'text', key: 'n', label: 'Nombre', value: obj.name }] });
    if (!v || !v.n.trim()) return;
    obj.name = v.n.trim();
    anCommit('Renombrar');
    this.refreshAll();
  },

  deleteLibraryItem(kind, id, used) {
    if (used.has(id)) { toast('Está en uso en la animación. Quítalo primero del escenario o de los personajes.', 4000); return; }
    const P = anP();
    if (kind === 'rig') P.rigs = P.rigs.filter((r) => r.id !== id);
    else if (kind === 'symbol') P.symbols = P.symbols.filter((s) => s.id !== id);
    else P.assets = P.assets.filter((a) => a.id !== id);
    anCommit('Eliminar de la biblioteca');
    this.refreshAll();
  },

  duplicateSymbol(s) {
    const c = anDeep(s);
    c.id = anId('y'); c.name = s.name + ' copia';
    anP().symbols.push(c);
    anCommit('Duplicar símbolo');
    this.refreshAll();
  },
  duplicateRig(r) {
    const c = anDeep(r);
    c.id = anId('r'); c.name = r.name + ' copia';
    anP().rigs.push(c);
    anCommit('Duplicar personaje');
    this.refreshAll();
  },

  newRigMenu(ev) {
    const r = (ev?.target || document.activeElement)?.getBoundingClientRect?.() || { left: innerWidth - 300, bottom: 120 };
    this.popup(r.left, r.bottom + 4, [
      { label: 'Desde una imagen (recortar en piezas)…', action: () => this.newRigFromImage() },
      { label: 'Desde capas (imágenes por pieza)…', action: () => this.newRigFromLayers() },
      { label: 'Vacío (dibujar las piezas)', action: () => this.newRigEmpty() },
      '-',
      { label: 'Personaje de ejemplo (con boca y acciones)', action: () => this.newRigSample() },
      { label: 'Personaje de ejemplo de perfil (para caminar y correr)', action: () => this.newRigSample(true) },
      { label: 'Robot de ejemplo', action: () => this.newRigSample('robot') },
      { label: 'Personaje de perfil con capa y coleta (física)', action: () => this.newRigSample('capa') },
    ]);
  },

  // ---------- Escenas ----------

  renderScenes(panel) {
    const P = anP();
    panel.append(el('div', { class: 'a-btnrow a-libtools' },
      anBtn('+ Nueva escena', () => this.addScene()), anBtn('⧉ Duplicar', () => this.duplicateScene()), anBtn('🗑', () => this.deleteScene(), 'btn', 'Eliminar escena')));
    P.scenes.forEach((s, i) => {
      const n = anTlLength(s.timeline);
      const row = el('div', { class: 'a-scene' + (s.id === Anim.sceneId ? ' active' : '') },
        el('span', { class: 'a-scene-n' }, String(i + 1)), el('span', { class: 'a-libname' }, s.name), el('span', { class: 'a-libmeta' }, `${n} fot. · ${(n / P.fps).toFixed(1)} s`));
      const up = anBtn('▲', () => { if (i > 0) { P.scenes.splice(i - 1, 0, P.scenes.splice(i, 1)[0]); anCommit('Ordenar escenas'); this.refreshAll(); } }, 'icon-btn', 'Subir');
      const down = anBtn('▼', () => { if (i < P.scenes.length - 1) { P.scenes.splice(i + 1, 0, P.scenes.splice(i, 1)[0]); anCommit('Ordenar escenas'); this.refreshAll(); } }, 'icon-btn', 'Bajar');
      const ren = anBtn('Aa', () => this.renameItem(s, 'escena'), 'icon-btn', 'Renombrar');
      row.append(up, down, ren);
      row.onclick = (e) => { if (e.target.closest('button')) return; this.goScene(s.id); };
      panel.append(row);
    });
    panel.append(el('div', { class: 'v-help a-quick' }, 'Las escenas se reproducen una detrás de otra al exportar o con Control › Probar película (Ctrl+Intro).'));
  },
  goScene(id) {
    AnimPlayer.stop();
    while (Anim.ctx.length) this.exitContext(true);
    Anim.sceneId = id;
    Anim.frame = 0;
    Anim.layerId = anScene().timeline.layers[0]?.id;
    Anim.sel = [];
    this.refreshAll();
  },
  addScene() {
    const s = anNewScene('Escena ' + (anP().scenes.length + 1));
    const i = anP().scenes.findIndex((x) => x.id === Anim.sceneId);
    anP().scenes.splice(i + 1, 0, s);
    anCommit('Nueva escena');
    this.goScene(s.id);
  },
  duplicateScene() {
    const s = anScene();
    const c = anDeep(s);
    c.id = anId('s'); c.name = s.name + ' copia';
    for (const L of c.timeline.layers) L.id = anId('l');
    const map = new Map(s.timeline.layers.map((L, i) => [L.id, c.timeline.layers[i].id]));
    for (const L of c.timeline.layers) if (L.guide) L.guide = map.get(L.guide) || null;
    anP().scenes.splice(anP().scenes.indexOf(s) + 1, 0, c);
    anCommit('Duplicar escena');
    this.goScene(c.id);
  },
  deleteScene() {
    const P = anP();
    if (P.scenes.length <= 1) { toast('Tiene que quedar al menos una escena'); return; }
    if (!window.confirm(`¿Eliminar la escena «${anScene().name}»?`)) return;
    const i = P.scenes.findIndex((x) => x.id === Anim.sceneId);
    P.scenes.splice(i, 1);
    anCommit('Eliminar escena');
    this.goScene(P.scenes[Math.max(0, i - 1)].id);
  },

  // ---------- Poses y acciones ----------

  selRig() {
    const it = anSelected().find((x) => x.el.kind === 'rig');
    return it ? { it, rig: anFindRig(it.el.ref) } : null;
  },

  renderPoses(panel) {
    const s = this.selRig();
    if (!s) {
      panel.append(el('div', { class: 'v-empty' }, 'Selecciona un personaje en el escenario para guardar poses o aplicarle acciones como caminar, saludar o saltar.'));
      panel.append(el('div', { class: 'a-btnrow' }, anBtn('Crear el personaje de ejemplo', () => this.newRigSample(), 'btn primary')));
      return;
    }
    const { rig } = s;
    const names = new Set(rig.bones.map((b) => b.name));
    const fits = (pose) => Object.keys(pose).some((n) => names.has(n));
    const posesSec = anSec('Poses guardadas', el('div', { class: 'a-btnrow' }, anBtn('Guardar la pose actual…', () => this.savePose()), anBtn('Pose inicial', () => this.resetPose())));
    const poses = anP().poses.filter((p) => fits(p.pose) || !Object.keys(p.pose).length);
    if (!poses.length) posesSec.append(el('div', { class: 'v-info' }, 'Aún no hay poses. Coloca al personaje con la herramienta Huesos y guárdala.'));
    for (const p of poses) {
      posesSec.append(el('div', { class: 'a-poserow' }, el('span', { class: 'a-libname' }, p.name),
        anBtn('Aplicar', () => this.editSel('Aplicar pose', (e) => { if (e.kind === 'rig') e.pose = anPoseFromNames(rig, p.pose, {}); })),
        anBtn('🗑', () => { anP().poses = anP().poses.filter((x) => x !== p); anCommit('Eliminar pose'); this.refreshAll(); }, 'icon-btn')));
    }
    const actSec = anSec('Acciones', el('div', { class: 'v-info' }, `Se aplican desde el fotograma actual (${Anim.frame + 1}) creando los fotogramas clave e interpolaciones necesarios.`));
    for (const a of anAllActions()) {
      const ok = a.keys.some((k) => fits(k.pose || {}));
      actSec.append(el('div', { class: 'a-poserow' + (ok ? '' : ' off') }, el('span', { class: 'a-libname' }, (a.builtin ? '★ ' : '') + a.name),
        el('span', { class: 'a-libmeta' }, `${Math.round((a.len * anP().fps) / 30)} fot.`),
        anBtn('Aplicar…', () => this.applyActionDialog(a)),
        a.builtin ? null : anBtn('🗑', () => { anP().actions = anP().actions.filter((x) => x !== a); anCommit('Eliminar acción'); this.refreshAll(); }, 'icon-btn')));
    }
    actSec.append(el('div', { class: 'a-btnrow' }, anBtn('Guardar acción desde la línea de tiempo…', () => this.saveActionDialog())));
    if (rig.bones.length && !anAllActions().some((a) => a.builtin && a.keys.some((k) => fits(k.pose || {})))) {
      actSec.append(el('div', { class: 'v-info' }, 'Las acciones incluidas (★) usan los nombres de hueso del personaje de ejemplo (cadera, torso, cabeza, brazo_sup_izq…). Ponle esos nombres a tus huesos para usarlas.'));
    }
    panel.append(posesSec, actSec);
  },

  async savePose() {
    const s = this.selRig();
    if (!s) return;
    const v = await Dialog.prompt({ title: 'Guardar pose', fields: [{ type: 'text', key: 'n', label: 'Nombre', value: 'Pose ' + (anP().poses.length + 1) }] });
    if (!v) return;
    anP().poses.push({ id: anId('o'), name: v.n.trim() || 'Pose', pose: anPoseToNames(s.rig, s.it.el.pose || {}) });
    anCommit('Guardar pose');
    this.refreshAll();
  },

  async applyActionDialog(a) {
    const s = this.selRig();
    if (!s) { toast('Selecciona un personaje'); return; }
    if (s.it.layer.locked) { toast('La capa está bloqueada'); return; }
    const fps = anP().fps;
    const moves = a.cycleDx || a.keys.some((k) => k.dx || k.dy);
    const guides = anGuidePaths(anTimeline(), Anim.frame);
    const v = await Dialog.prompt({
      title: 'Aplicar acción: ' + a.name, width: 400,
      fields: [
        { type: 'number', key: 'frames', label: 'Duración', min: 2, max: 10000, value: Math.max(2, Math.round((a.len * fps) / 30)), unit: 'fotogramas' },
        { type: 'number', key: 'reps', label: 'Repeticiones', min: 1, max: 200, value: a.loop ? 2 : 1 },
        moves ? { type: 'check', key: 'move', label: 'Desplazar al personaje (avanzar, saltar)', value: true } : null,
        guides.length ? { type: 'select', key: 'path', label: 'Caminar sobre', options: [['', 'Suelo plano (en horizontal)'], ...guides.map((g) => [g.layer.id, 'La trayectoria de «' + g.layer.name + '»'])], value: (guides.find((g) => g.layer.id === s.it.layer.guide) || guides[0]).layer.id } : null,
        { type: 'info', html: `<span class="muted">Empieza en el fotograma ${Anim.frame + 1}. Los fotogramas clave que hubiera en ese tramo de la capa se reemplazan.</span>` },
      ].filter(Boolean),
    });
    if (!v) return;
    const path = v.path ? guides.find((g) => g.layer.id === v.path)?.path : null;
    if (anApplyAction(a, s.it.el.id, Anim.frame, v.frames | 0, v.reps | 0, v.move !== false, { path })) {
      anCommit('Acción: ' + a.name);
      this.refreshAll();
      toast(`Acción «${a.name}» aplicada. Pulsa Intro para verla.`, 3500);
    }
  },

  async saveActionDialog() {
    const s = this.selRig();
    if (!s) return;
    const L = s.it.layer;
    const span = anSpanOf(L, Anim.frame);
    const keys = L.keys.filter((k) => k.elements.some((e) => e.id === s.it.el.id));
    if (keys.length < 2) { toast('El personaje necesita al menos dos fotogramas clave en su capa'); return; }
    const v = await Dialog.prompt({
      title: 'Guardar acción', width: 400,
      fields: [
        { type: 'text', key: 'n', label: 'Nombre', value: 'Acción ' + ((anP().actions || []).length + 1) },
        { type: 'number', key: 'from', label: 'Desde el fotograma', min: 1, max: L.end, value: (span ? keys[0].f : 0) + 1 },
        { type: 'number', key: 'to', label: 'Hasta el fotograma', min: 2, max: L.end, value: keys[keys.length - 1].f + 1 },
        { type: 'check', key: 'loop', label: 'Es un ciclo (se puede repetir)', value: false },
      ],
    });
    if (!v) return;
    const from = (v.from | 0) - 1, to = (v.to | 0) - 1;
    if (to <= from) { toast('El rango no es válido'); return; }
    const tl = anTimeline();
    const base = anLayerState(L, from, tl)?.elements.find((e) => e.id === s.it.el.id);
    if (!base) { toast('El personaje no está en el primer fotograma del rango'); return; }
    const k30 = 30 / anP().fps, sc = Math.abs(base.sx ?? 1) || 1, dir = Math.sign(base.sx || 1);
    const frames = [...new Set([from, ...L.keys.map((k) => k.f).filter((f) => f > from && f < to), to])].sort((a, b) => a - b);
    const out = frames.map((f) => {
      const st = anLayerState(L, f, tl);
      const e = st?.elements.find((x) => x.id === s.it.el.id) || base;
      return { f: Math.round((f - from) * k30), pose: anPoseToNames(s.rig, e.pose || {}), dx: Math.round(((e.x - base.x) / sc) * dir * 10) / 10, dy: Math.round(((e.y - base.y) / sc) * 10) / 10, ease: anKeyAt(L, f)?.ease || 'inout' };
    });
    const act = { id: anId('c'), name: v.n.trim() || 'Acción', len: Math.round((to - from) * k30), loop: !!v.loop, keys: out };
    if (act.loop) { act.cycleDx = out[out.length - 1].dx; out[out.length - 1].dx = act.cycleDx; }
    (anP().actions ||= []).push(act);
    anCommit('Guardar acción');
    this.refreshAll();
    toast('Acción guardada en la pestaña Poses');
  },

  // ---------- Editor de personajes ----------

  renderRigPanel(panel) {
    const rig = anCurRig();
    if (!rig) return;
    const nameIn = el('input', { type: 'text', value: rig.name });
    nameIn.onchange = () => { rig.name = nameIn.value.trim() || rig.name; anCommit('Renombrar personaje'); this.renderCrumbs(); };
    nameIn.onkeydown = (e) => e.stopPropagation();
    panel.append(anSec('Personaje', anField('Nombre', nameIn), el('div', { class: 'a-btnrow' }, anBtn('✔ Terminar y volver a la escena', () => this.exitContext(), 'btn primary'))));
    // Piezas
    const parts = anSec('Piezas (de atrás hacia delante)');
    parts.append(el('div', { class: 'a-btnrow' },
      anBtn('+ Imagen', () => this.importPart(), 'btn a-mini', 'Importar una imagen como pieza'),
      anBtn('+ Símbolo', () => this.addSymbolPart(), 'btn a-mini', 'Añadir un símbolo como pieza (por ejemplo, la boca)'),
      anBtn('+ Dibujar', () => { Anim.rigSel.part = null; this.setTool('brush'); toast('Dibuja la pieza nueva sobre el escenario'); }, 'btn a-mini')));
    const bones = rig.bones;
    [...rig.parts].reverse().forEach((p) => {
      const i = rig.parts.indexOf(p);
      const row = el('div', { class: 'a-partrow' + (Anim.rigSel.part === p.id ? ' active' : '') });
      const nm = el('span', { class: 'a-libname', title: p.name }, (p.sym ? '◈ ' : '') + p.name);
      const boneSel = anSelect([['', '(sin hueso)'], ...bones.map((b) => [b.id, b.name])], p.bone || '', (v) => { p.bone = v || null; anCommit('Vincular pieza'); this.refreshPanels(); });
      boneSel.title = 'Hueso que mueve esta pieza';
      row.append(nm, boneSel,
        anBtn('▲', () => { if (i < rig.parts.length - 1) { rig.parts.splice(i + 1, 0, rig.parts.splice(i, 1)[0]); anCommit('Orden de piezas'); this.refreshPanels(); } }, 'icon-btn', 'Hacia delante'),
        anBtn('▼', () => { if (i > 0) { rig.parts.splice(i - 1, 0, rig.parts.splice(i, 1)[0]); anCommit('Orden de piezas'); this.refreshPanels(); } }, 'icon-btn', 'Hacia atrás'),
        p.sym ? el('span', { class: 'a-mesh-ph' }) : anBtn(p.mesh ? '▦' : '▢', () => this.toggleMesh(p), 'icon-btn' + (p.mesh ? ' on' : ''), p.mesh ? 'Quitar la malla (pieza rígida)' : 'Malla: la imagen se dobla con los huesos'),
        anBtn(p.hidden ? '—' : '👁', () => { p.hidden = !p.hidden; anCommit('Ocultar pieza'); this.refreshPanels(); }, 'icon-btn', 'Mostrar u ocultar'),
        anBtn('🗑', () => { rig.parts = rig.parts.filter((x) => x !== p); anCommit('Eliminar pieza'); this.refreshPanels(); }, 'icon-btn', 'Eliminar pieza'));
      row.onclick = (e) => { if (e.target.closest('button,select')) return; Anim.rigSel.part = p.id; this.refreshPanels(); };
      nm.ondblclick = () => this.renameItem(p, 'pieza');
      parts.append(row);
    });
    if (!rig.parts.length) parts.append(el('div', { class: 'v-info' }, 'Sin piezas. Importa una imagen, arrastra una de la biblioteca o dibuja con el pincel.'));
    // Huesos
    const bsec = anSec('Huesos');
    bsec.append(el('div', { class: 'a-btnrow' },
      anBtn('✚ Crear huesos (X)', () => this.setTool('bone'), 'btn a-mini'),
      anBtn('Vincular piezas automáticamente', () => { const n = anAutoBind(rig); anCommit('Vincular piezas'); this.refreshPanels(); toast(`${n} pieza(s) vinculadas al hueso más cercano`); }, 'btn a-mini')));
    for (const b of bones) {
      const row = el('div', { class: 'a-bonerow' + (Anim.rigSel.bone === b.id ? ' active' : '') });
      const nm = el('input', { type: 'text', value: b.name, title: 'Nombre del hueso' });
      nm.onchange = () => { b.name = nm.value.trim().replace(/\s+/g, '_') || b.name; anCommit('Renombrar hueso'); };
      nm.onkeydown = (e) => e.stopPropagation();
      nm.onfocus = () => { Anim.rigSel.bone = b.id; AnimView.requestRender(); };
      const lim = (key, ph) => { const n = el('input', { type: 'number', placeholder: ph, title: key === 'min' ? 'Ángulo mínimo (°)' : 'Ángulo máximo (°)', class: 'a-lim' }); if (b[key] != null) n.value = b[key]; n.onchange = () => { b[key] = n.value === '' ? null : clamp(+n.value, -360, 360); anCommit('Límites del hueso'); }; n.onkeydown = (e) => e.stopPropagation(); return n; };
      const pin = anBtn(b.pin ? '📌' : '📍', () => { b.pin = !b.pin; anCommit('Anclar hueso'); this.refreshPanels(); }, 'icon-btn' + (b.pin ? ' on' : ''), 'Anclar: la cinemática inversa no moverá este hueso ni los de arriba');
      const dyn = anBtn('〰', () => { b.dyn = { ...AN_DYN_DEF, ...(b.dyn || {}), on: !b.dyn?.on }; Anim.rigSel.bone = b.id; anCommit(b.dyn.on ? 'Física del hueso' : 'Quitar física'); this.refreshPanels(); }, 'icon-btn' + (b.dyn?.on ? ' on' : ''), 'Física: el hueso se balancea solo (pelo, capa, cola, orejas…)');
      row.append(nm, lim('min', 'mín'), lim('max', 'máx'), pin, dyn, anBtn('🗑', () => this.deleteBone(rig, b), 'icon-btn', 'Eliminar hueso'));
      row.onclick = (e) => { if (e.target.closest('button,input')) return; Anim.rigSel.bone = b.id; this.refreshPanels(); };
      bsec.append(row);
    }
    const sb = bones.find((b) => b.id === Anim.rigSel.bone);
    if (sb?.dyn?.on) {
      const d = { ...AN_DYN_DEF, ...sb.dyn };
      const setD = (label, key, v) => { sb.dyn = { ...d, [key]: v }; anCommit(label); };
      bsec.append(el('div', { class: 'v-sec-title' }, `〰 Física de «${sb.name}»`),
        anField('Rigidez', ...anNumInput(d.stiff * 100, { min: 0, max: 100, unit: '%' }, (v) => setD('Rigidez', 'stiff', v / 100))),
        anField('Amortiguación', ...anNumInput(d.damp * 100, { min: 0, max: 100, unit: '%' }, (v) => setD('Amortiguación', 'damp', v / 100))),
        anField('Peso', ...anNumInput(d.grav * 100, { min: -200, max: 400, unit: '%' }, (v) => setD('Peso', 'grav', v / 100))),
        anField('Viento', ...anNumInput(d.wind, { min: -10000, max: 10000, unit: 'px/s²' }, (v) => setD('Viento', 'wind', v))),
        el('div', { class: 'v-info' }, 'Baja rigidez = más suelto (pelo largo, capa). Alta = vuelve rápido a la pose (orejas, antenas). Actívalo en toda la cadena (p. ej. 3 huesos de una coleta) para que ondule. Se ve al reproducir la escena.'));
    }
    if (!bones.length) bsec.append(el('div', { class: 'v-info' }, 'Sin huesos. Con la herramienta Crear huesos (X), arrastra desde la cadera hacia arriba, y luego desde la punta de cada hueso para formar brazos, piernas y cabeza.'));
    bsec.append(el('div', { class: 'a-btnrow' }, anBtn('Restablecer pose de prueba', () => { Anim.testPose = {}; AnimView.requestRender(); }, 'btn a-mini')));
    panel.append(parts, bsec, el('div', { class: 'v-help a-quick' },
      el('b', {}, 'Pasos: '), '1) Recorta la imagen en piezas con el lazo (L). 2) Crea los huesos (X). 3) «Vincular piezas automáticamente» o elige el hueso de cada pieza. 4) Para que una pieza se doble (codos, rodillas, cola…), actívale la malla ▦. 5) Prueba con la herramienta Huesos (K).'));
  },

  deleteRigSel() {
    const rig = anCurRig();
    if (!rig) return;
    if (Anim.rigSel.bone) { const b = rig.bones.find((x) => x.id === Anim.rigSel.bone); if (b) this.deleteBone(rig, b); return; }
    if (Anim.rigSel.part) { rig.parts = rig.parts.filter((x) => x.id !== Anim.rigSel.part); Anim.rigSel.part = null; anCommit('Eliminar pieza'); this.refreshPanels(); }
  },

  deleteBone(rig, b) {
    for (const c of rig.bones) if (c.parent === b.id) c.parent = b.parent;
    rig.bones = rig.bones.filter((x) => x !== b);
    for (const p of rig.parts) {
      if (p.bone === b.id) p.bone = b.parent || null;
      if (p.mesh) anAutoWeights(rig, p);
    }
    if (Anim.rigSel.bone === b.id) Anim.rigSel.bone = null;
    anCommit('Eliminar hueso');
    this.refreshPanels();
  },

  toggleMesh(p) {
    const rig = anCurRig();
    if (p.mesh) p.mesh = null;
    else {
      p.mesh = anBuildMesh(p);
      if (!p.mesh || !p.mesh.tris.length) { p.mesh = null; toast('La pieza está vacía'); return; }
      anAutoWeights(rig, p);
      if (!rig.bones.length) toast('Crea huesos que atraviesen la pieza para que se doble', 4000);
    }
    anCommit(p.mesh ? 'Malla' : 'Quitar malla');
    this.refreshPanels();
  },

  async importPart() {
    const imgs = await this.pickImages(true);
    const rig = anCurRig();
    if (!imgs.length || !rig) return;
    for (const { canvas, name } of imgs) {
      const a = anAddCanvasAsset(canvas, name, { internal: true });
      rig.parts.push({ id: anId('p'), name: name.replace(/\.[^.]+$/, ''), asset: a.id, bone: null, m: AM.tr(-canvas.width / 2, -canvas.height / 2), mesh: null });
    }
    Anim.rigSel.part = rig.parts[rig.parts.length - 1].id;
    anCommit('Importar pieza');
    this.refreshAll();
  },

  async addSymbolPart() {
    const rig = anCurRig();
    if (!anP().symbols.length) {
      if (window.confirm('No hay símbolos en la biblioteca. ¿Crear la boca de ejemplo (9 formas para la sincronía labial)?')) {
        const s = anMakeMouthSymbol();
        rig.parts.push({ id: anId('p'), name: s.name, sym: s.id, asset: null, bone: null, m: AM.id(), mesh: null });
        anCommit('Añadir boca'); this.refreshAll();
      }
      return;
    }
    const v = await Dialog.prompt({ title: 'Añadir símbolo como pieza', fields: [{ type: 'select', key: 's', label: 'Símbolo', options: anP().symbols.map((s) => [s.id, s.name]), value: anP().symbols[0].id }, { type: 'info', html: '<span class="muted">Cada fotograma del símbolo puede ser una forma distinta (boca, ojos, mano…). En el escenario eliges qué fotograma se ve, o lo hace la sincronía labial.</span>' }] });
    if (!v) return;
    const s = anFindSymbol(v.s);
    rig.parts.push({ id: anId('p'), name: s.name, sym: s.id, asset: null, bone: null, m: AM.id(), mesh: null });
    Anim.rigSel.part = rig.parts[rig.parts.length - 1].id;
    anCommit('Añadir pieza');
    this.refreshAll();
  },

  // ---------- Crear personajes ----------

  async newRigFromImage() {
    const [img] = await this.pickImages(false);
    if (!img) return;
    const rig = { id: anId('r'), name: img.name.replace(/\.[^.]+$/, '') || 'Personaje', bones: [], parts: [] };
    const a = anAddCanvasAsset(img.canvas, img.name, { internal: true });
    rig.parts.push({ id: anId('p'), name: 'Imagen', asset: a.id, bone: null, m: AM.tr(-img.canvas.width / 2, -img.canvas.height / 2), mesh: null });
    anP().rigs.push(rig);
    anCommit('Nuevo personaje');
    this.enterRig(rig.id, true);
    this.setTool('lasso');
    toast('Rodea con el lazo cada parte (cabeza, brazos, piernas…) para separarla en piezas.', 6000);
  },

  async newRigFromLayers() {
    const fromEditor = App.doc && docLayers().length > 1;
    let src = 'files';
    if (fromEditor) {
      const v = await Dialog.prompt({ title: 'Personaje desde capas', fields: [{ type: 'select', key: 'src', label: 'Origen', options: [['editor', `Capas de la imagen abierta en el editor (${docLayers().length})`], ['files', 'Varias imágenes (una por pieza)']], value: 'editor' }] });
      if (!v) return;
      src = v.src;
    }
    if (src === 'editor') return this.rigFromEditorLayers();
    const imgs = await this.pickImages(true);
    if (!imgs.length) return;
    const rig = { id: anId('r'), name: 'Personaje ' + (anP().rigs.length + 1), bones: [], parts: [] };
    const W = Math.max(...imgs.map((i) => i.canvas.width)), H = Math.max(...imgs.map((i) => i.canvas.height));
    const sameSize = imgs.every((i) => i.canvas.width === W && i.canvas.height === H);
    imgs.forEach(({ canvas, name }, i) => {
      // Si todas miden lo mismo se consideran capas superpuestas (se recortan y se conserva su posición)
      const t = sameSize ? anTrimCanvas(canvas) : { canvas, x: 0, y: 0 };
      if (!t) return;
      const a = anAddCanvasAsset(t.canvas, name, { internal: true });
      const off = sameSize ? AM.tr(t.x - W / 2, t.y - H / 2) : AM.tr(i * 30 - t.canvas.width / 2, i * 30 - t.canvas.height / 2);
      rig.parts.push({ id: anId('p'), name: name.replace(/\.[^.]+$/, ''), asset: a.id, bone: null, m: off, mesh: null });
    });
    anP().rigs.push(rig);
    anCommit('Nuevo personaje');
    this.enterRig(rig.id, true);
    this.setTool('bone');
    toast('Piezas importadas. Crea ahora los huesos (X) y vincula las piezas.', 5000);
  },

  rigFromEditorLayers() {
    const W = App.doc.width, H = App.doc.height;
    const rig = { id: anId('r'), name: App.file.name.replace(/\.[^.]+$/, '') || 'Personaje', bones: [], parts: [] };
    for (const l of docLayers()) {
      if (!l.visible) continue;
      const t = anTrimCanvas(l.canvas);
      if (!t) continue;
      const a = anAddCanvasAsset(t.canvas, l.name, { internal: true });
      rig.parts.push({ id: anId('p'), name: l.name, asset: a.id, bone: null, m: AM.tr(t.x - W / 2, t.y - H / 2), mesh: null });
    }
    if (!rig.parts.length) { toast('Las capas están vacías'); return; }
    anP().rigs.push(rig);
    anCommit('Personaje desde capas');
    this.enterRig(rig.id, true);
    this.setTool('bone');
    toast(`${rig.parts.length} piezas creadas desde las capas. Crea ahora los huesos (X).`, 5000);
  },

  newRigEmpty() {
    const rig = { id: anId('r'), name: 'Personaje ' + (anP().rigs.length + 1), bones: [], parts: [] };
    anP().rigs.push(rig);
    anCommit('Nuevo personaje');
    this.enterRig(rig.id, true);
    this.setTool('brush');
    toast('Dibuja cada pieza con el pincel (selecciona «+ Dibujar» para empezar otra) y luego crea los huesos.', 6000);
  },

  newRigSample(profile = false) {
    if (anInRig()) { toast('Termina primero de editar el personaje actual'); return; }
    const rig = profile === 'capa' ? anAddCapeAndHair(anMakeProfileRig('Héroe con capa ' + (anP().rigs.length + 1)), -1) : profile === 'robot' ? anMakeRobotRig('Robot ' + (anP().rigs.length + 1)) : profile ? anMakeProfileRig('Personaje de perfil ' + (anP().rigs.length + 1)) : anMakeSampleRig('Personaje ' + (anP().rigs.length + 1));
    const L = this.targetLayer();
    const k = anEnsureKey(L, Anim.frame);
    const P = anP();
    const s = anTop() ? 1 : Math.min(1.6, (P.height * 0.62) / 480);
    const c = this.stageCenter();
    const e = anNewElement('rig', rig.id, { x: c.x, y: c.y + (anTop() ? 0 : P.height * 0.08), sx: s, sy: s, pose: {} });
    k.elements.push(e);
    Anim.sel = [e.id];
    anCommit('Personaje de ejemplo');
    this.side = 'poses';
    this.setTool('pose');
    this.refreshAll();
    toast(profile === 'capa' ? 'Personaje con capa y coleta: sus huesos «capa» y «coleta» tienen física. Aplícale «Correr de perfil» o «Saltar» y reproduce: la capa y el pelo se mueven solos.' : profile === 'robot' ? 'Robot listo: arrástralo con la herramienta Pose (K) o aplícale una acción en la pestaña Poses.' : profile ? 'Personaje de perfil listo: en la pestaña Poses aplícale «Caminar de perfil» o «Correr de perfil».' : 'Personaje de ejemplo listo: arrastra sus huesos (K) o aplícale una acción en la pestaña Poses.', 6000);
  },

  newGaitDemo() { this.newDemo(anBuildGaitDemo, 'Caminar y correr'); },
  newMountainDemo() { this.newDemo(anBuildMountainDemo, 'Subir y bajar la montaña'); },
  newFxDemo() { this.newDemo(anBuildFxDemo, 'Luces, partículas y física'); },

  newDemo(build, name) {
    if (!this.confirmDiscard()) return;
    AnimPlayer.stop();
    Anim.rt = new Map();
    anNewProject(1920, 1080, 30);
    build();
    Anim.file = { path: null, name };
    anHistReset();
    AnimView.fitted = false;
    AnimView.fit();
    this.side = 'poses';
    this.buildTimelineBar();
    this.refreshAll();
    toast('Ejemplo listo: pulsa Intro para reproducirlo o Ctrl+Intro para verlo con la cámara.', 6000);
  },

  // ---------- Archivos ----------

  pickImages(multi) {
    return new Promise((resolve) => {
      if (window.api) {
        window.api.openMedia().then(async (list) => {
          const out = [];
          for (const f of list || []) {
            if (mediaKindFromName(f.name) !== 'image') continue;
            try { out.push({ canvas: await anCanvasFromURL(mediaUrlFromPath(f.path)), name: f.name }); } catch (e) { toast('No se pudo abrir ' + f.name); }
            if (!multi) break;
          }
          resolve(out);
        }).catch((e) => { reportError(e); resolve([]); });
        return;
      }
      const inp = el('input', { type: 'file', accept: 'image/*', class: 'hidden-input' });
      if (multi) inp.multiple = true;
      inp.onchange = async () => {
        const out = [];
        for (const f of inp.files) { try { out.push({ canvas: await anCanvasFromURL(await readAsDataURL(f)), name: f.name }); } catch (e) { toast('No se pudo abrir ' + f.name); } }
        inp.remove();
        resolve(out);
      };
      document.body.append(inp);
      inp.click();
    });
  },

  async importFiles(place) {
    let list = [];
    if (window.api) {
      const r = await window.api.openMedia();
      list = (r || []).map((f) => ({ name: f.name, path: f.path, url: mediaUrlFromPath(f.path), kind: mediaKindFromName(f.name) }));
    } else {
      list = await new Promise((resolve) => {
        const inp = el('input', { type: 'file', accept: 'image/*,audio/*', multiple: true, class: 'hidden-input' });
        inp.onchange = async () => {
          const out = [];
          for (const f of inp.files) { const data = await readAsDataURL(f); out.push({ name: f.name, url: data, data, kind: mediaKindFromName(f.name, f.type) }); }
          inp.remove();
          resolve(out);
        };
        document.body.append(inp);
        inp.click();
      });
    }
    await this.addFiles(list, place);
  },

  async addFiles(list, place, at = null) {
    let n = 0, lastSound = null;
    for (const f of list) {
      try {
        if (f.kind === 'image') {
          const canvas = await anCanvasFromURL(f.url);
          const a = anAddCanvasAsset(canvas, f.name, { data: f.data || null });
          a.path = f.path || null;
          n++;
          if (place && !anInRig()) {
            const P = anP();
            const p = at || this.stageCenter();
            const L = this.targetLayer();
            const k = anEnsureKey(L, Anim.frame);
            const s = anTop() ? 1 : Math.min(1, (P.width * 0.9) / a.w, (P.height * 0.9) / a.h);
            const e = anNewElement('image', a.id, { px: a.w / 2, py: a.h / 2, x: p.x, y: p.y, sx: s, sy: s });
            k.elements.push(e);
            Anim.sel = [e.id];
          } else if (place && anInRig()) this.placeLibraryItem('image:' + a.id, at || { x: 0, y: 0 });
        } else if (f.kind === 'audio' || f.kind === 'video') {
          const a = await anAddSoundAsset(f);
          lastSound = a;
          n++;
        } else toast('Formato no compatible: ' + f.name);
      } catch (e) { toast(`No se pudo importar ${f.name}: ${e.message}`, 4000); }
    }
    if (lastSound && place && !anTop()) anPlaceSound(lastSound.id, Anim.frame);
    if (n) { anCommit('Importar'); this.side = place ? this.side : 'library'; this.refreshAll(); toast(`${n} archivo(s) importado(s)`); }
  },

  dropFiles(files, e) {
    const list = [];
    const P = window.api;
    const at = AnimView.wrap.contains(e.target) ? AnimView.toLocal(e) : null;
    (async () => {
      for (const f of files) {
        const kind = mediaKindFromName(f.name, f.type);
        if (f.name.toLowerCase().endsWith('.lienzoa')) { this.openFromText(await f.text(), null, f.name); return; }
        const path = P?.pathForFile?.(f);
        if (path) list.push({ name: f.name, path, url: mediaUrlFromPath(path), kind });
        else { const data = await readAsDataURL(f); list.push({ name: f.name, url: data, data, kind }); }
      }
      await this.addFiles(list, true, at);
    })().catch(reportError);
  },

  confirmDiscard() {
    return !Anim.dirty || window.confirm('Hay cambios sin guardar en la animación.\n¿Quieres descartarlos?');
  },

  async newDialog() {
    if (!this.confirmDiscard()) return;
    const presets = [['1920x1080', 'Full HD 1920 × 1080 (16:9)'], ['1280x720', 'HD 1280 × 720 (16:9)'], ['3840x2160', '4K 3840 × 2160'], ['1080x1920', 'Vertical 1080 × 1920 (historias)'], ['1080x1080', 'Cuadrado 1080 × 1080'], ['800x600', 'Clásico 800 × 600 (4:3)'], ['custom', 'Personalizado']];
    const v = await Dialog.prompt({
      title: 'Nueva animación', width: 420,
      fields: [
        { type: 'select', key: 'preset', label: 'Tamaño', options: presets, value: '1920x1080' },
        { type: 'number', key: 'w', label: 'Ancho', min: 16, max: 7680, value: 1920, unit: 'px' },
        { type: 'number', key: 'h', label: 'Alto', min: 16, max: 7680, value: 1080, unit: 'px' },
        { type: 'select', key: 'fps', label: 'Fotogramas/s', options: [['12', '12 (dibujo animado clásico)'], ['15', '15'], ['24', '24 (cine)'], ['25', '25'], ['30', '30 (recomendado)'], ['60', '60 (muy fluido)']], value: '30' },
        { type: 'select', key: 'bg', label: 'Fondo', options: [['#ffffff', 'Blanco'], ['#000000', 'Negro'], ['#7ec8ff', 'Cielo'], ['#2b2d31', 'Gris oscuro']], value: '#ffffff' },
      ],
      onInput: (key, vals, set) => { if (key === 'preset' && vals.preset !== 'custom') { const [w, h] = vals.preset.split('x').map(Number); set('w', w); set('h', h); } },
    });
    if (!v) return;
    AnimPlayer.stop();
    Anim.rt = new Map();
    anNewProject(v.w | 0, v.h | 0, +v.fps);
    anP().bg = v.bg;
    anHistReset();
    AnimView.fitted = false;
    AnimView.fit();
    this.buildTimelineBar();
    this.refreshAll();
  },

  async docDialog() {
    const P = anP();
    const v = await Dialog.prompt({
      title: 'Ajustes del documento', width: 430,
      fields: [
        { type: 'number', key: 'w', label: 'Ancho', min: 16, max: 7680, value: P.width, unit: 'px' },
        { type: 'number', key: 'h', label: 'Alto', min: 16, max: 7680, value: P.height, unit: 'px' },
        { type: 'number', key: 'fps', label: 'Fotogramas/s', min: 1, max: 120, value: P.fps, unit: 'fps' },
        { type: 'check', key: 'keep', label: 'Al cambiar los fps, mantener la duración en segundos (recoloca los fotogramas clave)', value: true },
        { type: 'info', html: '<span class="muted">Un segundo de video tiene tantos fotogramas como indiques aquí. Más fotogramas por segundo = movimiento más fluido.</span>' },
      ],
    });
    if (!v) return;
    const fps = clamp(v.fps | 0, 1, 120);
    if (fps !== P.fps && v.keep) anRetime(fps / P.fps);
    P.width = v.w | 0; P.height = v.h | 0; P.fps = fps;
    anCommit('Ajustes del documento');
    AnimView.fit();
    this.buildTimelineBar();
    this.refreshAll();
  },

  async projectData() {
    const used = this.usedRefs();
    const P = anDeep(anP());
    const out = [];
    for (const a of P.assets.filter((x) => !x.internal || used.has(x.id))) {
      const r = Anim.rt.get(a.id) || {};
      if (a.type === 'image') { out.push({ ...a, data: r.data || (r.canvas ? r.canvas.toDataURL('image/png') : null) }); continue; }
      let data = null;
      if (!(a.path && window.api)) {
        data = r.data && r.data.startsWith('data:') ? r.data : null;
        if (!data && r.buffer) { data = await readAsDataURL(encodeWav(r.buffer)); r.data = data; }
      }
      out.push({ ...a, data });
    }
    P.assets = out;
    return P;
  },

  async save(as = false) {
    const text = JSON.stringify(await this.projectData());
    let path = Anim.file.path;
    if (window.api) {
      if (as || !path) {
        path = await window.api.saveDialog({ defaultPath: anBaseName() + '.lienzoa', filters: [{ name: 'Animación Lienzo', extensions: ['lienzoa'] }] });
        if (!path) return;
      }
      await window.api.writeFile(path, text, 'utf8');
      Anim.file = { path, name: path.split(/[\\/]/).pop() };
    } else {
      anDownloadBlob(new Blob([text], { type: 'application/json' }), anBaseName() + '.lienzoa');
      Anim.file = { path: null, name: anBaseName() + '.lienzoa' };
    }
    setAnimDirty(false);
    toast('Animación guardada: ' + Anim.file.name);
  },

  async open() {
    if (!this.confirmDiscard()) return;
    if (window.api) {
      const r = await window.api.openFile({ animProject: true });
      if (!r) return;
      if (r.kind !== 'aproject') { toast('Elige un archivo de animación (.lienzoa)'); return; }
      await this.openFromText(r.text, r.path, r.name);
      return;
    }
    const inp = el('input', { type: 'file', accept: '.lienzoa', class: 'hidden-input' });
    inp.onchange = async () => { const f = inp.files[0]; inp.remove(); if (f) await this.openFromText(await f.text(), null, f.name).catch(reportError); };
    document.body.append(inp);
    inp.click();
  },

  async openFromText(text, path, name) {
    const P = JSON.parse(text);
    if (!P || P.type !== 'anim' || !Array.isArray(P.scenes)) throw new Error('El archivo no es una animación de Lienzo');
    AnimPlayer.stop();
    UI.setMsg('Abriendo la animación…');
    const rt = new Map();
    let missing = 0;
    for (const a of P.assets || []) {
      try {
        if (a.type === 'image') rt.set(a.id, { canvas: await anCanvasFromURL(a.data), data: a.data });
        else {
          const url = a.path && window.api ? mediaUrlFromPath(a.path) : a.data;
          if (!url) { missing++; continue; }
          const buffer = await anDecodeSound(url);
          rt.set(a.id, { url, data: a.data || null, buffer, peaks: anComputePeaks(buffer) });
        }
      } catch (e) { missing++; }
      delete a.data;
    }
    P.symbols ||= []; P.rigs ||= []; P.poses ||= []; P.actions ||= [];
    Anim.rt = rt;
    Anim.project = P;
    Anim.sceneId = P.scenes[0].id;
    Anim.ctx = [];
    Anim.frame = 0;
    Anim.layerId = P.scenes[0].timeline.layers[0]?.id;
    Anim.sel = [];
    Anim.file = { path, name };
    anHistReset();
    setAnimDirty(false);
    AnimView.fit();
    this.buildTimelineBar();
    this.refreshAll();
    UI.setMsg('');
    toast(missing ? `Animación abierta. Faltan ${missing} archivo(s) de sonido o imagen.` : 'Animación abierta: ' + name, 4000);
  },

  // ---------- Desde el editor de imágenes ----------

  async receiveImage(canvas, name) {
    UI.setMode('anim');
    const a = anAddCanvasAsset(cloneCanvas(canvas), name);
    this.placeLibraryItem('image:' + a.id, this.stageCenter());
    toast('Imagen añadida al escenario y a la biblioteca');
  },
  receiveLayersAsRig() {
    UI.setMode('anim');
    while (Anim.ctx.length) this.exitContext(true);
    this.rigFromEditorLayers();
  },

  // ---------- Menú emergente ----------

  popup(x, y, items) {
    UI.closeMenu();
    document.querySelector('.a-popup')?.remove();
    const drop = el('div', { class: 'menu-drop a-popup', style: `left:${x}px;top:${y}px` });
    for (const it of items) {
      if (it === '-') { drop.append(el('div', { class: 'menu-sep' })); continue; }
      const en = !it.enabled || it.enabled();
      const row = el('div', { class: 'menu-item' + (en ? '' : ' disabled') }, el('span', {}, it.label), el('span', { class: 'accel' }, it.accel ? displayAccel(it.accel) : ''));
      row.onclick = () => { drop.remove(); runAction(it); };
      drop.append(row);
    }
    document.body.append(drop);
    const r = drop.getBoundingClientRect();
    if (r.bottom > innerHeight - 4) drop.style.top = Math.max(4, innerHeight - r.height - 4) + 'px';
    if (r.right > innerWidth - 4) drop.style.left = Math.max(4, innerWidth - r.width - 4) + 'px';
    setTimeout(() => {
      const close = (e) => { if (!drop.contains(e.target)) { drop.remove(); window.removeEventListener('pointerdown', close, true); } };
      window.addEventListener('pointerdown', close, true);
    }, 0);
  },

  // ---------- Teclado ----------

  onKey(e) {
    if (e.ctrlKey || e.metaKey) return;
    const k = e.key;
    if (k === ' ') { e.preventDefault(); if (!AnimView.space) { AnimView.space = true; AnimView.updateCursor(); } return; }
    if (k.startsWith('Arrow')) {
      e.preventDefault();
      const s = e.shiftKey ? 10 : 1;
      const hasSel = anInRig() ? !!Anim.rigSel.part : Anim.sel.length > 0;
      if (hasSel && !e.altKey) this.nudge(k === 'ArrowLeft' ? -s : k === 'ArrowRight' ? s : 0, k === 'ArrowUp' ? -s : k === 'ArrowDown' ? s : 0);
      else if (k === 'ArrowLeft' || k === 'ArrowRight') this.step(k === 'ArrowLeft' ? -1 : 1);
      return;
    }
    if (e.altKey) return;
    const t = AN_TOOLS.find((x) => x.key.toLowerCase() === k.toLowerCase() && x.modes.includes(this.mode()));
    if (t) { e.preventDefault(); this.setTool(t.id); }
  },
  onKeyUp(e) { if (e.key === ' ') { AnimView.space = false; AnimView.updateCursor(); } },

  // ---------- Ayuda ----------

  helpDialog() {
    Dialog.info('Guía rápida del animador', `
      <p><b>La idea (como en Flash):</b> la animación es una sucesión de <b>fotogramas</b>. Pones el contenido en un <b>fotograma clave</b>, otro fotograma clave más adelante con el objeto en otra posición o pose, y la <b>interpolación clásica</b> crea los fotogramas intermedios.</p>
      <table>
        <tr><td><kbd>F5</kbd></td><td>Insertar fotograma (alarga el tramo)</td></tr>
        <tr><td><kbd>F6</kbd></td><td>Fotograma clave (copia el contenido)</td></tr>
        <tr><td><kbd>F7</kbd></td><td>Fotograma clave vacío (para dibujar fotograma a fotograma)</td></tr>
        <tr><td><kbd>Mayús</kbd>+<kbd>F5</kbd> / <kbd>F6</kbd></td><td>Quitar fotograma / borrar fotograma clave</td></tr>
        <tr><td><kbd>F8</kbd></td><td>Convertir en símbolo</td></tr>
        <tr><td><kbd>Intro</kbd></td><td>Reproducir / detener · <kbd>Ctrl</kbd>+<kbd>Intro</kbd> probar película</td></tr>
        <tr><td><kbd>,</kbd> <kbd>.</kbd></td><td>Fotograma anterior / siguiente</td></tr>
        <tr><td><kbd>V</kbd> <kbd>R</kbd> <kbd>B</kbd> <kbd>E</kbd> <kbd>U</kbd></td><td>Selección · Rotar · Pincel · Borrador · Formas</td></tr>
        <tr><td><kbd>K</kbd></td><td>Huesos: posar personajes con cinemática inversa</td></tr>
        <tr><td><kbd>G</kbd> <kbd>C</kbd></td><td>Trayectoria de movimiento · Cámara</td></tr>
        <tr><td><kbd>X</kbd> <kbd>L</kbd></td><td>(Editor de personajes) Crear huesos · Recortar pieza</td></tr>
        <tr><td><kbd>Esc</kbd></td><td>Salir del símbolo o personaje que editas</td></tr>
      </table>
      <p><b>Personajes con huesos:</b> + Personaje en la Biblioteca. Recorta la imagen en piezas, crea los huesos, vincula las piezas y usa la herramienta Huesos (K) en cada fotograma clave. La pestaña <b>Poses</b> guarda poses y aplica acciones (caminar, saludar, saltar…) en los fotogramas que elijas.</p>
      <p><b>Capas avanzadas</b> (botones ◐ 💡 ✨ bajo la línea de tiempo y menú Insertar):</p>
      <ul>
        <li><b>◐ Máscara:</b> lo que dibujes en ella es lo único visible de las capas que recorta (borde suave e inversión).</li>
        <li><b>💡 Luces:</b> puntual, foco, direccional y ambiental. Iluminan la escena; las capas con <i>sombra</i> la proyectan según las luces y las que tienen <i>resplandor › emite luz</i> iluminan su alrededor.</li>
        <li><b>✨ Partículas:</b> fuego, humo, chispas, lluvia, nieve, agua, burbujas, confeti, magia, explosión, hojas… El emisor se mueve y anima como cualquier objeto.</li>
        <li><b>Relacionar con:</b> en las propiedades de la capa, haz que siga a otra capa o al hueso de un personaje (un sombrero en la cabeza, un objeto en la mano).</li>
        <li><b>Física:</b> el botón 〰 de un hueso (pelo, capa, cola) lo hace balancearse solo; una imagen con «Tela» ondea con el viento.</li>
        <li><b>Recorte automático:</b> «Quitar el fondo» y «Separar en piezas» en las propiedades de una imagen.</li>
        <li><b>Ver › Trayectoria completa:</b> muestra el recorrido del elemento seleccionado en toda la capa.</li>
      </ul>
      <p><b>Velocidad:</b> Modificar › Documento (Ctrl+J) define cuántos fotogramas forman un segundo de video.</p>`);
  },

  // ---------- Menús ----------

  menus() {
    const sel = () => Anim.sel.length > 0 && !anInRig();
    const notRig = () => !anInRig();
    const rigSel = () => !!this.selRig();
    return [
      { label: 'Archivo', items: [
        { label: 'Nueva animación…', accel: 'Ctrl+N', action: () => this.newDialog() },
        { label: 'Abrir…', accel: 'Ctrl+O', action: () => this.open() },
        { label: 'Ejemplo: personaje caminando y corriendo', action: () => this.newGaitDemo() },
        { label: 'Ejemplo: subir y bajar una montaña (imagen grande y cámara)', action: () => this.newMountainDemo() },
        { label: 'Ejemplo: luces, sombras, partículas y física', action: () => this.newFxDemo() },
        { label: 'Guardar', accel: 'Ctrl+S', action: () => this.save(false) },
        { label: 'Guardar como…', accel: 'Ctrl+Shift+S', action: () => this.save(true) },
        '-',
        { label: 'Importar al escenario…', accel: 'Ctrl+R', action: () => this.importFiles(true) },
        { label: 'Importar a la biblioteca (imágenes y sonidos)…', action: () => this.importFiles(false) },
        '-',
        { label: 'Exportar video MP4…', accel: 'Ctrl+Shift+E', action: () => anExportMp4Dialog() },
        { label: 'Exportar GIF animado…', action: () => anExportGifDialog() },
        { label: 'Exportar secuencia PNG…', action: () => anExportPngDialog() },
        { label: 'Enviar al editor de video', action: () => anSendToVideo() },
        '-',
        { label: 'Salir', accel: 'Ctrl+Q', action: () => (window.api ? window.api.quit() : window.close()) },
      ] },
      { label: 'Editar', items: [
        { label: 'Deshacer', accel: 'Ctrl+Z', action: () => anUndo(), enabled: () => Anim.hIndex > 0 },
        { label: 'Rehacer', accel: 'Ctrl+Y', alt: ['Ctrl+Shift+Z'], action: () => anRedo(), enabled: () => Anim.hIndex < Anim.hist.length - 1 },
        '-',
        { label: 'Cortar', accel: 'Ctrl+X', action: () => this.copySel(true), enabled: sel },
        { label: 'Copiar', accel: 'Ctrl+C', action: () => this.copySel(false), enabled: sel },
        { label: 'Pegar', accel: 'Ctrl+V', action: () => this.paste(false), enabled: () => !!this.clip && notRig() },
        { label: 'Pegar en el mismo lugar', accel: 'Ctrl+Shift+V', action: () => this.paste(true), enabled: () => !!this.clip && notRig() },
        { label: 'Duplicar', accel: 'Ctrl+D', action: () => this.duplicateSel(), enabled: sel },
        { label: 'Eliminar', accel: 'Delete', alt: ['Backspace'], action: () => this.deleteSel() },
        '-',
        { label: 'Seleccionar todo', accel: 'Ctrl+A', action: () => this.selectAll(), enabled: notRig },
        { label: 'Deseleccionar', accel: 'Ctrl+Shift+A', action: () => { Anim.sel = []; this.refreshAll(); }, enabled: sel },
        '-',
        { label: 'Editar símbolo o personaje seleccionado', accel: 'Ctrl+E', action: () => this.editSelected(), enabled: sel },
        { label: 'Volver al nivel superior', action: () => this.exitContext(), enabled: () => Anim.ctx.length > 0 },
      ] },
      { label: 'Insertar', items: [
        { label: 'Nueva capa', accel: 'Ctrl+Shift+N', action: () => this.addLayer('normal'), enabled: notRig },
        { label: 'Capa guía de movimiento', action: () => this.addLayer('guide'), enabled: notRig },
        { label: 'Capa de audio', action: () => this.addLayer('audio'), enabled: () => !anTop() },
        { label: 'Capa de máscara', action: () => this.addLayer('mask'), enabled: notRig },
        { label: 'Capa de luces', action: () => this.addLayer('light'), enabled: notRig },
        { label: 'Partículas y simulaciones (fuego, humo, agua…)…', action: () => this.particlesDialog(), enabled: notRig },
        { label: 'Cámara', action: () => { this.ensureCameraLayer(); anCommit('Añadir cámara'); this.refreshAll(); }, enabled: () => !anTop() },
        { label: 'Cámara que sigue a la selección…', action: () => this.cameraFollowDialog(), enabled: () => !anTop() && Anim.sel.length === 1 },
        { label: 'Cámara: encuadrar todo el fondo aquí', action: () => this.cameraFitAll(), enabled: () => !anTop() },
        '-',
        { label: 'Fotograma', accel: 'F5', action: () => this.insertFrame(), enabled: notRig },
        { label: 'Fotograma en todas las capas', accel: 'Alt+F5', action: () => this.insertFrameAll(), enabled: notRig },
        { label: 'Quitar fotograma', accel: 'Shift+F5', action: () => this.removeFrame(), enabled: notRig },
        { label: 'Fotograma clave', accel: 'F6', action: () => this.insertKeyframe(false), enabled: notRig },
        { label: 'Borrar fotograma clave', accel: 'Shift+F6', action: () => this.clearKeyframe(), enabled: notRig },
        { label: 'Fotograma clave vacío', accel: 'F7', action: () => this.insertKeyframe(true), enabled: notRig },
        { label: 'Interpolación clásica', accel: 'Ctrl+Shift+T', action: () => this.createTween(), enabled: notRig },
        { label: 'Quitar interpolación', action: () => this.removeTween(), enabled: notRig },
        '-',
        { label: 'Nueva escena', action: () => this.addScene(), enabled: notRig },
        { label: 'Nuevo símbolo…', accel: 'Ctrl+F8', action: () => this.newSymbol(), enabled: notRig },
        { label: 'Nuevo personaje desde una imagen…', action: () => this.newRigFromImage(), enabled: notRig },
        { label: 'Nuevo personaje desde capas…', action: () => this.newRigFromLayers(), enabled: notRig },
        { label: 'Nuevo personaje vacío', action: () => this.newRigEmpty(), enabled: notRig },
        { label: 'Personaje de ejemplo', action: () => this.newRigSample(), enabled: notRig },
        { label: 'Personaje de ejemplo de perfil', action: () => this.newRigSample(true), enabled: notRig },
        { label: 'Robot de ejemplo', action: () => this.newRigSample('robot'), enabled: notRig },
      ] },
      { label: 'Modificar', items: [
        { label: 'Convertir en símbolo…', accel: 'F8', action: () => this.convertToSymbol(), enabled: sel },
        { label: 'Documento…', accel: 'Ctrl+J', action: () => this.docDialog() },
        '-',
        { label: 'Voltear horizontal', action: () => this.flipSel(true), enabled: sel },
        { label: 'Voltear vertical', action: () => this.flipSel(false), enabled: sel },
        { label: 'Restablecer giro y escala', action: () => this.resetTransform(), enabled: sel },
        '-',
        { label: 'Traer al frente', accel: 'Ctrl+Shift+ArrowUp', action: () => this.arrange('front'), enabled: sel },
        { label: 'Traer adelante', accel: 'Ctrl+ArrowUp', action: () => this.arrange('up'), enabled: sel },
        { label: 'Enviar atrás', accel: 'Ctrl+ArrowDown', action: () => this.arrange('down'), enabled: sel },
        { label: 'Enviar al fondo', accel: 'Ctrl+Shift+ArrowDown', action: () => this.arrange('back'), enabled: sel },
      ] },
      { label: 'Control', items: [
        { label: 'Reproducir / detener', accel: 'Enter', action: () => AnimPlayer.toggle(false), enabled: notRig },
        { label: 'Probar película (todas las escenas, con cámara)', accel: 'Ctrl+Enter', action: () => { AnimPlayer.startFromBeginning = true; AnimPlayer.toggle(true); AnimPlayer.startFromBeginning = false; }, enabled: () => !anTop() },
        '-',
        { label: 'Primer fotograma', accel: 'Home', action: () => this.seek(0), enabled: notRig },
        { label: 'Último fotograma', accel: 'End', action: () => this.seek(anTlLength(anTimeline()) - 1), enabled: notRig },
        { label: 'Fotograma anterior', accel: ',', action: () => this.step(-1), enabled: notRig },
        { label: 'Fotograma siguiente', accel: '.', action: () => this.step(1), enabled: notRig },
        '-',
        { label: (Anim.loop ? '✓ ' : '') + 'Repetir en bucle', action: () => { Anim.loop = !Anim.loop; this.buildTimelineBar(); UI.buildMenus(); } },
      ] },
      { label: 'Personaje', items: [
        { label: 'Editar personaje', action: () => this.editSelected(), enabled: rigSel },
        { label: 'Posar con huesos', accel: 'K', action: () => this.setTool('pose') },
        { label: 'Pose inicial', action: () => this.resetPose(), enabled: rigSel },
        { label: 'Guardar pose…', action: () => this.savePose(), enabled: rigSel },
        { label: 'Acciones (caminar, saludar, saltar…)', action: () => { this.side = 'poses'; this.renderSide(); } },
        '-',
        { label: 'Sincronía labial…', action: () => anLipSyncDialog(), enabled: notRig },
      ] },
      { label: 'Ver', items: [
        { label: 'Acercar', accel: 'Ctrl++', alt: ['Ctrl+=', 'Ctrl+Shift++'], action: () => AnimView.setZoom(AnimView.zoom * 1.25) },
        { label: 'Alejar', accel: 'Ctrl+-', action: () => AnimView.setZoom(AnimView.zoom / 1.25) },
        { label: 'Ajustar a la ventana', accel: 'Ctrl+0', action: () => AnimView.fit() },
        { label: 'Tamaño real (100%)', accel: 'Ctrl+1', action: () => AnimView.setZoom(1) },
        '-',
        { label: (Anim.onion.on ? '✓ ' : '') + 'Papel cebolla', accel: 'Ctrl+Shift+O', action: () => { Anim.onion.on = !Anim.onion.on; this.buildTimelineBar(); this.buildOptions(); UI.buildMenus(); AnimView.requestRender(); } },
        { label: (AN_OPTS.trail ? '✓ ' : '') + 'Trayectoria completa del elemento seleccionado', action: () => { AN_OPTS.trail = !AN_OPTS.trail; UI.buildMenus(); AnimView.requestRender(); } },
        { label: (Anim.camView ? '✓ ' : '') + 'Vista de cámara', action: () => { Anim.camView = !Anim.camView; this.buildOptions(); UI.buildMenus(); AnimView.requestRender(); } },
        '-',
        { label: 'Herramientas de desarrollo', accel: 'F12', action: () => window.api?.toggleDevTools() },
      ] },
      { label: 'Ayuda', items: [
        { label: 'Guía rápida del animador', accel: 'F1', action: () => this.helpDialog() },
      ] },
    ];
  },
};

// Cambia los fps manteniendo la duración en segundos.
function anRetime(factor) {
  const fix = (tl) => {
    for (const L of tl.layers) {
      let prev = -1;
      for (const k of L.keys) { k.f = Math.max(prev + 1, Math.round(k.f * factor)); prev = k.f; }
      L.end = Math.max(prev + 1, Math.round(L.end * factor));
    }
  };
  for (const s of anP().scenes) fix(s.timeline);
  for (const s of anP().symbols) fix(s.timeline);
  Anim.frame = Math.round(Anim.frame * factor);
}
