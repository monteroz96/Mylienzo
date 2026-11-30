'use strict';
// Interfaz: menús, barra de herramientas, opciones, paneles, diálogos y atajos.

// ---------- Atajos ----------

function normAccel(str) {
  let key;
  let rest = str;
  if (str.endsWith('++')) { key = '+'; rest = str.slice(0, -2); }
  const parts = rest.split('+').filter(Boolean);
  if (!key) key = parts.pop();
  const mods = new Set(parts.map((p) => p.toLowerCase()));
  return `${mods.has('ctrl') ? 'C' : ''}${mods.has('shift') ? 'S' : ''}${mods.has('alt') ? 'A' : ''}|${key.length === 1 ? key.toUpperCase() : key}`;
}

function eventAccel(e) {
  let key = e.key;
  if (key === ' ') key = 'Space';
  if (key.length === 1) key = key.toUpperCase();
  return `${e.ctrlKey || e.metaKey ? 'C' : ''}${e.shiftKey ? 'S' : ''}${e.altKey ? 'A' : ''}|${key}`;
}

function displayAccel(a) {
  return a.replace('Shift', 'Mayús').replace('Delete', 'Supr').replace('Backspace', 'Retroceso')
    .replace('PageUp', 'RePág').replace('PageDown', 'AvPág').replace('Space', 'Espacio')
    .replace('ArrowLeft', '←').replace('ArrowRight', '→').replace('Home', 'Inicio').replace('End', 'Fin');
}

function runAction(it) {
  if (it.enabled && !it.enabled()) return;
  try {
    const r = it.action();
    if (r && r.catch) r.catch(reportError);
  } catch (e) { reportError(e); }
}

// ---------- Diálogos ----------

const Dialog = {
  isOpen: false,
  cur: null,

  open(opts) {
    if (this.cur) this.cur.doCancel();
    const values = {};
    const ctrls = {};
    for (const f of opts.fields || []) if (f.key) values[f.key] = f.value;

    const back = el('div', { class: 'dialog-backdrop' + (opts.preview ? ' clear' : '') });
    const dlg = el('div', { class: 'dialog', style: `width:${opts.width || 380}px` });
    const header = el('header', {}, opts.title);
    const body = el('div', { class: 'body' });
    let timer = 0;
    const set = (key, val) => { values[key] = val; ctrls[key]?.setValue(val); };
    const fire = (key) => {
      opts.onInput?.(key, values, set);
      if (opts.onChange) {
        clearTimeout(timer);
        timer = setTimeout(() => opts.onChange({ ...values }), opts.preview ? 50 : 0);
      }
    };
    for (const f of opts.fields || []) body.append(this.field(f, values, ctrls, fire, set));

    const ok = el('button', { class: 'btn primary' }, opts.okText || 'Aceptar');
    const cancel = el('button', { class: 'btn' }, opts.cancelText || 'Cancelar');
    const footer = el('footer', {}, opts.noCancel ? null : cancel, ok);
    dlg.append(header, body, footer);
    back.append(dlg);
    $('#dialog-root').append(back);

    const close = () => { clearTimeout(timer); back.remove(); this.cur = null; this.isOpen = false; };
    const doOk = () => {
      clearTimeout(timer);
      let r;
      try { r = opts.onOk?.({ ...values }); } catch (e) { reportError(e); }
      if (r === false) return;
      close();
    };
    const doCancel = () => { close(); try { opts.onCancel?.(); } catch (e) { reportError(e); } };
    ok.onclick = doOk;
    cancel.onclick = doCancel;
    dlg.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); doCancel(); }
      else if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'BUTTON') { e.preventDefault(); doOk(); }
      e.stopPropagation();
    });

    // Arrastrar el diálogo por su título
    header.addEventListener('pointerdown', (e) => {
      const r = dlg.getBoundingClientRect();
      const ox = e.clientX - r.left, oy = e.clientY - r.top;
      header.setPointerCapture(e.pointerId);
      const mv = (ev) => {
        dlg.style.position = 'fixed';
        dlg.style.left = clamp(ev.clientX - ox, 0, innerWidth - 60) + 'px';
        dlg.style.top = clamp(ev.clientY - oy, 0, innerHeight - 40) + 'px';
      };
      const upFn = () => { header.removeEventListener('pointermove', mv); header.removeEventListener('pointerup', upFn); };
      header.addEventListener('pointermove', mv);
      header.addEventListener('pointerup', upFn);
    });

    this.cur = { back, doCancel, doOk };
    this.isOpen = true;
    setTimeout(() => {
      const first = body.querySelector('textarea, input[type=text], input[type=number], select');
      (first || ok).focus();
      if (first && first.select) first.select();
    }, 0);
    if (opts.preview && opts.onChange) opts.onChange({ ...values });
  },

  prompt(opts) {
    return new Promise((resolve) => {
      this.open({ ...opts, onOk: (v) => { resolve(v); }, onCancel: () => resolve(null) });
    });
  },

  info(title, html) {
    this.open({ title, width: 520, noCancel: true, okText: 'Cerrar', fields: [{ type: 'info', html }] });
  },

  field(f, values, ctrls, fire, set) {
    const label = el('label', {}, f.label || '');
    switch (f.type) {
      case 'button': {
        const b = el('button', { class: 'btn' }, f.label);
        b.addEventListener('click', (e) => { e.preventDefault(); f.onClick?.({ ...values }, set, b); });
        return el('div', { class: 'field' }, el('span'), el('div', { class: 'ctl' }, b));
      }
      case 'range': {
        const r = el('input', { type: 'range', min: f.min, max: f.max, step: f.step || 1 });
        const n = el('input', { type: 'number', min: f.min, max: f.max, step: f.step || 1 });
        r.value = n.value = f.value;
        r.oninput = () => { values[f.key] = +r.value; n.value = r.value; fire(f.key); };
        n.oninput = () => {
          const v = parseFloat(n.value);
          if (isNaN(v)) return;
          values[f.key] = clamp(v, f.min, f.max);
          r.value = values[f.key];
          fire(f.key);
        };
        ctrls[f.key] = { setValue: (v) => { r.value = v; n.value = v; } };
        return el('div', { class: 'field' }, label, el('div', { class: 'ctl' }, r, n, f.unit ? el('span', { class: 'unit' }, f.unit) : null));
      }
      case 'number': {
        const n = el('input', { type: 'number', min: f.min, max: f.max, step: f.step || 1 });
        n.value = f.value;
        n.oninput = () => { const v = parseFloat(n.value); if (!isNaN(v)) { values[f.key] = v; fire(f.key); } };
        ctrls[f.key] = { setValue: (v) => { n.value = v; } };
        return el('div', { class: 'field' }, label, el('div', { class: 'ctl' }, n, f.unit ? el('span', { class: 'unit' }, f.unit) : null));
      }
      case 'select': {
        const s = el('select', {}, f.options.map(([v, t]) => el('option', { value: v }, t)));
        s.value = f.value;
        s.onchange = () => { values[f.key] = s.value; fire(f.key); };
        ctrls[f.key] = { setValue: (v) => { s.value = v; } };
        return el('div', { class: 'field' }, label, el('div', { class: 'ctl' }, s));
      }
      case 'check': {
        const c = el('input', { type: 'checkbox' });
        c.checked = !!f.value;
        c.onchange = () => { values[f.key] = c.checked; fire(f.key); };
        ctrls[f.key] = { setValue: (v) => { c.checked = !!v; } };
        return el('div', { class: 'field' }, el('span'), el('label', { class: 'check-label' }, c, f.label));
      }
      case 'text': {
        const t = el('input', { type: 'text' });
        t.value = f.value ?? '';
        t.oninput = () => { values[f.key] = t.value; fire(f.key); };
        ctrls[f.key] = { setValue: (v) => { t.value = v; } };
        return el('div', { class: 'field' }, label, el('div', { class: 'ctl' }, t));
      }
      case 'textarea': {
        const t = el('textarea', { placeholder: 'Escribe aquí…' });
        t.value = f.value ?? '';
        t.oninput = () => { values[f.key] = t.value; fire(f.key); };
        ctrls[f.key] = { setValue: (v) => { t.value = v; } };
        return el('div', { class: 'field wide' }, t);
      }
      case 'element':
        return el('div', { class: 'field wide' }, f.node);
      case 'info':
      default:
        return el('div', { class: 'field wide' }, el('div', { class: 'info', html: f.html || '' }));
    }
  },
};

