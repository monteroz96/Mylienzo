'use strict';
// Proceso principal de Electron: ventana, diálogos de archivo, portapapeles,
// protocolo para leer medios locales (video/audio/imagen) y escritura de exportaciones.
const { app, BrowserWindow, ipcMain, dialog, clipboard, nativeImage, protocol, ClipboardItem } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const { Readable } = require('node:stream');
const { Worker } = require('node:worker_threads');

let win = null;
let dirty = false;

// Archivo con el que se abrió Lienzo (doble clic en un .lienzoa, .lienzov, .lienzo o una imagen).
const OPENABLE = /\.(lienzoa|lienzov|lienzo|png|jpe?g|gif|webp|bmp|ico|svg|avif)$/i;
function fileFromArgs(argv) {
  for (const a of argv.slice(1).reverse()) {
    if (a.startsWith('-') || !OPENABLE.test(a)) continue;
    const p = path.resolve(a);
    if (fsSync.existsSync(p)) return p;
  }
  return null;
}
let launchFile = fileFromArgs(process.argv);
if (process.env.LIENZO_DEBUG) console.log('[lienzo] argv:', JSON.stringify(process.argv), '→ archivo:', launchFile);

// Una sola ventana: si Lienzo ya está abierto, el archivo se abre en esa ventana.
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', (_e, argv) => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
  const f = fileFromArgs(argv);
  if (f) readFileResult(f).then((r) => win.webContents.send('open-path', r)).catch((e) => console.error('[lienzo]', e));
});

const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'svg', 'avif'];
const VIDEO_EXT = ['mp4', 'webm', 'mov', 'mkv', 'm4v', 'ogv'];
const AUDIO_EXT = ['mp3', 'wav', 'ogg', 'oga', 'm4a', 'aac', 'flac', 'opus'];
const MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  bmp: 'image/bmp', ico: 'image/x-icon', svg: 'image/svg+xml', avif: 'image/avif',
  mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska', ogv: 'video/ogg',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', m4a: 'audio/mp4', aac: 'audio/aac',
  flac: 'audio/flac', opus: 'audio/ogg',
};

// La exportación de video graba lo que se dibuja: que Windows no deje de pintar la ventana
// aunque quede tapada por otra o en segundo plano (si no, se perderían fotogramas).
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');

// Protocolo lienzo-media://local/<ruta codificada> para reproducir archivos locales con soporte de rangos.
protocol.registerSchemesAsPrivileged([{
  scheme: 'lienzo-media',
  privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true, bypassCSP: true },
}]);

async function handleMedia(req) {
  try {
    const u = new URL(req.url);
    const filePath = decodeURIComponent(u.pathname.slice(1));
    const ext = path.extname(filePath).slice(1).toLowerCase();
    const type = MIME[ext];
    if (!type) return new Response('Tipo de archivo no permitido', { status: 403 });
    const size = (await fs.stat(filePath)).size;
    const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*' };
    const range = req.headers.get('range');
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
      let start = m[1] ? parseInt(m[1], 10) : 0;
      let end = m[2] ? parseInt(m[2], 10) : size - 1;
      if (!m[1] && m[2]) { start = Math.max(0, size - parseInt(m[2], 10)); end = size - 1; }
      end = Math.min(end, size - 1);
      if (start > end || start >= size) {
        return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } });
      }
      const stream = fsSync.createReadStream(filePath, { start, end });
      return new Response(Readable.toWeb(stream), {
        status: 206,
        headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) },
      });
    }
    return new Response(Readable.toWeb(fsSync.createReadStream(filePath)), {
      status: 200, headers: { ...headers, 'Content-Length': String(size) },
    });
  } catch (e) {
    return new Response('No encontrado', { status: 404 });
  }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    backgroundColor: '#1b1c1f',
    title: 'Lienzo',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false, // la exportación de video sigue aunque la ventana no esté visible
    },
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, 'index.html'));
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('render-process-gone', (_e, d) => console.error('[lienzo] render-process-gone:', d.reason, d.exitCode));
  if (process.env.LIENZO_DEBUG) {
    win.webContents.on('did-finish-load', () => console.log('[lienzo] did-finish-load'));
    win.webContents.on('console-message', (e) => console.log('[lienzo console]', e.level ?? '', e.message ?? ''));
  }

  win.on('close', (e) => {
    if (!dirty) return;
    const r = dialog.showMessageBoxSync(win, {
      type: 'warning',
      buttons: ['Salir sin guardar', 'Cancelar'],
      defaultId: 1,
      cancelId: 1,
      title: 'Lienzo',
      message: 'Hay cambios sin guardar.',
      detail: 'Si sales ahora se perderán los cambios.',
    });
    if (r === 1) e.preventDefault();
  });
}

