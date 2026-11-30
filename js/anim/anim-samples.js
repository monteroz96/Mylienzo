'use strict';
// Animador: personaje de ejemplo (dibujado por código), boca para la sincronía labial y acciones incluidas.

// Acciones incluidas. Ángulos en grados por nombre de hueso; len en fotogramas a 30 fps.
const AN_BUILTIN_ACTIONS = [
  {
    id: 'walk', name: 'Caminar', builtin: true, len: 30, loop: true, cycleDx: 150,
    keys: [
      { f: 0, dx: 0, dy: 0, pose: { pierna_sup_izq: 22, pierna_inf_izq: -4, pierna_sup_der: -22, pierna_inf_der: -28, brazo_sup_izq: -22, brazo_inf_izq: -12, brazo_sup_der: 22, brazo_inf_der: -12, torso: 2 } },
      { f: 8, dx: 38, dy: -9, pose: { pierna_sup_izq: 0, pierna_inf_izq: -4, pierna_sup_der: 0, pierna_inf_der: -38, brazo_sup_izq: 0, brazo_inf_izq: -8, brazo_sup_der: 0, brazo_inf_der: -8, torso: 0 } },
      { f: 15, dx: 75, dy: 0, pose: { pierna_sup_izq: -22, pierna_inf_izq: -28, pierna_sup_der: 22, pierna_inf_der: -4, brazo_sup_izq: 22, brazo_inf_izq: -12, brazo_sup_der: -22, brazo_inf_der: -12, torso: -2 } },
      { f: 23, dx: 113, dy: -9, pose: { pierna_sup_izq: 0, pierna_inf_izq: -38, pierna_sup_der: 0, pierna_inf_der: -4, brazo_sup_izq: 0, brazo_inf_izq: -8, brazo_sup_der: 0, brazo_inf_der: -8, torso: 0 } },
      { f: 30, dx: 150, dy: 0, pose: { pierna_sup_izq: 22, pierna_inf_izq: -4, pierna_sup_der: -22, pierna_inf_der: -28, brazo_sup_izq: -22, brazo_inf_izq: -12, brazo_sup_der: 22, brazo_inf_der: -12, torso: 2 } },
    ],
  },
  {
    id: 'wave', name: 'Saludar', builtin: true, len: 40, loop: false,
    keys: [
      { f: 0, pose: {} },
      { f: 9, pose: { brazo_sup_der: -150, brazo_inf_der: -25, cabeza: -6 } },
      { f: 15, pose: { brazo_sup_der: -150, brazo_inf_der: 25, cabeza: -6 } },
      { f: 21, pose: { brazo_sup_der: -150, brazo_inf_der: -25, cabeza: -6 } },
      { f: 27, pose: { brazo_sup_der: -150, brazo_inf_der: 25, cabeza: -6 } },
      { f: 40, pose: {} },
    ],
  },
  {
    id: 'jump', name: 'Saltar', builtin: true, len: 34, loop: false,
    keys: [
      { f: 0, dy: 0, pose: {} },
      { f: 7, dy: 28, ease: 'out', pose: { pierna_sup_izq: 28, pierna_inf_izq: -55, pierna_sup_der: -28, pierna_inf_der: 55, brazo_sup_izq: -30, brazo_sup_der: 30, torso: 0 } },
      { f: 15, dy: -150, ease: 'out', pose: { pierna_sup_izq: -6, pierna_inf_izq: 4, pierna_sup_der: 6, pierna_inf_der: -4, brazo_sup_izq: 150, brazo_inf_izq: 10, brazo_sup_der: -150, brazo_inf_der: -10 } },
      { f: 24, dy: 22, ease: 'in', pose: { pierna_sup_izq: 24, pierna_inf_izq: -45, pierna_sup_der: -24, pierna_inf_der: 45, brazo_sup_izq: 40, brazo_sup_der: -40 } },
      { f: 34, dy: 0, pose: {} },
    ],
  },
  {
    id: 'idle', name: 'Respirar (en reposo)', builtin: true, len: 60, loop: true,
    keys: [
      { f: 0, dy: 0, pose: {} },
      { f: 30, dy: -3, pose: { brazo_sup_izq: 4, brazo_sup_der: -4, cabeza: 3, torso: -1 } },
      { f: 60, dy: 0, pose: {} },
    ],
  },
  {
    id: 'tilt', name: 'Inclinar la cabeza', builtin: true, len: 36, loop: false,
    keys: [
      { f: 0, pose: {} }, { f: 10, pose: { cabeza: 16, torso: 2 } }, { f: 24, pose: { cabeza: 16, torso: 2 } }, { f: 36, pose: {} },
    ],
  },
  {
    id: 'point', name: 'Señalar', builtin: true, len: 40, loop: false,
    keys: [
      { f: 0, pose: {} }, { f: 10, ease: 'out', pose: { brazo_sup_izq: 95, brazo_inf_izq: -5, cabeza: 8 } },
      { f: 30, pose: { brazo_sup_izq: 95, brazo_inf_izq: -5, cabeza: 8 } }, { f: 40, pose: {} },
    ],
  },
];

function anAllActions() { return [...AN_BUILTIN_ACTIONS, ...(anP().actions || [])]; }

// ---------- Boca ----------

function anDrawMouth(ctx, v) {
  const lip = '#8a2b2b', dark = '#3a0d12', tongue = '#d9606a', teeth = '#ffffff';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const open = (w, h, opts = {}) => {
    ctx.beginPath(); ctx.ellipse(0, 0, w, h, 0, 0, 7);
    ctx.fillStyle = dark; ctx.fill();
    if (opts.teeth) { ctx.save(); ctx.clip(); ctx.fillStyle = teeth; ctx.fillRect(-w, -h, w * 2, h * 0.55); ctx.restore(); }
    if (opts.tongue) { ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, w, h, 0, 0, 7); ctx.clip(); ctx.fillStyle = tongue; ctx.beginPath(); ctx.ellipse(0, h * 0.75, w * 0.6, h * 0.5, 0, 0, 7); ctx.fill(); ctx.restore(); }
    ctx.lineWidth = 3; ctx.strokeStyle = lip; ctx.beginPath(); ctx.ellipse(0, 0, w, h, 0, 0, 7); ctx.stroke();
  };
  switch (v) {
    case 'rest':
      ctx.lineWidth = 3.5; ctx.strokeStyle = lip; ctx.beginPath(); ctx.moveTo(-14, 0); ctx.quadraticCurveTo(0, 5, 14, 0); ctx.stroke(); break;
    case 'mbp':
      ctx.lineWidth = 5.5; ctx.strokeStyle = lip; ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(12, 0); ctx.stroke(); break;
    case 'a': open(15, 13, { tongue: true, teeth: true }); break;
    case 'e': open(17, 8, { teeth: true }); break;
    case 'i': open(18, 5, { teeth: true }); break;
    case 'o': open(10, 12, { tongue: true }); break;
    case 'u': open(6, 7); break;
    case 'fv':
      open(15, 6);
      ctx.fillStyle = teeth; ctx.fillRect(-9, -6, 18, 5);
      ctx.lineWidth = 4; ctx.strokeStyle = lip; ctx.beginPath(); ctx.moveTo(-13, 2); ctx.quadraticCurveTo(0, 6, 13, 2); ctx.stroke();
      break;
    default: open(12, 7, { teeth: true }); break;
  }
}

