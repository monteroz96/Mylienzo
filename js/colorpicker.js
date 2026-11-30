'use strict';
// Selector de color propio: código hexadecimal, RGB, cuadro de saturación/brillo, tono, colores recientes
// y cuentagotas que toma el color de cualquier punto de la pantalla (también fuera de Lienzo).

function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d + 6) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return [h, max ? d / max : 0, max];
}
function hsvToRgb(h, s, v) {
  const i = Math.floor(h * 6) % 6, f = h * 6 - Math.floor(h * 6);
  const p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  const [r, g, b] = [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i];
  return [r * 255, g * 255, b * 255];
}

// Acepta «#1a2b3c», «1a2b3c», «#abc», «rgb(10, 20, 30)» o «10,20,30». Devuelve '#rrggbb' o null.
function parseColorCode(txt) {
  const s = String(txt || '').trim().toLowerCase();
  let m = /^#?([0-9a-f]{6})$/.exec(s);
  if (m) return '#' + m[1];
  m = /^#?([0-9a-f]{3})$/.exec(s);
  if (m) return '#' + m[1].split('').map((c) => c + c).join('');
  m = /^(?:rgba?\()?\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*(?:[, ]\s*[\d.]+\s*)?\)?$/.exec(s);
  if (m) return rgbToHex(+m[1], +m[2], +m[3]);
  return null;
}