async function readFileResult(filePath) {
  const ext = path.extname(filePath).slice(1).toLowerCase();
  const name = path.basename(filePath);
  if (ext === 'lienzo') return { kind: 'project', text: await fs.readFile(filePath, 'utf8'), path: filePath, name };
  if (ext === 'lienzov') return { kind: 'vproject', text: await fs.readFile(filePath, 'utf8'), path: filePath, name };
  if (ext === 'lienzoa') return { kind: 'aproject', text: await fs.readFile(filePath, 'utf8'), path: filePath, name };
  const buf = await fs.readFile(filePath);
  const mime = MIME[ext] || 'application/octet-stream';
  return { kind: 'image', dataURL: `data:${mime};base64,${buf.toString('base64')}`, path: filePath, name };
}

ipcMain.handle('open-file', async (_e, opts = {}) => {
  let filters;
  if (opts.videoProject) filters = [{ name: 'Proyecto de video Lienzo', extensions: ['lienzov'] }];
  else if (opts.animProject) filters = [{ name: 'Animación Lienzo', extensions: ['lienzoa'] }];
  else if (opts.imagesOnly) filters = [{ name: 'Imágenes', extensions: IMAGE_EXT }];
  else {
    filters = [
      { name: 'Imágenes y proyectos', extensions: [...IMAGE_EXT, 'lienzo'] },
      { name: 'Imágenes', extensions: IMAGE_EXT },
      { name: 'Proyecto Lienzo', extensions: ['lienzo'] },
    ];
  }
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters });
  if (r.canceled || !r.filePaths.length) return null;
  return readFileResult(r.filePaths[0]);
});

ipcMain.handle('launch-file', async () => {
  const f = launchFile;
  launchFile = null;
  return f ? readFileResult(f) : null;
});

ipcMain.handle('open-media', async () => {
  const r = await dialog.showOpenDialog(win, {
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Videos, audios e imágenes', extensions: [...VIDEO_EXT, ...AUDIO_EXT, ...IMAGE_EXT] },
      { name: 'Videos', extensions: VIDEO_EXT },
      { name: 'Audio', extensions: AUDIO_EXT },
      { name: 'Imágenes', extensions: IMAGE_EXT },
    ],
  });
  if (r.canceled) return [];
  return r.filePaths.map((p) => ({ path: p, name: path.basename(p) }));
});

ipcMain.handle('save-dialog', async (_e, opts = {}) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: opts.defaultPath, filters: opts.filters });
  return r.canceled ? null : r.filePath;
});

ipcMain.handle('write-file', async (_e, { filePath, data, encoding }) => {
  const buf = typeof data === 'string' ? Buffer.from(data, encoding === 'base64' ? 'base64' : 'utf8') : Buffer.from(data);
  await fs.writeFile(filePath, buf);
  return true;
});

// Grabaciones de voz: se guardan junto al proyecto (carpeta Grabaciones) o en Documentos\Lienzo\Grabaciones
ipcMain.handle('save-recording', async (_e, { data, dir, name }) => {
  // Solo se quitan los caracteres que Windows no admite (se conservan tildes, ñ y paréntesis)
  const safe = String(name || 'Voz.wav').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/^[. ]+|[. ]+$/g, '') || 'Voz.wav';
  const folder = dir && path.isAbsolute(dir) ? dir : path.join(app.getPath('documents'), 'Lienzo', 'Grabaciones');
  await fs.mkdir(folder, { recursive: true });
  let filePath = path.join(folder, safe);
  for (let i = 2; fsSync.existsSync(filePath); i++) filePath = path.join(folder, safe.replace(/(\.\w+)$/, ` (${i})$1`));
  await fs.writeFile(filePath, Buffer.from(data));
  return filePath;
});