// ---------- UI principal ----------

const UI = {
  openMenu: null, openDrop: null, openBtn: null, accelMap: new Map(), mode: 'image',

  init() {
    document.addEventListener('mousedown', (e) => {
      if (this.openMenu && !e.target.closest('.menu-drop, .menu-btn')) this.closeMenu();
    });
    this.buildMenus();
    this.buildToolbar();
    this.buildPanels();
    this.bindKeys();
    this.bindColors();
    this.bindStart();
    this.bindDrop();
    this.refreshColors();
    this.onDocChanged();
  },

  onDocChanged() {
    $('#start').classList.toggle('hidden', !!App.doc);
    this.refreshLayers();
    this.refreshHistory();
    this.refreshZoom();
    this.refreshSize();
    this.scheduleNav();
    updateTitle();
  },

  // ----- Menús -----
  menus() {
    const D = () => !!App.doc;
    const S = () => !!App.selection;
    const filterItems = (list) => list.flatMap((f) => [
      ...(f.sep ? ['-'] : []),
      { label: f.name + (f.params ? '…' : ''), accel: f.accel, action: () => runFilter(f), enabled: D },
    ]);
    return [
      { label: 'Archivo', items: [
        { label: 'Nuevo…', accel: 'Ctrl+N', action: () => IO.newDialog() },
        { label: 'Abrir…', accel: 'Ctrl+O', action: () => IO.open() },
        { label: 'Abrir como capa…', accel: 'Ctrl+Shift+O', action: () => IO.openAsLayer(), enabled: D },
        '-',
        { label: 'Guardar', accel: 'Ctrl+S', action: () => IO.save(), enabled: D },
        { label: 'Guardar como…', accel: 'Ctrl+Shift+S', action: () => IO.saveAs(), enabled: D },
        '-',
        { label: 'Enviar al editor de video', action: sendImageToVideo, enabled: D },
        { label: 'Enviar al animador', action: () => { anInit(); AnimUI.receiveImage(compositeCanvas(), App.file.name.replace(/\.[^.]+$/, '')); }, enabled: D },
        { label: 'Enviar capas al animador como personaje', action: () => { anInit(); AnimUI.receiveLayersAsRig(); }, enabled: D },
        '-',
        { label: 'Cerrar imagen', accel: 'Ctrl+W', action: () => IO.close(), enabled: D },
        { label: 'Salir', accel: 'Ctrl+Q', action: () => (window.api ? window.api.quit() : window.close()) },
      ] },
      { label: 'Editar', items: [
        { label: 'Deshacer', accel: 'Ctrl+Z', action: () => History.undo(), enabled: () => History.canUndo() },
        { label: 'Rehacer', accel: 'Ctrl+Y', alt: ['Ctrl+Shift+Z'], action: () => History.redo(), enabled: () => History.canRedo() },
        '-',
        { label: 'Cortar', accel: 'Ctrl+X', action: cutSelection, enabled: D },
        { label: 'Copiar', accel: 'Ctrl+C', action: () => copySelection(false), enabled: D },
        { label: 'Copiar combinado', accel: 'Ctrl+Shift+C', action: () => copySelection(true), enabled: D },
        { label: 'Pegar', accel: 'Ctrl+V', action: paste },
        '-',
        { label: 'Borrar', accel: 'Delete', alt: ['Backspace'], action: () => deleteSelection(), enabled: D },
        { label: 'Rellenar con color principal', accel: 'Alt+Backspace', action: () => fillSelection(App.colors.primary), enabled: D },
        { label: 'Rellenar con color secundario', accel: 'Ctrl+Backspace', action: () => fillSelection(App.colors.secondary), enabled: D },
        '-',
        { label: 'Seleccionar todo', accel: 'Ctrl+A', action: selectAll, enabled: D },
        { label: 'Deseleccionar', accel: 'Ctrl+D', action: deselect, enabled: S },
        { label: 'Invertir selección', accel: 'Ctrl+Shift+I', action: invertSelection, enabled: D },
      ] },
      { label: 'Imagen', items: [
        { label: 'Tamaño de imagen…', accel: 'Ctrl+Alt+I', action: () => this.imageSizeDialog(), enabled: D },
        { label: 'Tamaño del lienzo…', accel: 'Ctrl+Alt+C', action: () => this.canvasSizeDialog(), enabled: D },
        '-',
        { label: 'Rotar 90° horario', action: () => rotateImage(90), enabled: D },
        { label: 'Rotar 90° antihorario', action: () => rotateImage(-90), enabled: D },
        { label: 'Rotar 180°', action: () => rotateImage(180), enabled: D },
        { label: 'Voltear horizontal', action: () => flipImage(true), enabled: D },
        { label: 'Voltear vertical', action: () => flipImage(false), enabled: D },
        '-',
        { label: 'Recortar a la selección', action: cropToSelection, enabled: S },
        { label: 'Acoplar imagen', action: flattenImage, enabled: D },
      ] },
      { label: 'Capa', items: [
        { label: 'Nueva capa', accel: 'Ctrl+Shift+N', action: addLayer, enabled: D },
        { label: 'Duplicar capa', accel: 'Ctrl+J', action: duplicateLayer, enabled: D },
        { label: 'Eliminar capa', action: () => deleteLayer(), enabled: D },
        '-',
        { label: 'Combinar hacia abajo', accel: 'Ctrl+E', action: mergeDown, enabled: D },
        { label: 'Subir capa', accel: 'Ctrl+PageUp', action: () => moveLayer(1), enabled: D },
        { label: 'Bajar capa', accel: 'Ctrl+PageDown', action: () => moveLayer(-1), enabled: D },
        '-',
        { label: 'Voltear capa horizontal', action: () => flipLayer(true), enabled: D },
        { label: 'Voltear capa vertical', action: () => flipLayer(false), enabled: D },
        '-',
        { label: 'Bloquear o desbloquear capa', accel: 'Ctrl+L', action: () => toggleLayerLock(App.doc.active), enabled: D },
        { label: 'Propiedades de capa…', action: () => this.layerPropsDialog(), enabled: D },
      ] },
      { label: 'Ajustes', items: filterItems(ADJUSTMENTS) },
      { label: 'Filtros', items: filterItems(FILTERS) },
      { label: 'Ver', items: [
        { label: 'Acercar', accel: 'Ctrl++', alt: ['Ctrl+=', 'Ctrl+Shift++'], action: () => View.zoomStep(1), enabled: D },
        { label: 'Alejar', accel: 'Ctrl+-', action: () => View.zoomStep(-1), enabled: D },
        { label: 'Ajustar a la ventana', accel: 'Ctrl+0', action: () => View.fit(), enabled: D },
        { label: 'Tamaño real (100%)', accel: 'Ctrl+1', action: () => View.actualSize(), enabled: D },
        '-',
        { label: 'Herramientas de desarrollo', accel: 'F12', action: () => window.api?.toggleDevTools() },
      ] },
      { label: 'Ayuda', items: [
        { label: 'Atajos de teclado', accel: 'F1', action: () => this.shortcutsDialog() },
        { label: 'Acerca de Lienzo', action: () => Dialog.info('Acerca de Lienzo', '<p><b>Lienzo 0.1</b></p><p>Editor de imágenes de escritorio con capas, pinceles, selecciones, ajustes y filtros.</p><p class="muted">Formato de proyecto propio: <b>.lienzo</b> (conserva las capas).</p>') },
      ] },
    ];
  },

  setMode(mode) {
    if (this.mode === mode) return;
    this.closeMenu();
    if (Dialog.isOpen || exportState) return;
    if (typeof animExportState !== 'undefined' && animExportState) return;
    if (this.mode === 'video') VEngine.pause();
    if (this.mode === 'image') { Tools.cancel(); Tools.current?.commit?.(); }
    if (this.mode === 'anim') AnimPlayer.stop();
    this.mode = mode;
    $('#app').classList.toggle('mode-video', mode === 'video');
    $('#app').classList.toggle('mode-anim', mode === 'anim');
    if (mode === 'anim') anInit();
    this.buildMenus();
    if (mode === 'video') {
      vInit();
      VideoUI.onShow();
    } else if (mode === 'anim') {
      AnimUI.onShow();
    } else {
      View.resize();
      this.refreshZoom();
      this.refreshSize();
      this.setPos(null);
    }
    this.setMsg('');
    updateTitle();
  },

  buildMenus() {
    const bar = $('#menubar');
    bar.innerHTML = '';
    bar.append(el('div', { class: 'brand' }, 'Lienzo'));
    const tabs = el('div', { class: 'mode-tabs' });
    for (const [m, label] of [['image', 'Imagen'], ['anim', 'Animación'], ['video', 'Video']]) {
      const b = el('button', { class: 'mode-tab' + (this.mode === m ? ' active' : ''), tabindex: '-1' }, label);
      b.addEventListener('click', () => this.setMode(m));
      tabs.append(b);
    }
    bar.append(tabs);
    this.menuDefs = this.mode === 'video' ? VideoUI.menus() : this.mode === 'anim' ? AnimUI.menus() : this.menus();
    this.accelMap = new Map();
    for (const m of this.menuDefs) {
      const b = el('button', { class: 'menu-btn', tabindex: '-1' }, m.label);
      b.addEventListener('mousedown', (e) => {
        e.preventDefault();
        if (this.openMenu === m) this.closeMenu(); else this.showMenu(m, b);
      });
      b.addEventListener('mouseenter', () => { if (this.openMenu && this.openMenu !== m) this.showMenu(m, b); });
      bar.append(b);
      for (const it of m.items) {
        if (it === '-' || !it.accel) continue;
        for (const a of [it.accel, ...(it.alt || [])]) this.accelMap.set(normAccel(a), it);
      }
    }
  },

  showMenu(m, btn) {
    this.closeMenu();
    if (Dialog.isOpen) return;
    const r = btn.getBoundingClientRect();
    const drop = el('div', { class: 'menu-drop', style: `left:${r.left}px;top:${r.bottom + 2}px` });
    for (const it of m.items) {
      if (it === '-') { drop.append(el('div', { class: 'menu-sep' })); continue; }
      const en = !it.enabled || it.enabled();
      const row = el('div', { class: 'menu-item' + (en ? '' : ' disabled') },
        el('span', {}, it.label), el('span', { class: 'accel' }, it.accel ? displayAccel(it.accel) : ''));
      row.addEventListener('click', () => { this.closeMenu(); runAction(it); });
      drop.append(row);
    }
    document.body.append(drop);
    btn.classList.add('open');
    this.openMenu = m;
    this.openDrop = drop;
    this.openBtn = btn;
  },

  closeMenu() {
    this.openDrop?.remove();
    this.openBtn?.classList.remove('open');
    this.openMenu = this.openDrop = this.openBtn = null;
  },

  // ----- Herramientas -----
  buildToolbar() {
    const box = $('#tools');
    box.innerHTML = '';
    TOOL_GROUPS.forEach((group, gi) => {
      if (gi > 0) box.append(el('div', { class: 'tool-sep' }));
      for (const t of group) {
        const b = el('button', { class: 'tool', title: `${t.name}${t.key ? ` (${t.key})` : ''} · Alt+clic: ayuda`, 'data-tool': t.id, tabindex: '-1', html: t.icon });
        b.addEventListener('click', (e) => { if (e.altKey) { e.preventDefault(); showToolHelp(t); return; } Tools.select(t.id); });
        box.append(b);
      }
    });
  },

  refreshTools() {
    for (const b of document.querySelectorAll('.tool')) b.classList.toggle('active', b.dataset.tool === Tools.current?.id);
  },

  buildOptions() {
    const bar = $('#optionsbar');
    bar.innerHTML = '';
    const t = Tools.current;
    if (!t) return;
    bar.append(el('div', { class: 'opt-tool-name', html: t.icon }, t.name));
    const o = App.opts[t.id] || {};
    for (const f of t.options || []) {
      if (f.type === 'range') {
        const r = el('input', { type: 'range', min: f.min, max: f.max, step: f.step || 1, tabindex: '-1' });
        const n = el('input', { type: 'number', min: f.min, max: f.max, step: f.step || 1 });
        r.value = n.value = o[f.key];
        r.oninput = () => { o[f.key] = +r.value; n.value = r.value; t.optionChanged?.(); View.renderOverlay(); };
        n.onchange = () => {
          const v = clamp(parseFloat(n.value) || f.min, f.min, f.max);
          o[f.key] = v; r.value = n.value = v;
          t.optionChanged?.();
        };
        bar.append(el('label', { class: 'opt' }, f.label, r, n, f.unit || ''));
      } else if (f.type === 'select') {
        const s = el('select', { tabindex: '-1' }, f.options.map(([v, tx]) => el('option', { value: v }, tx)));
        s.value = o[f.key];
        s.onchange = () => { o[f.key] = s.value; s.blur(); };
        bar.append(el('label', { class: 'opt' }, f.label, s));
      } else if (f.type === 'check') {
        const c = el('input', { type: 'checkbox', tabindex: '-1' });
        c.checked = !!o[f.key];
        c.onchange = () => { o[f.key] = c.checked; c.blur(); t.optionChanged?.(); };
        bar.append(el('label', { class: 'opt' }, c, f.label));
      } else if (f.type === 'button') {
        const b = el('button', { class: 'btn' + (f.primary ? ' primary' : '') }, f.label);
        b.onclick = () => { b.blur(); f.action(); };
        bar.append(b);
      }
    }
    if (t.hint) bar.append(el('span', { class: 'opt-hint' }, t.hint));
  },

  changeSize(dir) {
    const t = Tools.current;
    const o = App.opts[t?.id];
    if (!o || o.size == null) return;
    const max = (t.options || []).find((f) => f.key === 'size')?.max || 500;
    const s = o.size;
    const step = s < 10 ? 1 : s < 50 ? 5 : s < 100 ? 10 : 25;
    o.size = clamp(s + dir * step, 1, max);
    this.buildOptions();
    View.renderOverlay();
    this.setMsg(`Tamaño: ${o.size} px`);
  },

  // ----- Colores -----
  bindColors() {
    $('#color-primary').addEventListener('click', () => ColorPicker.open('primary'));
    $('#color-secondary').addEventListener('click', () => ColorPicker.open('secondary'));
    // Fila rápida en el panel Muestras: código del color principal y cuentagotas de pantalla
    const code = el('input', { type: 'text', id: 'color-code', spellcheck: 'false', maxlength: '24', title: 'Código del color principal (#RRGGBB o R,G,B). Enter para aplicarlo' });
    const apply = () => { const c = parseColorCode(code.value); code.classList.toggle('bad', !c); if (c) { App.colors.primary = c; RecentColors.add(c); this.refreshColors(); } };
    code.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); apply(); code.blur(); } else if (e.key === 'Escape') { code.value = App.colors.primary; code.blur(); } e.stopPropagation(); });
    code.addEventListener('change', apply);
    code.addEventListener('blur', () => { code.classList.remove('bad'); code.value = App.colors.primary; });
    const dropBtn = el('button', { class: 'btn sm', title: screenPickerAvailable() ? 'Cuentagotas: toma un color de cualquier punto de la pantalla' : 'Cuentagotas sobre la imagen (I)' }, '💧');
    dropBtn.addEventListener('click', async () => {
      if (!screenPickerAvailable()) { Tools.select('eyedropper'); return; }
      const c = await pickScreenColor();
      if (c) { App.colors.primary = c; RecentColors.add(c); this.refreshColors(); toast('Color tomado: ' + c); }
    });
    const more = el('button', { class: 'btn sm', title: 'Más opciones de color (cuadro de color, RGB, recientes)' }, '🎨');
    more.addEventListener('click', () => ColorPicker.open('primary'));
    $('#swatches').before(el('div', { class: 'color-code-row' }, el('span', { class: 'cc-label' }, 'Código'), code, dropBtn, more));
    $('#color-swap').addEventListener('click', () => this.swapColors());
    $('#color-reset').addEventListener('click', () => this.resetColors());

    const box = $('#swatches');
    const colors = [];
    for (let i = 0; i < 12; i++) { const v = Math.round((i / 11) * 255); colors.push(rgbToHex(v, v, v)); }
    for (const [s, l] of [[0.85, 0.35], [0.9, 0.5], [0.9, 0.72]]) {
      for (let i = 0; i < 12; i++) { const [r, g, b] = hslToRgb(i / 12, s, l); colors.push(rgbToHex(r, g, b)); }
    }
    for (const c of colors) {
      const sw = el('div', { class: 'sw', style: `background:${c}`, title: `${c} · clic: principal · clic derecho: secundario` });
      sw.addEventListener('click', () => { App.colors.primary = c; this.refreshColors(); });
      sw.addEventListener('contextmenu', (e) => { e.preventDefault(); App.colors.secondary = c; this.refreshColors(); });
      box.append(sw);
    }
  },

  swapColors() {
    [App.colors.primary, App.colors.secondary] = [App.colors.secondary, App.colors.primary];
    this.refreshColors();
  },

  resetColors() {
    App.colors.primary = '#000000';
    App.colors.secondary = '#ffffff';
    this.refreshColors();
  },

  refreshColors() {
    const code = $('#color-code');
    if (code && document.activeElement !== code) code.value = App.colors.primary;
    $('#color-primary').style.background = App.colors.primary;
    $('#color-secondary').style.background = App.colors.secondary;
    $('#color-primary').title = `Color principal ${App.colors.primary}`;
    $('#color-secondary').title = `Color secundario ${App.colors.secondary}`;
  },

  // ----- Paneles -----
  buildPanels() {
    const blend = $('#layer-blend');
    for (const [v, t] of BLEND_MODES) blend.append(el('option', { value: v }, t));
    blend.addEventListener('change', () => {
      const l = activeLayer();
      if (l) setLayerProps(l.id, { blend: blend.value }, 'Modo de fusión');
      blend.blur();
    });
    const op = $('#layer-opacity');
    op.addEventListener('input', () => {
      const l = activeLayer();
      if (!l) return;
      if (!this.opSnap) this.opSnap = structSnap();
      l.opacity = op.value / 100;
      $('#layer-opacity-val').textContent = op.value + '%';
      View.invalidate();
    });
    op.addEventListener('change', () => {
      if (!this.opSnap || !App.doc) return;
      History.push({ label: 'Opacidad de capa', steps: [{ t: 'struct', before: this.opSnap, after: structSnap() }] });
      this.opSnap = null;
      op.blur();
    });

    const btns = $('#layer-buttons');
    const mk = (icon, title, fn) => {
      const b = el('button', { class: 'icon-btn', title, html: icon, tabindex: '-1' });
      b.addEventListener('click', () => { if (App.doc) runAction({ action: fn }); });
      btns.append(b);
    };
    mk(ICONS.plus, 'Nueva capa (Ctrl+Mayús+N)', addLayer);
    mk(ICONS.copy, 'Duplicar capa (Ctrl+J)', duplicateLayer);
    mk(ICONS.up, 'Subir capa', () => moveLayer(1));
    mk(ICONS.down, 'Bajar capa', () => moveLayer(-1));
    mk(ICONS.merge, 'Combinar hacia abajo (Ctrl+E)', mergeDown);
    mk(ICONS.props, 'Propiedades de capa', () => this.layerPropsDialog());
    mk(ICONS.trash, 'Eliminar capa', () => deleteLayer());

    // Navegador
    const nav = $('#nav');
    const navTo = (e) => {
      if (!App.doc || !this.navScale) return;
      const r = nav.getBoundingClientRect();
      const x = (e.clientX - r.left) / this.navScale, y = (e.clientY - r.top) / this.navScale;
      View.panX = View.cw / 2 - x * View.zoom;
      View.panY = View.ch / 2 - y * View.zoom;
      View.render();
    };
    nav.addEventListener('pointerdown', (e) => { nav.setPointerCapture(e.pointerId); navTo(e); });
    nav.addEventListener('pointermove', (e) => { if (e.buttons & 1) navTo(e); });
    $('#zoom-range').addEventListener('input', (e) => View.setZoom(2 ** (e.target.value / 100)));
  },

  refreshLayers() {
    if (this._lr) return;
    this._lr = requestAnimationFrame(() => { this._lr = 0; this.renderLayers(); });
  },

  renderLayers() {
    const box = $('#layers');
    box.innerHTML = '';
    const blend = $('#layer-blend'), op = $('#layer-opacity');
    const al = activeLayer();
    blend.disabled = op.disabled = !al;
    for (const b of document.querySelectorAll('#layer-buttons button')) b.disabled = !App.doc;
    if (!App.doc) { $('#layer-opacity-val').textContent = ''; return; }
    blend.value = al.blend;
    op.value = Math.round(al.opacity * 100);
    $('#layer-opacity-val').textContent = op.value + '%';
    const d = App.doc;
    const s = Math.min(88 / d.width, 66 / d.height);
    const tw = Math.max(1, Math.round(d.width * s)), th = Math.max(1, Math.round(d.height * s));
    const layers = docLayers().slice().reverse();
    for (const l of layers) {
      const thumb = createCanvas(88, 66);
      const tc = thumb.getContext('2d');
      tc.imageSmoothingQuality = 'high';
      tc.drawImage(l.canvas, (88 - tw) / 2, (66 - th) / 2, tw, th);
      const eye = el('button', { class: 'eye', title: l.visible ? 'Ocultar capa' : 'Mostrar capa', html: l.visible ? ICONS.eye : ICONS.eyeOff, tabindex: '-1' });
      const name = el('span', { class: 'lname', title: 'Doble clic para renombrar' }, l.name);
      if (l.obj) {
        const k = l.obj.kind;
        const badge = el('span', { class: 'obj-badge', title: k === 'text' ? 'Texto editable: doble clic en la miniatura para editarlo' : k === 'image' ? 'Imagen con asas: arrástralas con Mover (V) para cambiar el tamaño; doble clic en la miniatura para el tamaño exacto' : 'Figura editable: doble clic en la miniatura para editarla' }, k === 'text' ? 'T' : k === 'image' ? '⤢' : '✦');
        name.prepend(badge);
        thumb.title = 'Doble clic: editar';
        thumb.addEventListener('dblclick', (e) => { e.stopPropagation(); d.active = l.id; ObjEdit.hidden = false; this.renderLayers(); ObjEdit.editProps(l); });
      }
      const lock = el('button', { class: 'lock' + (l.locked ? ' on' : ''), title: l.locked ? 'Capa bloqueada: clic para desbloquear' : 'Bloquear la capa (que no se pueda pintar en ella)', html: l.locked ? ICONS.lock : ICONS.unlock, tabindex: '-1' });
      const row = el('div', { class: 'layer' + (l.id === d.active ? ' active' : '') + (l.visible ? '' : ' hidden-layer') + (l.locked ? ' locked-layer' : ''), draggable: 'true' }, eye, thumb, name, lock);
      eye.addEventListener('click', (e) => { e.stopPropagation(); setLayerVisible(l.id, !l.visible); });
      lock.addEventListener('click', (e) => { e.stopPropagation(); toggleLayerLock(l.id); });
      row.addEventListener('click', () => { if (d.active !== l.id) { d.active = l.id; this.renderLayers(); } });
      name.addEventListener('dblclick', (e) => { e.stopPropagation(); this.renameInline(l, name); });
      row.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-layer', l.id); e.dataTransfer.effectAllowed = 'move'; });
      row.addEventListener('dragover', (e) => {
        if (!e.dataTransfer.types.includes('text/x-layer')) return;
        e.preventDefault();
        const r = row.getBoundingClientRect();
        const above = e.clientY < r.top + r.height / 2;
        row.classList.toggle('drop-above', above);
        row.classList.toggle('drop-below', !above);
      });
      row.addEventListener('dragleave', () => row.classList.remove('drop-above', 'drop-below'));
      row.addEventListener('drop', (e) => {
        const id = e.dataTransfer.getData('text/x-layer');
        row.classList.remove('drop-above', 'drop-below');
        if (!id || id === l.id) return;
        e.preventDefault();
        e.stopPropagation();
        const r = row.getBoundingClientRect();
        const above = e.clientY < r.top + r.height / 2;
        const order = d.order.filter((x) => x !== id);
        let idx = order.indexOf(l.id) + (above ? 1 : 0);
        const finalOrderIndex = idx; // índice en el orden sin la capa arrastrada
        moveLayerTo(id, finalOrderIndex);
      });
      box.append(row);
    }
  },

  renameInline(l, span) {
    const inp = el('input', { type: 'text' });
    inp.value = l.name;
    span.textContent = '';
    span.append(inp);
    inp.focus();
    inp.select();
    let done = false;
    const finish = (save) => {
      if (done) return;
      done = true;
      const v = inp.value.trim();
      if (save && v && v !== l.name) setLayerProps(l.id, { name: v }, 'Renombrar capa');
      else this.renderLayers();
    };
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') finish(true);
      if (e.key === 'Escape') finish(false);
    });
    inp.addEventListener('blur', () => finish(true));
    inp.addEventListener('click', (e) => e.stopPropagation());
  },

  refreshHistory() {
    const box = $('#history');
    if (!box) return;
    box.innerHTML = '';
    if (!App.doc) return;
    History.stack.forEach((e, i) => {
      const row = el('div', { class: 'hist' + (i === History.index ? ' current' : '') + (i > History.index ? ' future' : '') }, e.label);
      row.addEventListener('click', () => History.goto(i));
      box.append(row);
    });
    box.querySelector('.current')?.scrollIntoView({ block: 'nearest' });
  },

  // La miniatura del navegador no hace falta redibujarla en cada fotograma: como mucho ~4 veces por segundo.
  scheduleNav() {
    if (this._nr) return;
    const wait = Math.max(0, 250 - (performance.now() - (this._navAt || 0)));
    this._nr = setTimeout(() => requestAnimationFrame(() => { this._nr = 0; this._navAt = performance.now(); this.renderNav(); }), wait);
  },

  renderNav() {
    const c = $('#nav');
    const dpr = window.devicePixelRatio || 1;
    if (!App.doc || !View.comp) { c.style.width = c.style.height = '0px'; this.navScale = 0; return; }
    const d = App.doc;
    const s = Math.min(248 / d.width, 134 / d.height);
    const w = Math.max(1, Math.round(d.width * s)), h = Math.max(1, Math.round(d.height * s));
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      c.style.width = w + 'px';
      c.style.height = h + 'px';
    }
    const x = c.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, w, h);
    x.imageSmoothingQuality = 'high';
    const src = View.disp && !View.dispDirty && View.zoom < 1 && View.disp.width >= w * dpr ? View.disp : View.comp;
    x.drawImage(src, 0, 0, w, h);
    const vx = (-View.panX / View.zoom) * s, vy = (-View.panY / View.zoom) * s;
    const vw = (View.cw / View.zoom) * s, vh = (View.ch / View.zoom) * s;
    x.lineWidth = 1.5;
    x.strokeStyle = '#ff4d4d';
    x.strokeRect(vx, vy, vw, vh);
    this.navScale = s;
  },

  refreshZoom() {
    const pct = Math.round(View.zoom * 1000) / 10 + '%';
    $('#zoom-label').textContent = App.doc ? pct : '';
    $('#zoom-range').value = Math.round(Math.log2(View.zoom) * 100);
    $('#st-zoom').textContent = App.doc ? `Zoom: ${pct}` : '';
    this.scheduleNav();
  },

  refreshSize() {
    $('#st-size').textContent = App.doc ? `${App.doc.width} × ${App.doc.height} px` : '';
  },

  setPos(p) {
    $('#st-pos').textContent = p ? `X: ${Math.floor(p.x)}  Y: ${Math.floor(p.y)}` : '';
  },

  setMsg(m) { $('#st-msg').textContent = m || ''; },

  // ----- Pantalla de inicio y arrastrar archivos -----
  bindStart() {
    for (const b of document.querySelectorAll('#start [data-act]')) {
      b.addEventListener('click', () => {
        const a = b.dataset.act;
        runAction({ action: () => (a === 'new' ? IO.newDialog() : a === 'open' ? IO.open() : paste()) });
      });
    }
  },

  bindDrop() {
    const ws = $('#workspace');
    let depth = 0;
    const isFile = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    window.addEventListener('dragenter', (e) => { if (isFile(e)) { depth++; ws.classList.add('dragging-file'); } });
    window.addEventListener('dragleave', (e) => { if (isFile(e) && --depth <= 0) { depth = 0; ws.classList.remove('dragging-file'); } });
    window.addEventListener('dragover', (e) => { if (isFile(e)) e.preventDefault(); });
    window.addEventListener('drop', (e) => {
      if (!isFile(e)) return;
      e.preventDefault();
      depth = 0;
      ws.classList.remove('dragging-file');
      if (this.mode === 'anim') {
        const files = [...e.dataTransfer.files];
        if (files.length && !animExportState) AnimUI.dropFiles(files, e);
        return;
      }
      if (this.mode === 'video') {
        const files = [...e.dataTransfer.files];
        if (files.length && !exportState) runAction({ action: () => VideoUI.dropFiles(files, e) });
        return;
      }
      const file = e.dataTransfer.files[0];
      if (file) runAction({ action: () => IO.dropFile(file) });
    });
  },

  // ----- Teclado -----
  bindKeys() {
    window.addEventListener('keydown', (e) => {
      if (typeof Voice !== 'undefined' && Voice.active) {
        if (e.target.tagName === 'SELECT') return;
        if (e.key === 'Escape') { e.preventDefault(); Voice.cancel(); }
        else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); Voice.toggle(); }
        return;
      }
      if (Dialog.isOpen) {
        if (e.key === 'Escape') Dialog.cur?.doCancel();
        else if (e.key === 'Enter' && !e.target.closest?.('.dialog')) { e.preventDefault(); Dialog.cur?.doOk(); }
        return;
      }
      if (e.key === 'F12') { e.preventDefault(); window.api?.toggleDevTools(); return; }
      if (e.key === 'Escape' && this.mode === 'anim') {
        this.closeMenu();
        document.querySelector('.a-popup')?.remove();
        if (!animExportState) AnimUI.escape();
        return;
      }
      if (e.key === 'Escape') {
        this.closeMenu();
        if (this.mode === 'image' && !Tools.active && Tools.current?.onKey?.(e)) return;
        if (Tools.active) Tools.cancel();
        else if (App.cropRect) cancelCrop();
        return;
      }
      const tag = e.target.tagName;
      const typing = (tag === 'INPUT' && !['range', 'checkbox', 'color'].includes(e.target.type)) || tag === 'TEXTAREA' || tag === 'SELECT';
      if (typing) return;
      if (exportState || animExportState || (typeof sttRunning !== 'undefined' && sttRunning) || document.querySelector('.v-tpl-dialog')) { if (e.key !== 'Escape') e.preventDefault(); return; }
      if (this.mode === 'image' && !Tools.active && Tools.current?.onKey?.(e)) { e.preventDefault(); return; }
      const it = this.accelMap.get(eventAccel(e));
      if (it) { e.preventDefault(); this.closeMenu(); runAction(it); return; }
      if (this.mode === 'video') return;
      if (this.mode === 'anim') { AnimUI.onKey(e); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === ' ') {
        e.preventDefault();
        if (!Tools.space) { Tools.space = true; Tools.updateCursor(); }
        return;
      }
      if (e.key === 'Enter') { if (App.cropRect) { e.preventDefault(); applyCrop(); } return; }
      if (e.key.startsWith('Arrow') && Tools.current?.id === 'move' && App.doc && !Tools.active) {
        e.preventDefault();
        const s = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -s : e.key === 'ArrowRight' ? s : 0;
        const dy = e.key === 'ArrowUp' ? -s : e.key === 'ArrowDown' ? s : 0;
        runAction({ action: () => nudge(dx, dy) });
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'x') { this.swapColors(); return; }
      if (k === 'd') { this.resetColors(); return; }
      if (k === '[' || k === ',') { this.changeSize(-1); return; }
      if (k === ']' || k === '.') { this.changeSize(1); return; }
      const t = Tools.list.find((tt) => tt.key && tt.key.toLowerCase() === k);
      if (t) Tools.select(t.id);
    });
    window.addEventListener('keyup', (e) => {
      if (this.mode === 'anim') { AnimUI.onKeyUp(e); return; }
      if (e.key === ' ') { Tools.space = false; Tools.updateCursor(); }
    });
    window.addEventListener('blur', () => { Tools.space = false; Tools.updateCursor(); });
  },

  // ----- Diálogos de imagen y capa -----
  imageSizeDialog() {
    const W = App.doc.width, H = App.doc.height;
    Dialog.open({
      title: 'Tamaño de imagen',
      fields: [
        { type: 'number', key: 'w', label: 'Ancho', min: 1, max: 16000, value: W, unit: 'px' },
        { type: 'number', key: 'h', label: 'Alto', min: 1, max: 16000, value: H, unit: 'px' },
        { type: 'number', key: 'pct', label: 'Porcentaje', min: 1, max: 1000, value: 100, unit: '%' },
        { type: 'check', key: 'keep', label: 'Mantener proporciones', value: true },
      ],
      onInput: (k, v, set) => {
        if (k === 'pct') { set('w', Math.max(1, Math.round((W * v.pct) / 100))); set('h', Math.max(1, Math.round((H * v.pct) / 100))); }
        else if (v.keep && k === 'w') { set('h', Math.max(1, Math.round((v.w * H) / W))); set('pct', Math.round((v.w / W) * 1000) / 10); }
        else if (v.keep && k === 'h') { set('w', Math.max(1, Math.round((v.h * W) / H))); set('pct', Math.round((v.h / H) * 1000) / 10); }
      },
      onOk: (v) => {
        const w = clamp(Math.round(v.w), 1, 16000), h = clamp(Math.round(v.h), 1, 16000);
        if (w !== W || h !== H) resizeImage(w, h);
      },
    });
  },

  canvasSizeDialog() {
    const anchors = [
      ['0,0', 'Arriba izquierda'], ['0.5,0', 'Arriba centro'], ['1,0', 'Arriba derecha'],
      ['0,0.5', 'Centro izquierda'], ['0.5,0.5', 'Centro'], ['1,0.5', 'Centro derecha'],
      ['0,1', 'Abajo izquierda'], ['0.5,1', 'Abajo centro'], ['1,1', 'Abajo derecha'],
    ];
    Dialog.open({
      title: 'Tamaño del lienzo',
      fields: [
        { type: 'number', key: 'w', label: 'Ancho', min: 1, max: 16000, value: App.doc.width, unit: 'px' },
        { type: 'number', key: 'h', label: 'Alto', min: 1, max: 16000, value: App.doc.height, unit: 'px' },
        { type: 'select', key: 'anchor', label: 'Anclaje', options: anchors, value: '0.5,0.5' },
      ],
      onOk: (v) => {
        const [ax, ay] = v.anchor.split(',').map(Number);
        const w = clamp(Math.round(v.w), 1, 16000), h = clamp(Math.round(v.h), 1, 16000);
        if (w !== App.doc.width || h !== App.doc.height) resizeCanvas(w, h, ax, ay);
      },
    });
  },

  layerPropsDialog() {
    const l = activeLayer();
    if (!l) return;
    Dialog.open({
      title: 'Propiedades de capa',
      fields: [
        { type: 'text', key: 'name', label: 'Nombre', value: l.name },
        { type: 'range', key: 'opacity', label: 'Opacidad', min: 0, max: 100, value: Math.round(l.opacity * 100), unit: '%' },
        { type: 'select', key: 'blend', label: 'Modo de fusión', options: BLEND_MODES, value: l.blend },
      ],
      onOk: (v) => setLayerProps(l.id, { name: v.name.trim() || l.name, opacity: v.opacity / 100, blend: v.blend }),
    });
  },

  shortcutsDialog() {
    const tools = Tools.list.filter((t) => t.key).map((t) => `<tr><td><kbd>${t.key}</kbd></td><td>${t.name}</td></tr>`).join('');
    Dialog.info('Atajos de teclado', `
      <table>
        ${tools}
        <tr><td><kbd>X</kbd></td><td>Intercambiar colores</td></tr>
        <tr><td><kbd>D</kbd></td><td>Colores por defecto (negro / blanco)</td></tr>
        <tr><td><kbd>[</kbd> <kbd>]</kbd> o <kbd>,</kbd> <kbd>.</kbd></td><td>Reducir / aumentar tamaño del pincel</td></tr>
        <tr><td><kbd>Espacio</kbd> + arrastrar</td><td>Desplazar la vista</td></tr>
        <tr><td>Rueda del ratón</td><td>Zoom</td></tr>
        <tr><td><kbd>Ctrl+Z</kbd> / <kbd>Ctrl+Y</kbd></td><td>Deshacer / rehacer</td></tr>
        <tr><td><kbd>Ctrl+A</kbd> / <kbd>Ctrl+D</kbd></td><td>Seleccionar todo / deseleccionar</td></tr>
        <tr><td><kbd>Supr</kbd></td><td>Borrar la selección</td></tr>
        <tr><td><kbd>Ctrl+L</kbd></td><td>Bloquear o desbloquear la capa activa</td></tr>
        <tr><td><kbd>Alt</kbd> + clic en una herramienta</td><td>Ayuda de esa herramienta</td></tr>
        <tr><td><kbd>Ctrl+C</kbd> / <kbd>Ctrl+V</kbd></td><td>Copiar / pegar (como capa nueva)</td></tr>
        <tr><td><kbd>Ctrl+J</kbd></td><td>Duplicar capa</td></tr>
        <tr><td><kbd>Ctrl+E</kbd></td><td>Combinar hacia abajo</td></tr>
        <tr><td><kbd>Ctrl+0</kbd> / <kbd>Ctrl+1</kbd></td><td>Ajustar a la ventana / 100%</td></tr>
      </table>`);
  },
};
