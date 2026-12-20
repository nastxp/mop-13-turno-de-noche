// Prepara la carpeta deploy/ para subirla al servidor:
//   dist/   → deploy/dist/    (el juego compilado con `npm run build`)
//   slides/ → deploy/slides/  (la presentación del TFM, sin ficheros de trabajo)
// Uso: npm run deploy:prepare
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const deploy = join(root, 'deploy');

if (!existsSync(join(root, 'dist', 'index.html'))) {
  console.error('No existe dist/index.html: ejecuta antes `npm run build`.');
  process.exit(1);
}

// ficheros de la carpeta slides/ que solo sirven para editarla
const SKIP = new Set(['node_modules', '.hyperframes', '.gitignore', 'package.json', 'package-lock.json']);

for (const [from, to, filter] of [
  ['dist', 'dist', () => true],
  ['slides', 'slides', (src) => !SKIP.has(basename(src))],
]) {
  const dest = join(deploy, to);
  rmSync(dest, { recursive: true, force: true });
  cpSync(join(root, from), dest, { recursive: true, filter });
  console.log(`✓ ${from}/ → deploy/${to}/`);
}

// Conserva las licencias junto a los recursos redistribuidos.
const licenses = join(deploy, 'dist', 'licenses');
mkdirSync(licenses, { recursive: true });
for (const dep of ['phaser', 'three', '@fontsource/barlow', '@fontsource/chakra-petch']) {
  const name = dep === 'phaser' ? 'LICENSE.md' : 'LICENSE';
  cpSync(join(root, 'node_modules', dep, name), join(licenses, basename(dep) + '.txt'));
}

// El despliegue aislado no necesita ni src/ ni las dependencias de desarrollo.
const files = {};
function record(dir) {
  const entries = readdirSync(join(deploy, dir), { withFileTypes: true });
  for (const entry of entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
    const file = dir + '/' + entry.name;
    if (entry.isDirectory()) record(file);
    else files[file] = createHash('sha256').update(readFileSync(join(deploy, file))).digest('hex');
  }
}
record('dist');
record('slides');
writeFileSync(join(deploy, 'release.json'), JSON.stringify(files, null, 2) + '\n');
