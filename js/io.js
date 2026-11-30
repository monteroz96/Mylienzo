'use strict';
// Abrir, guardar, exportar y arrastrar archivos.

const FORMAT_MIME = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' };
const FORMAT_EXT = { png: 'png', jpeg: 'jpg', webp: 'webp', lienzo: 'lienzo' };

function formatFromName(name) {
  const ext = String(name).split('.').pop().toLowerCase();
  return { png: 'png', jpg: 'jpeg', jpeg: 'jpeg', webp: 'webp', lienzo: 'lienzo' }[ext] || null;
}

function projectData() {
  return {
    app: 'Lienzo',
    version: 1,
    width: App.doc.width,
    height: App.doc.height,
    active: App.doc.order.indexOf(App.doc.active),
    layers: docLayers().map((l) => ({
      name: l.name, visible: l.visible, opacity: l.opacity, blend: l.blend, locked: !!l.locked, obj: l.obj || null, data: l.canvas.toDataURL('image/png'),
    })),
  };
}

function downloadData(name, data, encoding, fmt) {
  let blob;
  if (encoding === 'base64') {
    const bin = atob(data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    blob = new Blob([bytes], { type: FORMAT_MIME[fmt] || 'application/octet-stream' });
  } else {
    blob = new Blob([data], { type: 'application/json' });
  }
  const a = el('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

const IO = {
  confirmDiscard() {
    if (!App.doc || !App.dirty) return true;
    return window.confirm('Hay cambios sin guardar en la imagen actual.\n¿Quieres descartarlos?');
  },

  newDialog() {
    if (!this.confirmDiscard()) return;
    const presets = [
      ['Personalizado'], ['HD 1280 × 720', 1280, 720], ['Full HD 1920 × 1080', 1920, 1080], ['4K 3840 × 2160', 3840, 2160],
      ['Cuadrado 1080 × 1080', 1080, 1080], ['Historia 1080 × 1920', 1080, 1920], ['800 × 600', 800, 600],
      ['A4 300 ppp 2480 × 3508', 2480, 3508],
    ];
    Dialog.open({
      title: 'Nueva imagen',
      fields: [
        { type: 'select', key: 'preset', label: 'Preajuste', options: presets.map((p, i) => [String(i), p[0]]), value: '1' },
        { type: 'number', key: 'w', label: 'Ancho', min: 1, max: 16000, value: 1280, unit: 'px' },
        { type: 'number', key: 'h', label: 'Alto', min: 1, max: 16000, value: 720, unit: 'px' },
        { type: 'select', key: 'bg', label: 'Fondo', options: [['#ffffff', 'Blanco'], ['#000000', 'Negro'], ['transparent', 'Transparente'], ['primary', 'Color principal']], value: '#ffffff' },
      ],
      onInput: (k, v, set) => {
        if (k === 'preset') { const p = presets[+v.preset]; if (p[1]) { set('w', p[1]); set('h', p[2]); } }
        else if (k === 'w' || k === 'h') set('preset', '0');
      },
      onOk: (v) => {
        const w = clamp(Math.round(v.w), 1, 16000), h = clamp(Math.round(v.h), 1, 16000);
        if (!w || !h) return false;
        createDocument(w, h, v.bg === 'primary' ? App.colors.primary : v.bg);
      },
    });
  },

  async open() {
    if (!this.confirmDiscard()) return;
    if (window.api) {
      const r = await window.api.openFile();
      if (r) await this.loadResult(r, false);
    } else {
      this.pickFile((f) => this.loadFile(f, false).catch(reportError));
    }
  },

  async openAsLayer() {
    if (!App.doc) return;
    if (window.api) {
      const r = await window.api.openFile({ imagesOnly: true });
      if (r) await this.loadResult(r, true);
    } else {
      this.pickFile((f) => this.loadFile(f, true).catch(reportError));
    }
  },

  pickFile(cb) {
    const inp = $('#file-input');
    inp.value = '';
    inp.onchange = () => { if (inp.files[0]) cb(inp.files[0]); };
    inp.click();
  },

  async dropFile(file) {
    const isProject = /\.lienzo$/i.test(file.name);
    if (!isProject && !file.type.startsWith('image/')) { toast('Ese archivo no es una imagen'); return; }
    if (isProject || !App.doc) {
      if (!this.confirmDiscard()) return;
      return this.loadFile(file, false);
    }
    return this.loadFile(file, true);
  },

  async loadFile(file, asLayer) {
    if (/\.lienzo$/i.test(file.name)) {
      if (asLayer) { toast('Un proyecto .lienzo no se puede abrir como capa'); return; }
      return this.loadProject(JSON.parse(await file.text()), null, file.name);
    }
    const dataURL = await readAsDataURL(file);
    return this.loadResult({ kind: 'image', dataURL, name: file.name, path: null }, asLayer);
  },

  async loadResult(r, asLayer) {
    if (r.kind === 'project') return this.loadProject(JSON.parse(r.text), r.path, r.name);
    const img = await loadImage(r.dataURL);
    if (asLayer && App.doc) {
      pasteImageAsLayer(img, r.name.replace(/\.[^.]+$/, ''), 'Abrir como capa');
      toast(`Añadida como capa: ${r.name}`);
      return;
    }
    this.imageToDocument(img, r.name, r.path);
  },

  imageToDocument(img, name, path) {
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    const l = createDocument(w, h, 'transparent', name);
    l.canvas.getContext('2d').drawImage(img, 0, 0);
    App.file = { path, name, format: formatFromName(name) };
    History.reset('Abrir');
    View.invalidate();
    UI.refreshLayers();
    updateTitle();
    toast(`Abierto: ${name} (${w} × ${h})`);
  },

  async loadProject(data, path, name) {
    if (!data || !Array.isArray(data.layers) || !data.layers.length || !data.width || !data.height) {
      throw new Error('El archivo de proyecto no es válido');
    }
    const imgs = await Promise.all(data.layers.map((l) => loadImage(l.data)));
    createDocument(data.width, data.height, 'transparent', name);
    App.layers.clear();
    App.doc.order = [];
    data.layers.forEach((ld, i) => {
      const l = newLayer(ld.name || `Capa ${i + 1}`);
      l.canvas.getContext('2d').drawImage(imgs[i], 0, 0);
      l.visible = ld.visible !== false;
      l.opacity = typeof ld.opacity === 'number' ? ld.opacity : 1;
      l.blend = ld.blend || 'source-over';
      l.locked = !!ld.locked;
      l.obj = ld.obj && (ld.obj.kind === 'figure' || ld.obj.kind === 'text') ? ld.obj : null;
      App.doc.order.push(l.id);
    });
    App.doc.nameSeq = data.layers.length;
    const ai = clamp(typeof data.active === 'number' ? data.active : App.doc.order.length - 1, 0, App.doc.order.length - 1);
    App.doc.active = App.doc.order[ai];
    App.file = { path, name, format: 'lienzo' };
    History.reset('Abrir');
    setDirty(false);
    View.invalidate();
    UI.onDocChanged();
    toast(`Proyecto abierto: ${name}`);
  },

  async save() {
    if (!App.doc) return;
    Tools.current?.commit?.();
    if (App.file.path && App.file.format) return this.writeTo(App.file.path, App.file.format, false);
    return this.saveAs();
  },

  async saveAs() {
    if (!App.doc) return;
    Tools.current?.commit?.();
    const base = App.file.name.replace(/\.[^.]+$/, '');
    if (window.api) {
      const filters = [
        { name: 'Imagen PNG', extensions: ['png'] },
        { name: 'Imagen JPEG', extensions: ['jpg', 'jpeg'] },
        { name: 'Imagen WebP', extensions: ['webp'] },
        { name: 'Proyecto Lienzo (conserva las capas)', extensions: ['lienzo'] },
      ];
      if (App.file.format === 'lienzo' || App.doc.order.length > 1) filters.unshift(filters.pop());
      const p = await window.api.saveDialog({ defaultPath: base + '.' + FORMAT_EXT[filters[0].extensions[0] === 'lienzo' ? 'lienzo' : 'png'], filters });
      if (!p) return;
      return this.writeTo(p, formatFromName(p) || 'png', true);
    }
    const v = await Dialog.prompt({
      title: 'Guardar como',
      fields: [
        { type: 'text', key: 'name', label: 'Nombre', value: base },
        { type: 'select', key: 'fmt', label: 'Formato', options: [['png', 'PNG'], ['jpeg', 'JPEG'], ['webp', 'WebP'], ['lienzo', 'Proyecto Lienzo']], value: 'png' },
      ],
    });
    if (!v) return;
    return this.writeTo(`${v.name || base}.${FORMAT_EXT[v.fmt]}`, v.fmt, true);
  },

  async writeTo(path, fmt, ask) {
    let quality = App.file.quality ?? 0.92;
    if ((fmt === 'jpeg' || fmt === 'webp') && ask) {
      const v = await Dialog.prompt({
        title: `Calidad ${fmt === 'jpeg' ? 'JPEG' : 'WebP'}`,
        fields: [{ type: 'range', key: 'q', label: 'Calidad', min: 1, max: 100, value: Math.round(quality * 100), unit: '%' }],
      });
      if (!v) return;
      quality = v.q / 100;
    }
    let data, enc;
    if (fmt === 'lienzo') {
      data = JSON.stringify(projectData());
      enc = 'utf8';
    } else {
      let c = compositeCanvas();
      if (fmt === 'jpeg') {
        const b = createCanvas(c.width, c.height);
        const x = b.getContext('2d');
        x.fillStyle = '#ffffff';
        x.fillRect(0, 0, b.width, b.height);
        x.drawImage(c, 0, 0);
        c = b;
      }
      const url = c.toDataURL(FORMAT_MIME[fmt], quality);
      data = url.slice(url.indexOf(',') + 1);
      enc = 'base64';
    }
    const name = path.split(/[\\/]/).pop();
    if (window.api) await window.api.writeFile(path, data, enc);
    else downloadData(name, data, enc, fmt);
    App.file = { path: window.api ? path : null, name, format: fmt, quality };
    setDirty(false);
    toast(fmt !== 'lienzo' && App.doc.order.length > 1
      ? `Guardado: ${name} (imagen combinada; guarda como .lienzo para conservar las capas)`
      : `Guardado: ${name}`, 3500);
  },

  close() {
    if (!App.doc || !this.confirmDiscard()) return;
    closeDocument();
  },
};
