import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { openProfile } from '../desktop/profile.cjs';
import { createRelay } from '../desktop/relay.cjs';
import { previewVdf, steamIds } from '../scripts/pc-build.mjs';

const catalog = Object.fromEntries(
  Object.keys(JSON.parse(readFileSync('src/data/achievements.json', 'utf8'))).map((k) => [
    k,
    'MOP13_' + k.toUpperCase(),
  ]),
);
const config = { appId: null, catalog };
const data = (credits, achievements = []) =>
  JSON.stringify({ version: 2, night: 2, credits, achievements, settings: { view: 'pov' } });
function temp(t) {
  const root = mkdtempSync(join(tmpdir(), 'mop13-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

test('El perfil local persiste y se recupera sin subir preferencias', (t) => {
  const root = temp(t);
  const local = openProfile(root, config, () => assert.fail('El cliente local no debe abrir Steam'));
  assert.equal(local.load().data, null);
  assert.ok(local.save(data(44)));
  assert.ok(local.save(data(55)));
  const file = join(root, 'MOP-13/Profiles/local/progress.json');
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).settings, undefined);
  assert.deepEqual(JSON.parse(openProfile(root, config).load().data), JSON.parse(data(55)));
  writeFileSync(file, '{');
  assert.equal(JSON.parse(openProfile(root, config).load().data).credits, 44);
  assert.equal(local.save(data(-1)), false);
  assert.equal(local.save('x'.repeat(1024 * 1024 + 1)), false);
  writeFileSync(file, '{"version":3}');
  assert.throws(() => openProfile(root, config), /reciente/);
  assert.equal(readFileSync(file, 'utf8'), '{"version":3}');
  writeFileSync(file, '{');
  writeFileSync(file + '.bak', 'no-json');
  assert.throws(() => openProfile(root, config), /recuperar/);
});

test('Steam simulado separa cuentas, reintenta fallos e ignora claves desconocidas', (t) => {
  const root = temp(t);
  const called = [];
  const profile = (steamId64, app = 7) =>
    openProfile(root, { appId: 7, catalog }, () => ({
      utils: { getAppId: () => app },
      localplayer: { getSteamId: () => ({ steamId64 }) },
      achievement: {
        isActivated: (k) => k === 'MOP13_CAZADOR',
        activate: (k) => {
          called.push(k);
          return called.length > 1;
        },
      },
    }));
  const first = 76561198000000001n;
  assert.throws(() => profile(first, 8));
  assert.throws(() => profile('../local'));
  const player = profile(first);
  assert.equal(player.load().local, false);
  const save = data(67, ['cazador', 'fregona_letal', 'fregona_letal', 'toString', 'mal']);
  player.save(save);
  player.save(save);
  player.save(save);
  assert.deepEqual(called, ['MOP13_FREGONA_LETAL', 'MOP13_FREGONA_LETAL']);
  assert.equal(profile(first + 1n).load().data, null);
  assert.equal(openProfile(root, config).load().data, null);
  assert.equal(JSON.parse(profile(first).load().data).credits, 67);
  assert.equal(new Set(Object.values(catalog)).size, 24);
});

test('La pasarela acepta solo los verbos y rutas del cooperativo', async () => {
  const calls = [];
  const { ws, relay } = createRelay('https://game.example/', (url, options) => {
    calls.push([url.href, options]);
    return Response.json({ ok: true });
  });
  assert.equal(ws, 'wss://game.example');
  assert.throws(() => createRelay('http://game.example/'));
  const call = (path, method = 'GET', body) => relay(new Request('mop://game/mp/' + path, { method, body }));
  const query = '?sid=' + 'a'.repeat(24);
  for (const path of [
    'open',
    'recv',
    'recv?sid=x',
    'ice?url=evil',
    'recv' + query + '&bad=1',
    'https://other.example/',
    'send' + query,
    'foo',
  ])
    assert.ok(!(await call(path)).ok);
  assert.equal(calls.length, 0);
  for (const [path, method, body] of [
    ['open', 'POST'],
    ['ice', 'GET'],
    ['send' + query, 'POST', '[]'],
    ['recv' + query, 'GET'],
    ['close' + query, 'POST'],
  ])
    assert.ok((await call(path, method, body)).ok);
  assert.equal(calls[2][1].body, '[]');
  assert.equal((await call('adviser')).status,400);
  assert.equal((await call('adviser'+query,'POST','{}')).status,400);
  assert.equal((await call('adviser','POST','x'.repeat(4097))).status,413);
  assert.ok((await call('adviser','POST','{}')).ok);
  assert.equal(calls.at(-1)[0],'https://game.example/mp/adviser');
  assert.equal(calls.at(-1)[1].headers['Content-Type'],'application/json');
  for (const [url, opts] of calls) {
    assert.ok(url.startsWith('https://game.example/mp/'));
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.credentials, 'omit');
  }
});

test('SteamPipe exige ambos identificadores y solo prepara una previsualización', () => {
  for (const [app, depot] of [
    ['', ''],
    ['abc', '23'],
    ['480', '481'],
    ['5', '5'],
    ['22', '4294967296'],
  ])
    assert.throws(() => steamIds({ MOP13_APP_ID: app, MOP13_DEPOT_ID: depot }));
  assert.match(previewVdf(), /MOP13_DEPOT_ID/);
  const preview = previewVdf(steamIds({ MOP13_APP_ID: '7', MOP13_DEPOT_ID: '8' }));
  assert.match(preview, /"Preview" "1"/);
  assert.doesNotMatch(preview, /SetLive|password|steam_appid/i);
});