function anMakeMouthSymbol() {
  const sym = { id: anId('y'), name: 'Boca', timeline: { layers: [anNewLayer('Formas de la boca', 'normal', AN_VISEMES.length)] } };
  const L = sym.timeline.layers[0];
  L.keys = AN_VISEMES.map(([v, name], i) => {
    const c = createCanvas(48, 36);
    const x = c.getContext('2d');
    x.translate(24, 18);
    anDrawMouth(x, v);
    const a = anAddCanvasAsset(c, 'Boca ' + name, { ox: -24, oy: -18, internal: true });
    return anNewKey(i, { label: v, elements: [anNewElement('drawing', a.id)] });
  });
  anP().symbols.push(sym);
  return sym;
}

// ---------- Personaje de ejemplo ----------

function anMakeSampleRig(name = 'Personaje') {
  const skin = '#f2c59b', shirt = '#3d8bfd', pants = '#34495e', shoe = '#222831', hair = '#5a3825';
  const parts = [];
  const add = (pname, x1, y1, x2, y2, draw, bone) => {
    const pad = 4;
    const ox = Math.floor(x1 - pad), oy = Math.floor(y1 - pad);
    const c = createCanvas(Math.ceil(x2 - x1 + pad * 2), Math.ceil(y2 - y1 + pad * 2));
    const ctx = c.getContext('2d');
    ctx.translate(-ox, -oy);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    draw(ctx);
    const a = anAddCanvasAsset(c, pname, { internal: true });
    parts.push({ id: anId('p'), name: pname, asset: a.id, bone, m: AM.tr(ox, oy), mesh: null });
  };
  const limb = (ax, ay, bx, by, w, col, end) => (ctx) => {
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = w + 3; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    if (end) end(ctx);
  };
  const bones = [
    { name: 'cadera', parent: null, h: [0, 0], t: [0, -30] },
    { name: 'torso', parent: 'cadera', h: [0, -30], t: [0, -150] },
    { name: 'cabeza', parent: 'torso', h: [0, -150], t: [0, -270] },
    { name: 'brazo_sup_izq', parent: 'torso', h: [-58, -142], t: [-68, -72] },
    { name: 'brazo_inf_izq', parent: 'brazo_sup_izq', h: [-68, -72], t: [-72, -4] },
    { name: 'brazo_sup_der', parent: 'torso', h: [58, -142], t: [68, -72] },
    { name: 'brazo_inf_der', parent: 'brazo_sup_der', h: [68, -72], t: [72, -4] },
    { name: 'pierna_sup_izq', parent: 'cadera', h: [-17, 4], t: [-19, 94] },
    { name: 'pierna_inf_izq', parent: 'pierna_sup_izq', h: [-19, 94], t: [-20, 180] },
    { name: 'pierna_sup_der', parent: 'cadera', h: [17, 4], t: [19, 94] },
    { name: 'pierna_inf_der', parent: 'pierna_sup_der', h: [19, 94], t: [20, 180] },
  ];
  const ids = {};
  for (const b of bones) ids[b.name] = anId('b');
  const rigBones = bones.map((b) => ({
    id: ids[b.name], name: b.name, parent: b.parent ? ids[b.parent] : null,
    hx: b.h[0], hy: b.h[1], tx: b.t[0], ty: b.t[1],
    min: b.name === 'cabeza' ? -45 : b.name === 'torso' ? -60 : null,
    max: b.name === 'cabeza' ? 45 : b.name === 'torso' ? 60 : null, pin: false,
  }));
  // Piernas (detrás del torso)
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'izq' : 'der';
    add('Muslo ' + side, s * 17 - 22, -6, s * 19 + 22, 106, limb(s * 17, 4, s * 19, 94, 32, pants), ids['pierna_sup_' + side]);
    add('Pierna ' + side, s * 20 - 34, 80, s * 20 + 34, 205, limb(s * 19, 94, s * 20, 176, 28, pants, (ctx) => {
      ctx.fillStyle = shoe; ctx.beginPath(); ctx.ellipse(s * 20 + s * 8, 188, 25, 13, 0, 0, 7); ctx.fill();
    }), ids['pierna_inf_' + side]);
  }
  // Torso
  add('Torso', -62, -165, 62, 22, (ctx) => {
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.beginPath(); ctx.roundRect(-58, -160, 116, 176, 34); ctx.fill();
    ctx.fillStyle = shirt; ctx.beginPath(); ctx.roundRect(-56, -158, 112, 172, 32); ctx.fill();
    ctx.fillStyle = pants; ctx.beginPath(); ctx.roundRect(-56, -12, 112, 26, [0, 0, 18, 18]); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.roundRect(-40, -140, 22, 90, 11); ctx.fill();
  }, ids.torso);
  // Brazos
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'izq' : 'der';
    add('Brazo ' + side, s * 58 - 20, -158, s * 68 + 20, -58, limb(s * 58, -142, s * 68, -72, 26, shirt), ids['brazo_sup_' + side]);
    add('Antebrazo ' + side, s * 70 - 24, -86, s * 72 + 24, 18, limb(s * 68, -72, s * 72, -8, 22, skin, (ctx) => {
      ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(s * 72, -2, 14, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 2; ctx.stroke();
    }), ids['brazo_inf_' + side]);
  }
  // Cabeza
  add('Cabeza', -66, -290, 66, -146, (ctx) => {
    ctx.fillStyle = skin; ctx.beginPath(); ctx.roundRect(-14, -168, 28, 24, 6); ctx.fill();
    ctx.fillStyle = skin; ctx.beginPath(); ctx.ellipse(0, -215, 58, 62, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = hair; ctx.beginPath(); ctx.ellipse(0, -248, 60, 34, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-30, -246, 26, 18, -0.4, 0, 7); ctx.fill();
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(s * 22, -218, 11, 13, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#2b2b2b'; ctx.beginPath(); ctx.arc(s * 22 + 2, -216, 6, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(s * 22 + 4, -219, 2, 0, 7); ctx.fill();
      ctx.strokeStyle = hair; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(s * 32, -238); ctx.lineTo(s * 13, -236); ctx.stroke();
      ctx.fillStyle = 'rgba(255,120,120,.35)'; ctx.beginPath(); ctx.ellipse(s * 34, -196, 9, 6, 0, 0, 7); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(0,0,0,.3)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, -210); ctx.quadraticCurveTo(-5, -200, 2, -198); ctx.stroke();
  }, ids.cabeza);
  // Boca (símbolo con las formas de la boca)
  const mouth = anP().symbols.find((s) => s.name === 'Boca' && s.timeline.layers[0]?.keys.length >= AN_VISEMES.length) || anMakeMouthSymbol();
  parts.push({ id: anId('p'), name: 'Boca', sym: mouth.id, asset: null, bone: ids.cabeza, m: AM.tr(0, -180), mesh: null });
  const rig = { id: anId('r'), name, bones: rigBones, parts };
  anP().rigs.push(rig);
  return rig;
}

