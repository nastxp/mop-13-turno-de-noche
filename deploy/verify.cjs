'use strict';
// hPanel ejecuta esto dentro de deploy/, incluso si no existe el repositorio padre.
const { readFileSync, statSync } = require('node:fs');
const { join } = require('node:path');
const { createHash } = require('node:crypto');
function assetsOf(root) {
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  const assets = [...html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)].map(m => m[1]);
  if (!assets.some(file => file.endsWith('.js')) || !assets.some(file => file.endsWith('.css'))) {
    throw Error('dist/index.html no contiene el juego compilado');
  }
  return assets;
}

// /healthz comprueba la entrada real y los recursos de arranque, sin volver a calcular los hashes.
function gameReady(root) {
  try {
    return assetsOf(root).every(file => {
      const stat = statSync(join(root, file));
      return stat.isFile() && stat.size > 0;
    });
  } catch {
    return false;
  }
}
module.exports = { gameReady };

function verify() {
  const files = require('./release.json');
  const assets = assetsOf(join(__dirname, 'dist'));
  for (const file of ['dist/index.html', 'slides/index.html', 'slides/composition/index.html',
    ...assets.map(asset => 'dist/' + asset)]) {
    if (!Object.hasOwn(files, file)) throw Error('Falta en release.json: ' + file);
  }
  for (const [file, hash] of Object.entries(files)) {
    const data = readFileSync(join(__dirname, file));
    if (!data.length || createHash('sha256').update(data).digest('hex') !== hash) {
      throw Error('Recurso incompleto o distinto: ' + file);
    }
  }
  return Object.keys(files).length;
}

if (require.main === module) {
  try {
    require('./adviser.cjs');
    const count = verify();
    console.log('MOP-13 · Juego y presentación verificados (' + count + ' archivos).');
  } catch (error) {
    console.error('MOP-13 · ' + error.message);
    console.error('Ejecuta npm run deploy:prepare en la raíz y publica la carpeta deploy/ completa.');
    process.exitCode = 1;
  }
}
