'use strict';
// Verificación de solo lectura. No usa las credenciales de los jugadores ni la API de pago.
const { buildId } = require('./verify.cjs');

async function check(origin) {
  const expected = buildId();
  const read = async (path) => {
    const response = await fetch(new URL(path + '?v=' + expected, origin), {
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000),
    });
    const data = (response.headers.get('content-type') || '').includes('application/json')
      ? await response.json() : null;
    return { status: response.status, headers: response.headers, data };
  };
  const [web, health, ice] = await Promise.all([
    read('/deploy/dist/mop-version.json'), read('/healthz'), read('/mp/ice'),
  ]);
  const runtime = health.headers.get('x-mop-build');
  const current = web.status === 200 && web.data?.build === expected;
  console.log('MOP-13 · Versión esperada ' + expected);
  console.log('Cliente · HTTP ' + web.status + (current ? ' · actualizado' : ' · versión sin confirmar'));
  console.log('Servidor · HTTP ' + health.status + (runtime === expected ? ' · actualizado' : ' · versión sin confirmar'));
  console.log('Salas · /mp/ice · HTTP ' + ice.status);
  if (!current || runtime !== expected || health.status !== 200 || ice.status !== 200 ||
      !Array.isArray(ice.data?.iceServers)) {
    throw Error(current ? 'La web está publicada pero falta verificar el servidor de esa versión.' :
      'No se pudo confirmar la publicación. Revisa la implementación activa y su registro de compilación.');
  }
}
if (require.main === module) {
  check(process.argv[2] || 'https://khaki-elk-914724.hostingersite.com/').catch(error => {
    console.error('MOP-13 · ' + error.message);
    process.exitCode = 1;
  });
}
module.exports = { check };
