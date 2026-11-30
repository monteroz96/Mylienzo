'use strict';
// Animador: ejemplo «Luces, sombras, partículas y física» (menú Archivo › Ejemplos).
// Escena nocturna: farola y fogata que iluminan, nieve, héroe con capa y coleta caminando con brisa (física),
// sombra según las luces, gorro relacionado con la cabeza, bandera de tela y ventana con máscara.

function anBuildFxDemo() {
  const P = anP();
  const W = P.width, H = P.height, N = 6 * P.fps;
  P.bg = '#0d1424';
  const scene = P.scenes[0];
  scene.name = 'Luces y física';
  const tl = scene.timeline;
  const floorY = Math.round(H * 0.8);
  const asset = (w, h, name, draw) => { const c = createCanvas(w, h); const x = c.getContext('2d'); x.lineCap = 'round'; x.lineJoin = 'round'; draw(x, w, h); return anAddCanvasAsset(c, name, { ox: -w / 2, oy: -h / 2 }).id; };
  const layer = (name, type = 'normal') => { const L = anNewLayer(name, type, N); L.keys[0].elements = []; tl.layers.unshift(L); return L; };
  // Fondo: cielo con estrellas y luna, muro de ladrillo, suelo empedrado
  const bg = tl.layers[0];
  bg.name = 'Fondo'; bg.end = N; bg.locked = true;
  bg.keys[0].elements = [anNewElement('image', asset(W, H, 'Calle de noche', (x) => {
    const sky = x.createLinearGradient(0, 0, 0, H * 0.45); sky.addColorStop(0, '#0b1330'); sky.addColorStop(1, '#2a3b6b');
    x.fillStyle = sky; x.fillRect(0, 0, W, H * 0.45);
    const r = anRng(5); x.fillStyle = '#fff';
    for (let i = 0; i < 160; i++) { x.globalAlpha = 0.3 + r() * 0.7; x.fillRect(r() * W, r() * H * 0.4, 1.5 + r() * 1.5, 1.5 + r() * 1.5); }
    x.globalAlpha = 1;
    x.fillStyle = '#f5f0d6'; x.beginPath(); x.arc(W * 0.82, H * 0.13, 46, 0, 7); x.fill();
    x.fillStyle = '#2a3b6b'; x.beginPath(); x.arc(W * 0.82 + 18, H * 0.13 - 10, 40, 0, 7); x.fill();
    // muro
    const wallTop = H * 0.32;
    x.fillStyle = '#8a7f8e'; x.fillRect(0, wallTop, W, floorY - wallTop);
    x.strokeStyle = 'rgba(0,0,0,.22)'; x.lineWidth = 2;
    for (let y = wallTop; y < floorY; y += 46) for (let i = -1; i < W / 92 + 1; i++) x.strokeRect(i * 92 + (((y - wallTop) / 46) % 2) * 46, y, 92, 46);
    x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, wallTop, W, 14);
    // suelo
    const fl = x.createLinearGradient(0, floorY, 0, H); fl.addColorStop(0, '#6b5a4a'); fl.addColorStop(1, '#3d3229');
    x.fillStyle = fl; x.fillRect(0, floorY, W, H - floorY);
    x.strokeStyle = 'rgba(0,0,0,.25)';
    for (let y = floorY + 20; y < H; y += 34) { x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); }
    // farola y asta
    x.fillStyle = '#23262e'; x.fillRect(W * 0.18 - 7, H * 0.22, 14, floorY - H * 0.22); x.fillRect(W * 0.18 - 40, H * 0.21, 80, 14);
    x.fillRect(W * 0.52 - 5, H * 0.18, 10, floorY - H * 0.18);
    // marco de la ventana redonda
    x.fillStyle = '#4a3b35'; x.beginPath(); x.arc(W * 0.36, H * 0.48, 92, 0, 7); x.fill();
  }), { x: W / 2, y: H / 2 })];
  // Ventana con máscara: cortinas cálidas que se balancean
  const Lw = layer('Interior de la ventana');
  const curtain = asset(420, 260, 'Interior', (x) => { const g = x.createLinearGradient(0, 0, 0, 260); g.addColorStop(0, '#ffcf7a'); g.addColorStop(1, '#ff8f4a'); x.fillStyle = g; x.fillRect(0, 0, 420, 260); x.fillStyle = 'rgba(150,40,40,.75)'; for (let i = 0; i < 9; i++) x.fillRect(i * 48, 0, 22, 260); });
  const cw = anNewElement('image', curtain, { x: W * 0.36, y: H * 0.48 });
  Lw.keys[0].elements = [cw]; Lw.keys[0].tween = true; Lw.keys[0].ease = 'inout';
  const kw = anNewKey(N - 1); kw.elements = [{ ...anDeep(cw), x: W * 0.36 + 60 }]; Lw.keys.push(kw);
  Lw.fx = { unlit: true, glow: { ...AN_GLOW_DEF, on: false } };
  const Lm = anNewLayer('Máscara: ventana', 'mask', N);
  Lm.keys[0].elements = [anNewElement('drawing', asset(160, 160, 'Círculo', (x) => { x.fillStyle = '#000'; x.beginPath(); x.arc(80, 80, 78, 0, 7); x.fill(); }), { x: W * 0.36, y: H * 0.48 })];
  Lm.maskFeather = 3;
  tl.layers.splice(tl.layers.indexOf(Lw), 0, Lm); Lw.mask = Lm.id;
  // Bandera de tela
  const Lf = layer('Bandera');
  const flag = anNewElement('image', asset(300, 180, 'Bandera', (x) => { x.fillStyle = '#3d8bfd'; x.fillRect(0, 0, 300, 180); x.fillStyle = '#ffd166'; x.beginPath(); x.arc(100, 90, 40, 0, 7); x.fill(); x.fillStyle = '#ffffff'; x.fillRect(0, 150, 300, 30); }), { x: W * 0.52 + 155, y: H * 0.18 + 92 });
  flag.cloth = { ...AN_CLOTH_DEF, on: true, pin: 'left', wind: 1100, gust: 0.8 };
  Lf.keys[0].elements = [flag];
  // Bombilla de la farola (emite luz)
  const Lb = layer('Bombilla');
  Lb.keys[0].elements = [anNewElement('image', asset(56, 56, 'Bombilla', (x) => { x.fillStyle = '#fff1c4'; x.beginPath(); x.arc(28, 28, 24, 0, 7); x.fill(); }), { x: W * 0.18, y: H * 0.21 + 34 })];
  Lb.fx = { unlit: true, glow: { ...AN_GLOW_DEF, on: true, color: '#ffd27a', size: 36, strength: 1.3, emit: 0, emitRadius: 600 } };
  // Héroe con capa y coleta: corre de izquierda a derecha con su sombra
  const Lh = layer('Héroe');
  const rig = anAddCapeAndHair(anMakeProfileRig('Héroe con capa'), -1);
  const s = (H * 0.42) / 460;
  // brisa: la capa y la coleta ondean aunque camine despacio
  for (const b of rig.bones) if (b.dyn?.on) b.dyn = { ...b.dyn, wind: /capa/.test(b.name) ? -900 : -500 };
  const e = anNewElement('rig', rig.id, { x: W * 0.08, y: floorY - s * 184, sx: s, sy: s, pose: {} });
  Lh.keys[0].elements = [e];
  Anim.layerId = Lh.id;
  const run = AN_BUILTIN_ACTIONS.find((a) => a.id === 'walk-side');
  anApplyAction(run, e.id, 0, run.len, Math.ceil(N / run.len), true);
  Lh.keys = Lh.keys.filter((k) => k.f < N); Lh.end = N;
  Lh.fx = { shadow: { ...AN_SHADOW_DEF, on: true, mode: 'ground', blur: 10, opacity: 0.65 } };
  // Gorro relacionado con el hueso de la cabeza
  const Lg = layer('Gorro (sigue a la cabeza)');
  const head = rig.bones.find((b) => b.name === 'cabeza');
  const hw = anParentWorld(tl, Lh, { el: e.id, bone: head.id }, 0, 0), hp = AM.apply(hw, 122, 0);
  Lg.keys[0].elements = [anNewElement('image', asset(120, 70, 'Gorro', (x) => { x.fillStyle = '#e63946'; x.beginPath(); x.moveTo(10, 60); x.quadraticCurveTo(60, -30, 110, 60); x.fill(); x.fillStyle = '#fff'; x.fillRect(4, 52, 112, 14); x.beginPath(); x.arc(64, 8, 10, 0, 7); x.fill(); }), { x: hp.x, y: hp.y - 8, sx: s * 1.2, sy: s * 1.2 })];
  anLinkLayer(tl, Lg, { layer: Lh.id, el: e.id, bone: head.id }, 0);
  Lg.fx = { shadow: { ...AN_SHADOW_DEF, on: true, mode: 'ground', blur: 10, opacity: 0.5 } };
  // Fogata: humo, fuego (emite luz) y chispas
  for (const [key, dy, name] of [['humo', -60, 'Humo'], ['fuego', 0, 'Fuego'], ['chispas', -20, 'Chispas']]) {
    const L = layer(name, 'particles');
    L.ps = { ...AN_PS_DEF, ...AN_PARTICLE_PRESETS[key].ps, seed: 11 + dy };
    if (key === 'chispas') Object.assign(L.ps, { rate: 12, speed: 260, gravity: 300 });
    L.keys[0].elements = [anNewElement('emitter', null, { x: W * 0.8, y: floorY - 18 + dy, area: { w: 120, h: 20 } })];
    L.fx = { unlit: true };
    if (key === 'fuego') L.fx.glow = { ...AN_GLOW_DEF, on: true, color: '#ff9a3c', size: 34, strength: 0.9, emit: 1.5, emitRadius: 800 };
  }
  // Nieve por delante de todo
  const Ls = layer('Nieve', 'particles');
  Ls.ps = { ...AN_PS_DEF, ...AN_PARTICLE_PRESETS.nieve.ps, seed: 7, rate: 60 };
  Ls.keys[0].elements = [anNewElement('emitter', null, { x: W / 2, y: -40, area: { w: W * 1.3, h: 10 } })];
  Ls.fx = { unlit: true, opacity: 0.85 };
  // Luces: ambiental fría, luna (direccional) y farola (puntual, con un leve parpadeo)
  const LL = anNewLayer('Luces', 'light', N);
  const amb = anNewLight('ambient', 120, 120); amb.li = { ...amb.li, intensity: 0.32, color: '#8ea3d6' };
  const moon = anNewLight('directional', W * 0.82, H * 0.13); moon.li = { ...moon.li, intensity: 0.22, color: '#aebcff', angle: 115 };
  const lamp = anNewLight('point', W * 0.18, H * 0.21 + 34); lamp.li = { ...lamp.li, intensity: 1.35, radius: 820, color: '#ffd59a' };
  LL.keys[0].elements = [amb, moon, lamp];
  for (const [f, k] of [[40, 1.15], [46, 1.4], [120, 1.3], [126, 1.05], [132, 1.35]]) {
    const key = anInsertKey(LL, f, false, tl);
    const l = key.elements.find((x) => x.id === lamp.id);
    if (l) l.li = { ...l.li, intensity: k };
  }
  LL.keys.forEach((k) => { k.tween = true; k.ease = 'inout'; });
  tl.layers.unshift(LL);
  Anim.layerId = Lh.id;
  Anim.sel = [];
}
