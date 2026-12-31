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

test('Cuatro clientes recuperan los puestos de invitado y anfitrión tras cortar el transporte', {timeout: 20000}, async t => {
  const {createServer} = await import('vite');
  const {spawn} = await import('node:child_process');
  const {once} = await import('node:events');
  const {setTimeout: delay} = await import('node:timers/promises');
  const vite = await createServer({configFile:false, appType:'custom',server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}});
  const server = spawn(process.execPath,['deploy/server.js'],{env:{...process.env,PORT:'0',HOST:'127.0.0.1'},stdio:['ignore','pipe','inherit']});
  const clients = [];
  t.after(async () => {
    for (const c of clients) c.leave();
    server.kill();
    await vite.close();
    delete globalThis.location;
    delete globalThis.window;
  });
  const [line] = await once(server.stdout,'data');
  globalThis.window = globalThis;
  globalThis.location = {href:line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0] + '/'};
  const {NetSession} = await vite.ssrLoadModule('/src/net/Net.ts');
  for(let i=0;i<5;i++) clients.push(new NetSession());
  const [host,a,b,c,extra] = clients;
  const look = {uniform:'base',hat:'none'};
  const {code} = await host.create('Luna',look);
  for (const [i,guest] of [a,b,c].entries()) await guest.join(code,'Equipo '+i,look);
  for (const peer of [host,a,b,c]) peer.inGame(true);
  await assert.rejects(extra.join(code,'Espera',look), /llena/);
  await delay(80);
  const until = async check => {
    for (let i=0;i<200 && !check();i++) await delay(20);
    assert.ok(check());
  };
  assert.equal(host.size,4);
  assert.equal([...host.peers.values()].some(p => p.ticket), false);
  const closed = [];
  for(const client of clients) client.onClosed = msg => closed.push(msg);
  for(const client of [b,host]) {
    const pid = client.pid, previous = client.ticket;
    const steps = [];
    client.onRecovery = n => steps.push(n);
    client.ws.close();
    await until(()=>steps.at(-1)===0);
    assert.equal(client.pid,pid);
    assert.notEqual(client.ticket,previous);
    assert.equal(client.size,4);
    assert.equal(client.isHost,client===host);
    assert.deepEqual(steps,[1,0]);
    await assert.rejects(extra.request({t:'resume',code,pid,ticket:previous}),/disponible/);
    const received = [];
    for(const peer of [a,b,c]) peer.onRx = d => received.push([peer.pid,d.tick]);
    host.onUp = (from,d) => host.sendTo('all',{tick:d.tick+from});
    b.sendUp({tick:20});
    await until(()=>received.length===3);
    assert.deepEqual(received.sort(),[[2,23],[3,23],[4,23]]);
  }
  assert.deepEqual(closed,[]);
  a.leave();
  await until(()=>host.size===3);
  assert.equal((await extra.join(code,'Relevo',look)).peers.length,4);
});