// ---------- Personaje de perfil: caminar y correr ----------

// Genera un ciclo de marcha (dos pasos) a partir de medio ciclo.
// half: [{f, F:[muslo, rodilla], B:[muslo, rodilla], aF:[brazo, codo], aB:[brazo, codo], stance, lift}]
// F = pierna adelantada al empezar (la cercana, «der»); B = la otra. Los ángulos crecen hacia atrás.
// El avance (dx) y la altura (dy) se calculan para que el pie de apoyo no resbale ni se hunda.
const AN_LEG = { thigh: 90, shin: 86, foot: 20, hip: 4 };
function anFootRel(T, K) {
  const a = T * AN_DEG, b = (T + K) * AN_DEG;
  return {
    x: -(AN_LEG.thigh * Math.sin(a) + AN_LEG.shin * Math.sin(b)),
    y: AN_LEG.hip + AN_LEG.thigh * Math.cos(a) + (AN_LEG.shin + AN_LEG.foot) * Math.cos(b),
  };
}
function anGaitAction(id, name, halfLen, half, torso, head) {
  const rest = AN_LEG.hip + AN_LEG.thigh + AN_LEG.shin + AN_LEG.foot;
  const plant = anFootRel(...half[0].F).x;
  const dxs = [];
  let lastF = 0, lastDx = 0, speed = 0;
  for (const k of half) {
    let dx;
    if (k.stance) {
      dx = plant - anFootRel(...k.F).x;
      if (k.f > 0) speed = (dx - lastDx) / (k.f - lastF);
    } else dx = lastDx + speed * (k.f - lastF);
    dxs.push(dx); lastF = k.f; lastDx = dx;
  }
  const stride = lastDx + speed * (halfLen - lastF);
  const keys = [];
  const pose = (k, near, far) => ({
    ['pierna_sup_' + near]: k.F[0], ['pierna_inf_' + near]: k.F[1],
    ['pierna_sup_' + far]: k.B[0], ['pierna_inf_' + far]: k.B[1],
    ['brazo_sup_' + near]: k.aF[0], ['brazo_inf_' + near]: k.aF[1],
    ['brazo_sup_' + far]: k.aB[0], ['brazo_inf_' + far]: k.aB[1],
    torso, cabeza: head,
  });
  for (let h = 0; h < 2; h++) {
    half.forEach((k, i) => {
      const low = Math.max(anFootRel(...k.F).y, anFootRel(...k.B).y);
      keys.push({
        f: h * halfLen + k.f, ease: 'linear',
        dx: Math.round((h * stride + dxs[i]) * 10) / 10,
        dy: Math.round((rest - low - (k.lift || 0)) * 10) / 10,
        pose: h ? pose(k, 'izq', 'der') : pose(k, 'der', 'izq'),
      });
    });
  }
  const end = { ...keys[0], f: halfLen * 2, dx: Math.round(stride * 20) / 10 };
  keys.push(end);
  return { id, name, builtin: true, len: halfLen * 2, loop: true, cycleDx: end.dx, profile: true, keys };
}

AN_BUILTIN_ACTIONS.push(
  anGaitAction('walk-side', 'Caminar de perfil', 16, [
    { f: 0, stance: true, F: [-25, 5], B: [20, 18], aF: [22, -10], aB: [-22, -25] },
    { f: 4, stance: true, F: [-16, 22], B: [28, 48], aF: [15, -10], aB: [-15, -20] },
    { f: 8, stance: true, F: [-2, 6], B: [-12, 72], aF: [0, -12], aB: [0, -12] },
    { f: 12, stance: true, F: [12, 2], B: [-30, 38], aF: [-15, -20], aB: [15, -10] },
  ], 3, -2),
  anGaitAction('run-side', 'Correr de perfil', 12, [
    { f: 0, stance: true, F: [-28, 18], B: [35, 60], aF: [50, -85], aB: [-55, -100] },
    { f: 3, stance: true, F: [-10, 45], B: [15, 110], aF: [30, -90], aB: [-35, -95] },
    { f: 6, stance: true, F: [28, 12], B: [-45, 100], aF: [-50, -100], aB: [45, -80] },
    { f: 9, stance: false, F: [38, 55], B: [-50, 70], aF: [-55, -95], aB: [50, -85], lift: 26 },
  ], 14, -9),
);

