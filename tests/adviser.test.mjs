import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request as httpRequest } from 'node:http';
import { once } from 'node:events';
import { createAdviser, runtimeConfig } from '../deploy/adviser.cjs';
import { invitation } from '../deploy/invitation.cjs';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const env = { OPENAI_API_KEY: 'test-key', MOP_AI_PILOT: 'solo-prueba-local', MOP_AI_CALLS: '1' };
const frame = {
  pressure: 'calma',
  health: 70,
  hull: 80,
  threat: 4,
  pests: 2,
  gravity: true,
  vacuum: 4,
  spray: 0,
  pairs: 1,
  actions: [
    { action: 'curar', role: 'medica', bond: 60, distance: 2, room: 'pasillo' },
    { action: 'esquivar', role: 'rata', bond: 0, distance: 4, room: 'puente' },
  ],
};
async function relay(t, opts, mock) {
  const server = createServer(createAdviser({ ...env, ...opts }, mock)).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return (data = frame, pass = env.MOP_AI_PILOT, headers = {}) =>
    fetch('http://127.0.0.1:' + server.address().port + '/mp/adviser', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ pass, frame: data }),
    });
}
const answer = (choice, tone = 'seco') =>
  Response.json({
    status: 'completed',
    output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ choice, tone }) }] }],
  });
test('Piloto cerrado sin credenciales separadas, modelo permitido y límite explícito', async (t) => {
  let calls = 0;
  for (const opts of [
    { OPENAI_API_KEY: '' },
    { MOP_AI_PILOT: '' },
    { MOP_AI_PILOT: 'sk-xxxxxxxxxxxxxxxx' },
    { OPENAI_API_KEY: env.MOP_AI_PILOT },
    { MOP_AI_CALLS: '' },
    { MOP_AI_CALLS: '501' },
    { MOP_AI_MODEL: 'otro' },
  ]) {
    const send = await relay(t, opts, () => calls++);
    assert.equal((await send()).status, 503);
  }
  assert.equal(calls, 0);
});
test('El piloto rechaza texto libre, órdenes desconocidas, permisos erróneos y exceso de cuota', async (t) => {
  const calls = [];
  const send = await relay(t, {}, async (url, init) => {
    calls.push({ url, init });
    return answer(1);
  });
  assert.equal((await send(frame, 'pase-invalido-000')).status, 401);
  assert.equal((await send(frame, undefined, { 'Content-Type': 'text/plain' })).status, 403);
  assert.equal((await send('x'.repeat(5000))).status, 413);
  for (const bad of [
    { name: 'jugador' },
    { health: -1 },
    { actions: [] },
    { actions: [frame.actions[0], { ...frame.actions[1], role: 'capitan' }] },
    { actions: [frame.actions[1], { ...frame.actions[0], action: 'constructor' }] },
    { actions: [...frame.actions, { ...frame.actions[0], name: 'x' }] },
  ])
    assert.equal((await send({ ...frame, ...bad })).status, 400);
  assert.equal(calls.length, 0);
  const ok = await send();
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { choice: 1, tone: 'seco' });
  assert.equal((await send()).status, 429);
  assert.equal(calls.length, 1);
  const { url, init } = calls[0],
    b = JSON.parse(init.body);
  assert.equal(url, 'https://api.openai.com/v1/responses');
  assert.equal(b.store, false);
  assert.equal(b.model, 'gpt-6-luna');
  assert.equal(b.text.format.strict, true);
  assert.deepEqual(JSON.parse(b.input), frame);
  assert.ok(!init.body.includes(env.MOP_AI_PILOT) && !init.body.includes(env.OPENAI_API_KEY));
});
test('Terra, rechazo de instrucciones no válidas e indisponibilidad del proveedor', async (t) => {
  for (const [i, result] of [
    answer(5),
    answer(1, 'otro'),
    Response.json({ status: 'incomplete' }),
    new Response('error', { status: 503 }),
    null,
    answer(0, 'amable'),
  ].entries()) {
    let model;
    const send = await relay(t, { MOP_AI_MODEL: 'gpt-6.1-terra' }, async (url, init) => {
      model = JSON.parse(init.body).model;
      if (!result) throw new Error('test-key');
      return result;
    });
    const res = await send();
    assert.equal(model, 'gpt-6.1-terra');
    if (res.status === 200) assert.deepEqual(await res.json(), { choice: 0, tone: 'amable' });
    else {
      assert.equal(res.status, 502);
      assert.deepEqual(await res.json(), {});
    }
    assert.equal(res.status, i === 5 ? 200 : 502);
  }
});
test('El aviso privado de configuración identifica campos sin mostrar valores ni consultar la API', () => {
  const warnings = [];
  const report = line => warnings.push(line);
  const offline = () => assert.fail('No debe consultar al proveedor al arrancar');
  createAdviser(env, offline, report);
  assert.deepEqual(warnings, []);
  createAdviser({ ...env, MOP_AI_MODEL: 'modelo-prueba-privada', MOP_AI_CALLS: '0' }, offline, report);
  createAdviser({ ...env, OPENAI_API_KEY: '  ', MOP_AI_PILOT: '   ' }, offline, report);
  assert.deepEqual(warnings, [
    'MOP-13 · Piloto IA desactivado. Revisa MOP_AI_MODEL, MOP_AI_CALLS',
    'MOP-13 · Piloto IA desactivado. Revisa OPENAI_API_KEY, MOP_AI_PILOT',
  ]);
});