// Subtítulos automáticos: reconocimiento de voz local (Whisper) en un hilo aparte.
// Los modelos se descargan una sola vez a la carpeta de datos de la app.
let stt = null;
const sttJobs = new Map();
let sttSeq = 1;
const sttCacheDir = () => path.join(app.getPath('userData'), 'models');
function sttWorker() {
  if (stt) return stt;
  stt = new Worker(path.join(__dirname, 'stt-worker.js'));
  stt.on('message', (m) => {
    const job = sttJobs.get(m.id);
    if (!job) return;
    if (m.type === 'progress' || m.type === 'status') { if (!job.sender.isDestroyed()) job.sender.send('stt-progress', m); }
    else if (m.type === 'result') { sttJobs.delete(m.id); job.resolve({ text: m.text, chunks: m.chunks }); }
    else if (m.type === 'error') { sttJobs.delete(m.id); job.reject(new Error(m.message)); }
  });
  const fail = (err) => { for (const j of sttJobs.values()) j.reject(err); sttJobs.clear(); stt = null; };
  stt.on('error', fail);
  stt.on('exit', () => fail(new Error('Transcripción cancelada')));
  return stt;
}
ipcMain.handle('stt-transcribe', (e, { audio, model, language, words }) => new Promise((resolve, reject) => {
  const id = sttSeq++;
  sttJobs.set(id, { resolve, reject, sender: e.sender });
  sttWorker().postMessage({
    type: 'transcribe', id, audio, model, language, words,
    dtype: { encoder_model: 'fp32', decoder_model_merged: 'q8' }, cacheDir: sttCacheDir(),
  });
}));
ipcMain.handle('stt-cancel', async () => { if (stt) await stt.terminate(); return true; });
ipcMain.handle('stt-model-cached', (_e, model) => {
  const dir = path.join(sttCacheDir(), ...String(model).split('/'), 'onnx');
  return fsSync.existsSync(path.join(dir, 'encoder_model.onnx')) && fsSync.existsSync(path.join(dir, 'decoder_model_merged_quantized.onnx'));
});

// Escritura por partes (exportación de video)
const streams = new Map();
let streamSeq = 1;
ipcMain.handle('stream-open', async (_e, filePath) => {
  const fh = await fs.open(filePath, 'w');
  const id = streamSeq++;
  streams.set(id, fh);
  return id;
});
ipcMain.handle('stream-write', async (_e, id, data) => {
  const fh = streams.get(id);
  if (!fh) throw new Error('Archivo de salida cerrado');
  await fh.write(Buffer.from(data));
  return true;
});
ipcMain.handle('stream-write-at', async (_e, id, data, position) => {
  const fh = streams.get(id);
  if (!fh) throw new Error('Archivo de salida cerrado');
  const buf = Buffer.from(data);
  await fh.write(buf, 0, buf.length, position);
  return true;
});
ipcMain.handle('stream-close', async (_e, id) => {
  const fh = streams.get(id);
  if (fh) { await fh.close(); streams.delete(id); }
  return true;
});

// Portapapeles: desde Electron 45 la API es asíncrona (read/write con ClipboardItem, como en el navegador);
// readImage/writeImage ya no existen. Se mantiene la API antigua solo como respaldo.
ipcMain.handle('clipboard-write-image', async (_e, dataURL) => {
  const png = nativeImage.createFromDataURL(dataURL).toPNG();
  if (typeof clipboard.write === 'function' && typeof ClipboardItem === 'function') {
    await clipboard.write([new ClipboardItem({ 'image/png': new Blob([png], { type: 'image/png' }) })]);
  } else {
    clipboard.writeImage(nativeImage.createFromBuffer(png));
  }
  return true;
});

ipcMain.handle('clipboard-read-image', async () => {
  if (typeof clipboard.readImage === 'function') {
    const img = clipboard.readImage();
    return img.isEmpty() ? null : img.toDataURL();
  }
  const items = await clipboard.read();
  for (const it of items) {
    // PNG primero (capturas de Windows, navegadores); luego cualquier otro formato de imagen
    const type = it.types.includes('image/png') ? 'image/png' : it.types.find((t) => t.startsWith('image/'));
    if (!type) continue;
    const buf = Buffer.from(await (await it.getType(type)).arrayBuffer());
    const img = nativeImage.createFromBuffer(buf);
    if (!img.isEmpty()) return img.toDataURL();
    if (type === 'image/png') return 'data:image/png;base64,' + buf.toString('base64');
  }
  return null;
});

ipcMain.on('set-dirty', (_e, v) => { dirty = !!v; });
ipcMain.on('toggle-devtools', () => win?.webContents.toggleDevTools());
ipcMain.on('quit', () => win?.close());

app.whenReady().then(() => {
  protocol.handle('lienzo-media', handleMedia);
  createWindow();
});
app.on('window-all-closed', () => app.quit());
