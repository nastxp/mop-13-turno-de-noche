import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const out = 'dist-desktop';
const game = join(out, 'game');
const assets = await readdir(join(game, 'assets'));
const files = ['index.html', ...assets.sort().map((file) => 'assets/' + file)];
const html = await readFile(join(game, 'index.html'), 'utf8');
if (!files.some((f) => f.startsWith('assets/phaser-')) || /(?:href|src)="https?:/i.test(html)) {
  throw Error('Se necesita una compilación de escritorio con todas las dependencias locales');
}
const { version } = JSON.parse(await readFile('package.json', 'utf8'));
await copyFile('desktop/main.cjs', join(out, 'main.cjs'));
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

const licenses = join(out, 'licenses');
await mkdir(licenses, { recursive: true });
for (const name of ['phaser', 'three', '@fontsource/barlow', '@fontsource/chakra-petch']) {
  await copyFile(
    join('node_modules', name, name === 'phaser' ? 'LICENSE.md' : 'LICENSE'),
    join(licenses, name.split('/').at(-1) + '.txt'),
  );
}
console.log('Cliente local en dist-desktop. Empaqueta el directorio completo como resources/app.');
