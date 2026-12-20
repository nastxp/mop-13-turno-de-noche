import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createAdviser } from '../deploy/adviser.cjs';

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
