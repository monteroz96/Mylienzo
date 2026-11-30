'use strict';
// Firma digital de Lienzo (Authenticode). La usan el instalador (electron-builder) y la versión portable.
//
// La configuración va en «firma.json», en la raíz del proyecto. No se sube a Git y nunca lleva contraseñas.
// Hay un ejemplo en «firma.ejemplo.json». Sin firma.json (ni variables CSC_LINK), Lienzo se compila sin firmar.
//
// Tipos admitidos:
//   "almacen" → certificado instalado en Windows: token USB, tarjeta, Certum SimplySign o un .pfx importado.
//               Se elige por su huella SHA-1 («huella») o por su nombre («nombre»).
//   "pfx"     → archivo .pfx / .p12 («archivo»). La contraseña va en la variable de entorno CSC_KEY_PASSWORD.
//   "azure"   → firma en la nube de Microsoft (Azure Trusted Signing / Artifact Signing).
//               Credenciales en las variables AZURE_TENANT_ID, AZURE_CLIENT_ID y AZURE_CLIENT_SECRET.

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const TIMESTAMP = 'http://timestamp.digicert.com';

function leerConfig() {
  const p = path.join(ROOT, 'firma.json');
  let f = {};
  if (fs.existsSync(p)) {
    try { f = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { throw new Error('firma.json no es un JSON válido: ' + e.message); }
  }
  const env = process.env;
  const tipo = f.tipo || (env.CSC_LINK || env.WIN_CSC_LINK ? 'pfx' : null);
  if (!tipo) return null;
  const c = { tipo, editor: f.editor || null, sello: f.selloDeTiempo || TIMESTAMP };
  if (tipo === 'almacen') {
    if (!f.huella && !f.nombre) throw new Error('firma.json: con "tipo": "almacen" indica "huella" (SHA-1 del certificado) o "nombre"');
    c.huella = f.huella ? String(f.huella).replace(/[^0-9a-f]/gi, '').toUpperCase() : null;
    c.nombre = f.nombre || null;
  } else if (tipo === 'pfx') {
    c.archivo = f.archivo ? path.resolve(ROOT, f.archivo) : env.CSC_LINK || env.WIN_CSC_LINK;
    if (!c.archivo || !fs.existsSync(c.archivo)) throw new Error('No encuentro el certificado .pfx: ' + (c.archivo || '(sin indicar)'));
    if (f.contraseña || f.password) throw new Error('firma.json no debe guardar la contraseña: ponla en la variable de entorno CSC_KEY_PASSWORD');
    c.clave = env.CSC_KEY_PASSWORD || env.WIN_CSC_KEY_PASSWORD;
    if (c.clave == null) throw new Error('Falta la contraseña del .pfx: define la variable de entorno CSC_KEY_PASSWORD');
  } else if (tipo === 'azure') {
    for (const k of ['endpoint', 'cuenta', 'perfil']) if (!f[k]) throw new Error(`firma.json: con "tipo": "azure" falta "${k}"`);
    const faltan = ['AZURE_TENANT_ID', 'AZURE_CLIENT_ID', 'AZURE_CLIENT_SECRET'].filter((k) => !env[k]);
    if (faltan.length) throw new Error('Para firmar con Azure faltan las variables de entorno: ' + faltan.join(', '));
    Object.assign(c, { endpoint: f.endpoint, cuenta: f.cuenta, perfil: f.perfil });
  } else {
    throw new Error(`firma.json: tipo «${tipo}» desconocido (usa "almacen", "pfx" o "azure")`);
  }
  return c;
}

// Opciones para el bloque "win" de electron-builder
function opcionesElectronBuilder(c) {
  const editor = c.editor ? [c.editor] : undefined;
  if (c.tipo === 'azure') {
    return { azureSignOptions: { publisherName: c.editor || undefined, endpoint: c.endpoint, codeSigningAccountName: c.cuenta, certificateProfileName: c.perfil, fileDigest: 'SHA256', timestampRfc3161: c.sello, timestampDigest: 'SHA256' } };
  }
  const st = { publisherName: editor, rfc3161TimeStampServer: c.sello, signingHashAlgorithms: ['sha256'] };
  if (c.tipo === 'almacen') { if (c.huella) st.certificateSha1 = c.huella; else st.certificateSubjectName = c.nombre; }
  if (c.tipo === 'pfx') { process.env.CSC_LINK = c.archivo; process.env.CSC_KEY_PASSWORD = c.clave; }
  return { signtoolOptions: st };
}

// signtool.exe del Windows SDK (o el que trae electron-builder en su caché)
function buscarSigntool() {
  const cands = [];
  const kits = path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Windows Kits', '10', 'bin');
  if (fs.existsSync(kits)) {
    for (const v of fs.readdirSync(kits).filter((d) => /^10\./.test(d)).sort().reverse()) cands.push(path.join(kits, v, 'x64', 'signtool.exe'));
    cands.push(path.join(kits, 'x64', 'signtool.exe'));
  }
  const cache = path.join(process.env.LOCALAPPDATA || '', 'electron-builder', 'Cache', 'winCodeSign');
  if (fs.existsSync(cache)) for (const d of fs.readdirSync(cache)) cands.push(path.join(cache, d, 'windows-10', 'x64', 'signtool.exe'));
  return cands.find((p) => fs.existsSync(p)) || null;
}

// Firma un ejecutable directamente con signtool (para la versión portable)
function firmarArchivo(c, archivo) {
  if (c.tipo === 'azure') throw new Error('La versión portable no se firma con Azure desde este script: usa el instalador, o firma Lienzo.exe con las herramientas de Azure');
  const signtool = buscarSigntool();
  if (!signtool) throw new Error('No encuentro signtool.exe. Instala el «Windows SDK» (solo la parte «Signing Tools») o ejecuta antes «npm run instalador» una vez');
  const args = ['sign', '/fd', 'sha256', '/tr', c.sello, '/td', 'sha256'];
  if (c.editor) args.push('/d', 'Lienzo');
  if (c.tipo === 'almacen') { if (c.huella) args.push('/sha1', c.huella); else args.push('/n', c.nombre); }
  if (c.tipo === 'pfx') args.push('/f', c.archivo, '/p', c.clave);
  args.push(archivo);
  execFileSync(signtool, args, { stdio: ['ignore', 'pipe', 'pipe'] });
}

function describir(c) {
  if (!c) return 'sin firma digital (no hay firma.json)';
  if (c.tipo === 'almacen') return 'firmado con el certificado de Windows ' + (c.huella ? 'de huella ' + c.huella.slice(0, 8) + '…' : '«' + c.nombre + '»');
  if (c.tipo === 'pfx') return 'firmado con ' + path.basename(c.archivo);
  return 'firmado con Azure (' + c.cuenta + ' / ' + c.perfil + ')';
}

module.exports = { leerConfig, opcionesElectronBuilder, firmarArchivo, describir, buscarSigntool };
