'use strict';
// Arranque de la aplicación.

window.addEventListener('error', (e) => reportError(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => reportError(e.reason));

window.addEventListener('DOMContentLoaded', () => {
  View.init();
  UI.init();
  Tools.init();
  updateTitle();
  if (window.api?.launchFile) {
    window.api.onOpenPath((r) => openFileResult(r).catch(reportError));
    window.api.launchFile().then((r) => r && openFileResult(r)).catch(reportError);
  }
});

// Abre un archivo recibido del sistema (doble clic) en el modo que le corresponde.
async function openFileResult(r) {
  if (!r) return;
  if (r.kind === 'aproject') {
    UI.setMode('anim');
    if (!AnimUI.confirmDiscard()) return;
    await AnimUI.openFromText(r.text, r.path, r.name);
  } else if (r.kind === 'vproject') {
    UI.setMode('video');
    if (Video.dirty && !window.confirm('Hay cambios sin guardar en el proyecto de video. ¿Quieres descartarlos?')) return;
    loadVideoProject(JSON.parse(r.text), r.path, r.name);
  } else {
    UI.setMode('image');
    await IO.loadResult(r, false);
  }
}
