'use strict';
// Puente seguro entre la interfaz y el proceso principal.
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('api', {
  openFile: (opts) => ipcRenderer.invoke('open-file', opts),
  openMedia: () => ipcRenderer.invoke('open-media'),
  launchFile: () => ipcRenderer.invoke('launch-file'),
  onOpenPath: (cb) => ipcRenderer.on('open-path', (_e, r) => cb(r)),
  saveDialog: (opts) => ipcRenderer.invoke('save-dialog', opts),
  writeFile: (filePath, data, encoding) => ipcRenderer.invoke('write-file', { filePath, data, encoding }),
  streamOpen: (filePath) => ipcRenderer.invoke('stream-open', filePath),
  streamWrite: (id, data) => ipcRenderer.invoke('stream-write', id, data),
  streamWriteAt: (id, data, position) => ipcRenderer.invoke('stream-write-at', id, data, position),
  streamClose: (id) => ipcRenderer.invoke('stream-close', id),
  saveRecording: (data, dir, name) => ipcRenderer.invoke('save-recording', { data, dir, name }),
  sttTranscribe: (audio, model, language, words) => ipcRenderer.invoke('stt-transcribe', { audio, model, language, words }),
  sttCancel: () => ipcRenderer.invoke('stt-cancel'),
  sttModelCached: (model) => ipcRenderer.invoke('stt-model-cached', model),
  onSttProgress: (cb) => { const h = (_e, m) => cb(m); ipcRenderer.on('stt-progress', h); return () => ipcRenderer.removeListener('stt-progress', h); },
  pathForFile: (file) => { try { return webUtils.getPathForFile(file) || null; } catch (e) { return null; } },
  clipboardWriteImage: (dataURL) => ipcRenderer.invoke('clipboard-write-image', dataURL),
  clipboardReadImage: () => ipcRenderer.invoke('clipboard-read-image'),
  setDirty: (v) => ipcRenderer.send('set-dirty', v),
  toggleDevTools: () => ipcRenderer.send('toggle-devtools'),
  quit: () => ipcRenderer.send('quit'),
});
