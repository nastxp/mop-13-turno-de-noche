// Medida reproducible del trabajo enviado a WebGL. Un fotograma incluye las pasadas auxiliares.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const fallback = process.argv.includes('--fallback');
const folder = process.env.MOP_CAPTURES;
const interactive = process.argv.includes('--gpu');
const touch = process.argv.includes('--phone'), landscape = process.argv.includes('--landscape');
const viewport = touch ? (landscape ? {width:844,height:390} : {width:390,height:844}) : {width:800,height:464};
const server = spawn(process.execPath, ['deploy/server.js'], {
  env: { ...process.env, HOST: '127.0.0.1', PORT: '0', OPENAI_API_KEY: '', MOP_AI_CALLS: '0' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
try {
  const message = await Promise.race([
    once(server.stdout, 'data').then(([data]) => String(data)),
    once(server, 'exit').then(() => { throw Error('Se cerró el servidor de pruebas'); }),
  ]);
  const origin = message.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  assert.ok(origin);
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: interactive ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    headless: !interactive,
  });
  const errors = [];
  const page = await browser.newPage({ viewport, hasTouch:touch, deviceScaleFactor:1 });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error' && /shader|webgl|gl_invalid/i.test(m.text())) errors.push(m.text());
  });
  page.setDefaultTimeout(105000);
  if (fallback) await page.route('**/*.ktx2', r => r.abort());
  await page.addInitScript(flag => {
    localStorage.setItem('mop13-save-v1', JSON.stringify({
      settings: { ship: 'aurora', view: 'deck', viewSet: true, reduceFx: false, master: 0 },
      ...(flag ? { passport: { aurora: 7, fragua: 7, nexo: 7 }, look: { uniform: 'eclipse', hat: 'cap' } } : {}),
    }));
    if (flag) Object.defineProperty(window, 'indexedDB', { get() { throw new Error('Sin almacén'); } });
  }, fallback);
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await page.locator('#boot').waitFor({ state: 'detached' });
  await page.fill('[data-k=seed]', 'ORBITA');
  await page.locator('[data-act=story]').click();
  await page.locator('[data-act=go]').click();
  await page.waitForFunction(() => __mop.scene().started && !__mop.scene().deck.loading);
  const texture = await page.evaluate(() => {
    const w = __mop.scene();
    w.game.loop.sleep();
    const grain = w.deck.parts.finishes.grain;
    return {
      renderer:w.deck.displayInfo().renderer, ship: w.shipStyle, uniform: __mop.saves.data.look.uniform, textureWidth: grain.image.width, layers: grain.image.depth,
      compressed: !!grain.isCompressedArrayTexture, mipmaps: grain.mipmaps.length,
      loaded: performance.getEntriesByType('resource').filter(x => x.name.includes('/grano-'))
        .map(x => x.name.split('/').pop()),
    };
  });
  console.log({ viewport, touch, ...texture });
  if (interactive && /swiftshader|llvmpipe|lavapipe|software rasterizer/i.test(texture.renderer))
    throw Error('Se ha solicitado GPU física pero el navegador ha usado un renderizador por software.');
  assert.equal(texture.ship, 'aurora');
  assert.equal(texture.textureWidth, 512);
  assert.equal(texture.layers, 8);
  if (fallback) {
    assert.equal(texture.uniform, 'eclipse');
    assert.ok(!texture.compressed && texture.loaded.some(f => f.endsWith('.webp')));
  }
  if (texture.compressed) assert.equal(texture.mipmaps, 10);
  if (folder) await mkdir(folder, { recursive: true });
  const frames = [];
  for (const pov of [false, true]) {
    const { frame, image } = await page.evaluate(({ pov, save }) => {
      const w = __mop.scene(), d = w.deck;
      if (d.pov !== pov) d.toggle();
      d.yaw = Math.PI / 2;
      d.pitch = -.14;
      d.distance = d.zoomTarget = 6.28;
      d.follow.set(w.player.x / 16, w.player.y / 16);
      d.renderer.info.autoReset = false;
      d.renderer.info.reset();
      d.dirty = true;
      d.render();
      const { calls, triangles } = d.renderer.info.render;
      const canvas = d.renderer.domElement;
      return {
        frame: { pov: d.pov, width: canvas.width, height: canvas.height, calls, triangles, error: d.renderer.getContext().getError() },
        image: save ? canvas.toDataURL('image/png').split(',')[1] : '',
      };
    }, { pov, save: !!folder });
    assert.equal(frame.pov, pov);
    assert.ok(frame.calls > 0 && frame.triangles > 0);
    assert.ok(frame.width > 0 && frame.height > 0 && (frame.width > frame.height) === (viewport.width > viewport.height));
    assert.equal(frame.error, 0);
    frames.push(frame);
    if (folder) await writeFile(folder + (pov ? '/pov.png' : '/cubierta.png'), Buffer.from(image, 'base64'));
  }
  console.table(frames);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.kill();
}
