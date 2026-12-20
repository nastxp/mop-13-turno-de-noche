'use strict';
// Comprobar la entrada desde el directorio seleccionado en hPanel. Solo loopback.
// Este proceso termina con el build. No utiliza los secretos del servidor real.
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

async function check() {
  const entry = resolve(process.argv[2] || 'server.js');
  process.env.HOST = '127.0.0.1';
  process.env.PORT = '0';
  // Datos de prueba, sin enviar una sola solicitud al proveedor.
  process.env.OPENAI_API_KEY = 'test-only';
  process.env.MOP_AI_PILOT = 'mop-probe-standalone';
  process.env.MOP_AI_CALLS = '1';
  delete process.env.MOP_AI_MODEL;
  const { default: server } = await import(pathToFileURL(entry).href);
  try {
    if (!server.listening) await once(server, 'listening');
    const { port, address } = server.address();
    assert.equal(address, '127.0.0.1');
    const base = 'http://127.0.0.1:' + port;
    const get = (path, method = 'GET') => fetch(base + path, { method, redirect: 'error', signal: AbortSignal.timeout(5000) });
    const status = await get('/healthz');
    assert.equal(status.status, 200, 'No está disponible el cliente');
    assert.equal(status.headers.get('x-mop-runtime'), 'express', 'Falta Express. Instala las dependencias con npm ci.');
    assert.equal(await status.text(), 'ok · salas 0');
    const home = await get('/');
    assert.equal(home.status, 200);
    assert.match(await home.text(), /src="\.\/assets\/index-[^"]+\.js"/);
    const denied = await fetch(base + '/mp/adviser', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
      redirect: 'error', signal: AbortSignal.timeout(5000),
    });
    assert.equal(denied.status, 401, 'El piloto debe rechazar una petición sin pase');
    assert.deepEqual(await denied.json(), {});
    const session = await get('/mp/open', 'POST');
    assert.equal(session.status, 200);
    const { sid } = await session.json();
    assert.match(sid, /^[0-9a-f]{24}$/);
    const close = await get('/mp/close?sid=' + sid, 'POST');
    assert.equal(close.status, 200);
    assert.equal((await close.json()).ok, true);
    console.log('MOP-13 · Express OK · server.js · portada, /healthz y sesión de sala verificadas.');
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

const limit = setTimeout(() => {
  console.error('MOP-13 · Se agotó el tiempo de arranque.');
  process.exit(1);
}, 20000);
check().catch(error => {
  console.error('MOP-13 · Error de arranque:', error.message);
  process.exitCode = 1;
}).finally(() => clearTimeout(limit));