// Personaje visto de lado, mirando a la derecha. Usa los mismos nombres de huesos que el de frente.
function anMakeProfileRig(name = 'Personaje de perfil') {
  const skin = '#f2c59b', skinFar = '#d9a87d', shirt = '#3d8bfd', shirtFar = '#2c6bd0';
  const pants = '#34495e', pantsFar = '#26364a', shoe = '#222831', hair = '#5a3825';
  const parts = [];
  const add = (pname, x1, y1, x2, y2, draw, bone) => {
    const pad = 4;
    const ox = Math.floor(x1 - pad), oy = Math.floor(y1 - pad);
    const c = createCanvas(Math.ceil(x2 - x1 + pad * 2), Math.ceil(y2 - y1 + pad * 2));
    const ctx = c.getContext('2d');
    ctx.translate(-ox, -oy);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    draw(ctx);
    const a = anAddCanvasAsset(c, pname, { internal: true });
    parts.push({ id: anId('p'), name: pname, asset: a.id, bone, m: AM.tr(ox, oy), mesh: null });
  };
  const limb = (ay, by, w, col, end) => (ctx) => {
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = w + 3; ctx.beginPath(); ctx.moveTo(0, ay); ctx.lineTo(0, by); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(0, ay); ctx.lineTo(0, by); ctx.stroke();
    if (end) end(ctx);
  };
  const shoeDraw = (ctx) => {
    ctx.fillStyle = shoe; ctx.beginPath(); ctx.ellipse(12, 186, 28, 13, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(-12, 194, 50, 4);
  };
  const hand = (col) => (ctx) => {
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(2, -2, 13, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 2; ctx.stroke();
  };
  const bones = [
    { name: 'cadera', parent: null, h: [0, 0], t: [0, -30] },
    { name: 'torso', parent: 'cadera', h: [0, -30], t: [0, -150] },
    { name: 'cabeza', parent: 'torso', h: [0, -150], t: [0, -270] },
    { name: 'brazo_sup_izq', parent: 'torso', h: [0, -140], t: [0, -72] },
    { name: 'brazo_inf_izq', parent: 'brazo_sup_izq', h: [0, -72], t: [0, -6] },
    { name: 'brazo_sup_der', parent: 'torso', h: [0, -140], t: [0, -72] },
    { name: 'brazo_inf_der', parent: 'brazo_sup_der', h: [0, -72], t: [0, -6] },
    { name: 'pierna_sup_izq', parent: 'cadera', h: [0, 4], t: [0, 94] },
    { name: 'pierna_inf_izq', parent: 'pierna_sup_izq', h: [0, 94], t: [0, 180] },
    { name: 'pierna_sup_der', parent: 'cadera', h: [0, 4], t: [0, 94] },
    { name: 'pierna_inf_der', parent: 'pierna_sup_der', h: [0, 94], t: [0, 180] },
  ];
  const lim = { cabeza: [-40, 40], torso: [-45, 45], pierna_inf_izq: [-5, 150], pierna_inf_der: [-5, 150], brazo_inf_izq: [-150, 5], brazo_inf_der: [-150, 5] };
  const ids = {};
  for (const b of bones) ids[b.name] = anId('b');
  const rigBones = bones.map((b) => ({
    id: ids[b.name], name: b.name, parent: b.parent ? ids[b.parent] : null,
    hx: b.h[0], hy: b.h[1], tx: b.t[0], ty: b.t[1],
    min: lim[b.name] ? lim[b.name][0] : null, max: lim[b.name] ? lim[b.name][1] : null, pin: false,
  }));
  // Brazo y pierna del fondo (más oscuros)
  add('Brazo izq', -18, -158, 18, -58, limb(-140, -72, 24, shirtFar), ids.brazo_sup_izq);
  add('Antebrazo izq', -20, -86, 20, 16, limb(-72, -10, 20, skinFar, hand(skinFar)), ids.brazo_inf_izq);
  add('Muslo izq', -22, -8, 22, 106, limb(4, 94, 32, pantsFar), ids.pierna_sup_izq);
  add('Pierna izq', -20, 80, 44, 204, limb(94, 176, 28, pantsFar, shoeDraw), ids.pierna_inf_izq);
  // Torso
  add('Torso', -46, -166, 46, 20, (ctx) => {
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.roundRect(-42, -160, 84, 176, 30); ctx.fill();
    ctx.fillStyle = shirt; ctx.beginPath(); ctx.roundRect(-40, -158, 80, 172, 28); ctx.fill();
    ctx.fillStyle = pants; ctx.beginPath(); ctx.roundRect(-40, -12, 80, 26, [0, 0, 16, 16]); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.roundRect(14, -140, 14, 86, 7); ctx.fill();
  }, ids.torso);
  // Cabeza de perfil (mira a la derecha)
  add('Cabeza', -62, -292, 72, -146, (ctx) => {
    ctx.fillStyle = skin; ctx.beginPath(); ctx.roundRect(-10, -170, 24, 26, 6); ctx.fill();
    ctx.beginPath(); ctx.ellipse(4, -215, 54, 60, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(56, -208, 12, 10, 0.3, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(4, -215, 54, 60, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = hair;
    ctx.beginPath(); ctx.ellipse(-2, -246, 58, 34, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-30, -222, 28, 38, 0.2, 0, 7); ctx.fill();
    ctx.fillStyle = skin; ctx.beginPath(); ctx.ellipse(-12, -212, 9, 13, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(30, -220, 9, 12, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#2b2b2b'; ctx.beginPath(); ctx.arc(34, -218, 5.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(35.5, -221, 1.8, 0, 7); ctx.fill();
    ctx.strokeStyle = hair; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(20, -238); ctx.lineTo(42, -236); ctx.stroke();
    ctx.fillStyle = 'rgba(255,120,120,.35)'; ctx.beginPath(); ctx.ellipse(22, -194, 9, 6, 0, 0, 7); ctx.fill();
  }, ids.cabeza);
  // Boca (la misma de la sincronía labial, más pequeña y de lado)
  const mouth = anP().symbols.find((s) => s.name === 'Boca' && s.timeline.layers[0] && s.timeline.layers[0].keys.length >= AN_VISEMES.length) || anMakeMouthSymbol();
  parts.push({ id: anId('p'), name: 'Boca', sym: mouth.id, asset: null, bone: ids.cabeza, m: AM.mul(AM.tr(42, -184), AM.sc(0.6, 0.8)), mesh: null });
  // Pierna y brazo cercanos (delante del cuerpo)
  add('Muslo der', -22, -8, 22, 106, limb(4, 94, 32, pants), ids.pierna_sup_der);
  add('Pierna der', -20, 80, 44, 204, limb(94, 176, 28, pants, shoeDraw), ids.pierna_inf_der);
  add('Brazo der', -18, -158, 18, -58, limb(-140, -72, 24, shirt), ids.brazo_sup_der);
  add('Antebrazo der', -20, -86, 20, 16, limb(-72, -10, 20, skin, hand(skin)), ids.brazo_inf_der);
  const rig = { id: anId('r'), name, bones: rigBones, parts };
  anP().rigs.push(rig);
  return rig;
}

// Fondo de paisaje que se repite sin cortes cada `w` píxeles.
function anMakeLandscapeTile(w, h, groundY) {
  const c = createCanvas(w, h);
  const x = c.getContext('2d');
  const sky = x.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, '#6db8f2'); sky.addColorStop(1, '#cfeaff');
  x.fillStyle = sky; x.fillRect(0, 0, w, groundY + 2);
  const wave = (base, amp, n, col) => {
    x.fillStyle = col; x.beginPath(); x.moveTo(0, groundY + 2);
    for (let i = 0; i <= w; i += 8) x.lineTo(i, base - amp * (0.5 + 0.5 * Math.sin((i / w) * Math.PI * 2 * n) * Math.cos((i / w) * Math.PI * 2 * (n + 1))));
    x.lineTo(w, groundY + 2); x.closePath(); x.fill();
  };
  wave(groundY - 150, 170, 2, '#a9cbb8');
  wave(groundY - 40, 120, 3, '#7fb77e');
  x.fillStyle = 'rgba(255,255,255,.9)';
  for (const [cx, cy, s] of [[220, 150, 1], [780, 90, 0.8], [1300, 190, 1.2], [1700, 110, 0.7]]) {
    for (const [dx, dy, r] of [[0, 0, 40], [38, -14, 46], [80, 0, 38], [40, 12, 36]]) { x.beginPath(); x.arc(cx + dx * s, cy + dy * s, r * s, 0, 7); x.fill(); }
  }
  for (const tx of [160, 610, 1010, 1480, 1780]) {
    x.fillStyle = '#7a5230'; x.fillRect(tx - 10, groundY - 120, 20, 122);
    x.fillStyle = '#3f8f4a'; x.beginPath(); x.arc(tx, groundY - 170, 70, 0, 7); x.fill();
    x.fillStyle = '#4fa65a'; x.beginPath(); x.arc(tx - 28, groundY - 190, 42, 0, 7); x.fill();
  }
  x.fillStyle = '#5aa04a'; x.fillRect(0, groundY, w, h - groundY);
  x.fillStyle = '#c9a874'; x.fillRect(0, groundY + 18, w, 70);
  x.fillStyle = '#b39060';
  for (let i = 0; i < w; i += 120) x.fillRect(i + 20, groundY + 48, 46, 6);
  x.fillStyle = '#e8e2d0';
  for (let i = 0; i < w; i += 160) x.fillRect(i + 70, groundY - 70, 12, 82);
  x.fillRect(0, groundY - 58, w, 8); x.fillRect(0, groundY - 30, w, 8);
  return c;
}

function anLayerKey(L, f) { return L.keys.find((k) => k.f === f); }

// Escena de ejemplo completa: el personaje camina, echa a correr, frena y saluda; la cámara lo sigue.
function anBuildGaitDemo() {
  const P = anP();
  P.bg = '#cfeaff';
  const scene = P.scenes[0];
  scene.name = 'Caminar y correr';
  const tl = scene.timeline;
  const groundY = Math.round(P.height * 0.83), W = P.width;
  // Fondo (cinco tramos de paisaje seguidos)
  const bgL = tl.layers[0];
  bgL.name = 'Fondo';
  const tile = anAddCanvasAsset(anMakeLandscapeTile(W, P.height, groundY), 'Paisaje');
  bgL.keys[0].elements = [-1, 0, 1, 2, 3, 4].map((i) => anNewElement('drawing', tile.id, { x: i * W }));
  bgL.locked = true;
  // Personaje
  const charL = anNewLayer('Personaje', 'normal', 1);
  tl.layers.unshift(charL);
  const rig = anMakeProfileRig('Personaje de perfil');
  const s = (P.height / 1080) * 1.05;
  const e = anNewElement('rig', rig.id, { x: W * 0.19, y: groundY - 200 * s, sx: s, sy: s, pose: {} });
  charL.keys[0].elements = [e];
  Anim.sceneId = scene.id;
  Anim.ctx = [];
  let f = 0;
  const marks = [];
  const step = (id, reps, label) => {
    const a = AN_BUILTIN_ACTIONS.find((x) => x.id === id);
    anApplyAction(a, e.id, f, a.len, reps, true);
    const k = anLayerKey(charL, f);
    if (k) k.label = label;
    marks.push(f);
    f += a.len * reps;
  };
  step('walk-side', 2, 'caminar');
  step('run-side', 5, 'correr');
  step('walk-side', 1, 'frenar');
  step('wave', 1, 'saludar');
  const total = f + 15;
  charL.end = total;
  bgL.end = total;
  const xAt = (fr) => anFindSelected(e.id, tl, fr).el.x;
  // Cámara que sigue al personaje y se acerca al final
  const camL = anNewLayer('Cámara', 'camera', total);
  camL.color = '#ff9f1a';
  const cy = P.height / 2, lead = W * 0.14;
  const camKey = (fr, x, y, zoom, ease = 'linear') => anNewKey(fr, { cam: { x, y, zoom, rot: 0 }, tween: true, ease });
  const close = { x: xAt(marks[3]), y: groundY - 300 * s };
  camL.keys = [
    camKey(0, xAt(0) + lead + W * 0.06, cy, 1),
    camKey(marks[1], xAt(marks[1]) + lead, cy, 1),
    camKey(marks[2], xAt(marks[2]) + lead + W * 0.04, cy, 1, 'out'),
    camKey(marks[3], close.x, close.y, 1.35, 'inout'),
    { ...camKey(marks[3] + 20, close.x, close.y, 1.35), tween: false },
  ];
  tl.layers.unshift(camL);
  Anim.layerId = charL.id;
  Anim.frame = 0;
  Anim.sel = [];
  return { rig, el: e, total };
}

// ---------- Más acciones para el personaje de frente ----------

// Calcula la altura (dy) de cada clave para que el pie más bajo toque el suelo. lift > 0 lo eleva.
function anGrounded(action) {
  const rest = AN_LEG.hip + AN_LEG.thigh + AN_LEG.shin + AN_LEG.foot;
  for (const k of action.keys) {
    if (k.dy != null && k.lift == null) continue;
    const p = k.pose || {};
    const low = Math.max(
      anFootRel(p.pierna_sup_izq || 0, p.pierna_inf_izq || 0).y,
      anFootRel(p.pierna_sup_der || 0, p.pierna_inf_der || 0).y);
    k.dy = Math.round((rest - low - (k.lift || 0)) * 10) / 10;
    delete k.lift;
  }
  return action;
}

// Correr de frente (en tres cuartos, avanzando hacia la derecha).
const anRunFront = anGaitAction('run-front', 'Correr de frente', 10, [
  { f: 0, stance: true, F: [-26, 20], B: [28, 55], aF: [34, -80], aB: [-34, -85] },
  { f: 3, stance: true, F: [-8, 38], B: [12, 95], aF: [18, -85], aB: [-20, -85] },
  { f: 5, stance: true, F: [22, 12], B: [-34, 85], aF: [-30, -85], aB: [30, -80] },
  { f: 7, stance: false, F: [30, 45], B: [-38, 60], aF: [-36, -85], aB: [34, -80], lift: 18 },
], 7, -4);
anRunFront.profile = false;

// Brazos para aplaudir: manos separadas / juntas delante del pecho.
const AN_CLAP_OPEN = { brazo_sup_izq: 40, brazo_inf_izq: -162, brazo_sup_der: -40, brazo_inf_der: 162 };
const AN_CLAP_SHUT = { brazo_sup_izq: -15, brazo_inf_izq: -135, brazo_sup_der: 15, brazo_inf_der: 135 };
const anClapPose = (shut, extra = {}) => ({ ...(shut ? AN_CLAP_SHUT : AN_CLAP_OPEN), ...extra });

AN_BUILTIN_ACTIONS.push(
  anRunFront,
  anGrounded({
    id: 'sit', name: 'Sentarse', builtin: true, len: 30, loop: false,
    keys: [
      { f: 0, pose: {} },
      { f: 8, ease: 'inout', pose: { pierna_sup_izq: 22, pierna_inf_izq: -22, pierna_sup_der: -22, pierna_inf_der: 22, torso: 0, cabeza: 0, brazo_sup_izq: 12, brazo_sup_der: -12 } },
      { f: 20, ease: 'out', pose: { pierna_sup_izq: 72, pierna_inf_izq: -72, pierna_sup_der: -72, pierna_inf_der: 72, brazo_sup_izq: 34, brazo_inf_izq: -40, brazo_sup_der: -34, brazo_inf_der: 40, cabeza: 4 } },
      { f: 24, ease: 'inout', lift: -3, pose: { pierna_sup_izq: 74, pierna_inf_izq: -74, pierna_sup_der: -74, pierna_inf_der: 74, brazo_sup_izq: 34, brazo_inf_izq: -42, brazo_sup_der: -34, brazo_inf_der: 42, cabeza: 2 } },
      { f: 30, pose: { pierna_sup_izq: 72, pierna_inf_izq: -72, pierna_sup_der: -72, pierna_inf_der: 72, brazo_sup_izq: 34, brazo_inf_izq: -40, brazo_sup_der: -34, brazo_inf_der: 40, cabeza: 0 } },
    ],
  }),
  anGrounded({
    id: 'stand', name: 'Levantarse', builtin: true, len: 24, loop: false,
    keys: [
      { f: 0, pose: { pierna_sup_izq: 72, pierna_inf_izq: -72, pierna_sup_der: -72, pierna_inf_der: 72, brazo_sup_izq: 34, brazo_inf_izq: -40, brazo_sup_der: -34, brazo_inf_der: 40 } },
      { f: 10, ease: 'inout', pose: { pierna_sup_izq: 40, pierna_inf_izq: -40, pierna_sup_der: -40, pierna_inf_der: 40, brazo_sup_izq: 20, brazo_inf_izq: -20, brazo_sup_der: -20, brazo_inf_der: 20, cabeza: -4 } },
      { f: 24, pose: {} },
    ],
  }),
  anGrounded({
    id: 'dance', name: 'Bailar', builtin: true, len: 32, loop: true,
    keys: [
      { f: 0, ease: 'inout', dx: -14, pose: { torso: 9, cabeza: -12, brazo_sup_izq: 140, brazo_inf_izq: 25, brazo_sup_der: -45, brazo_inf_der: 70, pierna_sup_izq: 16, pierna_inf_izq: -32, pierna_sup_der: -16, pierna_inf_der: 32 } },
      { f: 8, ease: 'inout', dx: 0, lift: 10, pose: { torso: 0, cabeza: 0, brazo_sup_izq: 80, brazo_inf_izq: 30, brazo_sup_der: -80, brazo_inf_der: -30, pierna_sup_izq: 4, pierna_sup_der: -4 } },
      { f: 16, ease: 'inout', dx: 14, pose: { torso: -9, cabeza: 12, brazo_sup_der: -140, brazo_inf_der: -25, brazo_sup_izq: 45, brazo_inf_izq: -70, pierna_sup_izq: 16, pierna_inf_izq: -32, pierna_sup_der: -16, pierna_inf_der: 32 } },
      { f: 24, ease: 'inout', dx: 0, lift: 10, pose: { torso: 0, cabeza: 0, brazo_sup_izq: 80, brazo_inf_izq: 30, brazo_sup_der: -80, brazo_inf_der: -30, pierna_sup_izq: 4, pierna_sup_der: -4 } },
      { f: 32, ease: 'inout', dx: -14, pose: { torso: 9, cabeza: -12, brazo_sup_izq: 140, brazo_inf_izq: 25, brazo_sup_der: -45, brazo_inf_der: 70, pierna_sup_izq: 16, pierna_inf_izq: -32, pierna_sup_der: -16, pierna_inf_der: 32 } },
    ],
  }),
  anGrounded({
    id: 'clap', name: 'Aplaudir', builtin: true, len: 44, loop: false,
    keys: [
      { f: 0, pose: {} },
      { f: 8, ease: 'out', pose: anClapPose(false, { cabeza: -4 }) },
      { f: 12, ease: 'in', pose: anClapPose(true, { cabeza: 3 }) },
      { f: 17, ease: 'out', pose: anClapPose(false, { cabeza: -4 }) },
      { f: 21, ease: 'in', pose: anClapPose(true, { cabeza: 3 }) },
      { f: 26, ease: 'out', pose: anClapPose(false, { cabeza: -4 }) },
      { f: 30, ease: 'inout', pose: anClapPose(true, { cabeza: 3 }) },
      { f: 44, pose: {} },
    ],
  }),
);

// ---------- Ejemplo: subir y bajar una montaña ----------

// Camino del suelo (en píxeles de la imagen de la montaña, 4800 × 2700).
const AN_MOUNTAIN_PATH = [
  [0, 2330], [500, 2320], [900, 2250], [1300, 2020], [1700, 1700], [2050, 1420], [2300, 1240], [2450, 1190],
  [2600, 1200], [2800, 1330], [3150, 1640], [3500, 1940], [3850, 2180], [4200, 2300], [4800, 2320],
];

function anMakeMountainImage(w, h, path) {
  const c = createCanvas(w, h);
  const x = c.getContext('2d');
  const S = anPathSampler(path);
  const sky = x.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#3f8fdc'); sky.addColorStop(0.55, '#a9d6ff'); sky.addColorStop(1, '#e6f4ff');
  x.fillStyle = sky; x.fillRect(0, 0, w, h);
  // Sol y nubes
  x.fillStyle = 'rgba(255,240,170,.35)'; x.beginPath(); x.arc(3900, 420, 260, 0, 7); x.fill();
  x.fillStyle = '#fff3b0'; x.beginPath(); x.arc(3900, 420, 150, 0, 7); x.fill();
  x.fillStyle = 'rgba(255,255,255,.92)';
  for (const [cx, cy, s] of [[500, 380, 2], [1500, 220, 1.4], [2900, 520, 1.8], [4400, 900, 1.3], [1100, 900, 1.2], [3400, 160, 1.1]]) {
    for (const [dx, dy, r] of [[0, 0, 40], [38, -14, 46], [80, 0, 38], [40, 12, 36]]) { x.beginPath(); x.arc(cx + dx * s, cy + dy * s, r * s, 0, 7); x.fill(); }
  }
  // Cordilleras lejanas
  const ridge = (base, amp, seed, col) => {
    x.fillStyle = col; x.beginPath(); x.moveTo(0, h);
    for (let i = 0; i <= w; i += 20) {
      const t = i / w;
      x.lineTo(i, base - amp * (0.55 + 0.25 * Math.sin(t * 9 + seed) + 0.2 * Math.sin(t * 23 + seed * 2)));
    }
    x.lineTo(w, h); x.closePath(); x.fill();
  };
  ridge(1900, 900, 1, '#b9cde3');
  ridge(2150, 650, 4, '#9fbad3');
  // Montaña principal: todo lo que está por debajo del camino
  const ground = new Path2D();
  ground.moveTo(0, h);
  for (const p of S.dense) ground.lineTo(p[0], p[1]);
  ground.lineTo(w, S.dense[S.dense.length - 1][1]); ground.lineTo(w, h); ground.closePath();
  const g = x.createLinearGradient(0, 1150, 0, 2400);
  g.addColorStop(0, '#8d8f8a'); g.addColorStop(0.22, '#7a8a5e'); g.addColorStop(0.5, '#5f9a4a'); g.addColorStop(1, '#4f8f3e');
  x.fillStyle = g; x.fill(ground);
  // Nieve en la cumbre
  x.save(); x.clip(ground);
  x.fillStyle = '#f7fbff'; x.beginPath(); x.moveTo(1900, 1150);
  for (let i = 0; i <= 14; i++) { const xx = 1950 + i * 60; x.lineTo(xx, 1420 + (i % 2 ? 50 : 0) + Math.abs(xx - 2450) * 0.15); }
  x.lineTo(2900, 1150); x.closePath(); x.fill();
  // Rocas y matorrales
  for (let i = 0; i < 70; i++) {
    const p = S.at(((i * 37) % 70) / 70), dy = 60 + ((i * 53) % 400);
    x.fillStyle = i % 3 ? 'rgba(60,90,40,.45)' : 'rgba(110,110,105,.6)';
    x.beginPath(); x.ellipse(p.x + ((i * 71) % 120) - 60, p.y + dy, 26 + (i % 5) * 8, 14 + (i % 4) * 4, 0, 0, 7); x.fill();
  }
  x.restore();
  // Sendero (franja de tierra justo por debajo de la línea del suelo)
  x.lineCap = 'round'; x.lineJoin = 'round';
  x.strokeStyle = '#b8935f'; x.lineWidth = 34;
  x.beginPath(); S.dense.forEach((p, i) => (i ? x.lineTo(p[0], p[1] + 16) : x.moveTo(p[0], p[1] + 16))); x.stroke();
  x.strokeStyle = '#6c8f3f'; x.lineWidth = 6;
  x.beginPath(); S.dense.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.stroke();
  // Árboles detrás del sendero (no en la cumbre)
  const tree = (tx, ty, s) => {
    x.fillStyle = '#6d4a2b'; x.fillRect(tx - 9 * s, ty - 70 * s, 18 * s, 72 * s);
    x.fillStyle = '#2f7d3c';
    for (let j = 0; j < 3; j++) { x.beginPath(); x.moveTo(tx, ty - (210 - j * 45) * s); x.lineTo(tx - (70 - j * 5) * s, ty - (60 + j * 20) * s); x.lineTo(tx + (70 - j * 5) * s, ty - (60 + j * 20) * s); x.closePath(); x.fill(); }
  };
  for (const t of [0.03, 0.08, 0.15, 0.22, 0.29, 0.36, 0.62, 0.69, 0.76, 0.84, 0.9, 0.96]) {
    const p = S.at(t);
    tree(p.x, p.y - 4, 1.1);
  }
  // Casa al principio y bandera en la cumbre
  const v0 = S.at(0.01);
  x.fillStyle = '#e9d8b4'; x.fillRect(v0.x + 120, v0.y - 230, 260, 230);
  x.fillStyle = '#b5482f'; x.beginPath(); x.moveTo(v0.x + 100, v0.y - 230); x.lineTo(v0.x + 250, v0.y - 360); x.lineTo(v0.x + 400, v0.y - 230); x.closePath(); x.fill();
  x.fillStyle = '#6d4a2b'; x.fillRect(v0.x + 220, v0.y - 120, 60, 120);
  x.fillStyle = '#8fd0ff'; x.fillRect(v0.x + 150, v0.y - 190, 50, 50); x.fillRect(v0.x + 300, v0.y - 190, 50, 50);
  const top = { x: 2600, y: S.dense.reduce((m, p) => Math.min(m, p[1]), 1e9) };
  x.fillStyle = '#555'; x.fillRect(top.x - 4, top.y - 300, 8, 300);
  x.fillStyle = '#ff4d4d'; x.beginPath(); x.moveTo(top.x + 4, top.y - 300); x.lineTo(top.x + 150, top.y - 255); x.lineTo(top.x + 4, top.y - 210); x.closePath(); x.fill();
  // Cartel al final
  const v1 = S.at(0.97);
  x.fillStyle = '#7a5230'; x.fillRect(v1.x - 6, v1.y - 160, 12, 160);
  x.fillStyle = '#c99a5b'; x.fillRect(v1.x - 110, v1.y - 200, 220, 70);
  x.fillStyle = '#4a2f18'; x.font = 'bold 44px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('META', v1.x, v1.y - 165);
  return c;
}

// Escena: el personaje sale de casa, sube corriendo la montaña, saluda en la cumbre y baja.
// La cámara empieza enseñando toda la imagen, se acerca, lo sigue, se aleja en la cumbre y vuelve a acercarse.
function anBuildMountainDemo() {
  const P = anP();
  const IW = 4800, IH = 2700;
  const off = { x: 0, y: P.height - IH }; // la parte de abajo a la izquierda de la imagen coincide con el escenario
  const path = AN_MOUNTAIN_PATH.map(([px, py]) => [px + off.x, py + off.y]);
  P.bg = '#a9d6ff';
  const scene = P.scenes[0];
  scene.name = 'Montaña';
  const tl = scene.timeline;
  const bgL = tl.layers[0];
  bgL.name = 'Montaña (imagen de 4800 × 2700)';
  const img = anAddCanvasAsset(anMakeMountainImage(IW, IH, AN_MOUNTAIN_PATH), 'Montaña');
  bgL.keys[0].elements = [anNewElement('image', img.id, { x: off.x, y: off.y })];
  bgL.locked = true;
  // Capa guía con el camino (no sale en el video; sirve para ver y editar por dónde camina)
  const guideL = anNewLayer('Camino', 'guide', 1);
  guideL.keys[0].path = path;
  tl.layers.unshift(guideL);
  // Personaje
  const charL = anNewLayer('Personaje', 'normal', 1);
  tl.layers.unshift(charL);
  const rig = anMakeProfileRig('Montañero');
  const s = 0.8;
  const S = anPathSampler(path);
  const start = S.at(380 / S.len);
  const foot = anRigFootY(rig) * s;
  const e = anNewElement('rig', rig.id, { x: start.x, y: start.y - foot, sx: s, sy: s, pose: {} });
  charL.keys[0].elements = [e];
  Anim.sceneId = scene.id;
  Anim.ctx = [];
  Anim.layerId = charL.id;
  const act = (id) => AN_BUILTIN_ACTIONS.find((a) => a.id === id);
  const at = (fr) => anFindSelected(e.id, tl, fr).el;
  const arc = (fr) => { const el = at(fr); return anPathNearest(S, el.x, el.y + foot); };
  const summit = anPathNearest(S, 2450 + off.x, 1190 + off.y);
  const valley = anPathNearest(S, 4300 + off.x, 2300 + off.y);
  let f = 0;
  const mark = {};
  const step = (id, reps, label, onPath = true) => {
    const a = act(id);
    anApplyAction(a, e.id, f, a.len, reps, true, { path: onPath ? path : null });
    const k = anKeyAt(charL, f);
    if (k) k.label = label;
    mark[label] = f;
    f += a.len * reps;
  };
  const repsTo = (id, target) => Math.max(1, Math.round((target - arc(f)) / (act(id).cycleDx * s)));
  step('idle', 1, 'respirar');
  step('run-side', repsTo('run-side', summit - 330), 'subir');
  step('walk-side', repsTo('walk-side', summit), 'cansado');
  step('wave', 1, 'cumbre');
  step('run-side', repsTo('run-side', valley), 'bajar');
  step('walk-side', 1, 'llegar');
  step('jump', 1, 'saltar');
  const total = f + 30;
  for (const L of [charL, bgL, guideL]) L.end = total;
  // Cámara
  const bounds = anBackgroundBounds(tl, 0);
  const all = anCamFit(bounds);
  anSetCamKey(0, all, 'inout');
  anSetCamKey(40, all, 'inout');
  anCameraFollow(e.id, 85, mark.cumbre, { zoom0: 1, zoom1: 0.8, smooth: 0.9, lead: 220, up: 0.1, limit: true, step: 4 });
  const top = at(mark.cumbre + 10);
  anSetCamKey(mark.cumbre + 18, anCamClamp({ x: top.x + 300, y: top.y - 120, zoom: 0.5, rot: 0 }, bounds), 'inout');
  anCameraFollow(e.id, mark.cumbre + 52, mark.saltar + 8, { zoom0: 0.62, zoom1: 1.05, smooth: 0.9, lead: 220, up: 0.1, limit: true, step: 4 });
  const end = at(mark.saltar);
  anSetCamKey(total - 1, anCamClamp({ x: end.x, y: end.y - 120, zoom: 1.5, rot: 0 }, bounds), 'inout', false);
  const camL = tl.layers.find((l) => l.type === 'camera');
  camL.end = total;
  Anim.frame = 0;
  Anim.sel = [];
  return { rig, el: e, total };
}

// ---------- Robot de ejemplo (de frente, mismos huesos que el personaje de ejemplo) ----------

function anMakeRobotRig(name = 'Robot') {
  const metal = '#e3e9f0', metalDark = '#aeb9c6', joint = '#6b7a8c', accent = '#19c3b1', screen = '#1c2733';
  const parts = [];
  const add = (pname, x1, y1, x2, y2, draw, bone) => {
    const pad = 4;
    const ox = Math.floor(x1 - pad), oy = Math.floor(y1 - pad);
    const c = createCanvas(Math.ceil(x2 - x1 + pad * 2), Math.ceil(y2 - y1 + pad * 2));
    const ctx = c.getContext('2d');
    ctx.translate(-ox, -oy);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    draw(ctx);
    const a = anAddCanvasAsset(c, pname, { internal: true });
    parts.push({ id: anId('p'), name: pname, asset: a.id, bone, m: AM.tr(ox, oy), mesh: null });
  };
  const limb = (ax, ay, bx, by, w, end) => (ctx) => {
    ctx.strokeStyle = joint; ctx.lineWidth = w + 4; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = metalDark; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = w * 0.25; ctx.beginPath(); ctx.moveTo(ax - w * 0.2, ay + 4); ctx.lineTo(bx - w * 0.2, by - 4); ctx.stroke();
    ctx.fillStyle = joint; ctx.beginPath(); ctx.arc(ax, ay, w * 0.55, 0, 7); ctx.fill();
    if (end) end(ctx);
  };
  const bones = [
    { name: 'cadera', parent: null, h: [0, 0], t: [0, -30] },
    { name: 'torso', parent: 'cadera', h: [0, -30], t: [0, -150] },
    { name: 'cabeza', parent: 'torso', h: [0, -150], t: [0, -270] },
    { name: 'brazo_sup_izq', parent: 'torso', h: [-60, -138], t: [-70, -72] },
    { name: 'brazo_inf_izq', parent: 'brazo_sup_izq', h: [-70, -72], t: [-74, -6] },
    { name: 'brazo_sup_der', parent: 'torso', h: [60, -138], t: [70, -72] },
    { name: 'brazo_inf_der', parent: 'brazo_sup_der', h: [70, -72], t: [74, -6] },
    { name: 'pierna_sup_izq', parent: 'cadera', h: [-22, 4], t: [-22, 94] },
    { name: 'pierna_inf_izq', parent: 'pierna_sup_izq', h: [-22, 94], t: [-22, 180] },
    { name: 'pierna_sup_der', parent: 'cadera', h: [22, 4], t: [22, 94] },
    { name: 'pierna_inf_der', parent: 'pierna_sup_der', h: [22, 94], t: [22, 180] },
  ];
  const ids = {};
  for (const b of bones) ids[b.name] = anId('b');
  const rigBones = bones.map((b) => ({
    id: ids[b.name], name: b.name, parent: b.parent ? ids[b.parent] : null,
    hx: b.h[0], hy: b.h[1], tx: b.t[0], ty: b.t[1],
    min: b.name === 'cabeza' ? -45 : b.name === 'torso' ? -60 : null,
    max: b.name === 'cabeza' ? 45 : b.name === 'torso' ? 60 : null, pin: false,
  }));
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'izq' : 'der';
    add('Muslo ' + side, s * 22 - 22, -16, s * 22 + 22, 106, limb(s * 22, 4, s * 22, 94, 24), ids['pierna_sup_' + side]);
    add('Pierna ' + side, s * 22 - 40, 76, s * 22 + 40, 204, limb(s * 22, 94, s * 22, 176, 22, (ctx) => {
      ctx.fillStyle = joint; ctx.beginPath(); ctx.roundRect(s * 22 - 34, 176, 68, 24, [10, 10, 6, 6]); ctx.fill();
      ctx.fillStyle = accent; ctx.fillRect(s * 22 - 26, 192, 52, 4);
    }), ids['pierna_inf_' + side]);
  }
  add('Torso', -66, -168, 66, 26, (ctx) => {
    ctx.fillStyle = joint; ctx.beginPath(); ctx.roundRect(-30, -10, 60, 30, 8); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.roundRect(-62, -162, 124, 160, 30); ctx.fill();
    ctx.fillStyle = metal; ctx.beginPath(); ctx.roundRect(-60, -164, 120, 156, 28); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.roundRect(-46, -150, 20, 110, 10); ctx.fill();
    ctx.fillStyle = screen; ctx.beginPath(); ctx.roundRect(-30, -128, 60, 50, 10); ctx.fill();
    ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(0, -103, 14, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(25,195,177,.35)'; ctx.beginPath(); ctx.arc(0, -103, 22, 0, 7); ctx.fill();
    for (const [x, c] of [[-22, '#ffcf4a'], [0, '#ff6b6b'], [22, accent]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, -52, 7, 0, 7); ctx.fill(); }
  }, ids.torso);
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'izq' : 'der';
    add('Brazo ' + side, s * 60 - 22, -158, s * 70 + 22, -56, limb(s * 60, -138, s * 70, -72, 20), ids['brazo_sup_' + side]);
    add('Antebrazo ' + side, s * 72 - 28, -90, s * 74 + 28, 20, limb(s * 70, -72, s * 74, -12, 18, (ctx) => {
      ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(s * 74, -4, 15, 0, 7); ctx.fill();
      ctx.fillStyle = screen; ctx.beginPath(); ctx.arc(s * 74, -4, 6, 0, 7); ctx.fill();
    }), ids['brazo_inf_' + side]);
  }
  add('Cabeza', -76, -330, 76, -144, (ctx) => {
    ctx.fillStyle = joint; ctx.fillRect(-16, -168, 32, 22);
    ctx.strokeStyle = joint; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, -282); ctx.lineTo(0, -310); ctx.stroke();
    ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); ctx.arc(0, -316, 11, 0, 7); ctx.fill();
    for (const s of [-1, 1]) { ctx.fillStyle = joint; ctx.beginPath(); ctx.roundRect(s * 62 - 10, -236, 20, 46, 8); ctx.fill(); }
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.roundRect(-62, -282, 124, 118, 32); ctx.fill();
    ctx.fillStyle = metal; ctx.beginPath(); ctx.roundRect(-60, -284, 120, 116, 30); ctx.fill();
    ctx.fillStyle = screen; ctx.beginPath(); ctx.roundRect(-46, -268, 92, 82, 20); ctx.fill();
    ctx.fillStyle = accent;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.roundRect(s * 20 - 9, -250, 18, 26, 9); ctx.fill(); }
    ctx.strokeStyle = accent; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, -218, 16, 0.25, Math.PI - 0.25); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.roundRect(-40, -264, 30, 12, 6); ctx.fill();
  }, ids.cabeza);
  const rig = { id: anId('r'), name, bones: rigBones, parts };
  anP().rigs.push(rig);
  return rig;
}
