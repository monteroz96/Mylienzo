'use strict';
// Animador: línea de tiempo por fotogramas (capas, fotogramas clave, interpolaciones, audio, cabezal).

const AN_RULER = 22, AN_ROW = 24;
const AN_LAYER_ICON = { normal: '▭', guide: '〰', audio: '🔊', camera: '🎥', mask: '◐', light: '💡', particles: '✨' };

const AnimTimeline = {
  cw: 12, // ancho de cada fotograma
  drag: null,

  init() {
    this.box = $('#a-tl-frames');
    this.spacer = $('#a-tl-spacer');
    this.cv = $('#a-tl-canvas');
    this.ctx = this.cv.getContext('2d');
    this.layersEl = $('#a-tl-layers');
    this.box.addEventListener('scroll', () => { this.layersEl.scrollTop = this.box.scrollTop; this.render(); });
    this.layersEl.addEventListener('wheel', (e) => { this.box.scrollTop += e.deltaY; e.preventDefault(); }, { passive: false });
    this.box.addEventListener('wheel', (e) => {
      if (e.ctrlKey) { e.preventDefault(); this.setCellWidth(this.cw * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); return; }
      if (!e.shiftKey && Math.abs(e.deltaX) < Math.abs(e.deltaY)) { e.preventDefault(); this.box.scrollLeft += e.deltaY; }
    }, { passive: false });
    this.cv.addEventListener('pointerdown', (e) => this.down(e));
    this.cv.addEventListener('pointermove', (e) => this.move(e));
    this.cv.addEventListener('pointerup', (e) => this.up(e));
    this.cv.addEventListener('dblclick', (e) => this.dbl(e));
    this.cv.addEventListener('contextmenu', (e) => { e.preventDefault(); this.contextMenu(e); });
    new ResizeObserver(() => this.render()).observe(this.box);
  },

  setCellWidth(w) {
    const f = (this.box.scrollLeft + this.box.clientWidth / 2) / this.cw;
    this.cw = clamp(w, 5, 40);
    this.render();
    this.box.scrollLeft = f * this.cw - this.box.clientWidth / 2;
    const z = $('#a-tl-zoom');
    if (z) z.value = this.cw;
  },

  layers() { return anInRig() ? [] : anTimeline().layers; },

  // ---------- Lista de capas ----------

  renderLayers() {
    const box = this.layersEl;
    box.innerHTML = '';
    if (anInRig()) { box.append(el('div', { class: 'a-tl-note' }, 'Editando un personaje: la línea de tiempo se usa al volver a la escena.')); return; }
    const tl = anTimeline();
    const cur = anLayer(tl);
    tl.layers.forEach((L, i) => {
      const guided = (L.type === 'normal' && L.guide && anFindLayer(L.guide, tl)) || (L.mask && anFindLayer(L.mask, tl));
      const row = el('div', { class: 'a-layer' + (cur === L ? ' active' : '') + (L.visible ? '' : ' off') + (guided ? ' guided' : ''), 'data-i': i });
      const name = el('span', { class: 'a-lname', title: L.name }, L.name);
      const eye = el('button', { class: 'a-lbtn' + (L.visible ? '' : ' dim'), title: 'Mostrar u ocultar' }, L.visible ? '👁' : '—');
      const lock = el('button', { class: 'a-lbtn' + (L.locked ? '' : ' dim'), title: 'Bloquear' }, L.locked ? '🔒' : '🔓');
      const out = el('button', { class: 'a-lout' + (L.outline ? ' on' : ''), title: 'Ver solo contornos', style: `border-color:${L.color};${L.outline ? '' : `background:${L.color}`}` });
      row.append(...[el('span', { class: 'a-licon' }, AN_LAYER_ICON[L.type] || '▭'), name, L.parent ? el('span', { class: 'a-lparent', title: 'Relacionada con «' + (anFindLayer(L.parent.layer, tl)?.name || '?') + '»' }, '🔗') : null, eye, lock, out].filter(Boolean));
      eye.onclick = (e) => { e.stopPropagation(); L.visible = !L.visible; anCommit(L.visible ? 'Mostrar capa' : 'Ocultar capa'); AnimUI.refreshAll(); };
      lock.onclick = (e) => { e.stopPropagation(); L.locked = !L.locked; if (L.locked) Anim.sel = Anim.sel.filter((id) => anFindSelected(id)?.layer !== L); anCommit(L.locked ? 'Bloquear capa' : 'Desbloquear capa'); AnimUI.refreshAll(); };
      out.onclick = (e) => { e.stopPropagation(); L.outline = !L.outline; anCommit('Contornos de capa'); AnimUI.refreshAll(); };
      name.ondblclick = (e) => { e.stopPropagation(); this.renameLayer(L, name); };
      row.addEventListener('pointerdown', (e) => this.layerDragStart(e, L, row));
      row.addEventListener('contextmenu', (e) => { e.preventDefault(); Anim.layerId = L.id; this.renderLayers(); this.layerMenu(e, L); });
      box.append(row);
    });
    box.append(el('div', { style: 'height:40px' }));
  },

  renameLayer(L, span) {
    const inp = el('input', { type: 'text', value: L.name, class: 'a-lname-input' });
    span.replaceWith(inp);
    inp.focus(); inp.select();
    const done = (ok) => { if (ok && inp.value.trim() && inp.value.trim() !== L.name) { L.name = inp.value.trim(); anCommit('Renombrar capa'); } AnimUI.refreshAll(); };
    inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') inp.blur(); if (e.key === 'Escape') { inp.onblur = null; done(false); } };
    inp.onblur = () => done(true);
  },

  layerDragStart(e, L, row) {
    if (e.button !== 0 || e.target.closest('button') || e.target.tagName === 'INPUT') return;
    Anim.layerId = L.id;
    const tl = anTimeline();
    const from = tl.layers.indexOf(L);
    const y0 = e.clientY;
    let to = from, moved = false;
    const rows = [...this.layersEl.querySelectorAll('.a-layer')];
    const mv = (ev) => {
      if (Math.abs(ev.clientY - y0) > 4) moved = true;
      if (!moved) return;
      to = clamp(Math.round(from + (ev.clientY - y0) / AN_ROW), 0, tl.layers.length - 1);
      rows.forEach((r, i) => { r.classList.toggle('drop-above', i === to && to < from); r.classList.toggle('drop-below', i === to && to > from); });
    };
    const upFn = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', upFn);
      if (moved && to !== from) {
        tl.layers.splice(to, 0, tl.layers.splice(from, 1)[0]);
        anCommit('Mover capa');
      }
      AnimUI.refreshAll();
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', upFn);
    this.renderLayers();
    AnimUI.refreshPanels();
  },

  layerMenu(e, L) {
    const tl = anTimeline();
    const items = [
      { label: 'Renombrar…', action: () => { const row = this.layersEl.querySelector('.a-layer.active .a-lname'); if (row) this.renameLayer(L, row); } },
      { label: 'Duplicar capa', action: () => AnimUI.duplicateLayer() },
      { label: 'Eliminar capa', action: () => AnimUI.deleteLayer() },
      '-',
      { label: L.type === 'guide' ? 'Convertir en capa normal' : 'Convertir en guía de movimiento', enabled: () => L.type === 'normal' || L.type === 'guide', action: () => {
        if (L.type === 'guide') { L.type = 'normal'; for (const x of tl.layers) if (x.guide === L.id) x.guide = null; }
        else { L.type = 'guide'; L.keys.forEach((k) => { k.elements = []; }); }
        anCommit('Tipo de capa'); AnimUI.refreshAll();
      } },
      '-',
      { label: 'Mostrar todas las capas', action: () => { tl.layers.forEach((x) => { x.visible = true; }); anCommit('Mostrar capas'); AnimUI.refreshAll(); } },
      { label: 'Bloquear las demás capas', action: () => { tl.layers.forEach((x) => { x.locked = x !== L; }); anCommit('Bloquear capas'); AnimUI.refreshAll(); } },
    ];
    AnimUI.popup(e.clientX, e.clientY, items);
  },

  // ---------- Fotogramas ----------

  render() {
    if (!this.cv || !anP()) return;
    const box = this.box, dpr = window.devicePixelRatio || 1;
    const W = box.clientWidth, H = box.clientHeight;
    const layers = this.layers();
    const len = anInRig() ? 1 : anTlLength(anTimeline());
    const totalF = Math.max(len + 60, Math.ceil(W / this.cw) + 10);
    this.spacer.style.width = totalF * this.cw + 'px';
    this.spacer.style.height = AN_RULER + layers.length * AN_ROW + 40 + 'px';
    const sl = box.scrollLeft, st = box.scrollTop;
    this.cv.style.transform = `translate(${sl}px, ${st}px)`;
    if (this.cv.width !== Math.round(W * dpr) || this.cv.height !== Math.round(H * dpr)) {
      this.cv.width = Math.round(W * dpr); this.cv.height = Math.round(H * dpr);
      this.cv.style.width = W + 'px'; this.cv.style.height = H + 'px';
    }
    const c = this.ctx, CW = this.cw;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#1f2024';
    c.fillRect(0, 0, W, H);
    const f0 = Math.max(0, Math.floor(sl / CW)), f1 = Math.ceil((sl + W) / CW);
    const cur = anInRig() ? null : anLayer();
    const tl = anInRig() ? null : anTimeline();
    layers.forEach((L, i) => {
      const y = AN_RULER + i * AN_ROW - st;
      if (y > H || y + AN_ROW < AN_RULER) return;
      if (L === cur) { c.fillStyle = '#2b3d5c'; c.fillRect(0, y, W, AN_ROW); }
      // celdas
      for (let f = f0; f <= f1; f++) {
        const x = f * CW - sl;
        if (f < L.end) {
          c.fillStyle = (f + 1) % 5 === 0 ? '#505259' : '#45474d';
          if (L === cur) c.fillStyle = (f + 1) % 5 === 0 ? '#566079' : '#4b556c';
          c.fillRect(x, y + 1, CW, AN_ROW - 2);
        }
        c.fillStyle = '#2a2b30';
        c.fillRect(x + CW - 1, y + 1, 1, AN_ROW - 2);
      }
      // tramos
      L.keys.forEach((k, ki) => {
        if (k.f >= L.end) return;
        const next = L.keys[ki + 1];
        const end = next ? next.f : L.end;
        if (end * CW < sl || k.f * CW > sl + W) return;
        const x0 = k.f * CW - sl, x1 = end * CW - sl;
        const yc = y + AN_ROW / 2;
        const hasContent = (k.elements && k.elements.length) || k.cam || (k.path && k.path.length) || k.sound;
        if (L.type === 'audio' && k.sound) this.drawWave(c, k, x0, Math.min(x1, W), y, end - k.f);
        if (k.tween) {
          c.fillStyle = L.type === 'camera' ? 'rgba(255,159,26,.35)' : 'rgba(155,110,255,.38)';
          c.fillRect(x0, y + 2, x1 - x0, AN_ROW - 4);
          c.strokeStyle = next ? '#c9b3ff' : '#ff6b6b';
          c.lineWidth = 1.2;
          c.setLineDash(next ? [] : [3, 3]);
          c.beginPath(); c.moveTo(x0 + CW / 2 + 4, yc); c.lineTo(x1 - CW / 2 - 2, yc); c.stroke();
          c.setLineDash([]);
          if (next) { c.beginPath(); c.moveTo(x1 - CW / 2 - 2, yc); c.lineTo(x1 - CW / 2 - 6, yc - 3); c.lineTo(x1 - CW / 2 - 6, yc + 3); c.closePath(); c.fillStyle = '#c9b3ff'; c.fill(); }
        }
        // marca de fin de tramo
        if (end - k.f > 1 && !k.tween) { c.strokeStyle = '#c8cad0'; c.lineWidth = 1; c.strokeRect(x1 - CW + 2.5, y + 6.5, CW - 5, AN_ROW - 13); }
        // fotograma clave
        c.beginPath(); c.arc(x0 + CW / 2, yc, Math.min(4, CW / 2 - 1.5), 0, 7);
        if (hasContent) { c.fillStyle = '#f2f2f2'; c.fill(); }
        else { c.strokeStyle = '#f2f2f2'; c.lineWidth = 1.3; c.stroke(); }
        if (k.label) { c.font = '10px Segoe UI'; const tx = '⚑ ' + k.label; if (c.measureText(tx).width < x1 - x0 - CW - 2) { c.fillStyle = '#ffd34d'; c.fillText(tx, x0 + CW + 2, y + 10); } }
      });
      if (L.locked) { c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(0, y, W, AN_ROW); }
      // fotograma seleccionado
      if (L === cur) {
        c.strokeStyle = '#3d8bfd'; c.lineWidth = 2;
        c.strokeRect(Anim.frame * CW - sl + 1, y + 1, CW - 2, AN_ROW - 2);
      }
      c.fillStyle = '#2a2b30';
      c.fillRect(0, y + AN_ROW - 1, W, 1);
    });
    // regla
    c.fillStyle = '#2a2c31';
    c.fillRect(0, 0, W, AN_RULER);
    c.fillStyle = '#8b8f98'; c.font = '10px Segoe UI'; c.textBaseline = 'middle';
    const fps = anP().fps;
    for (let f = f0; f <= f1; f++) {
      const x = f * CW - sl;
      const n = f + 1;
      const major = n % 5 === 0 || n === 1;
      c.fillStyle = '#5a5d65';
      c.fillRect(x + CW - 1, major ? 12 : 16, 1, major ? 10 : 6);
      if (major && (CW >= 9 || n % 10 === 0 || n === 1)) { c.fillStyle = f % fps === 0 && f > 0 ? '#d7d9de' : '#8b8f98'; c.fillText(String(n), x + 2, 8); }
      if (f > 0 && f % fps === 0) { c.fillStyle = 'rgba(61,139,253,.35)'; c.fillRect(x, AN_RULER, 1, H); }
    }
    c.fillStyle = '#3a3c42'; c.fillRect(0, AN_RULER - 1, W, 1);
    // fin de la línea de tiempo
    const xe = len * CW - sl;
    if (xe > 0 && xe < W) { c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(xe, AN_RULER, 1, H); }
    // cabezal
    if (!anInRig()) {
      const xp = Anim.frame * CW - sl;
      c.fillStyle = 'rgba(255,59,59,.9)';
      c.fillRect(xp + CW / 2 - 0.5, AN_RULER - 2, 1.5, H);
      c.fillStyle = '#ff3b3b';
      const label = String(Anim.frame + 1);
      const tw = Math.max(CW, c.measureText(label).width + 8);
      c.fillRect(xp + CW / 2 - tw / 2, 2, tw, AN_RULER - 5);
      c.fillStyle = '#fff'; c.textAlign = 'center';
      c.fillText(label, xp + CW / 2, 10);
      c.textAlign = 'left';
    }
    void tl;
    AnimUI.refreshTransport();
  },

  drawWave(c, k, x0, x1, y, frames) {
    const r = Anim.rt.get(k.sound.asset);
    if (!r?.peaks) return;
    const fps = anP().fps;
    const dur = (r.buffer?.duration || r.duration || 0);
    const pps = r.peaks.length / Math.max(0.001, dur); // picos por segundo
    c.fillStyle = 'rgba(111,208,140,.75)';
    const mid = y + AN_ROW / 2, amp = AN_ROW / 2 - 3;
    const start = Math.max(x0, 0), sp = anSoundSpeed(k.sound);
    for (let x = start; x < x1; x++) {
      const t = ((x - x0) / this.cw / fps) * sp + (k.sound.offset || 0);
      if (t > dur || (x - x0) / this.cw > frames) break;
      const v = r.peaks[Math.floor(t * pps)] || 0;
      const h = Math.max(0.5, v * amp * (k.sound.vol ?? 1));
      c.fillRect(x, mid - h, 1, h * 2);
    }
  },

  hit(e) {
    const r = this.cv.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const f = Math.max(0, Math.floor((x + this.box.scrollLeft) / this.cw));
    if (y < AN_RULER) return { ruler: true, f };
    const row = Math.floor((y - AN_RULER + this.box.scrollTop) / AN_ROW);
    return { f, row, layer: this.layers()[row] || null };
  },

  down(e) {
    if (anInRig() || animExportState) return;
    if (Anim.playing) AnimPlayer.stop();
    const h = this.hit(e);
    this.cv.setPointerCapture(e.pointerId);
    if (h.ruler) { this.drag = { type: 'scrub' }; AnimUI.seek(h.f); return; }
    if (!h.layer) return;
    const changedLayer = Anim.layerId !== h.layer.id;
    Anim.layerId = h.layer.id;
    if (e.button === 2) { AnimUI.seek(h.f); if (changedLayer) AnimUI.refreshAll(); return; }
    const key = anKeyAt(h.layer, h.f);
    if (key && !h.layer.locked && h.f === Anim.frame && !changedLayer) this.drag = { type: 'key', layer: h.layer, key, from: h.f, moved: false };
    else this.drag = { type: 'select' };
    AnimUI.seek(h.f);
    if (changedLayer) AnimUI.refreshAll();
  },

  move(e) {
    const d = this.drag;
    if (!d) return;
    const h = this.hit(e);
    if (d.type === 'scrub' || d.type === 'select') { if (h.f !== Anim.frame) AnimUI.seek(h.f); return; }
    if (d.type === 'key') {
      const g = Math.max(0, h.f);
      if (g === d.key.f || anKeyAt(d.layer, g)) return;
      // no se puede saltar por encima de otro fotograma clave
      const others = d.layer.keys.filter((k) => k !== d.key).map((k) => k.f);
      const lo = Math.max(-1, ...others.filter((f) => f < d.from));
      const hi = Math.min(Infinity, ...others.filter((f) => f > d.from));
      if (g <= lo || g >= hi) return;
      d.key.f = g;
      if (g >= d.layer.end) d.layer.end = g + 1;
      d.moved = true;
      Anim.frame = g;
      this.render();
      AnimView.requestRender();
    }
  },

  up() {
    const d = this.drag;
    this.drag = null;
    if (d?.type === 'key' && d.moved) { anSortKeys(d.layer); anCommit('Mover fotograma clave'); AnimUI.refreshAll(); }
  },

  dbl(e) {
    const h = this.hit(e);
    if (!h.layer || !anIsObjLayer(h.layer) || h.layer.locked) return;
    const st = anLayerState(h.layer, h.f, anTimeline());
    Anim.sel = st ? st.elements.map((x) => x.id) : [];
    AnimUI.refreshPanels();
    AnimView.requestRender();
  },

  contextMenu(e) {
    const h = this.hit(e);
    if (h.ruler || !h.layer || anInRig()) return;
    Anim.layerId = h.layer.id;
    AnimUI.seek(h.f);
    const L = h.layer, span = anSpanOf(L, h.f);
    AnimUI.popup(e.clientX, e.clientY, [
      { label: 'Crear interpolación clásica', enabled: () => !!span && L.type !== 'audio' && L.type !== 'guide', action: () => AnimUI.createTween() },
      { label: 'Quitar interpolación', enabled: () => !!span?.key.tween, action: () => AnimUI.removeTween() },
      '-',
      { label: 'Insertar fotograma', accel: 'F5', action: () => AnimUI.insertFrame() },
      { label: 'Quitar fotograma', accel: 'Shift+F5', enabled: () => h.f < L.end, action: () => AnimUI.removeFrame() },
      '-',
      { label: 'Insertar fotograma clave', accel: 'F6', action: () => AnimUI.insertKeyframe(false) },
      { label: 'Insertar fotograma clave vacío', accel: 'F7', action: () => AnimUI.insertKeyframe(true) },
      { label: 'Borrar fotograma clave', accel: 'Shift+F6', enabled: () => !!anKeyAt(L, h.f), action: () => AnimUI.clearKeyframe() },
      '-',
      { label: 'Copiar fotograma', action: () => AnimUI.copyFrame() },
      { label: 'Pegar fotograma', enabled: () => !!AnimUI.frameClip, action: () => AnimUI.pasteFrame() },
      { label: 'Etiqueta del fotograma…', enabled: () => !!anKeyAt(L, h.f), action: () => AnimUI.labelKey() },
    ]);
  },
};
