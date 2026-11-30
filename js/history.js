'use strict';
// Historial de deshacer/rehacer.
// Cada entrada tiene pasos:
//   {t:'struct', before, after}            -> orden de capas, propiedades y tamaño del documento
//   {t:'layer', id, before, after, rect?}  -> píxeles de una capa (completa o solo un rectángulo)

const History = {
  stack: [],
  index: -1,
  maxEntries: 60,
  budget: 1024 * 1024 * 1024, // ~1 GB de píxeles guardados

  reset(label = 'Nuevo') {
    this.stack = [{ label, steps: [], bytes: 0 }];
    this.index = 0;
    UI.refreshHistory();
  },

  canUndo() { return this.index > 0; },
  canRedo() { return this.index < this.stack.length - 1; },

  push(entry) {
    entry.bytes = entry.steps.reduce((sum, st) => {
      if (st.t !== 'layer') return sum;
      return sum + st.before.width * st.before.height * 4 + st.after.width * st.after.height * 4;
    }, 0);
    this.stack.splice(this.index + 1);
    this.stack.push(entry);
    this.index = this.stack.length - 1;
    let total = this.stack.reduce((s, e) => s + e.bytes, 0);
    while ((this.stack.length > this.maxEntries || total > this.budget) && this.stack.length > 2) {
      const removed = this.stack.splice(1, 1)[0];
      total -= removed.bytes;
      this.index--;
      this.stack[0].label = 'Estado anterior';
    }
    setDirty(true);
    UI.refreshHistory();
  },

  undo() {
    if (!this.canUndo()) return;
    Tools.cancel();
    applyHistoryEntry(this.stack[this.index], 'before');
    this.index--;
    this.after();
  },

  redo() {
    if (!this.canRedo()) return;
    Tools.cancel();
    this.index++;
    applyHistoryEntry(this.stack[this.index], 'after');
    this.after();
  },

  goto(i) {
    Tools.cancel();
    while (this.index > i) { applyHistoryEntry(this.stack[this.index], 'before'); this.index--; }
    while (this.index < i) { this.index++; applyHistoryEntry(this.stack[this.index], 'after'); }
    this.after();
  },

  after() {
    setDirty(true);
    View.invalidate();
    UI.refreshLayers();
    UI.refreshHistory();
    UI.refreshSize();
  },
};

function applyHistoryEntry(entry, dir) {
  const steps = dir === 'before' ? entry.steps.slice().reverse() : entry.steps;
  let sizeChanged = false;
  for (const s of steps) {
    if (s.t === 'struct') {
      const snap = s[dir];
      if (snap.w !== App.doc.width || snap.h !== App.doc.height) sizeChanged = true;
      restoreStruct(snap);
    } else if (s.t === 'layer') {
      const l = App.layers.get(s.id);
      if (!l) continue;
      const src = s[dir];
      if (s.rect) {
        const c = l.canvas.getContext('2d');
        c.clearRect(s.rect.x, s.rect.y, s.rect.w, s.rect.h);
        c.drawImage(src, s.rect.x, s.rect.y);
      } else {
        l.canvas = cloneCanvas(src);
      }
    }
  }
  if (sizeChanged) {
    App.selection = null;
    App.cropRect = null;
    View.fit();
  }
}
