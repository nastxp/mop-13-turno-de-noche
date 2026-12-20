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
  for (const name of ['server.js', 'adviser.cjs', 'verify.cjs', 'release.json', 'package.json', 'dist', 'slides']) {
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
  for (const file of ['/server.js', '/release.json', '/package.json', '/slides/package.json']) {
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
