import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { NtExecutable, NtExecutableResource, Resource } from 'resedit';
import assert from 'node:assert/strict';

function walk(dir, base = '') {
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((f) => {
      if (f.isSymbolicLink()) throw Error('Enlace no admitido en el depot.');
      const name = base + f.name;
      return f.isDirectory() ? walk(join(dir, f.name), name + '/') : [name];
    })
    .sort();
}
function digest(root, file) {
  return createHash('sha256')
    .update(readFileSync(join(root, file)))
    .digest('hex');
}
export function inventory(root, out) {
  const entries = walk(root);
  for (const name of entries) {
    if (
      /(^|\/)(steam_appid\.txt|progress\.json.*|settings\.json.*|\.env.*|\.git|default_app\.asar|config\.vdf|ssfn\d*|.*\.(?:pfx|pem|tgz|zip|log|bak|tmp|key|pdb))$/i.test(
        name,
      )
    )
      throw Error('Archivo ajeno al depot: ' + name);
  }
  const result = Object.fromEntries(entries.map((f) => [f, digest(root, f)]));
  if (out) writeFileSync(out, JSON.stringify(result, null, 2) + '\n');
  return result;
}
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
export function inspect(root, mode) {
  assert.ok(['steam', 'stage', 'windows'].includes(mode), 'Selecciona steam, stage o windows.');
  const content = join(root, 'content'),
    files = inventory(content);
  assert.deepEqual(files, json(join(root, 'manifest.json')), 'Los archivos difieren del inventario de la compilación.');
  const prefix = 'resources/app/';
  for (const f of [
    'MOP-13.exe',
    'MOP-13_wer.dll',
    'LICENSE',
    'LICENSES.chromium.html',
    ...[
      'main.cjs',
      'steam.cjs',
      'profile.cjs',
      'preload.cjs',
      'relay.cjs',
      'icon.png',
      'game/index.html',
      'licenses/three.txt',
    ].map((f) => prefix + f),
  ])
    assert.ok(files[f], 'Falta ' + f);
  const app = join(content, prefix),
    settings = json(join(app, 'runtime.json'));
  for (const f of json(join(app, 'files.json'))) assert.ok(files[prefix + 'game/' + f], 'Falta recurso ' + f);
  const exe = readFileSync(join(content, 'MOP-13.exe'));
  assert.equal(exe.readUInt16LE(exe.readUInt32LE(60) + 4), 0x8664);
  const res = NtExecutableResource.from(NtExecutable.from(exe));
  const vi = Resource.VersionInfo.fromEntries(res.entries)[0].getStringValues({ lang: 1033, codepage: 1200 });
  assert.equal(vi.ProductName, 'MOP-13');
  assert.equal(vi.OriginalFilename, 'MOP-13.exe');
  assert.equal(Resource.IconGroupEntry.fromEntries(res.entries)[0].icons.length, 7);
  const integrated = mode !== 'windows';
  assert.equal(!!files['steam_api64.dll'], integrated);
  const native = prefix + 'node_modules/steamworks.js/';
  assert.equal(!!files[native + 'dist/win64/steamworksjs.win32-x64-msvc.node'], integrated);
  const labels = Object.values(settings.catalog);
  assert.equal(new Set(labels).size, 24);
  if (mode !== 'steam') assert.equal(settings.appId, null);
  if (integrated) {
    assert.equal(settings.staging, mode === 'stage');
    for (const f of ['index.js', 'LICENSE', 'package.json']) assert.ok(files[native + f]);
    for (const name of labels)
      for (const suffix of ['', '_locked']) {
        const data = readFileSync(join(root, 'logros', name + suffix + '.png'));
        assert.equal(data.readUInt32BE(16), 256);
        assert.equal(data.readUInt32BE(20), 256);
      }
    for (const language of ['spanish', 'english']) {
      const tokens = readFileSync(join(root, 'richpresence_' + language + '.txt'), 'utf8');
      assert.ok(tokens.includes('"' + language + '"\r\n  {\r\n    "tokens"'));
      for (const key of ['menu', 'workshop', 'solo', 'daily', 'coop', 'report', 'lobby'])
        assert.ok(tokens.includes('"#MOP13_' + key + '"'));
    }
    const preview = readFileSync(join(root, 'scripts/app_preview.vdf'), 'utf8');
    assert.match(preview, /"Preview"\s+"1"/);
    assert.doesNotMatch(preview, /SetLive|password/i);
    const target = join(root, 'scripts/app_upload.vdf');
    if (mode === 'steam') {
      const { appId, depotId } = settings;
      for (const id of [appId, depotId]) assert.ok(Number.isInteger(id) && id > 0 && id <= 0xffffffff && id !== 480);
      assert.notEqual(appId, depotId);
      assert.ok(preview.includes('"AppID" "' + appId + '"') && preview.includes('"' + depotId + '"'));
      const upload = readFileSync(target, 'utf8');
      assert.equal(upload, preview.replace('  "Preview" "1"\n', '').replace('comprobacion', 'beta privada'));
      assert.doesNotMatch(upload, /SetLive|MOP13_.*_ID|Preview/i);
    } else {
      assert.match(preview, /MOP13_APP_ID/);
      assert.ok(!existsSync(target));
    }
  }
  console.log(
    `Revisión local correcta · ${mode} · ${Object.keys(files).length} archivos · ${labels.length} logros · ${vi.ProductVersion}`,
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2] ?? 'steam';
  if (!['steam', 'stage', 'windows'].includes(mode)) throw Error('Modo de compilación desconocido');
  inspect(resolve('dist-pc', mode), mode);
}
