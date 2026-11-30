'use strict';
// Reconocimiento de voz local (Whisper vía transformers.js + onnxruntime-node).
// Corre en un hilo aparte del proceso principal para no bloquear la ventana.
const { parentPort } = require('node:worker_threads');

let tf = null;
let asr = null;
let loadedKey = null;

async function getPipeline(msg) {
  tf ||= await import('@huggingface/transformers');
  tf.env.cacheDir = msg.cacheDir;
  tf.env.allowLocalModels = true;
  const key = `${msg.model}|${JSON.stringify(msg.dtype)}`;
  if (asr && loadedKey === key) return asr;
  asr = await tf.pipeline('automatic-speech-recognition', msg.model, {
    dtype: msg.dtype,
    device: 'cpu',
    progress_callback: (p) => {
      if (p.status === 'progress' || p.status === 'done' || p.status === 'initiate') {
        parentPort.postMessage({ type: 'progress', id: msg.id, file: p.file, loaded: p.loaded, total: p.total, status: p.status });
      }
    },
  });
  loadedKey = key;
  return asr;
}

parentPort.on('message', async (msg) => {
  if (msg.type !== 'transcribe') return;
  try {
    const pipe = await getPipeline(msg);
    parentPort.postMessage({ type: 'status', id: msg.id, status: 'transcribing' });
    const audio = msg.audio instanceof Float32Array ? msg.audio : new Float32Array(msg.audio);
    const out = await pipe(audio, {
      language: msg.language || null,
      task: 'transcribe',
      return_timestamps: msg.words ? 'word' : true,
      chunk_length_s: 30,
      stride_length_s: 5,
    });
    parentPort.postMessage({ type: 'result', id: msg.id, text: out.text, chunks: out.chunks || [] });
  } catch (e) {
    parentPort.postMessage({ type: 'error', id: msg.id, message: String((e && e.message) || e) });
  }
});
