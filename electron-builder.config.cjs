'use strict';
// Configuración del instalador (npm run instalador). Parte del bloque "build" de package.json
// y añade la firma digital si hay un certificado configurado en firma.json (ver scripts/firma.js).

const pkg = require('./package.json');
const firma = require('./scripts/firma.js');

const cfg = structuredClone(pkg.build);
const c = firma.leerConfig();
if (c) {
  Object.assign(cfg.win, firma.opcionesElectronBuilder(c));
  cfg.forceCodeSigning = true; // si se configuró la firma y falla, que no salga un instalador sin firmar
}
// Para pruebas: carpeta de salida distinta (no pisa el instalador publicado)
if (process.env.LIENZO_SALIDA) cfg.directories = { ...cfg.directories, output: process.env.LIENZO_SALIDA };

console.log('\n  Lienzo ' + pkg.version + ': ' + firma.describir(c) + '\n');
module.exports = cfg;
