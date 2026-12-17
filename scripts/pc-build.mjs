import { readFileSync, writeFileSync, cpSync, copyFileSync, mkdirSync, rmSync, renameSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { activity } from '../desktop/steam.cjs';
import { brand } from './windows-resources.mjs';
import { exportArt } from './steam-art.mjs';
import { inventory, inspect } from './steam-check.mjs';

const runtimeHash = '79952d052efe63056a11e868b1261585222a2bad42591d92ee90e7c0e10d1178';
const nativeHash =
  '3b94d346ceee70246a978200fe461421061e8214ec5ea7f7ac09bcd6c0b6d910c8776eb82d062a423b9a304512a8beb42392dd50b886bb45b6fc0f990dc28128';
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));

export function steamIds(env) {
  function id(value, name) {
    if (!/^[1-9]\d{0,9}$/.test(value) || Number(value) > 0xffffffff)
      throw Error('Se necesita ' + name + ' asignado por Valve.');
    return Number(value);
  }
  const app = id(env.MOP13_APP_ID, 'el App ID');
  const depot = id(env.MOP13_DEPOT_ID, 'el Depot ID de Windows');
  if (app === depot || app === 480 || depot === 480)
    throw Error('Usa identificadores propios y distintos para la aplicación y el depot.');
  return { app, depot };
}

export function previewVdf(ids) {
  return `"AppBuild"
{
  "AppID" "${ids?.app ?? 'MOP13_APP_ID'}"
  "Desc" "MOP-13 - comprobacion Windows x64"
  "Preview" "1"
  "BuildOutput" "..\\output"
  "ContentRoot" "..\\content"
  "Depots"
  {
    "${ids?.depot ?? 'MOP13_DEPOT_ID'}"
    {
      "FileMapping"
      {
        "LocalPath" "*"
        "DepotPath" "."
        "recursive" "1"
      }
    }
  }
}
`;
}

function kit(root, ids) {
  const scripts = join(root, 'scripts');
  mkdirSync(scripts, { recursive: true });
  mkdirSync(join(root, 'output'), { recursive: true });
  const catalog = json('dist-desktop/runtime.json').catalog;
  const labels = json('src/data/achievements.json');
  if (new Set(Object.values(catalog)).size !== Object.keys(labels).length)
    throw Error('Catálogo de logros incoherente.');
  exportArt(root, catalog);
  ['spanish', 'english'].forEach((lang, i) => {
    const rows = Object.entries(activity)
      .map(([k, text]) => `      "#MOP13_${k}" "${text[i]}"`)
      .join('\r\n');
    writeFileSync(
      join(root, `richpresence_${lang}.txt`),
      `"lang"\r\n{\r\n  "${lang}"\r\n  {\r\n    "tokens"\r\n    {\r\n${rows}\r\n    }\r\n  }\r\n}\r\n`,
    );
  });
  const en = json('desktop/achievements.en.json');
  for (const key of Object.keys(catalog))
    if (en[key]?.length !== 2 || en[key].some((t) => !t.trim())) throw Error('Falta el logro en inglés ' + key);
  const fields = [
    ['API Name', 'Nombre ES', 'Descripción ES', 'Name EN', 'Description EN'],
    ...Object.entries(catalog).map(([k, api]) => [api, labels[k].name, labels[k].desc, ...en[k]]),
  ];
  writeFileSync(
    join(root, 'logros.csv'),
    '\uFEFF' +
      fields.map((row) => row.map((field) => '"' + field.replaceAll('"', '""') + '"').join(',')).join('\r\n') +
      '\r\n',
  );
  writeFileSync(join(scripts, 'app_preview.vdf'), previewVdf(ids));
  if (ids)
    writeFileSync(
      join(scripts, 'app_upload.vdf'),
      previewVdf(ids).replace('  "Preview" "1"\n', '').replace('comprobacion', 'beta privada'),
    );
  copyFileSync('desktop/README.md', join(root, 'LEEME.md'));
  for (const name of ['FICHA.md', 'VALIDACION.md']) copyFileSync(join('desktop', name), join(root, name));
}

function checked(file, sum, name) {
  if (!file || !existsSync(file)) throw Error('Indica la ruta local de ' + name);
  const digest = createHash(sum.length === 64 ? 'sha256' : 'sha512')
    .update(readFileSync(file))
    .digest('hex');
  if (digest !== sum) throw Error('Huella incorrecta para ' + name);
  return resolve(file);
}

function build([mode, zip, tgz]) {
  if (!['windows', 'steam', 'stage', 'kit'].includes(mode)) throw Error('Modo esperado windows, steam, stage o kit.');
  const ids = mode === 'steam' ? steamIds(process.env) : null;
  const root = resolve('dist-pc', mode);
  const content = join(root, 'content');
  if (mode === 'kit') return kit(root, null);
  const runtime = checked(zip, runtimeHash, 'electron-v45.8.1-win32-x64.zip');
  const binding = (ids || mode === 'stage') && checked(tgz, nativeHash, 'steamworks.js-0.4.0.tgz');
  const config = json('dist-desktop/runtime.json');
  if (config.appId !== null || !config.server.startsWith('https://') || existsSync('dist-desktop/node_modules'))
    throw Error('Reconstruye el cliente base sin Steam.');
  rmSync(content, { recursive: true, force: true });
  mkdirSync(content, { recursive: true });
  if (process.platform === 'win32') execFileSync('tar.exe', ['-xf', runtime, '-C', content]);
  else execFileSync('unzip', ['-q', runtime, '-d', content]);
  rmSync(join(content, 'resources/default_app.asar'));
  renameSync(join(content, 'electron.exe'), join(content, 'MOP-13.exe'));
  renameSync(join(content, 'electron_wer.dll'), join(content, 'MOP-13_wer.dll'));
  brand(join(content, 'MOP-13.exe'), json('dist-desktop/package.json').version);
  const app = join(content, 'resources/app');
  cpSync('dist-desktop', app, { recursive: true });
  if (binding) {
    const module = join(app, 'node_modules/steamworks.js');
    mkdirSync(module, { recursive: true });
    execFileSync('tar', [
      '-xzf',
      binding,
      '-C',
      module,
      '--strip-components=1',
      'package/index.js',
      'package/LICENSE',
      'package/package.json',
      'package/dist/win64/steamworksjs.win32-x64-msvc.node',
      'package/dist/win64/steam_api64.dll',
    ]);
    renameSync(join(module, 'dist/win64/steam_api64.dll'), join(content, 'steam_api64.dll'));
    writeFileSync(
      join(app, 'runtime.json'),
      JSON.stringify({ ...config, appId: ids?.app ?? null, depotId: ids?.depot ?? null, staging: !ids }, null, 2) +
        '\n',
    );
    kit(root, ids);
  } else copyFileSync('desktop/LEEME.txt', join(content, 'LEEME.txt'));
  for (const path of json(join(app, 'files.json'))) {
    if (!existsSync(join(app, 'game', path))) throw Error('Falta el recurso ' + path);
  }
  inventory(content, join(root, 'manifest.json'));
  inspect(root, mode);
  console.log(
    mode === 'stage'
      ? 'Ensayo sin identificadores. No se puede ejecutar ni publicar.'
      : 'Carpeta de Windows preparada en ' + content,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) build(process.argv.slice(2));
