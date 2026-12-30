// Prepara la carpeta deploy/ para subirla al servidor:
//   Vite ya ha generado el cliente en deploy/dist/.
//   slides/ → deploy/slides/  (la presentación del TFM, sin ficheros de trabajo)
// Uso: npm run deploy:prepare
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const deploy = join(root, 'deploy');

if (!existsSync(join(deploy, 'dist', 'index.html'))) {
  console.error('No existe deploy/dist/index.html: ejecuta antes `npm run build`.');
  process.exit(1);
}

// ficheros de la carpeta slides/ que solo sirven para editarla
const SKIP = new Set(['node_modules', '.hyperframes', '.gitignore', 'package.json', 'package-lock.json']);

const slides = join(deploy, 'slides');
rmSync(slides, { recursive: true, force: true });
cpSync(join(root, 'slides'), slides, {
  recursive: true,
  filter: src => !SKIP.has(basename(src)),
});
console.log('✓ slides/ → deploy/slides/');

// Conserva las licencias junto a los recursos redistribuidos.
const licenses = join(deploy, 'dist', 'licenses');
mkdirSync(licenses, { recursive: true });
for (const dep of ['phaser', 'three', '@fontsource/barlow', '@fontsource/chakra-petch']) {
  const name = dep === 'phaser' ? 'LICENSE.md' : 'LICENSE';
  cpSync(join(root, 'node_modules', dep, name), join(licenses, basename(dep) + '.txt'));
}

cpSync(join(root, 'src/gfx/deck/models/basis-LICENSE.txt'), join(licenses, 'basis.txt'));

// El despliegue aislado no necesita ni src/ ni las dependencias de desarrollo.
const files = {};
function record(dir) {
  const entries = readdirSync(join(deploy, dir), { withFileTypes: true });
  for (const entry of entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
    const file = dir + '/' + entry.name;
    if (file === 'dist/mop-version.json') continue;
    if (entry.isDirectory()) record(file);
    else files[file] = createHash('sha256').update(readFileSync(join(deploy, file))).digest('hex');
  }
}
record('dist');
record('slides');
writeFileSync(join(deploy, 'release.json'), JSON.stringify(files, null, 2) + '\n');