const RecentColors = {
  key: 'lienzo.colores-recientes',
  list() { try { return JSON.parse(localStorage.getItem(this.key) || '[]').filter((c) => /^#[0-9a-f]{6}$/.test(c)); } catch (e) { return []; } },
  add(c) {
    const l = [c, ...this.list().filter((x) => x !== c)].slice(0, 16);
    try { localStorage.setItem(this.key, JSON.stringify(l)); } catch (e) { /* sin almacenamiento */ }
  },
};

// Cuentagotas de pantalla (API del navegador). Devuelve '#rrggbb' o null si se cancela.
async function pickScreenColor() {
  if (typeof window.EyeDropper !== 'function') return null;
  try {
    const r = await new window.EyeDropper().open();
    return parseColorCode(r.sRGBHex);
  } catch (e) { return null; }
}
const screenPickerAvailable = () => typeof window.EyeDropper === 'function';

const ColorPicker = {
  // which: 'primary' | 'secondary'
  open(which = 'primary') {
    const start = App.colors[which];
    let [h, s, v] = rgbToHsv(...Object.values(hexToRgb(start)));
    let current = start;
    const W = 236, Hh = 160;

    const sv = el('canvas', { class: 'cp-sv', width: W, height: Hh });
    const hue = el('canvas', { class: 'cp-hue', width: W, height: 14 });
    const svDot = el('div', { class: 'cp-dot' });
    const hueDot = el('div', { class: 'cp-hdot' });
    const svWrap = el('div', { class: 'cp-svwrap' }, sv, svDot);
    const hueWrap = el('div', { class: 'cp-huewrap' }, hue, hueDot);
    const oldSw = el('div', { class: 'cp-old', title: 'Color anterior (clic para volver a él)', style: `background:${start}` });
    const newSw = el('div', { class: 'cp-new' });
    const hex = el('input', { type: 'text', class: 'cp-hex', spellcheck: 'false', maxlength: '24', title: 'Código del color: #RRGGBB, #RGB o 255,128,0' });
    const nums = ['R', 'G', 'B'].map((k) => el('input', { type: 'number', min: 0, max: 255, class: 'cp-num', title: k }));
    const drop = el('button', { class: 'btn cp-drop', title: 'Toma el color de cualquier punto de la pantalla, también de otra ventana o una página web' }, '💧 Cuentagotas');
    const copy = el('button', { class: 'btn', title: 'Copiar el código al portapapeles' }, 'Copiar');
    const recent = el('div', { class: 'cp-recent' });

    const drawSV = () => {
      const c = sv.getContext('2d');
      const [r, g, b] = hsvToRgb(h, 1, 1);
      c.fillStyle = rgbToHex(r, g, b); c.fillRect(0, 0, W, Hh);
      const gw = c.createLinearGradient(0, 0, W, 0); gw.addColorStop(0, '#fff'); gw.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = gw; c.fillRect(0, 0, W, Hh);
      const gb = c.createLinearGradient(0, 0, 0, Hh); gb.addColorStop(0, 'rgba(0,0,0,0)'); gb.addColorStop(1, '#000');
      c.fillStyle = gb; c.fillRect(0, 0, W, Hh);
    };
    const drawHue = () => {
      const c = hue.getContext('2d');
      const g = c.createLinearGradient(0, 0, W, 0);
      for (let i = 0; i <= 6; i++) { const [r, gg, b] = hsvToRgb((i / 6) % 1, 1, 1); g.addColorStop(i / 6, rgbToHex(r, gg, b)); }
      c.fillStyle = g; c.fillRect(0, 0, W, 14);
    };
    // Actualiza todo menos el control que se está editando
    const refresh = (from) => {
      const [r, g, b] = hsvToRgb(h, s, v);
      current = rgbToHex(r, g, b);
      if (from !== 'hsv-keep') { /* no-op */ }
      newSw.style.background = current;
      svDot.style.left = s * W + 'px'; svDot.style.top = (1 - v) * Hh + 'px';
      svDot.style.borderColor = v > 0.6 && s < 0.5 ? '#000' : '#fff';
      hueDot.style.left = h * W + 'px';
      if (from !== 'hex') hex.value = current;
      if (from !== 'rgb') { const c = hexToRgb(current); nums[0].value = c.r; nums[1].value = c.g; nums[2].value = c.b; }
      App.colors[which] = current;
      UI.refreshColors();
    };
    const setHex = (c, from) => {
      const rgb = hexToRgb(c);
      const [nh, ns, nv] = rgbToHsv(rgb.r, rgb.g, rgb.b);
      if (ns > 0 && nv > 0) h = nh; // un gris no cambia el tono elegido
      s = ns; v = nv;
      drawSV();
      refresh(from);
      if (from !== 'hex' && from !== 'rgb') return;
      current = c; App.colors[which] = c; UI.refreshColors(); newSw.style.background = c;
    };
    const drag = (elem, fn) => {
      elem.addEventListener('pointerdown', (e) => {
        elem.setPointerCapture(e.pointerId);
        const r = elem.getBoundingClientRect();
        const go = (ev) => fn(clamp((ev.clientX - r.left) / r.width, 0, 1), clamp((ev.clientY - r.top) / r.height, 0, 1));
        go(e);
        const mv = (ev) => go(ev);
        const up = () => { elem.removeEventListener('pointermove', mv); elem.removeEventListener('pointerup', up); };
        elem.addEventListener('pointermove', mv);
        elem.addEventListener('pointerup', up);
      });
    };
    drag(svWrap, (x, y) => { s = x; v = 1 - y; refresh(); });
    drag(hueWrap, (x) => { h = Math.min(x, 0.9999); drawSV(); refresh(); });
    hex.addEventListener('input', () => { const c = parseColorCode(hex.value); hex.classList.toggle('bad', !c); if (c) setHex(c, 'hex'); });
    hex.addEventListener('blur', () => { hex.classList.remove('bad'); hex.value = current; });
    for (const n of nums) n.addEventListener('input', () => setHex(rgbToHex(+nums[0].value || 0, +nums[1].value || 0, +nums[2].value || 0), 'rgb'));
    oldSw.addEventListener('click', () => setHex(start));
    drop.disabled = !screenPickerAvailable();
    if (drop.disabled) drop.title = 'Este equipo no permite tomar colores de la pantalla; usa la herramienta Cuentagotas (I) sobre la imagen';
    drop.addEventListener('click', async (e) => { e.preventDefault(); const c = await pickScreenColor(); if (c) setHex(c); });
    copy.addEventListener('click', (e) => { e.preventDefault(); navigator.clipboard?.writeText(current).then(() => toast('Copiado: ' + current)).catch(() => {}); });
    const recentList = RecentColors.list();
    for (const c of recentList) {
      const sw = el('div', { class: 'sw', style: `background:${c}`, title: c });
      sw.addEventListener('click', () => setHex(c));
      recent.append(sw);
    }

    const body = el('div', { class: 'cp' },
      svWrap, hueWrap,
      el('div', { class: 'cp-row' }, el('div', { class: 'cp-cmp' }, oldSw, newSw),
        el('label', { class: 'cp-lab' }, 'Código', hex)),
      el('div', { class: 'cp-row' }, ...nums.map((n, i) => el('label', { class: 'cp-lab small' }, 'RGB'[i], n))),
      el('div', { class: 'cp-row' }, drop, copy),
      recentList.length ? el('div', { class: 'cp-sub' }, 'Recientes') : null,
      recentList.length ? recent : null,
    );
    drawHue(); drawSV(); refresh();
    Dialog.open({
      title: which === 'primary' ? 'Color principal' : 'Color secundario', width: 300,
      fields: [{ type: 'element', node: body }],
      onOk: () => { RecentColors.add(current); },
      onCancel: () => { App.colors[which] = start; UI.refreshColors(); },
    });
    setTimeout(() => { hex.focus(); hex.select(); }, 0);
  },
};
