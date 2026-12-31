import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { helmet, png } from './steam-art.mjs';

const out = 'dist-desktop';
const game = join(out, 'game');
const assets = await readdir(join(game, 'assets'));
const files = ['index.html', ...assets.sort().map((file) => 'assets/' + file)];
const html = await readFile(join(game, 'index.html'), 'utf8');
if (!files.some((f) => f.startsWith('assets/phaser-')) || /(?:href|src)="https?:/i.test(html)) {
  throw Error('Se necesita una compilación de escritorio con todas las dependencias locales');
}
const { version } = JSON.parse(await readFile('package.json', 'utf8'));
for (const name of ['main.cjs', 'profile.cjs', 'relay.cjs', 'steam.cjs', 'preload.cjs']) {
  await copyFile(join('desktop', name), join(out, name));
}
const achievements = JSON.parse(await readFile('src/data/achievements.json', 'utf8'));
const catalog = Object.fromEntries(Object.keys(achievements).map((id) => [id, 'MOP13_' + id.toUpperCase()]));
const runtime = { server: 'https://khaki-elk-914724.hostingersite.com/', appId: null, catalog };
await writeFile(join(out, 'runtime.json'), JSON.stringify(runtime, null, 2) + '\n');
await writeFile(join(out, 'files.json'), JSON.stringify(files, null, 2) + '\n');
await writeFile(
  join(out, 'package.json'),
  JSON.stringify(
    {
      name: 'mop-13-pc',
      productName: 'MOP-13',
      private: true,
      version,
      main: 'main.cjs',
    },
    null,
    2,
  ) + '\n',
);

await writeFile(join(out, 'icon.png'), png(helmet, 256));
const licenses = join(out, 'licenses');
await mkdir(licenses, { recursive: true });
for (const name of ['phaser', 'three', '@fontsource/barlow', '@fontsource/chakra-petch']) {
  await copyFile(
    join('node_modules', name, name === 'phaser' ? 'LICENSE.md' : 'LICENSE'),
    join(licenses, name.split('/').at(-1) + '.txt'),
  );
}
await copyFile('deploy/dist/licenses/basis.txt', join(licenses,'basis.txt'));
console.log('Cliente local en dist-desktop. Empaqueta el directorio completo como resources/app.');
