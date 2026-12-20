import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('Hostinger desde deploy aislado, enlaces de sala y detección de recursos ausentes', { timeout: 30000 }, async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'mop13-deploy-'));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  for (const name of ['server.js', 'adviser.cjs', 'invitation.cjs', 'pilot.json', 'verify.cjs', 'release.json', 'package.json', 'package-lock.json', 'dist', 'slides']) {
    cpSync(join('deploy', name), join(cwd, name), { recursive: true });
  }
  const verify = () => spawnSync(process.execPath, ['verify.cjs'], { cwd, encoding: 'utf8' });
  const result = verify();
  assert.equal(result.status, 0, result.stderr);
  const bind = createServer().listen(0, '127.0.0.1');
  await once(bind, 'listening');
  const port = bind.address().port;
  await new Promise(resolve => bind.close(resolve));
  const server = spawn(process.execPath, ['server.js'], {
    cwd, env: { HOST: '127.0.0.1', PORT: String(port), NODE_ENV: 'production' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  t.after(() => server.kill());
  await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(() => { throw Error('Falló el arranque en deploy/'); }),
  ]);
  const get = path => fetch('http://127.0.0.1:' + port + path, { signal: AbortSignal.timeout(6000) });
  const home = await get('/dist/?sala=ABCDE');
  assert.equal(home.status, 200);
  assert.equal(home.url, 'http://127.0.0.1:' + port + '/?sala=ABCDE');
  const html = await home.text();
  const entry = html.match(/src="\.\/(assets\/index-[^"]+\.js)"/)[1];
  assert.match((await get('/' + entry)).headers.get('content-type'), /javascript/);
  assert.equal((await get('/healthz')).status, 200);
  assert.equal((await get('/slides/')).status, 200);
  assert.equal((await get('/slides/composition/')).status, 200);
  for (const file of ['/server.js', '/release.json', '/package.json', '/pilot.json', '/invitation.cjs', '/slides/package.json']) {
    assert.equal((await get(file)).status, 404);
  }
  const js = join(cwd, 'dist', entry);
  const bytes = readFileSync(js);
  writeFileSync(js, bytes.subarray(0, 100));
  assert.equal(verify().status, 1, 'Debe rechazar recursos truncados');
  rmSync(js);
  assert.equal(verify().status, 1);
  assert.equal((await get('/healthz')).status, 503);
  writeFileSync(js, bytes);
  assert.equal((await get('/healthz')).status, 200);
  rmSync(join(cwd, 'dist', 'index.html'));
  assert.equal((await get('/healthz')).status, 503);
  assert.equal(verify().status, 1);
});

// LiteSpeed carga el archivo de entrada con require() desde un directorio diferente.
// El entorno de ejecución de Hostinger se comprueba sin node_modules ni el código de Vite.
for (const standalone of [false, true]) {
  const name = standalone ? 'deploy' : 'repositorio completo';
  test('Hostinger carga nodejs/server.js desde ' + name, { timeout: 30000 }, async (t) => {
    const cwd = mkdtempSync(join(tmpdir(), 'mop13-hpanel-'));
    const app = join(cwd, 'hbuilds', 'current', 'nodejs');
    const target = standalone ? app : join(app, 'deploy');
    for (const file of ['server.js', 'package.json', 'adviser.cjs', 'invitation.cjs', 'pilot.json', 'verify.cjs', 'release.json', 'dist', 'slides']) {
      cpSync(join('deploy', file), join(target, file), { recursive: true });
    }
    if (!standalone) {
      for (const file of ['package.json', 'server.js']) cpSync(file, join(app, file));
    }
    writeFileSync(join(app, '.env'), 'OPENAI_API_KEY=test-only-private-env\nMOP_AI_CALLS=0\n');
    const loader = join(cwd, 'lsnode.cjs');
    writeFileSync(loader, "require(process.argv[2]);\n");
    const bind = createServer().listen(0, '127.0.0.1');
    await once(bind, 'listening');
    const port = bind.address().port;
    await new Promise(resolve => bind.close(resolve));
    const child = spawn(process.execPath, [loader, join(app, 'server.js')], {
      cwd, env: {
        NODE_ENV: 'production', HOST: '127.0.0.1', PORT: String(port),
        MOP_AI_PILOT: 'test-only-local-pass', MOP_AI_CALLS: '1',
      },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    t.after(async () => {
      if (child.exitCode === null && child.signalCode === null) {
        const exit = once(child, 'exit');
        child.kill();
        await exit;
      }
      rmSync(cwd, { force: true, recursive: true });
    });
    await Promise.race([
      once(child.stdout, 'data'),
      once(child, 'exit').then(() => { throw Error('No se pudo cargar nodejs/server.js'); }),
    ]);
    const get = (path, opts) => fetch('http://127.0.0.1:' + port + path, { signal: AbortSignal.timeout(6000), ...opts });
    const home = await get('/');
    assert.equal(home.status, 200);
    assert.match(await home.text(), /src="\.\/assets\/index-[^"]+\.js"/);
    assert.equal((await get('/healthz')).status, 200);
    assert.equal((await get('/slides/')).status, 200);
    assert.ok(Array.isArray((await (await get('/mp/ice')).json()).iceServers));
    const probe = await get('/mp/adviser', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(probe.status, 401);
    assert.deepEqual(await probe.json(), {});
    assert.equal((await get('/server.js')).status, 404);
    assert.equal((await get('/deploy/server.js')).status, 404);
    for (const file of ['/.env', '/deploy/.env', '/deploy/dist/.env']) {
      const response = await get(file);
      assert.doesNotMatch(await response.text(), /test-only-private-env/);
    }
  });
}

test('La prueba local valida la entrada Express real y falla con una ruta ausente', () => {
  const run = (entry) => spawnSync(process.execPath, ['deploy/smoke.cjs', entry], {
    timeout: 25000,
    encoding: 'utf8',
    env: { ...process.env, HOST: '192.0.2.9', PORT: '65536', OPENAI_API_KEY: 'never-log-this' },
  });
  for (const entry of ['server.js', 'deploy/server.js']) {
    const result = run(entry);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Express OK/);
    assert.doesNotMatch(result.stdout + result.stderr, /never-log-this/);
  }
  assert.notEqual(run('entrada-ausente.cjs').status, 0);
});

test('El empaquetado de Hostinger verifica Express sin abrir puertos ni consultar la red', () => {
  const script = `
    require('node:net').Server.prototype.listen = () => { throw Error('sin listener'); };
    global.fetch = () => { throw Error('sin red'); };
    process.argv = [process.execPath, require.resolve('./deploy/verify.cjs'), '--hostinger'];
    require('node:module').runMain();
  `;
  const result = spawnSync(process.execPath, ['-e', script], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const marker = JSON.parse(readFileSync('deploy/dist/mop-version.json', 'utf8'));
  assert.match(marker.build, /^[a-f0-9]{16}$/);
  assert.ok(result.stdout.includes('Express preparado') && result.stdout.includes(marker.build));
});
