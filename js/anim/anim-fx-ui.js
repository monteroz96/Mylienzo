'use strict';
// Animador: interfaz de máscaras, capas relacionadas, fusión, luces, sombras y resplandor.

function anColorInput(value, onChange) {
  const c = el('input', { type: 'color' });
  c.value = value || '#ffffff';
  c.onchange = () => onChange(c.value);
  return c;
}

Object.assign(AnimUI, AN_PARTICLE_UI, AN_BRUSH_UI, AN_CUTOUT_UI);

Object.assign(AnimUI, {
  // Crea una capa de máscara, de luces o de partículas
  addFxLayer(type) {
    if (anInRig()) return;
    const tl = anTimeline();
    const cur = anLayer(tl);
    const n = tl.layers.filter((l) => l.type === type).length + 1;
    const L = anNewLayer({ mask: 'Máscara ', light: 'Luces ', particles: 'Partículas ' }[type] + n, type, anTlLength(tl));
    const c = this.stageCenter();
    if (type === 'mask') {
      L.color = '#2ec4b6';
      L.keys[0].elements = [];
      const idx = Math.max(0, tl.layers.indexOf(cur));
      tl.layers.splice(idx, 0, L);
      if (cur && (cur.type === 'normal' || cur.type === 'particles')) cur.mask = L.id;
      toast('Dibuja la forma de la máscara en esta capa (pincel o formas). Solo se verá lo que quede dentro. Puedes animarla con interpolaciones.', 6000);
    } else if (type === 'light') {
      L.color = '#ffcf3d';
      const P = anP();
      L.keys[0].elements = [anNewLight('ambient', c.x - P.width * 0.35, c.y - P.height * 0.35), anNewLight('point', c.x - P.width * 0.15, c.y - P.height * 0.2)];
      tl.layers.splice(0, 0, L);
      toast('Se añadió una luz ambiental y una bombilla. Muévelas con la herramienta de selección; en Propiedades cambias tipo, color e intensidad.', 6500);
    } else if (type === 'particles') {
      L.color = '#ff8a3d';
      L.ps = { ...AN_PARTICLE_PRESETS.fuego.ps };
      L.keys[0].elements = [anNewElement('emitter', null, { x: c.x, y: c.y + anP().height * 0.25, area: { w: 120, h: 20 } })];
      const idx = Math.max(0, tl.layers.indexOf(cur));
      tl.layers.splice(idx, 0, L);
    }
    Anim.layerId = L.id;
    Anim.sel = L.keys[0].elements[1] ? [L.keys[0].elements[1].id] : L.keys[0].elements[0] ? [L.keys[0].elements[0].id] : [];
    anCommit('Nueva capa de ' + { mask: 'máscara', light: 'luces', particles: 'partículas' }[type]);
    this.refreshAll();
  },

  addLight(type) {
    const tl = anTimeline();
    let L = anLayer(tl);
    if (!L || L.type !== 'light') L = tl.layers.find((l) => l.type === 'light');
    if (!L) { this.addFxLayer('light'); return; }
    const k = anEnsureKey(L, Anim.frame, tl);
    const c = this.stageCenter();
    const e = anNewLight(type, c.x, c.y);
    k.elements.push(e);
    Anim.layerId = L.id; Anim.sel = [e.id];
    anCommit('Añadir luz');
    this.refreshAll();
  },

  // ---------- Propiedades de la luz seleccionada ----------
  lightProps(it) {
    const e = it.el, li = { ...AN_LIGHT_DEF, ...(e.li || {}) };
    const set = (label, fn) => this.editSel(label, (x) => { x.li = { ...AN_LIGHT_DEF, ...(x.li || {}) }; fn(x.li); });
    const sec = anSec('💡 Luz',
      anField('Tipo', anSelect(AN_LIGHT_TYPES, li.type, (v) => set('Tipo de luz', (l) => { l.type = v; }))),
      anField('Color', anColorInput(li.color, (v) => set('Color de la luz', (l) => { l.color = v; }))),
      anField('Intensidad', ...anNumInput(li.intensity * 100, { min: 0, max: 400, unit: '%' }, (v) => set('Intensidad', (l) => { l.intensity = v / 100; }))));
    if (li.type === 'point' || li.type === 'spot') sec.append(anField('Alcance', ...anNumInput(li.radius, { min: 10, max: 20000, unit: 'px' }, (v) => set('Alcance de la luz', (l) => { l.radius = v; }))));
    if (li.type === 'spot' || li.type === 'directional') sec.append(anField('Dirección', ...anNumInput(li.angle, { unit: '°' }, (v) => set('Dirección de la luz', (l) => { l.angle = v; }))));
    if (li.type === 'spot') sec.append(anField('Apertura', ...anNumInput(li.cone, { min: 2, max: 170, unit: '°' }, (v) => set('Apertura del foco', (l) => { l.cone = v; }))));
    sec.append(anField('X', ...anNumInput(e.x, {}, (v) => this.editSel('Posición', (x) => { x.x = v; }))), anField('Y', ...anNumInput(e.y, {}, (v) => this.editSel('Posición', (x) => { x.y = v; }))));
    sec.append(el('div', { class: 'v-info' }, {
      point: 'Ilumina en círculo desde su posición, como una bombilla o una vela.',
      spot: 'Ilumina en un cono, como una linterna o un foco de teatro. «Dirección» es hacia dónde apunta.',
      directional: 'Luz uniforme que viene de una dirección, como el sol. Define hacia dónde caen las sombras.',
      ambient: 'Luz de relleno de toda la escena: cuanto más baja, más oscuro queda lo que no ilumina ninguna otra luz.',
    }[li.type]));
    sec.append(el('div', { class: 'v-info' }, 'Todo es animable: crea fotogramas clave e interpolación para que la luz se mueva, cambie de color o parpadee.'));
    sec.append(el('div', { class: 'a-btnrow' }, anBtn('🗑 Eliminar luz', () => this.deleteSel())));
    return sec;
  },

  // ---------- Efectos de la capa ----------
  layerFxProps(L, tl) {
    const commit = (label) => { anCommit(label); this.refreshAll(); };
    const secs = [];
    if (L.type === 'light') {
      secs.push(anSec('Luces',
        el('div', { class: 'v-info' }, 'Las luces de esta capa iluminan todas las capas de la escena (las que tengan «Recibe luz» activado). Añade más luces:'),
        el('div', { class: 'a-btnrow' }, ...AN_LIGHT_TYPES.map(([t, n]) => anBtn('+ ' + n.split(' ')[0], () => this.addLight(t), 'btn a-mini', n)))));
      return secs;
    }
    if (L.type === 'mask') {
      const masked = tl.layers.filter((x) => x.mask === L.id);
      const below = tl.layers[tl.layers.indexOf(L) + 1];
      secs.push(anSec('◐ Máscara',
        el('div', { class: 'v-info' }, masked.length ? `Recorta: ${masked.map((x) => '«' + x.name + '»').join(', ')}. Lo que dibujes en esta capa es la zona visible.` : 'Todavía no recorta ninguna capa.'),
        anCheck('Invertir (ocultar lo de dentro)', L.maskInvert, (v) => { L.maskInvert = v; commit('Invertir máscara'); }),
        anField('Borde suave', ...anNumInput(L.maskFeather || 0, { min: 0, max: 300, unit: 'px' }, (v) => { L.maskFeather = v; commit('Borde de la máscara'); })),
        el('div', { class: 'a-btnrow' },
          below && below.type !== 'mask' && below.mask !== L.id && anIsObjLayer(below) ? anBtn('Enmascarar la capa de debajo', () => { below.mask = L.id; commit('Enmascarar capa'); }) : null,
          masked.length ? anBtn('Soltar todas', () => { masked.forEach((x) => { x.mask = null; }); commit('Quitar máscara'); }) : null)));
      return secs;
    }
    if (L.type !== 'normal' && L.type !== 'particles') return secs;
    const fx = L.fx = L.fx || {};
    const sec = anSec('Capa: efectos y relaciones');
    // Relacionar (padre)
    const opts = [['', '(ninguna)']];
    for (const x of tl.layers) {
      if (x === L || !(x.type === 'normal' || x.type === 'particles' || x.type === 'light') || anLayerAncestors(tl, x).includes(L)) continue;
      opts.push([`l:${x.id}`, x.name]);
      const st = anLayerState(x, Anim.frame, tl);
      for (const e of st?.elements || []) {
        if (e.kind !== 'rig') continue;
        const rig = anFindRig(e.ref);
        for (const b of rig?.bones || []) opts.push([`b:${x.id}:${e.id}:${b.id}`, `${x.name} › ${rig.name} › ${b.name || 'hueso'}`]);
      }
    }
    const curVal = L.parent ? (L.parent.bone ? `b:${L.parent.layer}:${L.parent.el}:${L.parent.bone}` : `l:${L.parent.layer}`) : '';
    sec.append(anField('Relacionar con', anSelect(opts, curVal, (v) => {
      try {
        let target = null;
        if (v.startsWith('l:')) target = { layer: v.slice(2) };
        else if (v.startsWith('b:')) { const [, layer, elId, bone] = v.split(':'); target = { layer, el: elId, bone }; }
        anLinkLayer(tl, L, target, Anim.frame);
        commit(target ? 'Relacionar capa' : 'Quitar relación');
      } catch (err) { toast(err.message, 4000); this.refreshAll(); }
    })));
    if (L.parent) sec.append(el('div', { class: 'v-info' }, 'Esta capa sigue los movimientos, giros y escalas de su padre (como en After Effects). Puedes seguir animándola por encima.'));
    // Máscara
    const masks = tl.layers.filter((x) => x.type === 'mask');
    if (masks.length) sec.append(anField('Máscara', anSelect([['', '(ninguna)'], ...masks.map((x) => [x.id, x.name])], L.mask || '', (v) => { L.mask = v || null; commit(v ? 'Enmascarar capa' : 'Quitar máscara'); })));
    // Fusión y opacidad
    sec.append(anField('Fusión', anSelect(AN_BLENDS, fx.blend || 'normal', (v) => { fx.blend = v; commit('Modo de fusión'); })),
      anField('Opacidad', ...anNumInput((fx.opacity ?? 1) * 100, { min: 0, max: 100, unit: '%' }, (v) => { fx.opacity = v / 100; commit('Opacidad de capa'); })));
    if (tl.layers.some((x) => x.type === 'light')) sec.append(anCheck('Recibe luz de las capas de luces', !fx.unlit, (v) => { fx.unlit = !v; commit('Iluminación de la capa'); }));
    secs.push(sec);
    // Sombra
    const sh = { ...AN_SHADOW_DEF, ...(fx.shadow || {}) };
    const setSh = (label, fn) => { fx.shadow = { ...sh }; fn(fx.shadow); commit(label); };
    const shSec = anSec('Sombra', anCheck('Proyectar sombra según las luces', sh.on, (v) => setSh(v ? 'Activar sombra' : 'Quitar sombra', (s) => { s.on = v; })));
    if (sh.on) {
      shSec.append(anField('Tipo', anSelect([['ground', 'En el suelo (detrás de los pies)'], ['drop', 'Desplazada (sobre la pared)']], sh.mode, (v) => setSh('Tipo de sombra', (s) => { s.mode = v; }))),
        anField('Opacidad', ...anNumInput(sh.opacity * 100, { min: 0, max: 100, unit: '%' }, (v) => setSh('Opacidad de la sombra', (s) => { s.opacity = v / 100; }))),
        anField('Desenfoque', ...anNumInput(sh.blur, { min: 0, max: 200, unit: 'px' }, (v) => setSh('Desenfoque de la sombra', (s) => { s.blur = v; }))),
        anField('Largo', ...anNumInput(sh.length * 100, { min: 5, max: 400, unit: '%' }, (v) => setSh('Largo de la sombra', (s) => { s.length = v / 100; }))),
        anField('Color', anColorInput(sh.color, (v) => setSh('Color de la sombra', (s) => { s.color = v; }))),
        el('div', { class: 'v-info' }, tl.layers.some((x) => x.type === 'light') ? 'La dirección y la fuerza salen de las luces de la escena: al mover una luz, la sombra se mueve.' : 'Sin capa de luces, la sombra cae hacia abajo a la derecha. Añade luces para controlarla.'));
    }
    secs.push(shSec);
    // Resplandor
    const g = { ...AN_GLOW_DEF, ...(fx.glow || {}) };
    const setG = (label, fn) => { fx.glow = { ...g }; fn(fx.glow); commit(label); };
    const gSec = anSec('Resplandor', anCheck('Brillo / resplandor alrededor', g.on, (v) => setG(v ? 'Activar resplandor' : 'Quitar resplandor', (o) => { o.on = v; })));
    if (g.on) {
      gSec.append(anField('Color', anColorInput(g.color, (v) => setG('Color del resplandor', (o) => { o.color = v; }))),
        anField('Tamaño', ...anNumInput(g.size, { min: 1, max: 400, unit: 'px' }, (v) => setG('Tamaño del resplandor', (o) => { o.size = v; }))),
        anField('Intensidad', ...anNumInput(g.strength * 100, { min: 0, max: 400, unit: '%' }, (v) => setG('Intensidad del resplandor', (o) => { o.strength = v / 100; }))),
        anField('Emite luz', ...anNumInput(g.emit * 100, { min: 0, max: 400, unit: '%' }, (v) => setG('Emisión de luz', (o) => { o.emit = v / 100; }))));
      if (g.emit > 0) gSec.append(anField('Alcance', ...anNumInput(g.emitRadius, { min: 10, max: 10000, unit: 'px' }, (v) => setG('Alcance de la emisión', (o) => { o.emitRadius = v; }))));
      gSec.append(el('div', { class: 'v-info' }, '«Emite luz» hace que el objeto ilumine lo que tiene cerca (por ejemplo una lámpara, fuego o neón) cuando la escena tiene capa de luces.'));
    }
    secs.push(gSec);
    return secs;
  },
});
