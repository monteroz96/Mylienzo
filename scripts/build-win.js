'use strict';
// Crea la versión de Windows de Lienzo lista para usar: dist\Lienzo-win-x64\Lienzo.exe (y un .zip para compartirla).
// Usa el Electron que ya está instalado en node_modules, así que no descarga nada.
// Uso:  npm run dist        (o doble clic en «Crear ejecutable.bat»)
//       npm run dist -- --sin-zip   para no crear el .zip

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, execSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const electronDist = path.join(root, 'node_modules', 'electron', 'dist');
const outName = 'Lienzo-win-x64';
const out = path.join(process.env.LIENZO_SALIDA ? path.resolve(process.env.LIENZO_SALIDA) : path.join(root, 'dist'), outName);
const firma = require('./firma.js');
const firmaCfg = firma.leerConfig(); // null = sin firma
const appDir = path.join(out, 'resources', 'app');
const noZip = process.argv.includes('--sin-zip');

const log = (m) => console.log('  ' + m);
const size = (p) => {
  let n = 0;
  const walk = (q) => { const st = fs.statSync(q); if (st.isDirectory()) for (const f of fs.readdirSync(q)) walk(path.join(q, f)); else n += st.size; };
  walk(p);
  return (n / 1048576).toFixed(0) + ' MB';
};

if (process.platform !== 'win32') console.warn('Aviso: este script está pensado para crear la versión de Windows desde Windows.');
if (!fs.existsSync(path.join(electronDist, 'electron.exe'))) {
  console.error('No encuentro node_modules\\electron\\dist\\electron.exe. Ejecuta primero «npm install».');
  process.exit(1);
}

console.log(`\nCreando Lienzo ${pkg.version} para Windows…`);

// 1) Copia limpia de Electron
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.cpSync(electronDist, out, { recursive: true });
fs.rmSync(path.join(out, 'resources', 'default_app.asar'), { force: true });
fs.renameSync(path.join(out, 'electron.exe'), path.join(out, 'Lienzo.exe'));
log('Electron copiado y renombrado a Lienzo.exe');

// 2) Archivos de la aplicación
fs.mkdirSync(appDir, { recursive: true });
for (const f of ['main.js', 'preload.js', 'stt-worker.js', 'index.html', 'css', 'js', 'build/icon.png']) {
  fs.cpSync(path.join(root, f), path.join(appDir, f), { recursive: true });
}
const appPkg = { name: pkg.name, productName: 'Lienzo', version: pkg.version, description: pkg.description, main: 'main.js', private: true };
fs.writeFileSync(path.join(appDir, 'package.json'), JSON.stringify(appPkg, null, 2));
log('Código de la aplicación copiado');

// 3) Solo las dependencias que necesita la app (sin Electron ni las herramientas de desarrollo)
let list = execSync('npm ls --omit=dev --all --parseable', { cwd: root, encoding: 'utf8' })
  .split(/\r?\n/).map((s) => s.trim()).filter((s) => s && path.resolve(s) !== root);
list = [...new Set(list)].filter((p) => !/[\\/]@types[\\/]/.test(p));
for (const src of list) {
  const rel = path.relative(root, src);
  if (!rel.startsWith('node_modules')) continue;
  fs.cpSync(src, path.join(appDir, rel), {
    recursive: true,
    // Binarios de otros sistemas y de procesadores ARM: no hacen falta en Windows de 64 bits
    filter: (p) => !/[\\/]onnxruntime-node[\\/]bin[\\/]napi-v\d+[\\/](darwin|linux|win32[\\/]arm64)/.test(p),
  });
}
log(`${list.length} dependencias copiadas`);

// 3b) Firma digital de Lienzo.exe (si hay certificado en firma.json)
if (firmaCfg) {
  firma.firmarArchivo(firmaCfg, path.join(out, 'Lienzo.exe'));
  log('Lienzo.exe ' + firma.describir(firmaCfg));
} else {
  log('Lienzo.exe sin firma digital (no hay firma.json)');
}

// 4) Script para que el doble clic en los proyectos abra este Lienzo.exe
fs.copyFileSync(path.join(root, 'Asociar archivos de Lienzo.ps1'), path.join(out, 'Asociar archivos de Lienzo.ps1'));

// 5) Leeme
fs.writeFileSync(path.join(out, 'LEEME.txt'), [
  `Lienzo ${pkg.version} — editor de imágenes, video y animación`,
  '',
  'Para abrirlo: doble clic en Lienzo.exe (no hace falta instalar nada).',
  'Puedes copiar esta carpeta completa a otro equipo con Windows de 64 bits o a una memoria USB.',
  'Para crear un acceso directo: clic derecho en Lienzo.exe › Enviar a › Escritorio (crear acceso directo).',
  'Para que el doble clic en los proyectos (.lienzoa, .lienzov, .lienzo) los abra en Lienzo, ejecuta una vez:',
  '  clic derecho en «Asociar archivos de Lienzo.ps1» › Ejecutar con PowerShell',
  '',
  'Los modelos de reconocimiento de voz (subtítulos) se descargan la primera vez que se usan',
  'y se guardan en %APPDATA%\\lienzo\\models.',
  '',
].join('\r\n'));

console.log(`\nListo: ${path.relative(root, path.join(out, 'Lienzo.exe'))}  (${size(out)})`);

// 6) Zip para compartir
if (!noZip && process.platform === 'win32') {
  const zip = path.join(path.dirname(out), `${outName}.zip`);
  fs.rmSync(zip, { force: true });
  console.log('Comprimiendo en un .zip para compartir (tarda un poco)…');
  // tar.exe viene con Windows 10/11 y crea .zip; Compress-Archive falla con archivos de fecha anterior a 1980
  const tar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
  execFileSync(tar, ['-a', '-c', '-f', path.basename(zip), path.basename(out)], { cwd: path.dirname(out), stdio: 'inherit' });
  console.log(`Zip: ${path.relative(root, zip)}  (${size(zip)})`);
}
console.log('');