test('Invitación privada limitada al dominio y compartida entre procesos, sin gastar al comprobarla', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'mop-invite-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const pass = randomBytes(32).toString('base64url');
  const digest = createHash('sha256').update(pass).digest('hex');
  const grant = { origin: 'https://test.example', passSHA256: digest, attempts: 1 };
  let used = 0;
  const logs = [];
  const provider = async (_url, init) => {
    used++;
    assert.ok(!init.body.includes(pass));
    return answer(1);
  };
  const make = async (options = {}, folder = dir) => {
    const server = createServer(createAdviser(
      { OPENAI_API_KEY: 'test-key', ...options }, provider, message => logs.push(message),
      invitation(grant, folder),
    )).listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => server.close());
    // HTTP local con cabeceras explícitas para simular el proxy de producción.
    return (args, origin = grant.origin, host = 'test.example') => new Promise((resolve, reject) => {
      const req = httpRequest({
        hostname: '127.0.0.1', port: server.address().port, path: '/mp/adviser', method: 'POST',
        headers: { Host: host, Origin: origin, 'Content-Type': 'application/json' },
      }, res => {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => resolve([res.statusCode, JSON.parse(body)]));
      });
      req.on('error', reject);
      req.end(JSON.stringify(args));
    });
  };
  const send = await make();
  const second = await make();
  assert.deepEqual(await send({ pass, check: true }), [200, { model: 'gpt-6-luna', limit: 1 }]);
  assert.deepEqual(await send({ pass: digest, frame }), [401, {}]);
  assert.deepEqual(await send({ pass, frame }, 'https://otro.example'), [401, {}]);
  assert.deepEqual(await send({ pass, check: true }, 'https://otro.example'),
    [403, { error: 'origin', address: true, source: false }]);
  assert.equal((await send({ pass, check: true }, grant.origin, 'test.example:443'))[0], 200);
  assert.deepEqual(await send({ pass, frame }, grant.origin, 'otro.example'), [401, {}]);
  assert.deepEqual(await send({ pass, frame: {} }), [400, {}]);
  const absent = await make({ OPENAI_API_KEY: '' });
  assert.deepEqual(await absent({ check: true }), [503, {}]);
  assert.deepEqual(await absent({ check: true, pass }), [503, { missing: ['OPENAI_API_KEY'] }]);
  const disabled = await make({ MOP_AI_CALLS: '0' });
  assert.equal((await disabled({ pass, frame }))[0], 503);
  const override = await make(env);
  assert.deepEqual(await override({ pass, frame }), [401, {}]);
  assert.equal((await override({ pass: env.MOP_AI_PILOT, check: true }))[0], 200);
  const missingKey = await make({ ...env, OPENAI_API_KEY: '' });
  assert.deepEqual(await missingKey({ pass, check: true }), [503, {}]);
  assert.deepEqual(await missingKey({ pass: env.MOP_AI_PILOT, check: true }),
    [503, { missing: ['OPENAI_API_KEY'] }]);
  const badPass = await make({ ...env, MOP_AI_PILOT: '' });
  assert.deepEqual(await badPass({ pass: '', check: true }), [503, {}]);
  const exposed = await make({ ...env, MOP_AI_PILOT: 'sk-test-0000000000000' });
  assert.deepEqual(await exposed({ pass: 'sk-test-0000000000000', check: true }), [503, {}]);
  assert.equal(used, 0);
  assert.deepEqual(readdirSync(dir), []);
  const results = await Promise.all([send({ pass, frame }), second({ pass, frame })]);
  assert.deepEqual(results.map(r => r[0]).sort(), [200, 429]);
  assert.equal(used, 1);
  const restart = await make();
  assert.deepEqual(await restart({ pass, frame }), [429, {}]);
  const closed = await make({}, join(dir, '.mop-quota', digest.slice(0, 16), '1'));
  assert.equal((await closed({ pass, frame }))[0], 503);
  assert.equal(used, 1);
  assert.ok(!logs.join(' ').includes(pass));
  assert.equal(invitation({ ...grant, attempts: 0 }, dir), null);
  assert.equal(invitation({ ...grant, passSHA256: 'bad' }, dir), null);
  assert.equal(invitation(null, dir), null);
});

test('El piloto usa únicamente la configuración privada de la aplicación Node en ejecución', t => {
  const dir = mkdtempSync(join(tmpdir(), 'mop-env-'));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const root = join(dir, 'nodejs');
  const app = join(root, 'deploy');
  const web = join(dir, 'public_html');
  mkdirSync(app, { recursive: true });
  mkdirSync(web);
  writeFileSync(join(web, '.env'), 'OPENAI_API_KEY=public-ignored');
  assert.equal(runtimeConfig({}, web).OPENAI_API_KEY, undefined);
  assert.equal(runtimeConfig({}, app).OPENAI_API_KEY, undefined);
  writeFileSync(join(root, '.env'), 'OPENAI_API_KEY="test-host"\nHOST=unused\nMOP_AI_CALLS=0');
  writeFileSync(join(app, '.env'), 'OPENAI_API_KEY=test-child');
  const config = runtimeConfig({}, app);
  assert.equal(config.OPENAI_API_KEY, 'test-host');
  assert.equal(config.MOP_AI_CALLS, '0');
  assert.equal(config.HOST, undefined);
  assert.equal(runtimeConfig({ OPENAI_API_KEY: 'primary' }, root).OPENAI_API_KEY, 'primary');
  rmSync(join(root, '.env'));
  assert.equal(runtimeConfig({}, app).OPENAI_API_KEY, 'test-child');
});
