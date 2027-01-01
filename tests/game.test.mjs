import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { chromium } from 'playwright';

let server, origin, browser;
const executablePath = process.env.CHROMIUM_PATH || undefined;
const click = (p, action) => p.locator(`[data-act="${action}"]`).click();
const view = (p, name) => p.locator('[data-k=camera]').selectOption(name);

before(async () => {
  const bind = createServer().listen(0, '127.0.0.1');
  await once(bind, 'listening');
  const port = bind.address().port;
  await new Promise((resolve) => bind.close(resolve));
  origin = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ['deploy/server.js'], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(port) },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(() => {
      throw Error('El servidor local se cerró');
    }),
  ]);
  browser = await chromium.launch({ executablePath, args: ['--enable-unsafe-swiftshader'] });
});
after(async () => {
  try {
    await browser?.close();
  } finally {
    server?.kill();
  }
});

async function page(t, { app = browser, touch = false, path = '/', save, poll = false } = {}) {
  const p = await app.newPage({
    viewport: touch ? { width: 390, height: 844 } : { width: 960, height: 620 },
    hasTouch: touch,
    // Baja la densidad de píxeles en el renderizador de software. El tamaño CSS no cambia.
    deviceScaleFactor: 0.5,
  });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  t.after(async () => {
    await p.close();
    assert.deepEqual(errors, []);
  });
  if (save || app === browser)
    await p.addInitScript(
      (data) => {
        if (!localStorage.getItem('mop13-save-v1')) localStorage.setItem('mop13-save-v1', JSON.stringify(data));
      },
      save ?? { settings: { reduceFx: true } },
    );
  if (poll)
    await p.addInitScript(() => {
      window.WebSocket = undefined;
    });
  await p.goto(origin + path);
  await p.locator('#boot').waitFor({ state: 'detached' });
  return p;
}

async function start(p, mode = 'story') {
  if (mode !== 'story') await click(p, 'modes');
  await click(p, mode);
  await click(p, 'go');
  await p.waitForFunction(() => window.__mop.scene().started);
}

async function quit(p) {
  await p.keyboard.press('Escape');
  await click(p, 'quit');
  await p.locator('.eval').waitFor();
}

test('Menú, datos parciales, migración de cámaras y salida', async (t) => {
  const p = await page(t, {
    save: {
      night: 0,
      credits: 42,
      levels: null,
      missionsDone: null,
      memory: { roomClean: null },
      settings: { view: 'iso', viewSet: true, uiScale: 0 },
    },
  });
  assert.equal(await p.inputValue('[data-k=camera]'), 'deck');
  assert.deepEqual(await p.locator('[data-k=camera] option').evaluateAll((nodes) => nodes.map((el) => el.value)), [
    'deck',
    'pov',
  ]);
  assert.equal(await p.evaluate(() => __mop.saves.data.credits), 42);
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(() => document.activeElement.dataset.act), 'mp');
  await p.fill('[data-k=seed]', 'prueba');
  await click(p, 'options');
  await p.selectOption('#viewsel', 'pov');
  await p.check('[data-k=lightmode]');
  await p.keyboard.press('Escape');
  assert.equal(await p.inputValue('[data-k=seed]'), 'PRUEBA');
  assert.equal(await p.inputValue('[data-k=camera]'), 'pov');
  await view(p, 'deck');
  await click(p, 'story');
  await click(p, 'go');
  await p.waitForFunction(() => __mop.scene().started);
  assert.equal(await p.evaluate(() => __mop.scene().view), 'deck');
  assert.deepEqual(await p.evaluate(() => {
    const d = __mop.scene().deck;
    return [d.lightMode, d.sun.shadow.mapSize.x, d.reflection.surface.visible];
  }), [true,768,false]);
  await p.keyboard.down('ArrowRight');
  await p.waitForFunction(() => __mop.scene().player.x > 210);
  await p.keyboard.up('ArrowRight');
  await p.keyboard.down('Space');
  await p.waitForFunction(() => __mop.scene().keys.SPACE.isDown);
  await p.keyboard.up('Space');
  await p.keyboard.press('Tab');
  await p.locator('.hud-tasks.collapsed').waitFor();
  await p.keyboard.press('m');
  await click(p, 'close');
  await quit(p);
  assert.match(await p.innerText('.corp'), /abandonado/);
  await click(p, 'shop');
  await click(p, 'back');
  await click(p, 'menu');
  await p.waitForFunction(() => !__mop.scene().sys.isActive());
  await view(p, 'deck');
  await start(p);
  assert.equal(await p.evaluate(() => !!__mop.scene().deck), true);
});

for (const mode of ['zen', 'infinite']) {
  test(`Fichar la salida en ${mode} completa supervivencia sin abandono`, async (t) => {
    const p = await page(t);
    await view(p, 'deck');
    await start(p, mode);
    if (mode === 'zen') {
      assert.equal(await p.evaluate(() => __mop.scene().director.triggerById('incendio')), false);
    }
    await quit(p);
    const report = await p.innerText('.eval');
    assert.doesNotMatch(report, /abandonado/);
    assert.match(report, /Salida registrada/);
    assert.match(report, /SIN ACTIVIDAD/);
    assert.deepEqual(await p.evaluate(() => {
      const { credits, xp, level, history, shifts, bestInfinite } = __mop.saves.data;
      return [credits, xp, level, history.length, shifts, bestInfinite];
    }), [0, 0, 1, 0, 0, 0]);
    if (mode === 'zen') assert.doesNotMatch(report, /turno infinito/i);
    assert.equal(await p.evaluate(() => __mop.scene().missions.tasks.find((x) => x.kind === 'survive').done), true);
  });
}

test('Sin agua respeta las tres herramientas y el reloj de las tareas', async (t) => {
  const p = await page(t, { save: { level: 9, upgrades: { dron: 1 } } });
  await view(p, 'deck');
  await click(p, 'modes');
  await click(p, 'challenges');
  await p.locator('[data-ch=sin_agua]').click();
  assert.match(await p.innerText('.brief'), /01:12/);
  await click(p, 'go');
  await p.waitForFunction(() => __mop.scene().started);
  assert.deepEqual(await p.evaluate(() => __mop.scene().player.available), ['aspiradora', 'desinfectante', 'crio']);
  assert.deepEqual(await p.evaluate(() => {
    const w = __mop.scene(), hero = w.player;
    hero.x = 624;
    hero.y = 216;
    hero.aim = { x:1, y:0 };
    const h = hero.hand();
    const d = w.dirt.add('polvo', h.x + 56, h.y + 5, 0.9, { merge:false });
    w.cleaning.vacuum(hero, 0.01);
    const regular = d.amount;
    w.pairs.clean(4, true, w.t);
    w.pairs.clean(0, true, w.t);
    const charge = hero.toolState.charge;
    w.cleaning.vacuum(hero, 0.01);
    const turbo = d.amount;
    const usesTank = hero.toolState.charge > charge;
    hero.toolState.charge = hero.toolState.cap;
    w.cleaning.vacuum(hero, 0.01);
    return [regular, turbo < regular, usesTank, d.amount === turbo];
  }), [0.9, true, true, true]);
  await p.evaluate(() => {
    const w = __mop.scene();
    w.t = w.cfg.duration;
  });
  await p.locator('.eval').waitFor();
  assert.equal(await p.evaluate(() => __mop.saves.data.missionsDone.includes('c_sin_agua')), true);
});

test('Controles táctiles de mapa, pausa y herramienta en ambas orientaciones', async (t) => {
  const p = await page(t, { touch: true });
  await view(p, 'deck');
  await start(p);
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    await p.setViewportSize(viewport);
    const clock = await p.locator('.clock').boundingBox(),
      ship = await p.locator('.ship').boundingBox();
    assert.ok(clock.x + clock.width <= ship.x);
    await p.tap('[data-t=map]');
    await click(p, 'close');
    await p.tap('[data-t=pause]');
    await click(p, 'resume');
    const before = await p.evaluate(() => __mop.scene().player.tool);
    await p.tap('[data-t=q]');
    assert.notEqual(await p.evaluate(() => __mop.scene().player.tool), before);
  }
});

test('Sala local con anfitrión WebSocket e invitado táctil por sondeo HTTP', async (t) => {
  const a = await page(t);
  await view(a, 'deck');
  await click(a, 'fleet');
  await a.click('[data-ship=fragua]');
  await click(a, 'select');
  await click(a, 'mp');
  await click(a, 'create');
  const code = await a.innerText('.mp-codebig');
  const gl = await chromium.launch({ executablePath, args: ['--enable-unsafe-swiftshader'] });
  const guest = await page(t, {
    app: gl,
    path: '/?sala=' + code,
    poll: true,
    touch: true,
    save: { settings: { view: 'pov', viewSet: true, reduceFx: true } },
  });
  t.after(() => gl.close());
  // El servidor de pruebas dibuja ambas perspectivas por software en la misma CPU.
  a.setDefaultTimeout(75000);
  guest.setDefaultTimeout(75000);
  await click(guest, 'join');
  await guest.locator('.mp-codebig').waitFor();
  await a.waitForFunction(() => __mop.mp.session.size === 2);
  assert.equal(await guest.evaluate(() => __mop.mp.session.transport), 'poll');
  assert.equal(await a.evaluate(() => __mop.mp.session.transport), 'ws');
  await a.locator('[data-mode=historia]').click();
  await click(a, 'go');
  await click(guest, 'go');
  await a.waitForFunction(() => __mop.scene().players.length === 2);
  assert.equal(await guest.evaluate(() => __mop.scene().cfg.seed), await a.evaluate(() => __mop.scene().cfg.seed));
  assert.equal(await guest.evaluate(() => __mop.scene().view), 'pov');
  assert.equal(await guest.evaluate(() => __mop.scene().deck.pov), true);
  assert.equal(await guest.evaluate(() => __mop.scene().shipStyle), 'fragua');
  assert.equal(await guest.evaluate(() => __mop.saves.data.settings.ship), 'aurora');
  assert.equal(await a.evaluate(() => __mop.scene().view), 'deck');
  await guest.locator('[data-t=use]').waitFor();
  // El invitado recibe el mismo eje vertical de la tripulación, incluso con sondeo HTTP y en POV.
  await a.evaluate(() => {
    const w = __mop.scene();
    const guest = w.players.find((p) => p.kind === 'remote');
    const c = w.crew[0];
    Object.assign(c, { x: guest.x, y: guest.y + 32, vx: 0, vy: 0, frozenT: 20 });
    w.emerg.breakPanel(
      w.map.fixtures.find((f) => f.isGravity),
      'prueba',
      false,
    );
  });
  await guest.waitForFunction(() => {
    const w = __mop.scene();
    return w.ship.zeroG && w.players.length === 2 && w.players.every((p) => p.floatOff > 0);
  });
  await a.waitForFunction(() => {
    const w = __mop.scene();
    return (
      w.players.every((p) => p.floatOff > 0) &&
      w.hostSync.objects(true).o.some((t) => t[1] === 's' && t[2].startsWith('char_') && t[18] > 0)
    );
  });
  await a.evaluate(() => {
    const w = __mop.scene();
    w.emerg.repairFixture(w.map.fixtures.find((f) => f.isGravity));
  });
  await guest.waitForFunction(() => __mop.scene().ship.gravity);
  // El invitado en POV debe poder terminar su panel sin bloquear la pantalla del anfitrión.
  const pipe = await guest.evaluate(() => {
    const w = __mop.scene(),
      f = w.map.fixtures.find((f) => f.kind === 'pipe');
    Object.assign(w.player, w.map.tileCenter(f.spot.tx, f.spot.ty), { vx: 0, vy: 0 });
    return f.id;
  });
  await a.evaluate((id) => {
    const w = __mop.scene();
    w.emerg.startLeak(w.map.fixtures.find((f) => f.id === id));
  }, pipe);
  await a.waitForFunction((id) => {
    const w = __mop.scene(),
      p = w.players.find((p) => p.kind === 'remote');
    return w.interactions.get(p)?.current?.id === 'fix:' + id;
  }, pipe);
  await guest.tap('[data-t=e]');
  await guest.locator('[data-repair=pipe]').waitFor();
  assert.equal(await a.locator('.maintenance').count(), 0);
  assert.ok(
    await guest.evaluate(() =>
      Array.from(document.querySelectorAll('.maintenance button')).every((el) => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }),
    ),
    'Las tareas y alertas deben quedar debajo del panel',
  );
  await guest.tap('[data-guide]');
  const panel = guest.locator('[data-repair]');
  for (let n = 0; n < 9 && (await panel.count()); n++) {
    const rev = await panel.getAttribute('data-revision');
    await guest.tap('[data-part].guided');
    await guest.waitForFunction((rev) => document.querySelector('[data-repair]')?.dataset.revision !== rev, rev);
  }
  assert.equal(await panel.count(), 0);
  assert.equal(await a.evaluate((id) => !__mop.scene().map.fixtures.find((f) => f.id === id).leaking, pipe), true);
  await guest.waitForFunction(id => __mop.scene().map.fixtures.find(f => f.id === id)?.patched, pipe);
  await guest.setViewportSize({ width: 320, height: 640 });
  const use = await guest.locator('[data-t=use]').boundingBox();
  const pause = await guest.locator('[data-t=pause]').boundingBox();
  assert.ok(use.y >= pause.y + pause.height, 'El botón de pausa no debe tapar USAR');
  await guest.tap('[data-t=pause]');
  await click(guest, 'resume');
  // La carga es del equipo. Las réplicas reciben el vencimiento del anfitrión.
  const expiry = await a.evaluate(() => {
    const w = __mop.scene();
    w.pairs.clean(0, true, w.t);
    w.pairs.clean(4, true, w.t);
    return w.pairs.snapshot().grip;
  });
  await guest.waitForFunction(() => __mop.scene().pairs.completed === 1);
  assert.equal(await guest.evaluate(() => __mop.scene().pairs.snapshot().grip), expiry);
  await a.evaluate(() => __mop.scene().watch.clean('comedor'));
  await guest.waitForFunction(() => __mop.scene().watch.data.pairs === 1);
  assert.deepEqual(await guest.evaluate(() => __mop.scene().watch.data.build), await a.evaluate(() => __mop.scene().watch.data.build));
  await a.evaluate(() => {
    const w = __mop.scene();
    w.stats.residuesRemoved = 6;
    w.endShift('time');
  });
  await a.locator('.eval').waitFor();
  await guest.locator('.eval').waitFor();
  const result = (p) => p.evaluate(() => {
    const d = __mop.saves.data;
    return [d.shifts, d.credits, d.xp, d.passport.fragua];
  });
  assert.deepEqual(await result(a), await result(guest));
  assert.equal((await result(guest))[3] & 1, 1);
  assert.equal(await guest.evaluate(() => __mop.saves.data.night), 1);
  await click(a, 'menu');
  await guest.locator('.mp-codebig').waitFor();
  await click(a, 'leave');
  await guest.locator('.mp-status.err').waitFor();
  assert.match(await guest.innerText('.mp-status'), /anfitrión|conexión/);
});

test('WebGL 2 cambia de cámara en la misma nave y libera el lienzo al salir', { timeout: 180000 }, async (t) => {
  const gl = await chromium.launch({ executablePath, args: ['--enable-unsafe-swiftshader'] });
  const p = await page(t, { app: gl, save: { settings: { reduceFx: true } } });
  t.after(() => gl.close());
  await p.setViewportSize({ width: 640, height: 400 });
  await p.fill('[data-k=seed]', 'camaras');
  await start(p);
  await p.locator('#deck-view').waitFor();
  const state = () =>
    p.evaluate(() => {
      const w = __mop.scene();
      return [w.cfg.seed, w.player.x, w.player.y, w.missions.tasks.map((t) => t.id)];
    });
  const initial = await state();
  assert.equal(await p.evaluate(() => __mop.scene().view), 'deck');
  // El ajuste de accesibilidad debe conservar los materiales, las sombras y la resolución.
  const graphics = () => p.evaluate(() => {
    const d = __mop.scene().deck;
    const r = d.renderer, gl = r.getContext();
    const cloth = d.scene.getObjectByName('Lona de cubierta');
    const mirror = d.scene.getObjectByName('Reflejo de cubierta');
    return {
      error: gl.getError(),
      linked: r.info.programs.every(p => p.diagnostics?.runnable !== false),
      shadows: d.sun.castShadow && d.sun.shadow.mapSize.x === 2048,
      fine: !d.parts.far(12.5, .8, 13.625),
      resolution: r.getPixelRatio() === devicePixelRatio,
      cloth: !!cloth?.material.map && cloth.geometry.attributes.position.array.every(Number.isFinite),
      reflection: !!mirror?.isReflector && mirror.getRenderTarget().width > 1,
    };
  });
  const expectedGraphics = { error: 0, linked: true, shadows: true, fine: true, resolution: true, cloth: true, reflection: true };
  assert.deepEqual(await graphics(), expectedGraphics);
  await p.keyboard.press('g');
  assert.ok(await p.evaluate(() => __mop.scene().scanLeft > 0));
  await p.keyboard.press('c');
  await p.waitForFunction(() => __mop.scene().deck.pov);
  assert.deepEqual(await graphics(), expectedGraphics);
  assert.ok(await p.evaluate(() => __mop.scene().scanLeft > 0));
  assert.deepEqual(await state(), initial);
  // Una mancha en el alcance de la fregona se debe limpiar al usarla desde el casco.
  const stain = await p.evaluate(() => {
    const w = __mop.scene(),
      head = w.player.mopHead();
    return w.dirt.add('cafe', head.x, head.y, 0.2, { merge: false })?.id;
  });
  assert.equal(typeof stain, 'number');
  await p.keyboard.down('Space');
  await p.waitForFunction((id) => !__mop.scene().dirt.list.some((d) => d.id === id), stain);
  await p.keyboard.up('Space');
  assert.ok(await p.evaluate(() => __mop.scene().stats.residuesRemoved > 0));
  await p.keyboard.down('ArrowLeft');
  await p.waitForFunction(() => Math.abs(__mop.scene().player.aim.y) > 0.03);
  await p.keyboard.up('ArrowLeft');
  await p.keyboard.press('Escape');
  await p.locator('.cadence summary').click();
  assert.match(await p.locator('.cadence').innerText(), /Cubierta 3D[\s\S]+POV[\s\S]+Texturas (KTX2|WebP)/);
  await click(p, 'camera');
  assert.equal(await p.evaluate(() => __mop.scene().view), 'deck');
  await quit(p);
  await click(p, 'menu');
  await p.locator('#deck-view').waitFor({ state: 'detached' });
  assert.equal(await p.locator('.title-screen').count(), 1);
});

test('Audio estéreo, niveles independientes y mezcla de una emergencia sin saturar', async (t) => {
  // Ejecutar el mismo sintetizador en Chromium sin tocar el volumen del usuario.
  const { build } = await import('vite');
  const [mix] = await build({
    configFile: false,
    logLevel: 'error',
    build: { write: false, lib: { entry: 'src/systems/AudioManager.ts', name: 'TestSound', formats: ['iife'] } },
  });
  const p = await page(t);
  await p.addScriptTag({ content: mix.output[0].code });
  const tails = await p.evaluate(async () => {
    const sample = async room => {
      const rate = 24000;
      const ctx = new OfflineAudioContext(2, 2 * rate, rate);
      const mix = new TestSound.Mix(ctx, {master:1,music:0,sfx:1});
      mix.foley.space(room,false,0);
      mix.foley.stop();
      mix.cue('strain');
      const buf = await ctx.startRendering(), left = buf.getChannelData(0);
      return left.subarray(Math.floor(rate*1.41)).reduce((a,v)=>a+v*v,0);
    };
    return [await sample('dormitorios'),await sample('ingenieria')];
  });
  assert.ok(tails[1] > 4*tails[0] && Number.isFinite(tails[1]), JSON.stringify(tails));
  const stats = await p.evaluate(async () => {
    async function render(master, music, sfx, danger) {
      const rate = 44100;
      const ctx = new OfflineAudioContext(2, rate * 3, rate);
      const mix = new TestSound.Mix(ctx, { master, music, sfx });
      const score = mix.start();
      score.schedule(3, danger, false);
      mix.foley.space('pasillo', true, 1);
      mix.cue('door', -0.8);
      mix.cue('step');
      if (danger) {
        mix.cue('alarm');
        mix.cue('ramBlock');
        mix.cue('ramTear');
        mix.cue('ramStep');
        mix.foley.loop('fire', 1, .67, { right: 3, height: -1, front: -2, blocked: true });
        mix.foley.loop('fire', 1, .67, { right: -3, height: -.8, front: 2, blocked: false });
        mix.foley.loop('spray', 0.9);
      }
      const buf = await ctx.startRendering();
      const l = buf.getChannelData(0),
        r = buf.getChannelData(1);
      let energy = 0,
        stereo = 0,
        peak = 0;
      for (let i = 0; i < l.length; i++) {
        energy += l[i] ** 2 + r[i] ** 2;
        stereo += (l[i] - r[i]) ** 2;
        peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
      }
      return { energy, stereo, peak };
    }
    return [
      await render(0, 1, 1, 1),
      await render(1, 0, 0, 1),
      await render(1, 1, 0, 0),
      await render(1, 0, 1, 0),
      await render(1, 1, 1, 1),
    ];
  });
  assert.equal(stats[0].peak, 0);
  assert.equal(stats[1].peak, 0);
  for (const sample of stats.slice(2)) {
    assert.ok(sample.peak > 0.01 && sample.peak < 1, JSON.stringify(sample));
    assert.ok(sample.stereo > 0 && Number.isFinite(sample.energy));
  }
  assert.ok(stats[4].energy > stats[2].energy);
});

test('El conserje regula el paso con la palanca y deja de caminar al llegar a la pared', async (t) => {
  const p = await page(t, { touch: true });
  await view(p, 'deck');
  await p.fill('[data-k=seed]', 'ORBITA');
  await start(p);
  const state = await p.evaluate(() => {
    const w = __mop.scene(),
      player = w.player;
    const tick = (dx, dy, n) => {
      Object.assign(w.touch, { active: true, dx, dy });
      for (let i = 0; i < n; i++) player.update(1 / 60);
      return { x: player.x, y: player.y, vx: player.vx, vy: player.vy, phase: player.gaitPhase, moving: player.moving };
    };
    const start = tick(0.07, 0, 8),
      half = tick(0.56, 0, 12),
      full = tick(1, 0, 12),
      stop = tick(0, 0, 28);
    // Al sur del pasillo hay mamparos y puertas. Se escoge un muro libre de obstáculos.
    const z = 14;
    let x = 2;
    while (x < w.map.w - 1 && (!w.map.isWalkable(x, z) || w.map.isWalkable(x, z + 1))) x++;
    const center = w.map.tileCenter(x, z);
    player.x = center.x;
    player.y = center.y;
    const wall = tick(0, 1, 25),
      held = tick(0, 1, 12),
      back = tick(0, -1, 6);
    return { start, half, full, stop, wall, held, back };
  });
  assert.equal(state.start.phase, 0);
  assert.ok(state.half.vx > 20 && state.half.vx < 34);
  assert.ok(state.full.vx > state.half.vx * 1.7);
  assert.ok(state.stop.x > state.full.x && state.stop.x - state.full.x < 3.2);
  assert.ok(state.stop.vx < 0.02 && !state.stop.moving);
  assert.equal(state.held.vy, 0);
  assert.equal(state.held.moving, false);
  assert.equal(state.held.phase, state.wall.phase);
  assert.ok(state.back.vy < 0 && state.back.y < state.wall.y);
});
test('Descanso en litera y enfermería, caída con herramienta y salto interrumpible del Rasgador', async (t) => {
  const p = await page(t);
  await view(p, 'deck');
  await p.fill('[data-k=seed]', 'ORBITA');
  await start(p);
  const state = await p.evaluate(() => {
    const w = __mop.scene(),
      player = w.player,
      crew = w.crew.find((c) => c.organic);
    const dt = 1 / 60,
      bed = w.map.props.find((b) => b.kind === 'bed');
    const spot = bed.spots[0],
      place = w.map.tileCenter(spot.tx, spot.ty);
    crew.releaseSpot();
    Object.assign(crew, place, { spot, state: 'act', activity: { id: 'dormir', pose: 'sleep' }, actT: 10, percT: 5 });
    spot.taken = crew;
    crew.update(dt);
    const asleep =
      crew.sprite.isCropped &&
      !crew.shadow.visible &&
      crew.sprite.angle === 0 &&
      crew.sprite.x === (bed.tx + bed.w * 0.5) * 16 &&
      crew.x === place.x &&
      crew.y === place.y;
    crew.fall(1, 0);
    crew.update(dt);
    const released = !spot.taken && !crew.sprite.isCropped && crew.shadow.visible;
    const med = w.map.props.find((b) => b.kind === 'medBed');
    player.hp = player.maxHp - 42;
    Object.assign(player, w.map.tileCenter(med.spots[0].tx, med.spots[0].ty), {
      vx: 0,
      vy: 0,
      moving: false,
      using: false,
    });
    w.interaction.update(dt, true);
    player.update(dt);
    const healing = player.restId === med.id && player.sprite.isCropped && !player.toolSprite.visible;
    w.interaction.update(dt, false);
    player.update(dt);
    const awake = !player.sprite.isCropped && player.restId === undefined;
    Object.assign(player, { x: 16.5 * 16, y: 13.5 * 16, vx: 72, vy: 0 });
    player.fall(1, 0);
    for (let i = 0; i < 24; i++) player.update(dt);
    const down = player.isDown && !player.toolSprite.visible && Math.abs(player.sprite.angle) > 60;
    for (let i = 0; i < 62; i++) player.update(dt);
    const recovered = !player.isDown && player.sprite.angle === 0 && player.toolSprite.visible;
    const c = w.spawnCreature('invasor', player.x + 26, player.y, 1, 'test', true);
    Object.assign(c, { state: 'chase', chaseTarget: player, thinkT: 4, noticed: true });
    c.update(dt);
    const warned = c.windupT > 0 && c.lungeT === 0 && !c.moving;
    c.stunT = 0.065;
    c.update(dt);
    const stopped = !c.windupT && !c.lungeT;
    c.stunT = 0;
    c.lungeCd = 0;
    for (let i = 0; i < 15; i++) c.update(dt);
    const leap = c.lungeT > 0 && c.vx < 0;
    return { asleep, released, healing, awake, down, recovered, warned, stopped, leap };
  });
  for (const [phase, ok] of Object.entries(state)) assert.equal(ok, true, phase);
});

test('Mando estándar en menús y turno, zona muerta, herramientas y desconexión', async (t) => {
  const p = await page(t);
  await view(p, 'deck');
  await p.evaluate(() => {
    window.pad = {
      connected: true,
      mapping: 'standard',
      index: 0,
      axes: [0.07, 0.02, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad] });
    document.querySelector('[data-act=story]').focus();
  });
  const frame = () =>
    p.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const press = async (i) => {
    await p.evaluate((i) => {
      pad.buttons[i].pressed = true;
    }, i);
    await frame();
    await p.evaluate((i) => {
      pad.buttons[i].pressed = false;
    }, i);
    await frame();
  };
  await frame();
  await press(13);
  assert.equal(await p.evaluate(() => document.activeElement.dataset.act), 'mp');
  await press(0);
  await p.locator('[data-act=create]').waitFor();
  await press(5);
  assert.equal(await p.evaluate(() => document.activeElement.dataset.k), 'code');
  await press(0);
  await press(15);
  await press(13);
  await press(0);
  assert.equal(await p.inputValue('[data-k=code]'), 'AB');
  await press(1);
  await p.locator('[data-act=story]').waitFor();
  await press(0);
  await p.locator('[data-act=go]').waitFor();
  await press(0);
  await p.waitForFunction(() => __mop.scene().started);
  assert.equal(await p.evaluate(() => __mop.scene().pad), null);
  const x = await p.evaluate(() => __mop.scene().player.x);
  await p.evaluate(() => {
    pad.axes = [1, 0, 0, -1];
    pad.buttons[7].pressed = true;
  });
  await p.waitForFunction(
    (x) => __mop.scene().player.x > x + 1 && __mop.scene().player.aim.y < -0.9 && __mop.scene().player.using,
    x,
  );
  await p.evaluate(() => {
    pad.axes = [0, 0, 0, 0];
    pad.buttons[7].pressed = false;
  });
  await press(5);
  assert.notEqual(await p.evaluate(() => __mop.scene().player.tool), 'fregona');
  await press(4);
  assert.equal(await p.evaluate(() => __mop.scene().player.tool), 'fregona');
  await press(15);
  assert.ok(await p.evaluate(() => __mop.scene().scanLeft > 0));
  await press(8);
  assert.equal(await p.evaluate(() => __mop.ui.modal), 'map');
  await press(1);
  const position = await p.evaluate(() => {
    const w = __mop.scene(),
      player = w.player;
    const start = { x: player.x, y: player.y };
    const wc = w.map.props.find((t) => t.kind === 'toilet' && t.spots.length);
    w.emerg.clogToilet(wc);
    Object.assign(player, w.map.tileCenter(wc.spots[0].tx, wc.spots[0].ty), { vx: 0, vy: 0 });
    return start;
  });
  await press(0);
  await p.locator('[data-repair=drain]').waitFor();
  await press(5);
  assert.equal(await p.evaluate(() => document.activeElement.dataset.part), '1');
  await press(0);
  assert.equal(await p.locator('[data-repair]').getAttribute('data-revision'), '1');
  await press(1);
  await p.locator('[data-repair]').waitFor({ state: 'detached' });
  await p.evaluate((pos) => {
    Object.assign(__mop.scene().player, pos);
  }, position);
  await press(9);
  await p.locator('[data-act=resume]').waitFor();
  await press(9);
  await p.evaluate(() => {
    pad.buttons[0].pressed = true;
  });
  await p.waitForFunction(() => __mop.scene().pad?.interact);
  await p.evaluate(() => {
    pad.connected = false;
  });
  await p.locator('[data-act=resume]').waitFor();
  assert.equal(await p.evaluate(() => __mop.scene().pad), null);
});

test('WebGL no disponible da opción de volver sin cargar otra cámara', async (t) => {
  const noGL = await chromium.launch({ executablePath, args: ['--disable-webgl'] });
  const p = await page(t, { app: noGL, save: { settings: { view: 'classic', viewSet: true } } });
  t.after(() => noGL.close());
  assert.equal(await p.inputValue('[data-k=camera]'), 'deck');
  await click(p, 'story');
  assert.match(await p.innerText('.camera-tip'), /WebGL 2/);
  assert.equal(await p.locator('[data-act=go]').count(), 0);
  await click(p, 'back');
  await p.locator('[data-act=story]').waitFor();
});

test('Vestuario y fauna 3D, selección de nave, cambios y cancelación', { timeout: 140000 }, async (t) => {
  const p = await page(t, { save: { level: 9, settings: { reduceFx: true } } });
  await click(p, 'profile');
  await click(p, 'wardrobe');
  const preview = () => p.evaluate(() => !!document.querySelector('.preview')?.getContext('webgl2'));
  assert.ok(await preview());
  await p.click('[data-u=menta]');
  await p.click('[data-h=medic]');
  await click(p, 'save');
  await p.waitForFunction(() => __mop.saves.data.look.hat === 'medic');
  await click(p, 'profile');
  await click(p, 'wardrobe');
  await p.click('[data-u=rosa]');
  await click(p, 'back');
  await click(p, 'back');
  assert.equal(await p.evaluate(() => __mop.saves.data.look.uniform), 'menta');
  await click(p, 'fleet');
  assert.ok(await preview());
  for (const ship of ['aurora', 'fragua', 'nexo']) {
    await p.click('[data-ship=' + ship + ']');
    assert.equal(await p.getAttribute('[data-ship=' + ship + ']', 'aria-pressed'), 'true');
  }
  await p.click('[data-specimen=centinela]');
  assert.equal(await p.innerText('[data-k=species]').then(s=>s.toLowerCase()), 'centinela');
  for(const name of ['zoom','action']) {
    await p.click('[data-preview='+name+']');
    assert.equal(await p.getAttribute('[data-preview='+name+']','aria-pressed'),'true');
  }
  await p.click('[data-specimen=rata]');
  await click(p, 'select');
  await p.reload();
  await p.locator('#boot').waitFor({ state: 'detached' });
  assert.equal(await p.evaluate(() => __mop.saves.data.settings.ship), 'nexo');
  assert.equal(await p.evaluate(() => __mop.saves.data.look.hat), 'medic');
  assert.equal(await p.locator('.preview').count(), 0);
});

test('Guardia diaria, oferta de riesgo, pago y récord guardado', { timeout: 120000 }, async (t) => {
  const p = await page(t, { save: { settings: { reduceFx: true } } });
  await p.setViewportSize({ width: 700, height: 444 });
  await start(p, 'daily');
  assert.equal(await p.evaluate(() => __mop.scene().watch.enabled), false);
  const clean = (count) =>
    p.evaluate((n) => {
      const w = __mop.scene();
      for (let i = 0; i < n; i++) {
        const field = w.dirt.add('cafe', w.player.x, w.player.y, 0.6, { merge: false });
        w.dirt.remove(field, 'player');
      }
      return w.cfg.duration;
    }, count);
  assert.equal(await clean(4), 180);
  await p.waitForFunction(() => __mop.scene().bonus.status(__mop.scene().t)?.phase === 'offer');
  await p.keyboard.press('f');
  await clean(6);
  assert.equal(await p.evaluate(() => __mop.scene().bonus.credits), 36);
  await p.evaluate(() => __mop.scene().endShift('time'));
  await p.locator('.eval').waitFor();
  assert.match(await p.innerText('.eval'), /Prima por rachas/);
  assert.ok(await p.evaluate(() => __mop.saves.data.daily.score >= 370));
  assert.match(await p.innerText('[data-k=results]'), /Primera marca del día/);
  assert.match(await p.innerText('[data-k=results]'), /Primera pasada.*Sin pausa/);
  assert.equal(await p.evaluate(() => __mop.saves.data.passport[__mop.scene().shipStyle] & 5), 5);
  assert.equal(await p.evaluate(() => __mop.saves.data.night), 1);
});

test(
  'El fallo del generador eleva la tripulación, los bichos y el dron y los devuelve a cubierta',
  { timeout: 95000 },
  async (t) => {
    const p = await page(t);
    await p.fill('[data-k=seed]', 'ORBITA');
    await start(p);
    const results = await p.evaluate(() => {
      const w = __mop.scene(),
        panel = w.map.fixtures.find((f) => f.isGravity),
        player = w.player;
      Object.assign(player, { x: 360, y: 214 });
      const sleeping = w.crew[0],
        bed = w.map.props.find((p) => p.kind === 'bed'),
        spot = bed.spots[0];
      sleeping.releaseSpot();
      Object.assign(sleeping, w.map.tileCenter(spot.tx, spot.ty), {
        spot,
        state: 'act',
        activity: { id: 'dormir', pose: 'sleep' },
        actT: 10,
        percT: 5,
      });
      spot.taken = sleeping;
      sleeping.update(0.01);
      const asleep = sleeping.sprite.isCropped;
      const crew = w.crew.slice(1, 4);
      crew.forEach((c, i) =>
        Object.assign(c, {
          x: player.x + (i - 1) * 11,
          y: player.y + 13,
          vx: 0,
          vy: 0,
          percT: 8,
          idleT: 8,
          state: 'idle',
        }),
      );
      crew[1].frozenT = 6;
      crew[2].state = 'knocked';
      const animals = ['rata', 'invasor', 'glorp', 'rogue', 'insecto', 'babosa'].map((key, i) => {
        const c = w.spawnCreature(key, player.x + (i - 2) * 7, player.y + 12, 1, 'test', true);
        Object.assign(c, { state: 'wander', freezeT: i === 2 ? 3 : 0, thinkT: 6, skidT: 0.6, stunT: i === 1 ? 2 : 0 });
        return c;
      });
      w.deployBot(player.x, player.y);
      const bot = w.bots.at(-1);
      bot.broken = true;
      const actors = [...crew, ...animals];
      const starts = actors.map((c) => [c.x, c.y]);
      const tick = () => {
        w.t += 0.04;
        for (const c of [player, sleeping, ...actors]) c.update(0.04);
        w.updateGadgets(0.04);
      };
      w.emerg.breakPanel(panel, 'prueba', false);
      for (let i = 0; i < 13; i++) tick();
      w.deck.render();
      const poseOf = (actor) => w.deck.parts.animation.people.get(actor.sprite);
      const floated = [sleeping, ...actors, player].every((c) => c.floatOff > 3);
      const moved = actors.every((c, i) => Math.hypot(c.x - starts[i][0], c.y - starts[i][1]) > 0.1);
      const lifted = [...actors, bot].every((c) => poseOf(c)?.float > 0);
      const coordinates = actors.every((c) => Math.abs(c.sprite.y - c.y - 1) < 0.01);
      const released = !spot.taken && !sleeping.sprite.isCropped;
      const sliding = animals.some((c) => c.skidT > 0);
      w.emerg.repairFixture(panel);
      for (let i = 0; i < 22; i++) tick();
      const landed = [sleeping, ...actors, player].every((c) => !c.floatOff && !c.fallT);
      return { asleep, released, floated, moved, lifted, coordinates, sliding, landed, gravity: w.ship.gravity };
    });
    assert.deepEqual(results, {
      asleep: true,
      released: true,
      floated: true,
      moved: true,
      lifted: true,
      coordinates: true,
      sliding: false,
      landed: true,
      gravity: true,
    });
  },
);

test(
  'Los tres jefes y los objetos sueltos derivan incluso en la misión de gravedad cero',
  { timeout: 95000 },
  async (t) => {
    const p = await page(t);
    await p.fill('[data-k=seed]', 'ORBITA');
    await start(p);
    const check = await p.evaluate(() => {
      const w = __mop.scene(),
        player = w.player,
        b = w.bosses;
      Object.assign(player, { x: 360, y: 214 });
      w.rules.add('gravedad_cero');
      w.ship.gravity = false;
      const panel = w.map.fixtures.find((f) => f.isGravity);
      w.emerg.breakPanel(panel, 'prueba', false);
      w.emerg.repairFixture(panel);
      const out = { zero: w.ship.zeroG };
      const distance = (obj, step) => {
        const x = obj.x,
          y = obj.y;
        for (let i = 0; i < 20; i++) {
          w.t += 0.04;
          step(0.04);
        }
        return Math.hypot(obj.x - x, obj.y - y) > 0.1;
      };
      w.secrets.dropSock(player.x, player.y);
      const sock = w.secrets.socks[0];
      out.sock = distance(sock, (dt) => w.secrets.update(dt));
      const crew = w.crew[0];
      Object.assign(crew, { x: player.x, y: player.y });
      w.combat.killCrew(crew, 'prueba');
      const body = w.combat.corpses.at(-1);
      out.body = distance(body, (dt) => w.combat.update(dt));
      body.carried = true;
      out.attached = !distance(body, (dt) => w.combat.update(dt));
      for (const key of ['reina', 'rey', 'glorp']) {
        b.spawn(key);
        const obj = b.glorp ?? b;
        out[key] = distance(obj, (dt) => {
          if (key === 'glorp') obj.update(dt);
          b.update(dt);
        });
        b.destroyAll();
      }
      return out;
    });
    assert.deepEqual(check, {
      zero: true,
      sock: true,
      body: true,
      attached: true,
      reina: true,
      rey: true,
      glorp: true,
    });
  },
);

test('Cinco paneles jugables, fallo, cancelación y reparación simultánea', { timeout: 140000 }, async (t) => {
  const p = await page(t);
  await p.fill('[data-k=seed]', 'MOP13');
  await start(p);
  await p.evaluate(() => {
    const w = __mop.scene(),
      prop = w.map.props.find((t) => t.kind === 'toilet' && t.spots.length);
    w.emerg.clogToilet(prop);
    Object.assign(w.player, w.map.tileCenter(prop.spots[0].tx, prop.spots[0].ty), { vx: 0, vy: 0 });
  });
  await p.keyboard.press('e');
  await p.locator('[data-repair=drain]').waitFor();
  await p.keyboard.press('3');
  await p.locator('.maintenance .readout.bad').waitFor();
  assert.deepEqual(
    await p.evaluate(() => {
      const it = __mop.scene().interaction,
        job = it.job;
      it.work(job.ticket, job.revision - 1, 0);
      return [job.fault, job.revision];
    }),
    [true, 1],
  );
  await p.keyboard.press('Escape');
  await p.locator('[data-repair]').waitFor({ state: 'detached' });
  assert.ok(await p.evaluate(() => __mop.scene().map.props.some((pr) => pr.state.clog)));
  // Ensaya el ciclo real de interacción y los cambios de estado en el mismo fotograma para evitar que un NPC se adelante.
  const result = await p.evaluate(() => {
    const w = __mop.scene(),
      it = w.interaction,
      m = w.map,
      p = w.player;
    const go = (t) => Object.assign(p, m.tileCenter(t.tx, t.ty), { vx: 0, vy: 0 });
    const open = () => {
      it.update(0, false);
      it.update(0.01, true);
    };
    const complete = (kind, check) => {
      open();
      if (document.querySelector('[data-repair]')?.dataset.repair !== kind) throw Error('Falta el panel ' + kind);
      const n = w.stats.emergenciesResolved;
      document.querySelector('[data-guide]').click();
      for (let i = 0; i < 16 && it.job; i++) document.querySelector('[data-part].guided').click();
      return !it.job && !document.querySelector('[data-repair]') && check() && w.stats.emergenciesResolved === n + 1;
    };
    const toilet = m.props.find((t) => t.kind === 'toilet' && t.spots.length);
    go(toilet.spots[0]);
    const drain = complete('drain', () => !toilet.state.clog);
    const panel = m.fixtures.find((f) => f.isGravity);
    w.emerg.breakPanel(panel, 'prueba', false);
    go(panel.spot);
    const circuit = complete('circuit', () => !panel.broken && w.ship.gravity);
    const tube = m.fixtures.find((f) => f.kind === 'pipe');
    w.emerg.startLeak(tube);
    go(tube.spot);
    const pipe = complete('pipe', () => !tube.leaking);
    const b = w.emerg.startBreach('comedor');
    Object.assign(p, { x: b.x, y: b.y + 13, vx: 0, vy: 0 });
    const hull = complete('hull', () => b.sealed);
    const rc = m.props.find((t) => t.kind === 'reactorConsole' && t.spots.length);
    w.emerg.startOverheat();
    go(rc.spots[0]);
    const reactor = complete('reactor', () => !w.emerg.overheating);
    w.emerg.startLeak(tube);
    go(tube.spot);
    open();
    const late = it.job,
      n = w.stats.emergenciesResolved;
    w.emerg.repairByCrew(tube, w.crew[0]);
    it.work(late.ticket, late.revision, 1);
    const concurrent = !it.job && !w.ui.modal && w.stats.emergenciesResolved === n + 1;
    return { drain, circuit, pipe, hull, reactor, concurrent };
  });
  assert.deepEqual(result, { drain: true, circuit: true, pipe: true, hull: true, reactor: true, concurrent: true });
});

test('El taller permite practicar las cinco averías sin iniciar turno ni dar créditos', async (t) => {
  const p = await page(t, { touch: true });
  await click(p, 'modes');
  await click(p, 'workshop');
  const before = await p.evaluate(() => JSON.stringify(__mop.saves.data));
  await p.tap('[data-practice=hull]');
  await p.tap('[data-act=back]');
  assert.match(await p.innerText('.sub-menu [role=status]'), /0 de 5/);
  const kinds = await p.evaluate(() => {
    const ids = Array.from(document.querySelectorAll('[data-practice]'), (el) => el.dataset.practice);
    for (const id of ids) {
      document.querySelector('[data-practice=' + id + ']').click();
      document.querySelector('[data-guide]').click();
      for (let n = 0; n < 18 && document.querySelector('[data-repair]'); n++)
        document.querySelector('[data-part].guided').click();
    }
    return ids;
  });
  assert.deepEqual(kinds, ['drain', 'circuit', 'pipe', 'hull', 'reactor']);
  assert.match(await p.innerText('.sub-menu [role=status]'), /5 de 5/);
  assert.equal(await p.evaluate(() => JSON.stringify(__mop.saves.data)), before);
  await click(p, 'back');
  await p.locator('[data-act=workshop]').waitFor();
});

test('El fin de turno da prioridad al casco y evita dos nóminas en el mismo fotograma', async (t) => {
  const p = await page(t, { save: { settings: { uiScale: 1.4, reduceFx: true } } });
  await start(p);
  await p.evaluate(() => {
    const w = __mop.scene();
    w.bosses.spawn('reina');
    w.emerg.breakPanel(
      w.map.fixtures.find((f) => f.isGravity),
      'test',
      false,
    );
    w.hudT = 0;
  });
  await p.waitForSelector('.bossbar:not(.hidden)');
  for (const [width, height] of [
    [1280, 720],
    [1024, 768],
    [854, 480],
  ]) {
    await p.setViewportSize({ width, height });
    assert.ok(
      await p.evaluate(() => {
        const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
        return (
          rect('.clock').bottom <= rect('.bossbar').top &&
          rect('.bossbar').left >= rect('.hud-tasks').right &&
          rect('.bossbar').right <= rect('.ship').left
        );
      }),
      'Reloj, jefe, nave y tareas sin solape a ' + width,
    );
  }
  await p.evaluate(() => {
    const w = __mop.scene();
    w.t = w.cfg.duration - 0.005;
    w.ship.integrity = 0;
    w.update(0, 25);
  });
  await p.locator('.eval').waitFor();
  assert.match(await p.innerText('.eval'), /nave ha quedado destruida/);
  assert.deepEqual(
    await p.evaluate(() => {
      __mop.scene().endShift('destroyed');
      const d = __mop.saves.data;
      return [d.night, d.shifts, d.history.length, d.history[0].grade, d.passport.aurora];
    }),
    [1, 1, 1, 'DESPEDIDO', 0],
  );
});

test('Salir de Historia sin trabajar conserva saldo, XP e historial y se puede repetir', async (t) => {
  const p = await page(t, { save: { credits: 71, xp: 51, level: 2, shifts: 1, settings: { reduceFx: true } } });
  await start(p);
  await quit(p);
  assert.match(await p.innerText('.eval'), /SIN ACTIVIDAD/);
  assert.deepEqual(
    await p.evaluate(() => {
      const d = __mop.saves.data;
      return [d.credits, d.xp, d.level, d.shifts, d.night, d.history.length];
    }),
    [71, 51, 2, 1, 1, 0],
  );
  await click(p, 'retry');
  await click(p, 'go');
  await p.waitForFunction(() => __mop.scene().started);
  const values = await p.evaluate(() => {
    const w = __mop.scene(),
      tasks = w.missions;
    const goal = tasks.tasks.find((t) => t.kind === 'timed_room');
    w.t = goal.deadline - 0.02;
    tasks.checkT = 0.3;
    w.dirt.roomClean = () => 79.9;
    tasks.update(0.01);
    const pct = goal.progress;
    w.dirt.roomClean = () => 80;
    tasks.update(0.01);
    const last = tasks.tasks.find((t) => t.kind === 'room_clean');
    w.dirt.roomClean = () => 86;
    w.player.dead = true;
    w.endShift('time');
    return [pct, goal.done, last.done, __mop.saves.data.night, __mop.saves.data.history.at(-1).grade];
  });
  assert.deepEqual(values, [79, true, true, 1, 'DESPEDIDO']);
});

test('Pasaporte, meta final, persistencia del uniforme y vestuario horizontal', async (t) => {
  const p = await page(t, {
    touch: true,
    save: { passport: { aurora: 7, fragua: 7, nexo: 6 }, settings: { reduceFx: true } },
  });
  await p.setViewportSize({ width: 844, height: 390 });
  await click(p, 'profile');
  await click(p, 'wardrobe');
  assert.ok(await p.isDisabled('[data-u=eclipse]'));
  assert.ok(
    await p.evaluate(() => {
      const r = document.querySelector('.preview').getBoundingClientRect();
      const save = document.querySelector('[data-act=save]').getBoundingClientRect();
      return r.height >= 115 && r.top > 0 && r.bottom <= save.top && save.bottom <= innerHeight;
    }),
  );
  await click(p, 'back');
  await click(p, 'passport');
  assert.equal(await p.locator('.ports .earned').count(), 8);
  await p.click('[data-port=nexo]');
  await click(p, 'play');
  await start(p, 'zen');
  await p.evaluate(() => {
    const w = __mop.scene();
    for (let i = 0; i < 6; i++)
      w.dirt.remove(w.dirt.add('cafe', w.player.x, w.player.y, 0.6, { merge: false }), 'player');
    w.endShift('quit');
  });
  await p.locator('.eval').waitFor();
  assert.match(await p.innerText('[data-k=results]'), /Flota completa/);
  await click(p, 'menu');
  await click(p, 'profile');
  await click(p, 'wardrobe');
  await p.click('[data-u=eclipse]');
  await click(p, 'save');
  await p.reload();
  await p.locator('#boot').waitFor({ state: 'detached' });
  assert.deepEqual(
    await p.evaluate(() => {
      const d = __mop.saves.data;
      return [d.look.uniform, d.passport.nexo, d.settings.ship];
    }),
    ['eclipse', 7, 'nexo'],
  );
});

test('Almacenamiento denegado, recuperación y respeto a perfiles de versiones posteriores', async (t) => {
  const p = await page(t);
  await p.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw Error('QuotaExceeded');
    };
    __mop.saves.save();
    Storage.prototype.setItem = original;
  });
  await p.locator('#profile-warning').waitFor();
  await p.evaluate(() => __mop.saves.save());
  assert.equal(await p.locator('#profile-warning').count(), 0);
  await p.evaluate(() => localStorage.setItem('mop13-save-v1', JSON.stringify({ version: 3, credits: 785 })));
  await p.reload();
  await p.locator('#profile-warning').waitFor();
  assert.equal(
    await p.evaluate(() => {
      __mop.saves.save();
      return JSON.parse(localStorage.getItem('mop13-save-v1')).credits;
    }),
    785,
  );
});

test('Salas con HTTP 503, reintento, tres fallos seguidos y vuelta al menú', { timeout: 75000 }, async (t) => {
  const p = await page(t, { poll: true });
  const outage = (route) => route.fulfill({ status: 503, body: 'Temporalmente fuera de servicio' });
  await p.route('**/mp/**', outage);
  await click(p, 'mp');
  await p.waitForSelector('.mp-status.err');
  await click(p, 'create');
  await p.waitForSelector('.mp-status.err');
  assert.match(await p.innerText('.mp-status'), /solitario/);
  await p.unroute('**/mp/**', outage);
  await click(p, 'create');
  await p.locator('.mp-codebig').waitFor();
  await p.route('**/mp/send?*', outage);
  for (let i = 0; i < 3; i++) {
    await p.evaluate(() => __mop.mp.session.sendTo('all', { k: 'test' }));
    if (i < 2) await p.waitForFunction((n) => __mop.mp.session?.sendFailures === n, i + 1);
  }
  await p.locator('.mp-status.err').waitFor();
  assert.match(await p.innerText('.mp-status'), /conexión/);
  await click(p, 'back');
  await p.locator('[data-act=story]').waitFor();
});

test('Servidor desde la raíz, cuatro jugadores, sala llena, relevo y cierre', async (t) => {
  const call = (path, method = 'GET', body) =>
    fetch(origin + path, { method, body, signal: AbortSignal.timeout(6000) });
  assert.match(await (await call('/healthz?check=1')).text(), /ok · salas/);
  assert.match(await (await call('/')).text(), /MOP-13/);
  assert.ok(Array.isArray((await (await call('/mp/ice')).json()).iceServers));
  const open = async () => (await (await call('/mp/open', 'POST')).json()).sid;
  const ids = await Promise.all(Array.from({ length: 5 }, open));
  const close = (i) => call('/mp/close?sid=' + ids[i], 'POST');
  t.after(() => Promise.all(ids.map((_, i) => close(i))));
  const send = async (i, msg) =>
    assert.equal((await call('/mp/send?sid=' + ids[i], 'POST', JSON.stringify([msg]))).status, 200);
  const receive = async (i) => (await call('/mp/recv?sid=' + ids[i])).json();
  await send(0, { t: 'create', name: 'Equipo' });
  const [{ code }] = await receive(0);
  for (let i = 1; i <= 4; i++) {
    await send(i, { t: 'join', code, name: 'P' + i });
    const [reply] = await receive(i);
    if (i === 4) assert.match(reply.msg, /llena/);
    else assert.equal(reply.peers.length, i + 1);
  }
  await close(3);
  await send(4, { t: 'join', code, name: 'Relevo' });
  assert.equal((await receive(4))[0].peers.length, 4);
  const pending = receive(4);
  await send(0, { t: 'tx', to: 'all', d: { k: 'ready' } });
  assert.equal((await pending)[0].d.k, 'ready');
  await close(0);
  assert.equal((await receive(4))[0].t, 'closed');
  assert.equal((await call('/mp/recv?sid=' + ids[0])).status, 410);
});

test('Desafío con jefe desde sala, intento fallido, revancha y victoria en el expediente', { timeout: 150000 }, async t => {
  const p = await page(t);
  await click(p, 'mp');
  await click(p, 'create');
  await click(p, 'coopchallenge');
  const modes=await p.locator('[data-ch]').evaluateAll(nodes=>nodes.map(n=>n.dataset.ch));
  assert.equal(new Set(modes).size,modes.length);
  assert.deepEqual(modes.sort(),[
    'sin_agua','oscuridad','expres','solo_fregona','m_invasion','m_inspeccion','m_plaga_bano',
    'm_banquete','m_gravedad_cero','m_reina_moho','m_ultima_descarga','m_rebelion','m_fiesta',
    'm_fatiga','m_fusion','m_cerco','m_coraza','m_ecos','m_ariete',
  ].sort());
  await click(p, 'back');
  await click(p, 'coopchallenge');
  await p.click('[data-ch=m_reina_moho]');
  assert.match(await p.innerText('.brief'), /Para superar el desafío.*Derrotar a la Reina/);
  const end = async won => {
    await click(p, 'go');
    await p.waitForFunction(() => __mop.scene().started);
    await p.evaluate(won => {
      const w = __mop.scene();
      if (won) w.missions.bump('boss',1);
      else w.missions.bump('room_clean',100);
      w.endShift('time');
    },won);
    await p.locator('.eval').waitFor();
    assert.equal(await p.evaluate(() => __mop.saves.data.missionsDone.includes('c_m_reina_moho')),won);
  };
  await end(false);
  assert.match(await p.innerText('[data-k=results]'), /Desafío pendiente/);
  await click(p, 'retry');
  await end(true);
  assert.match(await p.innerText('[data-k=results]'), /Desafío superado/);
  await click(p,'menu');
  await click(p,'leave');
});

test('Puertas gemelas · carteles sobre la línea, elección real, mapa táctil y perfil antiguo', async t => {
  const p = await page(t, { touch:true, save:{ version:2, credits:42,
    settings:{ reduceFx:true, ship:'aurora', view:'deck' }, routes:{ aurora:{ solo:-1, team:99 }, zzz:{ solo:4 } } } });
  await p.setViewportSize({ width:390, height:655 });
  await p.fill('[data-k=seed]', 'MOP13');
  await start(p);
  assert.deepEqual(await p.evaluate(() => __mop.saves.data.routes), { aurora:{ team:99 } });
  await p.evaluate(() => {
    const w = __mop.scene(), r = w.map.room('laboratorio');
    w.player.x = (r.x + 7) * 16;
    w.player.y = 13.5 * 16;
  });
  const result = await p.evaluate(() => {
    const w = __mop.scene(), hero = w.player;
    const lab = w.map.room('laboratorio');
    w.deck.render();
    const plates = w.map.rooms.filter(r => r.slot >= 0 && r.x === lab.x).map(r => {
      const mesh = w.deck.parts.batches.get('plane/' + r.def.short.toUpperCase());
      return [mesh?.count, mesh?.instanceMatrix.array[13]];
    });
    const add = (slot, type = 'cafe') => {
      const r = w.map.rooms.find(r => r.slot === slot);
      const { tx, ty } = r.floorTiles[0];
      const { x, y } = w.map.tileCenter(tx, ty);
      return w.dirt.add(type, x, y, 0.6, { merge:false });
    };
    const activate = slot => {
      const list = [add(slot), add(slot)];
      for (const d of list) w.dirt.remove(d, 'player');
    };
    w.t = 10;
    w.dirt.remove(add(7, 'agua'), 'player');
    w.dirt.remove(add(7), 'other');
    const ignored = w.pairs.level(7);
    hero.aim = { x:1, y:0 };
    const head = hero.mopHead();
    const spill = w.dirt.add('cafe', head.x + 24, head.y, 0.9, { merge:false });
    w.cleaning.mop(hero, 0.1, false);
    const before = spill.amount;
    activate(4); activate(0); activate(1); activate(5);
    const charge = hero.toolState.charge;
    w.cleaning.mop(hero, 0.1, false);
    const clean = spill.amount < before && hero.toolState.charge === charge;
    const door = lab.doors.find(d => d.orient === 'h');
    const tile = door.tiles[0], x = tile.tx * 16 + 8, y = tile.ty * 16 + 8;
    const blocked = () => w.cleaning.canReach({ x, y:y-16 }, { x, y:y+16 });
    door.locked = true;
    const locked = !blocked();
    door.locked = false;
    const free = blocked();
    Object.assign(w.analog, { active:true, run:true, dx:1, dy:0 });
    hero.stamina = 25;
    hero.update(0.05);
    const sprint = hero.stamina >= 25;
    w.t = 31;
    const old = hero.stamina;
    hero.update(0.05);
    const expired = hero.stamina < old;
    Object.assign(w.analog, { active:false, run:false, dx:0 });
    return { plates, ignored, before, clean, locked, free, sprint, expired, count:w.pairs.completed, credits:__mop.saves.data.credits };
  });
  // Varios avisos simultáneos solo pueden ocupar una línea de mensajes en vertical.
  const visible = await p.evaluate(() => {
    const ui = __mop.ui;
    ui.toast('Puerta preparada');
    ui.toast('2/4 · Turbo · Limpieza rápida · +20 s');
    const boxes = Array.from(document.querySelectorAll('.toast, .hud-msg:not(.idle)'));
    return boxes.filter(el => el.getBoundingClientRect().height > 0).length;
  });
  assert.equal(visible, 1);
  const { plates, ...rest } = result;
  assert.equal(plates.length, 2);
  assert.ok(plates.every(([count, y]) => count === 1 && y > 0.081), JSON.stringify(plates));
  assert.deepEqual(rest, { ignored:0, before:0.9, clean:true, locked:true, free:true, sprint:true, expired:true, count:2, credits:42 });
  for (const width of [390,320]) {
    await p.setViewportSize({ width, height:655 });
    for (const key of ['map','pause','run','q']) {
      const box = await p.locator('[data-t=' + key + ']').boundingBox();
      assert.ok(box.x + box.width < width / 2 - 95 || box.x > width / 2 + 95, key);
    }
    const clear = await p.evaluate(() => {
      const w = __mop.scene(), ui = __mop.ui;
      const state = w.hudState();
      ui.updateHud({ ...state, bonus:{ phase:'offer', left:9 } });
      const rect = document.querySelector('.rush').getBoundingClientRect();
      const map = document.querySelector('[data-t=map]').getBoundingClientRect();
      ui.updateHud(state);
      return rect.width > 0 && rect.right < innerWidth / 2 - 30 && rect.bottom < map.top;
    });
    assert.ok(clear, 'La prima debe dejar libres el conserje y el botón del mapa');
    await p.tap('[data-t=map]');
    assert.equal(await p.locator('[data-door]').count(), 8);
    assert.equal(await p.locator('[data-stage=linked]').count(), 4);
    assert.equal(await p.locator('[data-doors] b').textContent(), '2/4');
    assert.ok(await p.locator('.bigmap').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await click(p, 'close');
  }
  await p.evaluate(() => {
    const w = __mop.scene();
    for (const slot of [2,6,7,3]) w.pairs.clean(slot, true, 80);
    w.t = 480;
    w.endShift('time');
  });
  await p.locator('.eval').waitFor();
  assert.match(await p.locator('.eval').innerText(), /Nueva mejor ruta en solitario/i);
  await p.reload();
  await p.waitForFunction(() => window.__mop?.ui?.modal === 'menu');
  assert.deepEqual(await p.evaluate(() => __mop.saves.data.routes.aurora), { solo:80, team:99 });
});

test('Turno vivo · pacto, dos ecos, guardado y Doble núcleo en teléfono', { timeout: 110000 }, async (t) => {
  const p = await page(t, {
    touch: true,
    save: { version: 2, settings: { view: 'deck', reduceFx: true, ship: 'aurora' } },
  });
  await p.setViewportSize({ width: 320, height: 568 });
  let calls = 0;
  p.on('request', (req) => {
    if (req.url().endsWith('/mp/adviser')) calls++;
  });
  await p.fill('[data-k=seed]', 'ECO13');
  await click(p, 'story');
  assert.equal(await p.locator('[data-rig]').count(), 2);
  assert.ok(await p.locator('.brief').evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  await p.tap('[data-rig=filtro]');
  assert.equal(await p.getAttribute('[data-rig=filtro]', 'aria-pressed'), 'true');
  await click(p, 'go');
  await p.waitForFunction(() => window.__mop.scene().started);
  await p.tap('[data-t=map]');
  assert.match(await p.innerText('[data-watch]'), /Eco 1\/2/i);
  assert.equal(await p.locator('.echo-target').count(), 1);
  await click(p, 'close');
  const result = await p.evaluate(() => {
    const w = __mop.scene(),
      v = w.watch,
      hero = w.player;
    const pos = (r) => w.map.tileCenter(r.floorTiles[0].tx, r.floorTiles[0].ty);
    const first = v.data.signal;
    Object.assign(hero, pos(w.map.room(first)));
    w.scan();
    const second = v.data.signal;
    Object.assign(hero, pos(w.map.room(second)));
    w.scan();
    v.scan(hero);
    const early = v.data.part;
    w.t += 10;
    w.scanLeft = 0;
    w.scan();
    const clean = (slot, reason = 'player', type = 'cafe') => {
      const { x, y } = pos(w.map.rooms.find((r) => r.slot === slot));
      w.dirt.remove(w.dirt.add(type, x, y, 0.6, { merge: false }), reason);
    };
    const initial = w.favors;
    clean(6, 'player', 'agua');
    clean(4, 'other');
    clean(0);
    clean(0);
    const count = v.data.rooms;
    clean(1);
    clean(2);
    clean(3);
    const delta = w.favors - initial;
    v.select('turbina');
    const before = { ...v.snapshot(), count, delta, early, different: second !== first, fill: v.fill(10) };
    w.t = 480;
    w.endShift('time');
    return before;
  });
  assert.equal(result.early, 1);
  assert.equal(result.different, true);
  assert.equal(result.part, 2);
  assert.equal(result.signal, null);
  assert.equal(result.count, 1);
  assert.equal(result.build, 'filtro');
  assert.equal(result.delta, 1);
  assert.equal(result.fill, 8);
  assert.equal(result.done, true);
  await p.locator('.eval').waitFor();
  await p.reload();
  await p.locator('#boot').waitFor({ state: 'detached' });
  await click(p, 'story');
  await p.locator('[data-rig=doble]').waitFor();
  assert.match(await p.innerText('[data-rig=filtro]'), /Filtro II/i);
  assert.equal(await p.evaluate(() => __mop.saves.data.workbench.aurora.tapes), 1);
  assert.equal(await p.evaluate(() => __mop.saves.data.workbench.fragua.tapes), 0);
  assert.equal(calls, 0);
});
test('Turno vivo · la médica debe llegar y la rata esquiva sin saltos de posición', async (t) => {
  const p = await page(t);
  await p.fill('[data-k=seed]', 'ECO13');
  await start(p);
  const x = await p.evaluate(() => {
    const w = __mop.scene(),
      hero = w.player,
      v = w.watch;
    for (const c of [...w.crew, ...w.creatures]) c.hidden = true;
    const ally = w.crew.find((c) => c.prof === 'medica') ?? w.crew[0];
    Object.assign(ally, { x: 664, y: 216, prof: 'medica', hidden: false, state: 'idle', fear: 0 });
    Object.assign(hero, { x: 616, y: 216, hp: 25 });
    w.t = 60;
    v.update();
    const prior = [ally.state, hero.hp, v.data.pace];
    ally.x = 627;
    w.t = 61.1;
    v.update();
    const after = [hero.hp, v.data.support];
    ally.hidden = true;
    Object.assign(hero, { hp: 100, using: true, tool: 'aspiradora', aim: { x: 1, y: 0 } });
    const rat = w.spawnCreature('rata', 668, 216, 1, 'qa', true);
    Object.assign(rat, { state: 'wander', hidden: false, stunT: 0, thinkT: 0 });
    w.ship.gravity = false;
    w.t = 68;
    v.update();
    w.t = 69.1;
    v.update();
    const blocked = rat.thinkT;
    w.ship.gravity = true;
    w.t = 70.2;
    v.update();
    return { prior, after, blocked, step: rat.thinkT, x: rat.x, y: rat.y, news: v.data.news };
  });
  assert.deepEqual(x.prior, ['walk', 25, 'respiro']);
  assert.deepEqual(x.after, [37, 1]);
  assert.equal(x.blocked, 0);
  assert.equal(x.step, 0.85, x.news);
  assert.deepEqual([x.x, x.y], [668, 216]);
});

test('Piloto en móvil · comprueba el pase sin consumir consultas y permite jugar en local', { timeout: 95000 }, async (t) => {
  const p = await page(t, { touch: true });
  await p.setViewportSize({ width: 390, height: 700 });
  const checks = [];
  const replies = [
    { status: 503, json: { missing: ['OPENAI_API_KEY'] } },
    { status: 401, json: {} },
    { status: 200, json: { model: 'gpt-6-luna', limit: 25 } },
  ];
  await p.route('**/mp/adviser', async route => {
    checks.push(route.request().postDataJSON());
    await route.fulfill(replies.shift() ?? { status: 500, json: {} });
  });
  await click(p, 'story');
  await p.locator('.pilot summary').click();
  const status = p.locator('[data-pilot-status]');
  const field = p.locator('[data-pass]');
  await field.fill('sk-test-solo-ficticia');
  await click(p, 'check-pass');
  assert.equal(await field.inputValue(), '');
  assert.equal(checks.length, 0);
  assert.equal(await p.locator('.pilot').evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
  const pass = 'prueba-solo-local';
  await field.fill(pass);
  for (const msg of ['Falta OPENAI_API_KEY', 'Pase incorrecto', 'Pase válido · gpt-6-luna']) {
    await click(p, 'check-pass');
    await status.filter({ hasText: msg }).waitFor({ timeout: 5000 });
  }
  assert.deepEqual(checks, Array(3).fill({ pass, check: true }));
  await field.fill('');
  assert.match(await status.textContent(), /no consume/);
  await click(p, 'go');
  await p.waitForFunction(() => window.__mop.scene().started);
  assert.equal(await p.evaluate(() => __mop.scene().watch.adviser.enabled), false);
  assert.equal(await p.evaluate(s => JSON.stringify(localStorage).includes(s), pass), false);
});

test(
  'Turno vivo · el piloto solo propone, se descarta una orden si cambia la escena',
  { timeout: 110000 },
  async (t) => {
    const p = await page(t);
    const frames = [];
    await p.route('**/mp/adviser', async (route) => {
      const { frame } = route.request().postDataJSON();
      frames.push(frame);
      const choice = frame.actions.findIndex((a) => a.action === 'relevar');
      await route.fulfill({ json: { choice, tone: 'amable' } });
    });
    await p.fill('[data-k=seed]', 'ECO13');
    await click(p, 'story');
    await p.locator('.pilot summary').click();
    await p.fill('[data-pass]', 'sk-esto-es-solo-una-prueba');
    await click(p, 'go');
    assert.equal(await p.inputValue('[data-pass]'), '');
    await p.fill('[data-pass]', 'prueba-solo-local');
    await click(p, 'go');
    await p.waitForFunction(() => window.__mop.scene().started);
    const out = await p.evaluate(async () => {
      const w = __mop.scene(),
        v = w.watch,
        hero = w.player;
      w.game.loop.sleep();
      try {
        for (const obj of [...w.crew, ...w.creatures]) obj.hidden = true;
        const [eng, cook] = w.crew.filter((c) => !c.isGuest && c.prof !== 'inspector');
        Object.assign(eng, { x: 664, y: 216, prof: 'ingeniero', state: 'idle', hidden: false, fear: 0 });
        Object.assign(cook, { x: 570, y: 216, prof: 'cocinero', state: 'idle', hidden: false, fear: 0 });
        const choose = async (now) => {
          Object.assign(hero, { x: 616, y: 216, hp: 100, stamina: 25 });
          hero.tools.fregona.charge = hero.tools.fregona.cap;
          w.t = now;
          v.update();
          for (let i = 0; i < 65 && v.pending; i++) await new Promise((r) => setTimeout(r, 40));
        };
        await choose(62);
        cook.hidden = true;
        w.t += 1.2;
        v.update();
        const stale = [v.snapshot().online, eng.state, cook.state];
        eng.x = 627;
        w.t += 1.2;
        v.update();
        const unload = hero.tools.fregona.charge / hero.tools.fregona.cap;
        cook.hidden = false;
        eng.state = 'idle';
        await choose(110);
        w.t += 1.2;
        v.update();
        const fresh = [v.snapshot().online, eng.state, cook.state];
        cook.x = 612;
        w.t += 1.2;
        v.update();
        return {
          stale,
          fresh,
          unload,
          energy: hero.stamina,
          help: v.data.support,
          leak: JSON.stringify(__mop.saves.data).includes('prueba-solo-local'),
        };
      } finally {
        w.game.loop.wake();
      }
    });
    assert.equal(frames.length, 2);
    assert.deepEqual(
      frames[0].actions.map((a) => a.action),
      ['descargar', 'relevar'],
    );
    assert.deepEqual(out.stale, [false, 'walk', 'idle']);
    assert.equal(out.unload, 0.55);
    assert.deepEqual(out.fresh, [true, 'idle', 'walk']);
    assert.equal(out.help, 2);
    assert.equal(out.energy, 53);
    assert.equal(out.leak, false);
  },
);

test(
  'Turno vivo · radar táctil en POV, contactos, Zen y registro sin duplicar la cinta',
  { timeout: 140000 },
  async (t) => {
    const p = await page(t, {
      touch: true,
      save: { version: 2, settings: { view: 'pov', viewSet: true, reduceFx: true, ship: 'nexo' } },
    });
    await p.setViewportSize({ width: 320, height: 568 });
    await p.fill('[data-k=seed]', 'ECO13');
    await start(p, 'zen');
    for (let n = 0; n < 2; n++) {
      await p.evaluate(() => {
        const w = __mop.scene(),
          room = w.map.room(w.watch.data.signal),
          tile = room.floorTiles[2];
        Object.assign(w.player, w.map.tileCenter(tile.tx, tile.ty));
        w.t += 10;
        w.scanLeft = 0;
        w.ui.updateHud(w.hudState());
      });
      const radar = p.locator('button.scan.has-echo');
      assert.match(await radar.innerText(), /ECO/);
      assert.ok(await radar.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
      await radar.tap();
      await p.waitForFunction((count) => __mop.scene().watch.data.part === count, n + 1);
    }
    assert.equal(await p.evaluate(() => __mop.scene().view), 'pov');
    await p.evaluate(() => __mop.scene().endShift('quit'));
    await p.locator('.eval').waitFor();
    assert.equal(await p.evaluate(() => __mop.saves.data.workbench.nexo.tapes), 1);
    await p.reload();
    await p.locator('#boot').waitFor({ state: 'detached' });
    await start(p);
    const friend = await p.evaluate(() => {
      const w = __mop.scene(),
        med = w.crew.find((c) => c.prof === 'medica'),
        capt = w.crew.find((c) => c.prof === 'capitan');
      med.state = 'knocked';
      med.rescue(false);
      capt.state = 'knocked';
      capt.rescue(true);
      w.t = 480;
      w.endShift('time');
      return med.name;
    });
    await p.locator('.eval').waitFor();
    await p.reload();
    await p.locator('#boot').waitFor({ state: 'detached' });
    assert.deepEqual(await p.evaluate(() => __mop.saves.data.contacts), [friend]);
    await click(p, 'story');
    assert.ok((await p.innerText('.pact')).includes(friend));
  },
);

test('La portada estática de Hostinger abre la compilación y conserva invitaciones', async (t) => {
  const p = await browser.newPage();
  t.after(() => p.close());
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  const html = readFileSync('index.html', 'utf8');
  assert.doesNotMatch(html, /(?:src|href)="\/src\//);
  const compiled = readFileSync('deploy/dist/index.html', 'utf8');
  assert.doesNotMatch(compiled, /mop-static|mop-preload/);
  assert.match(compiled, /rel="preload"[^>]+turno-[^"]+\.webp/);
  for (const [url, body] of [['/', html], ['/dist/', readFileSync('dist/index.html', 'utf8')]]) {
    await p.route(origin + url + '?sala=ABCDE', r => r.fulfill({ contentType: 'text/html', body }));
    await p.goto(origin + url + '?sala=ABCDE#puente', { waitUntil: 'commit' });
    await p.waitForURL(origin + '/deploy/dist/?sala=ABCDE#puente');
    await p.locator('#boot').waitFor({ state: 'detached' });
    await p.locator('[data-act=join]').waitFor();
    assert.equal(await p.inputValue('[data-k=code]'), 'ABCDE');
  }
  assert.deepEqual(errors, []);
});

test('Hangar · caché por versión, primera escena preparada y avería en cadena', { timeout: 205000 }, async t => {
  const p = await page(t, { touch: true, save: { settings: { ship: 'aurora', reduceFx: true } } });
  p.setDefaultTimeout(75000);
  const load = async () => {
    await p.fill('[data-k=seed]', 'ORBITA');
    await click(p, 'story');
    await p.waitForFunction(() => window.__mop.scene().deck?.stage === 'ready');
    await p.locator('.launch-status').filter({ hasText: 'Cubierta lista' }).waitFor();
    assert.deepEqual(await p.evaluate(() => {
      const w = __mop.scene(), d = w.deck;
      return [w.started, w.t, d.parts.finishes.grain.image.width, d.parts.finishes.grain.image.depth,
        d.renderer.getContext().getError(), d.renderer.info.programs.length > 0];
    }), [false, 0, 512, 8, 0, true]);
  };
  await load();
  const packages = await p.evaluate(() => new Promise((resolve, reject) => {
    const db = indexedDB.open('mop13-hangar', 1);
    db.onsuccess = () => {
      const req = db.result.transaction('assets').objectStore('assets').getAllKeys();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    };
  }));
  assert.ok(packages.includes('muebles') && packages.includes('nave_aurora'));
  assert.ok(!packages.includes('nave_nexo') && !packages.includes('nave_fragua'));
  const missed = [];
  await p.route('**/*.glb', r => { missed.push(r.request().url()); return r.abort(); });
  await p.reload();
  await p.locator('#boot').waitFor({ state: 'detached' });
  await load();
  assert.deepEqual(missed, []);
  await click(p, 'go');
  await p.waitForFunction(() => __mop.scene().started);
  const out = await p.evaluate(() => {
    const w = __mop.scene(), d = w.deck, e = w.emerg;
    w.game.loop.sleep();
    const results = [w.director.triggerById('sobrepresion'), e.surge()];
    const q = e.pressure;
    e.freezePipe(q.pipe);
    e.breakPanel(q.panel, 'agua', false);
    if (q.panel.broken) throw Error('Se ha adelantado el corte');
    e.updatePressure(16);
    results.push(q.left, e.alerts().some(a => a.timer === 36 && a.title === 'Presión en pausa'));
    w.ship.integrity = 71;
    e.repairFixture(q.pipe);
    e.updatePressure(.1);
    e.updatePressure(.1);
    results.push(w.ship.integrity, q.panel.graceT, !e.pressure);
    e.surge();
    const next = e.pressure;
    e.updatePressure(36);
    results.push(next.panel.broken, !e.pressure, w.ship.gravity);
    e.repairFixture(next.pipe);
    e.repairFixture(next.panel);
    e.surge();
    const last = e.pressure;
    w.ship.gravity = false;
    e.updatePressure(38);
    if (last.left !== 36) throw Error('La fuga seguía avanzando sin gravedad');
    w.ship.gravity = true;
    w.ship.integrity = 30;
    e.updatePressure(38);
    if (e.pressure || last.panel.broken || !last.pipe.leaking) throw Error('La válvula de seguridad no protegió al equipo');
    const room = w.map.room('enfermeria');
    w.player.x = (room.x + 1.5) * 16;
    w.player.y = (room.y + 2.42) * 16;
    w.game.loop.delta = 0;
    w.dirt.add('agua', w.player.x + 9, w.player.y + 10, .96);
    for (let i = 0; i < 16; ++i) w.cleaning.trail(w.player.x + i, w.player.y + 5);
    d.render();
    const version = d.reflection.film.version;
    w.player.x += .4;
    d.render();
    const k = d.parts;
    const lamps = [...k.batches].filter(([key, b]) => key.startsWith('aplique') && b.visible);
    results.push(lamps.length > 0, lamps.every(([, b]) => !k.changed.has(b)), version === d.reflection.film.version);
    w.ship.gravity = false;
    d.render();
    results.push(d.reflection.wet.pixels.every(v => !v), d.renderer.getContext().getError());
    return results;
  });
  assert.deepEqual(out, [true, false, 36, true, 74, 45, true, true, true, true, true, true, true, true, 0]);
});

test('Transporte · una sola carga en manos, suelo, ingravidez y entrega', { timeout: 175000 }, async t => {
  const page3d = await page(t, { save: { settings: { ship: 'fragua', reduceFx: true } } });
  page3d.setDefaultTimeout(75000);
  await page3d.fill('[data-k=seed]', 'ORBITA');
  await start(page3d);
  const result = await page3d.evaluate(() => {
    const w = __mop.scene(), p = w.player, d = w.deck, c = w.crew[0];
    w.game.loop.sleep();
    w.game.loop.delta = 0;
    const counts = [];
    function inspect(label) {
      p.updateTool();
      d.follow.set(p.x / 16, p.y / 16);
      d.render('prepare');
      const list = [...d.parts.batches].filter(([, batch]) => batch.visible);
      const n = name => list.reduce((sum, [key, b]) => sum + (key.startsWith(name + '|') ? b.count : 0), 0);
      counts.push([label, n('bolsa_cuerpo'), n('bolsa'), n('fregona')]);
      const bag = list.find(([key]) => key.startsWith('bolsa_cuerpo|'))?.[1];
      return bag && Array.from(bag.instanceMatrix.array.slice(0, 16));
    }
    const act = id => w.interaction.gather().find(v => v.id === id).act();
    Object.assign(c, { x: p.x, y: p.y });
    w.combat.killCrew(c, 'prueba');
    const body = w.combat.corpses.at(-1), id = 'corpse:' + body.id;
    body.t = 4;
    w.combat.update(.02);
    inspect('suelo');
    const first = w.interaction.gather().find(v => v.id === id);
    first.act();
    const rival = { active: true, dead: false, carrying: null, body: null };
    const locked = !w.combat.pickUp(body, rival) && !w.combat.deliver(body, rival) && !w.combat.dropAt(body, p.x, p.y, rival);
    p.aim.x = .6;
    p.aim.y = -.8;
    const a = inspect('manos');
    p.x += 11;
    const b = inspect('paso');
    d.toggle();
    inspect('casco');
    d.toggle();
    w.ship.gravity = false;
    const start = [body.x, body.y];
    w.combat.update(.08);
    const attached = !body.sprite.visible && body.carried && body.x === start[0] && body.y === start[1];
    inspect('sin gravedad');
    act('drop-body');
    const rotation = body.sprite.rotation, x = body.x, y = body.y;
    for (let i = 0; i < 6; i++) { w.t += .04; w.combat.update(.04); }
    inspect('deriva');
    const free = body.sprite.visible && Math.hypot(body.x - x, body.y - y) > .05 && body.sprite.rotation === rotation;
    act(id);
    w.ship.gravity = true;
    p.vx = 0;
    p.slipConsequences();
    const floor = inspect('resbalón');
    act(id);
    inspect('recogida');
    const pod = w.map.props.find(r => r.kind === 'medPod');
    const deposit = w.interaction.gather().find(r => r.id === 'pod:' + pod.id);
    Object.assign(p, { x: deposit.x, y: deposit.y });
    deposit.act();
    deposit.act();
    first.act();
    const complete = !p.carrying && !p.body && !w.combat.corpses.includes(body) && w.stats.bodiesRecovered === 1;
    Object.assign(p, { x: start[0], y: start[1] });
    inspect('entrega');
    p.carrying = 'bag';
    inspect('basura');
    p.carrying = null;
    inspect('herramienta');
    return { counts, locked, attached, free, complete, same: a.slice(0, 12).every((v, i) => v === b[i]),
      height: a[13] > .5 && Math.abs(floor[13]) < .02, follows: Math.abs(b[12] - a[12] - 11/16) < .001 };
  });
  assert.deepEqual(result, {
    counts: [
      ['suelo', 1, 0, 1], ['manos', 1, 0, 0], ['paso', 1, 0, 0], ['casco', 1, 0, 0],
      ['sin gravedad', 1, 0, 0], ['deriva', 1, 0, 1], ['resbalón', 1, 0, 1], ['recogida', 1, 0, 0],
      ['entrega', 0, 0, 1], ['basura', 0, 1, 0], ['herramienta', 0, 0, 1],
    ],
    locked: true, attached: true, free: true, complete: true, same: true, height: true, follows: true,
  });
});

test('Cooperativo · un cuerpo, reconexión inicial y radar compartido sin duplicar la reparación', { timeout: 240000 }, async t => {
  const host = await page(t);
  host.setDefaultTimeout(75000);
  await click(host, 'mp');
  await click(host, 'create');
  const code = await host.innerText('.mp-codebig');
  const guest = await page(t, { path: '/?sala=' + code, touch: true, poll: true });
  guest.setDefaultTimeout(75000);
  await click(guest, 'join');
  await guest.locator('.mp-codebig').waitFor();
  await host.waitForFunction(() => __mop.mp.session.size === 2);
  await guest.evaluate(() => {
    const session = __mop.mp.session, send = session.sendUp.bind(session);
    window.readyAttempts = 0;
    session.sendUp = data => {
      if (data.k === 'ready' && ++window.readyAttempts === 1) return;
      send(data);
    };
  });
  await host.locator('[data-mode=historia]').click();
  // Se dibuja la primera imagen completa de cada navegador. Después se inspeccionan
  // los lotes bajo demanda para que la CPU deje correr la simulación y el sondeo HTTP.
  const enter = async p => {
    await click(p, 'go');
    await p.waitForFunction(() => __mop.scene().started);
    await p.evaluate(() => {
      const d = __mop.scene().deck, render = d.render.bind(d);
      d.render = mode => { if (mode !== 'frame') render(mode); };
    });
  };
  await Promise.all([enter(host), enter(guest)]);
  for (const p of [host, guest]) await p.waitForFunction(() => __mop.scene().players.length === 2);
  await guest.waitForFunction(() => __mop.scene().clientSync.joined && window.readyAttempts >= 2);
  const name = await host.evaluate(() => {
    const w = __mop.scene(), c = w.crew[0];
    const other = w.players.find(p => p.kind === 'remote');
    Object.assign(c, { x: other.x, y: other.y });
    w.combat.killCrew(c, 'prueba');
    const body = w.combat.corpses.at(-1);
    body.t = 4;
    w.combat.update(.01);
    return body.name;
  });
  const check = async (onFloor, holder) => {
    await guest.waitForFunction(({ onFloor, holder, name }) => {
      const w = __mop.scene();
      const floor = w.children.list.filter(o => o.visible && o.texture?.key === 'fx_bodybag').length;
      return floor === onFloor && w.players.filter(p => p.carrying === 'body').length === 1 - onFloor &&
        (!holder || w.players.some(p => p.kind === holder && p.carrying === 'body')) &&
        (holder !== 'local' || w.player.body?.name === name);
    }, { onFloor, holder, name });
    for (const browserPage of [host, guest]) {
      const count = await browserPage.evaluate(() => {
        const d = __mop.scene().deck;
        d.render('prepare');
        let count = 0;
        for (const [key, b] of d.parts.batches) if (b.visible && key.startsWith('bolsa_cuerpo|')) count += b.count;
        return count;
      });
      assert.equal(count, 1);
    }
  };
  await check(1, null);
  const handover = (actor, pick) => host.evaluate(({ actor, pick }) => {
    const w = __mop.scene(), p = w.players.find(p => p.kind === actor);
    const id = pick ? 'corpse:' + w.combat.corpses.at(-1).id : 'drop-body';
    w.interactions.get(p).gather().find(v => v.id === id).act();
  }, { actor, pick });
  await handover('remote', true);
  await check(0, 'local');
  await handover('remote', false);
  await check(1, null);
  await handover('local', true);
  await check(0, 'replica');
  await handover('local', false);
  await check(1, null);
  const mark = await host.evaluate(() => {
    const w = __mop.scene(), h = w.emerg.hull;
    if (!h.start()) throw Error('Falta el incidente compartido');
    const q = h.current;
    return {tx:q.tx, ty:q.ty};
  });
  await guest.waitForFunction(({tx,ty}) => {
    const q = __mop.scene().emerg.hull.current;
    return q?.tx === tx && q?.ty === ty;
  },mark);
  // La posición del invitado la simula su navegador. Esperar al siguiente envío de entrada.
  await guest.evaluate(() => {
    const w = __mop.scene(), q = w.emerg.hull.current;
    Object.assign(w.player,{x:q.x,y:q.y+8,vx:0,vy:0});
  });
  await host.waitForFunction(() => {
    const w=__mop.scene(), p=w.players.find(p=>p.kind==='remote');
    return w.map.roomAtPx(p.x,p.y) === w.emerg.hull.current?.room;
  });
  await guest.evaluate(() => __mop.scene().scan());
  await host.waitForFunction(() => __mop.scene().emerg.hull.current?.scanned);
  await guest.waitForFunction(() => __mop.scene().emerg.hull.current?.scanned);
  await host.evaluate(() => {
    const w = __mop.scene(), h = w.emerg.hull, q = h.current;
    h.reinforce(q);
    h.reinforce(q);
    if (w.stats.cracksRepaired !== 1) throw Error('Puntuación duplicada');
  });
  await guest.waitForFunction(() => {
    const h = __mop.scene().emerg.hull;
    return !h.current && h.plates.length === 1;
  });
  // Segunda intervención. El invitado juega por HTTP con latencia y el anfitrión por WebSocket.
  await guest.waitForFunction(()=>__mop.scene().scanLeft<=0);
  const cdp=await guest.context().newCDPSession(guest);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline:false,latency:80,downloadThroughput:650000,uploadThroughput:170000,
  });
  const score=await host.evaluate(()=>{
    const w=__mop.scene(), target=w.players.find(p=>p.kind==='remote');
    const summon=()=>w.spawnCreature('invasor',target.x,target.y,1,'la baliza',true);
    w.rules.add('coraza');
    w.pack.start(summon(),summon(),target,true);
    return w.stats.packsBroken;
  });
  await guest.waitForFunction(()=>{
    const w=__mop.scene();
    return w.pack.echo?.armored && w.pack.inRange(w.player);
  });
  await guest.evaluate(()=>__mop.scene().scan());
  await host.waitForFunction(()=>__mop.scene().pack.active?.openUntil>__mop.scene().t);
  await guest.waitForFunction(()=>__mop.scene().pack.echo?.openUntil>__mop.scene().t);
  const scored=await host.evaluate(()=>{
    const w=__mop.scene(), {lead,wing}=w.pack.active;
    lead.foam(.4,true);
    wing.foam(.4,true);
    return w.stats.packsBroken;
  });
  assert.equal(scored,score+1);
  await guest.waitForFunction(()=>!__mop.scene().pack.echo);
  // Un único contacto llega por sondeo HTTP aunque se repita su número en varias instantáneas.
  await host.evaluate(()=>{
    const w=__mop.scene(), target=w.players.find(p=>p.kind==='remote');
    w.rules.add('ecos');
    w.placeTrap(target.x,target.y);
    window.stepCount=0;
    const play=w.soundAt.bind(w);
    w.soundAt=(name,...args)=>{
      if ((name==='step'||name==='squelch') && args[2]===.8) window.stepCount++;
      return play(name,...args);
    };
  });
  await guest.evaluate(()=>{
    const w=__mop.scene(),p=w.player, previous=p.netState.bind(p);
    window.returnedSteps=0;
    const play=w.soundAt.bind(w);
    w.soundAt=(name,...args)=>{
      if ((name==='step'||name==='squelch') && args[2]===.8) window.returnedSteps++;
      return play(name,...args);
    };
    p.netState=()=>({...previous(),m:1,vx:70,vy:0,suit:[87,1,39,0]});
  });
  await guest.waitForFunction(()=>__mop.scene().echoes.pulse?.until>__mop.scene().t);
  await host.waitForFunction(()=>__mop.scene().players.some(p=>p.kind==='remote' && p.suit.load>.4));
  assert.equal(await host.evaluate(()=>window.stepCount),1);
  assert.equal(await guest.evaluate(()=>window.returnedSteps),0);
  await cdp.detach();
});

test(
  'Fatiga del casco · pernos, ecos, memoria, puerta bloqueada y rotura en la misma pared',
  { timeout: 170000 },
  async (t) => {
    const p = await page(t, { touch: true });
    p.setDefaultTimeout(75000);
    await p.fill('[data-k=seed]', 'ORBITA');
    await click(p, 'modes');
    await click(p, 'challenges');
    await p.tap('[data-ch=m_fatiga]');
    assert.match(await p.innerText('.brief'), /Reforzar 2 de las 3 fisuras/);
    await click(p, 'go');
    await p.waitForFunction(() => __mop.scene().started && !__mop.scene().deck.loading);
    const result = await p.evaluate(() => {
      const w = __mop.scene(),
        h = w.emerg.hull,
        p = w.player,
        it = w.interaction;
      w.game.loop.sleep();
      const round = (at) => {
        w.t = at;
        h.update(0.01);
        const q = h.current;
        if (!q) throw Error('Se perdió la ronda de ' + at);
        Object.assign(p, { x: q.x, y: q.y + 8, vx: 0, vy: 0 });
        return q;
      };
      const repair = (q) => {
        it.update(0, false);
        it.update(0.01, true);
        if (it.job?.kind !== 'hull') throw Error('Faltan los pernos');
        for (const step of [0, 3, 1, 4, 2, 5]) {
          const job = it.job;
          it.work(job.ticket, job.revision, (job.target + step) % 6);
        }
        h.reinforce(q); // paquete duplicado
        w.missions.update(0.6);
      };
      const q = round(12);
      const alert = w.emerg.alerts().some((a) => a.timer === 32 && a.id === 'fatiga:1');
      const c = w.crew.find((c) => c.arch.role === 'tecnico') ?? w.crew.find((c) => c.prof === 'robot');
      Object.assign(c, { x: p.x, y: p.y, state: 'idle', activity: null, task: null, hidden: false });
      c.noticeHull(q.room, 0);
      c.noticeHull(q.room, 0);
      const helped = q.left === 38 && q.brace === c.name && c.memory.some((m) => m.kind === 'braced');
      w.watch.state.signal = null;
      w.scan();
      const radar = q.scanned && q.left === 48 && !h.scan(p) && q.left === 48;
      repair(q);
      const half = !w.missions.challengeGoal().done && !h.current && w.stats.cracksRepaired === 1;
      const second = round(71);
      it.update(0, false);
      it.update(0.01, true);
      const late = it.job;
      const count = w.stats.emergencies;
      h.update(33);
      if (late) it.work(late.ticket, late.revision, late.target);
      const breach = w.emerg.breaches.at(-1);
      const ruptured =
        !!late &&
        !it.job &&
        !h.current &&
        breach?.tx === second.tx &&
        breach?.ty === second.ty &&
        w.stats.emergencies === count &&
        w.stats.cracksRepaired === 1;
      if (breach) w.emerg.seal(breach, 1, true);
      const third = round(130);
      repair(third);
      w.t = 179;
      h.update(1);
      const goal =
        w.missions.challengeGoal().done &&
        !h.current &&
        h.plates.length === 2 &&
        w.stats.cracksRepaired === 2 &&
        !h.start();
      // Una presa que cambia de posición no arrastra el punto de escucha.
      const point = [16.5 * 16, 13.5 * 16];
      Object.assign(p, { x: point[0], y: point[1] });
      const rat = w.spawnCreature('rata', p.x + 48, p.y, 1, 'test', true);
      const heard = rat.investigate(p);
      p.x -= 24;
      rat.update(0.016);
      const decoy = heard && rat.listening && rat.path.at(-1)?.tx === 16 && !rat.investigate(p);
      rat.stunT = 0.3;
      rat.update(0.016);
      const stopped = !rat.listening && rat.path.length === 0;
      // Se cierra una esclusa entre el inicio del salto y el siguiente paso de simulación.
      const door = w.map.doors.find((d) => d.orient === 'h');
      const { tx, ty } = door.tiles[0];
      const loc = w.map.tileCenter(tx, ty);
      Object.assign(p, { x: loc.x, y: loc.y + 13 });
      const hunter = w.spawnCreature('invasor', loc.x, loc.y - 13, 1, 'test', true);
      Object.assign(hunter, { state: 'chase', chaseTarget: p, thinkT: 3, windupT: 0.14, noticed: true });
      door.locked = true;
      const hp = p.hp;
      hunter.update(0.02);
      const blocked = !hunter.lungeT && !hunter.windupT && p.hp === hp;
      door.locked = false;
      hunter.update(0.02);
      const open = hunter.windupT > 0;
      Object.assign(c, { x: 16.5 * 16, y: 13.5 * 16, state: 'idle', task: null });
      c.remember('slip');
      c.x -= 16;
      const detour = c.goTo(17, 13) && !c.path.some((s) => s.tx === 16 && s.ty === 13);
      w.t += 46;
      const forgot = c.goTo(17, 13) && c.path.some((s) => s.tx === 16 && s.ty === 13);
      return {
        duration: w.cfg.duration,
        alert,
        helped,
        radar,
        half,
        ruptured,
        goal,
        decoy,
        stopped,
        blocked,
        open,
        detour,
        forgot,
      };
    });
    assert.deepEqual(result, {
      duration: 180,
      alert: true,
      helped: true,
      radar: true,
      half: true,
      ruptured: true,
      goal: true,
      decoy: true,
      stopped: true,
      blocked: true,
      open: true,
      detour: true,
      forgot: true,
    });
    const report = await p.evaluate(() => {
      __mop.ui.showPause();
      document.querySelector('.cadence').open = true;
      document.querySelector('[data-act=measure]').click();
      const area = document.querySelector('[data-perf]');
      return { visible: !area.hidden, fits: area.getBoundingClientRect().right <= innerWidth, text: area.value };
    });
    assert.ok(report.visible && report.fits);
    assert.match(report.text, /WebGL 2[\s\S]+Cubierta 3D[\s\S]+POV/);
  },
);

test('Beta 7 · Puente en gravedad cero, ecología, daños, jefes y final guardado', {timeout: 160000}, async t => {
  const p = await page(t, { save:{night:10, settings:{view:'deck',viewSet:true,ship:'aurora',reduceFx:false}} });
  p.setDefaultTimeout(75000);
  await p.fill('[data-k=seed]','ORBITA');
  await click(p,'story');
  await p.selectOption('#duty','ciencia');
  const normal = await p.evaluate(()=>__mop.scene().player.tools.trampa.cap);
  await click(p,'go');
  await p.waitForFunction(()=>__mop.scene().started);
  const crossing = await p.evaluate(() => {
    const w=__mop.scene(), r=w.map.room('puente'), h=w.player;
    w.game.loop.sleep();
    const d=r.doors.find(d=>d.orient==='h');
    const x=d.tiles[0].tx+d.tiles.length/2, z=d.tiles[0].ty+.5;
    w.ship.gravity=false;
    const plate = () => w.deck.parts.batches.get('plane/'+r.def.short.toUpperCase()).instanceMatrix.array[12];
    Object.assign(h,{x:x*16,y:z*16+40,floatOff:9});
    w.deck.render();
    const resting=plate();
    h.y=z*16+6;
    w.deck.follow.set(h.x/16,h.y/16);
    w.deck.render();
    w.ui.labels.clear();
    const action = w.interaction.gather().find(a=>a.id==='door:'+d.id);
    w.ui.labels.prompt(h.x,h.y-18,action.label,0);
    w.ui.labels.update({x:0,y:0},1);
    const head=w.ui.labels.helmet();
    const prompt=document.querySelector('.wl.prompt').getBoundingClientRect();
    return {extra:h.tools.trampa.cap,x,resting,crossing:plate(),room:r.def.short,
      head:head.y,prompt:prompt.bottom, width:d.tiles.length, label:action.label,
      banner:getComputedStyle(document.querySelector('#hud .banner')).display};
  });
  if (process.env.MOP_CAPTURES) await p.screenshot({path:process.env.MOP_CAPTURES+'/puente.png'});
  assert.equal(crossing.extra,normal+2);
  assert.match(crossing.label,/Puente/);
  assert.equal(crossing.banner,'none');
  assert.ok(Math.abs(crossing.x-crossing.resting)<0.01,JSON.stringify(crossing));
  assert.ok(Math.abs(crossing.crossing-crossing.x)>crossing.width/2+.5,JSON.stringify(crossing));
  assert.ok(crossing.head - crossing.prompt >= 12,JSON.stringify(crossing));
  const result = await p.evaluate(()=>{
    const w=__mop.scene(), l=w.logbook;
    w.ui.labels.clear();
    w.ship.gravity=true;
    const prop=[...l.byId.values()][0];
    l.heatAt(prop,6);
    const damaged=l.packet().damage.includes(prop.id) && l.drain===3;
    l.weld(prop);
    l.weld(prop);
    const repaired=!prop.state.burnt && w.stats.welds===1 && l.drain===0;
    l.heatAt(prop,6);
    const b=w.emerg.startBreach('puente');
    const pull=()=>w.emerg.pullAt(b.x,b.y+8).y;
    const initial=pull();
    w.emerg.seal(b,.5,true);
    const partial=pull();
    w.emerg.seal(b,.5,true);
    const closed=pull();
    w.t+=.6;
    w.deck.render();
    const scene=document.querySelector('.emergency-cut')?.textContent;
    w.t=65; // Se ha agotado la protección inicial de fauna.
    const room=w.map.room('comedor');
    const point=room.floorTiles.find(t=>!w.map.isSolidPx(16*t.tx+8,16*t.ty+8));
    const a=w.spawnCreature('rata',16*point.tx+8,16*point.ty+8,1,'prueba',true);
    a.feed(2);
    a.feed(2);
    const births=w.stats.births;
    w.bosses.spawn('reina');
    w.bosses.shield=false;
    w.bosses.hit('disinfect',40);
    const first=w.bosses.phase;
    w.bosses.hit('disinfect',35);
    const second=w.bosses.phase;
    w.stats.creaturesCaptured=3;
    w.t=w.cfg.duration;
    w.endShift('time');
    const saved=JSON.parse(localStorage.getItem('mop13-save-v1')).campaign[w.shipStyle];
    return {damaged,repaired,initial,partial,closed,births,scene,first,second,
       faults:saved.faults,ending:saved.endings,bonds:Object.keys(saved.bonds).length};
  });
  assert.equal(result.damaged,true);
  assert.equal(result.repaired,true);
  assert.ok(result.initial<result.partial && result.partial<0 && result.closed===0,JSON.stringify(result));
  assert.match(result.scene,/Despresurización/);
  assert.equal(result.births,1);
  assert.deepEqual([result.first,result.second],[2,3]);
  assert.equal(result.faults.length,1);
  assert.deepEqual(result.ending,['reserva']);
  assert.ok(result.bonds>0);
});

test('Dormitorios · borde del mamparo en móvil y desvío de una persecución', {timeout: 165000}, async t => {
  const p = await page(t, {touch: true, save: {night: 1, settings: {
    view: 'deck', viewSet: true, ship: 'aurora', reduceFx: false, master: 0,
  }}});
  p.setDefaultTimeout(75000);
  await p.setViewportSize({width: 390, height: 644});
  await p.fill('[data-k=seed]', 'SALA');
  await start(p);
  const frames = await p.evaluate(() => {
    const w = __mop.scene(), d = w.deck, h = w.player, room = w.map.room('dormitorios');
    w.game.loop.sleep();
    w.t = 38;
    h.y = (room.y + .71) * 16;
    h.aim = {x: .94, y: .34};
    const x = room.x + 4.5, z = room.y - .5;
    return [-.2, 0, .2].map(step => {
      h.x = (room.x + 4.96 + step) * 16;
      d.follow.set(h.x/16, h.y/16);
      d.render();
      const layers = {};
      for (const [key, batch] of d.parts.batches) {
        const a = batch.instanceMatrix.array;
        for (let i = 0; i < batch.count * 16; i += 16) {
          if (Math.abs(a[i+12]-x) > .001 || Math.abs(a[i+14]-z) > .001) continue;
          if (key === 'box/alloy' && Math.abs(a[i] - .998) < .001) layers.core = a[i+13]+a[i+5]/2;
          if (key.startsWith('tapa_')) layers.rim = a[i+13] - .005;
          if (key.startsWith('muro_')) layers.wall = a[i+13] + 1.67;
        }
      }
      layers.sign = d.parts.batches.get('plane/DORMITORIOS').instanceMatrix.array[12];
      return layers;
    });
  });
  for (const f of frames) {
    assert.ok(f.core > 1.6 && f.wall - f.core > .01 && f.rim - f.wall > .01, JSON.stringify(f));
    assert.equal(f.sign, frames[0].sign);
  }

  const rescue = await p.evaluate(() => {
    const w = __mop.scene(), h = w.player;
    const guard = w.crew.find(c => c.prof === 'seguridad') ?? w.crew.find(c => c.prof !== 'inspector' && !c.isGuest);
    Object.assign(guard, {x: 318, y: 216, health: guard.healthMax, state: 'idle', task: null,
      bravery: 1, relation: 80, fear: 0, hidden: false});
    Object.assign(h, {x: 302, y: 216, hp: h.maxHp, hidden: false});
    const c = w.spawnCreature('invasor', 358, 216, 1, 'prueba', true);
    Object.assign(c, {state: 'chase', hidden: false, chaseTarget: h, rageTarget: h, rageT: 10});
    guard.perceive();
    const healthy = c.chaseTarget === h && w.stats.covers === 0;
    h.hp = .35 * h.maxHp;
    c.windupT = .1;
    guard.perceive();
    const windup = c.chaseTarget === h && w.stats.covers === 0;
    c.windupT = 0;
    guard.perceive();
    const diverted = c.chaseTarget === guard && c.pickTarget(120) === guard && c.path.length > 0;
    const remembered = guard.memory.some(m => m.kind === 'cover');
    w.t += 3;
    const expired = c.pickTarget(120) === h;
    c.chaseTarget = h;
    guard.perceive();
    const cooldown = c.chaseTarget === h && w.stats.covers === 1;
    const mate = w.crew.find(a => a !== guard);
    Object.assign(mate, {x: 302, y: 216, health: mate.healthMax * .4, state: 'idle', fear: 40, hidden: false});
    w.t += 25;
    guard.fear = 0;
    c.chaseTarget = mate;
    guard.perceive();
    const escaped = c.chaseTarget === guard && mate.fear < 35 &&
      mate.memory.some(m => m.kind === 'protected') && w.stats.covers === 2;
    // La puerta se cierra durante la distracción. La pared cancela la
    // preferencia por el compañero, incluso antes de que venza el tiempo.
    const door = w.map.room('dormitorios').doors.find(d => d.orient === 'h');
    const {tx, ty} = door.tiles[0];
    const x = (tx + .5) * 16;
    Object.assign(guard, {x, y: (ty + 1.5) * 16});
    Object.assign(c, {x, y: (ty - .5) * 16});
    door.locked = true;
    const blocked = c.pickTarget(120) !== guard && c.coverTarget === null;
    return {healthy, windup, diverted, remembered, expired, cooldown, escaped, blocked};
  });
  assert.deepEqual(rescue, {healthy: true, windup: true, diverted: true, remembered: true,
    expired: true, cooldown: true, escaped: true, blocked: true});
});

test('Beta 7.2 · enfriar con espuma, soldar, sellar y animar la fauna en móvil', {timeout: 245000}, async t => {
  const p = await page(t, {touch: true, save: {night: 1, settings: {
    view:'deck', viewSet:true, ship:'aurora', reduceFx:false, master:0,
  }}});
  p.setDefaultTimeout(105000);
  await p.setViewportSize({width:390,height:644});
  await p.fill('[data-k=seed]','SALA');
  await start(p);
  const state = await p.evaluate(() => {
    const w=__mop.scene(), h=w.player, l=w.logbook, d=w.deck;
    w.game.loop.sleep();
    w.t=40;
    const eq=[...l.byId.values()].find(e => e.kind==='console');
    const heat=()=>eq.state.heat ?? 0;
    const foam=()=>{
      w.cleaning.emit('foam', eq.tx*16+8, (eq.ty+1)*16-5, 0, -180, null);
      w.cleaning.update(1/60);
    };
    h.x=(eq.tx+eq.w/2)*16;
    h.y=(eq.ty+2.35)*16;
    d.follow.set(h.x/16,h.y/16);
    l.heatAt(eq,4.2);
    const hot=heat(), packet=l.packet();
    l.sync(packet);
    const sent=heat();
    const before=heat();
    foam();
    const cool=heat()<before;
    const b=w.emerg.startBreach(eq.room);
    if (!b) throw Error('Se esperaba una superficie libre en el puente');
    w.emerg.seal(b,.54,true);
    d.render();
    for(let i=0; i<17; i++) foam();
    const saved=!heat() && w.stats.equipmentCooled===1 && !eq.state.burnt;
    l.heatAt(eq,4);
    l.cool(eq,5,true);
    const once=w.stats.equipmentCooled===1;
    l.heatAt(eq,6);
    foam();
    const broken=eq.state.burnt && !heat() && l.drain===3;
    l.weld(eq);
    const fixed=!eq.state.burnt && eq.state.weldedAt===w.t && l.packet().rebuilt.includes(eq.id);
    w.emerg.seal(b,.46,true);
    l.sync();
    const reset=!heat() && !eq.state.burnt && eq.state.weldedAt===undefined && l.drain===0;
    const actors=['rata','invasor','glorp','babosa','insecto'].map((key,i)=>{
      const c=w.spawnCreature(key,h.x+((i%3)-1)*16,h.y+16+Math.floor(i/3)*14,1,'prueba',true);
      c.state='chase';
      c.chaseTarget=h;
      c.sprite.setVisible(true).setScale(c.displayScale());
      c.lungeT=.12;
      c.updateSprite(1/60);
      return c;
    });
    const rigs=d.parts.rigs.people;
    const render=()=>{
      d.elapsed=1/30;
      d.render();
    };
    render();
    const bone=(i,name)=>rigs.get(actors[i].sprite)?.get(actors[i].species)?.bone(name);
    const jaws=!!bone(0,'cola4') && !!bone(1,'garraL_1') && !!bone(2,'masa') &&
      !!bone(3,'concha') && !!bone(4,'alaL');
    const area=bone(2,'masa')?.scale;
    const beforeLanding=area?.y;
    for(const c of actors) { c.lungeT=0; c.updateSprite(1/60); }
    render();
    const afterLanding=area?.y;
    const volume=area && area.x*area.y*area.z;
    const normal=actors[1];
    normal.damage(1,'player',1,0,h);
    normal.updateSprite(1/60);
    render();
    const ok=actors.every(c=>Number.isFinite(c.x) && Number.isFinite(c.y));
    return {hot,sent,cool,saved,once,broken,fixed,reset,sealed:b.sealed,jaws,beforeLanding,
      afterLanding,volume,ok,adaptive:d.adaptive.active,shadow:d.sun.shadow.mapSize.x,
      error:d.renderer.getContext().getError()};
  });
  assert.ok(state.hot>.6 && Math.abs(state.hot-state.sent)<.07, JSON.stringify(state));
  for (const key of ['cool','saved','once','broken','fixed','reset','sealed','jaws','ok','adaptive'])
    assert.equal(state[key],true,key+' · '+JSON.stringify(state));
  assert.ok(state.afterLanding < state.beforeLanding && Math.abs(state.volume-1)<.001, JSON.stringify(state));
  assert.equal(state.shadow,1536);
  assert.equal(state.error,0);
});

test('Punto de fusión · tres equipos accesibles, dos rescates con el chorro y un fallo por tiempo', {timeout: 200000}, async t => {
  const p = await page(t, {touch:true, save:{settings:{view:'deck',viewSet:true,ship:'aurora',master:0,lightMode:true}}});
  p.setDefaultTimeout(105000);
  await p.fill('[data-k=seed]','SALA');
  await click(p,'modes');
  await click(p,'challenges');
  await p.tap('[data-ch=m_fusion]');
  assert.match(await p.innerText('.brief'), /Enfriar 2 equipos con espuma/);
  await click(p,'go');
  await p.waitForFunction(()=>__mop.scene().started);
  const a = await p.evaluate(()=>{
    const w=__mop.scene(), h=w.player, l=w.logbook;
    w.game.loop.sleep();
    h.setTool('espuma',true);
    const start = h.toolState.charge;
    const ids=[], targets=[];
    const incident = (time,save) => {
      w.t=time;
      l.update();
      const prop=l.surge.prop;
      ids.push(prop.id);
      const alert=w.emerg.alerts().find(a=>a.id==='heat:'+prop.id);
      const from=h.tile();
      const spot=prop.spots.find(s=>w.nav.findPath(from.tx,from.ty,s.tx,s.ty));
      targets.push(!!spot && alert?.timer===32 && l.packet().surge[0]===prop.id);
      if (save) {
        h.x=spot.tx*16+8;
        h.y=spot.ty*16+8;
        const x=(prop.tx+prop.w/2)*16, y=(prop.ty+prop.h/2)*16;
        const dx=x-h.x, dy=y-h.y;
        h.facing=Math.abs(dx)>Math.abs(dy) ? (dx>0?'right':'left') : (dy>0?'down':'up');
        const hand=h.hand();
        const ux=x-hand.x, uy=y-(hand.y+6), d=Math.hypot(ux,uy);
        h.aim={x:ux/d,y:uy/d};
        for(let i=0;i<60 && l.surge;i++){
          w.cleaning.use(h,1/60);
          w.cleaning.update(1/60);
        }
        w.cleaning.stopLoops();
      } else {
        w.t=time+32;
        l.update();
      }
      w.missions.update(1);
      return {id:prop.id,burnt:!!prop.state.burnt,count:w.stats.equipmentCooled,
        goal:w.missions.challengeGoal().done,open:!!l.surge};
    };
    const first=incident(6,true), missed=incident(56,false);
    const repair=w.emerg.alerts().find(a=>a.id==='weld:'+missed.id);
    const cause=w.stats.story.some(s=>s.startsWith('La sobrecarga dañó'));
    const last=incident(106,true);
    w.t=148;
    l.update();
    return {duration:w.cfg.duration,unique:new Set(ids).size,targets,first,missed,last,
      correctNotice:cause && repair?.risk.startsWith('Acércate'),
      used:start-h.toolState.charge,drain:l.drain,extra:!!l.surge};
  });
  assert.equal(a.duration,150);
  assert.equal(a.correctNotice,true);
  assert.equal(a.unique,3);
  assert.deepEqual(a.targets,[true,true,true]);
  assert.ok(a.first.count===1 && !a.first.burnt && !a.first.goal && !a.first.open,JSON.stringify(a));
  assert.ok(a.missed.burnt && !a.missed.goal && !a.missed.open,JSON.stringify(a));
  assert.ok(a.used>0 && a.last.goal && a.last.count===2 && !a.last.burnt && !a.extra && a.drain===3,JSON.stringify(a));
});

test('Beta 7.3 · cerco en móvil, radar con alcance real, fallo y espuma', {timeout: 200000}, async t => {
  const p = await page(t, {touch:true, save:{settings:{view:'deck',viewSet:true,ship:'aurora',master:0,lightMode:true}}});
  p.setDefaultTimeout(105000);
  await p.setViewportSize({width:390,height:644});
  await p.fill('[data-k=seed]','SALA');
  await click(p,'modes');
  await click(p,'challenges');
  await p.tap('[data-ch=m_cerco]');
  assert.match(await p.innerText('.brief'), /Romper 2 de los 3 cercos/);
  await click(p,'go');
  await p.waitForFunction(()=>__mop.scene().started);
  const a=await p.evaluate(()=>{
    const w=__mop.scene(), h=w.player, hunt=w.pack;
    w.game.loop.sleep();
    w.t=6.1;
    hunt.update();
    const {lead,wing}=hunt.active;
    const alert=w.emerg.alerts().find(a=>a.id==='cerco');
    const remote=hunt.packet();
    const tooFar=hunt.scan(h);
    const start=h.hp, initial=lead.x;
    const steps=lead.path.length+wing.path.length;
    for (let i=0;i<600 && !hunt.inRange(h);i++) {
      w.t+=1/60;
      hunt.update();
      lead.update(1/60);
      wing.update(1/60);
    }
    w.ui.updateHud(w.hudState());
    w.deck.render();
    return {duration:w.cfg.duration, roles:[lead.packRole,wing.packRole],timer:alert.timer,
      packet:remote.until===hunt.active.until,steps,tooFar,safe:h.hp===start,
      moved:lead.x!==initial || lead.y!==remote.a.y,near:hunt.inRange(h)};
  });
  assert.ok(a.steps>0 && a.moved && a.safe && a.near && !a.tooFar && a.packet,JSON.stringify(a));
  assert.deepEqual(a.roles,[1,2]);
  assert.equal(a.duration,150);
  assert.ok(Math.abs(a.timer-12)<.001);
  assert.match(await p.innerText('[data-k=scanHint]'),/PULSO/);
  await p.tap('[data-k=scan]');
  const b=await p.evaluate(()=>{
    const w=__mop.scene(), h=w.player, hunt=w.pack;
    w.missions.update(1);
    const first={score:w.stats.packsBroken,retreat:w.creatures.filter(c=>c.state==='escape').length,
      goal:w.missions.challengeGoal().done,closed:!hunt.active && !hunt.packet()};
    w.scan();
    w.t=55;
    hunt.update();
    const missed=hunt.active;
    w.t=missed.until+.01;
    hunt.update();
    const late=hunt.scan(h);
    const fail={rage:missed.lead.rageTarget===h && missed.wing.rageTarget===h,late,score:w.stats.packsBroken};
    w.t=105;
    hunt.update();
    const last=hunt.active;
    h.setTool('espuma',true);
    h.x=12*16+8;
    h.y=13*16+10;
    h.facing='right';
    h.aim={x:1,y:0};
    last.wing.x=h.x+30;
    last.wing.y=h.y;
    for (let i=0;i<55 && hunt.active;i++) {
      w.cleaning.use(h,1/60);
      w.cleaning.update(1/60);
    }
    w.cleaning.stopLoops();
    w.missions.update(1);
    w.t=149;
    hunt.update();
    return {first,fail,score:w.stats.packsBroken,foam:last.wing.foamT,won:w.missions.challengeGoal().done,
      closed:!hunt.active,story:w.stats.story.filter(s=>s.startsWith('Cerco roto'))};
  });
  assert.deepEqual(b.first,{score:1,retreat:2,goal:false,closed:true});
  assert.deepEqual(b.fail,{rage:true,late:false,score:1});
  assert.ok(b.score===2 && b.foam>0 && b.won && b.closed,JSON.stringify(b));
  assert.match(b.story.join(' '),/radar.*espuma/);
});

test('Beta 7.3 · rescate de un compañero, sobrecarga en cadena y misión de Historia pendiente', {timeout: 200000}, async t => {
  const p=await page(t,{save:{night:4,settings:{view:'pov',viewSet:true,ship:'aurora',master:0,lightMode:true}}});
  p.setDefaultTimeout(105000);
  await p.fill('[data-k=seed]','PANEL');
  await click(p,'story');
  assert.match(await p.innerText('.brief'),/Capturar al Glorp gigante/);
  await click(p,'go');
  await p.waitForFunction(()=>__mop.scene().started);
  const a=await p.evaluate(()=>{
    const w=__mop.scene(),h=w.player,l=w.logbook;
    w.game.loop.sleep();
    w.t=95;
    const c=w.crew.find(c=>c.organic && c.available);
    Object.assign(c,{x:200,y:218,hidden:false,state:'idle',fear:35,relation:50});
    Object.assign(h,{x:238,y:218});
    const pair=[256,278].map(x=>{
      const actor=w.spawnCreature('invasor',x,218,1,'prueba',true);
      actor.chaseTarget=c;
      actor.state='chase';
      return actor;
    });
    w.pack.update();
    const roles=pair.map(c=>c.packRole);
    const start=w.emerg.musicPressure();
    w.t+=3;
    w.pack.update();
    const end=w.emerg.musicPressure();
    w.scan();
    const rescue=[w.stats.packsBroken,c.fear,c.relation,c.memory.some(m=>m.kind==='protected'),
      pair.every(target=>!w.response.valid({kind:'fight',target}))];
    const cause=()=>w.director.triggerById('derivacion');
    const play=(time,method)=>{
      w.t=time;
      if(!cause()) return {err:'No comienza la sobrecarga'};
      const {prop,until}=l.surge, panel=w.map.room(prop.room).panel;
      const before=panel.broken && until===time+32 && l.packet().surge[2] && !cause();
      if(method==='panel') w.emerg.repairFixture(panel);
      if(method==='crew') w.emerg.repairByCrew(panel,c);
      if(method==='foam') l.cool(prop,6,true);
      if(method==='late') {
        w.t=until;
        l.cool(prop,6,true);
        l.update();
      }
      return {before,open:!!l.surge,burnt:!!prop.state.burnt,panel:panel.broken,cooled:w.stats.equipmentCooled};
    };
    const panel=play(120,'panel'),crew=play(165,'crew'),foam=play(210,'foam'),late=play(255,'late');
    w.bosses.spawn('glorp');
    w.t=w.cfg.duration;
    w.endShift('time');
    const d=__mop.saves.data;
    return {roles,start,end,rescue,panel,crew,foam,late,night:d.night,recorded:d.missionsDone.includes('plaga_bano')};
  });
  assert.deepEqual(a.roles,[1,2]);
  assert.ok(a.end>a.start,JSON.stringify(a));
  assert.deepEqual(a.rescue,[1,14,66,true,true]);
  assert.deepEqual(a.panel,{before:true,open:false,burnt:false,panel:false,cooled:0});
  assert.deepEqual(a.crew,a.panel);
  assert.deepEqual(a.foam,{before:true,open:false,burnt:false,panel:true,cooled:1});
  assert.deepEqual(a.late,{before:true,open:false,burnt:true,panel:true,cooled:1});
  assert.equal(a.night,5);
  assert.equal(a.recorded,false);
});

test('Beta 7.4 · Coraza viva en móvil, cambio a POV y retirada por impacto real', {timeout:200000}, async t=>{
  const p=await page(t,{touch:true,save:{settings:{view:'deck',viewSet:true,ship:'aurora',master:0,lightMode:true}}});
  p.setDefaultTimeout(105000);
  await p.setViewportSize({width:390,height:644});
  await p.fill('[data-k=seed]','SALA');
  await click(p,'modes');
  await click(p,'challenges');
  await p.tap('[data-ch=m_coraza]');
  assert.match(await p.innerText('.brief'),/Dispersar 2 parejas de Centinelas/);
  await click(p,'go');
  await p.waitForFunction(()=>__mop.scene().started);
  const first=await p.evaluate(()=>{
    const w=__mop.scene(), h=w.player;
    w.game.loop.sleep();
    w.t=6.1;
    w.pack.update();
    const {lead,wing}=w.pack.active;
    for(let i=0;i<600 && !w.pack.inRange(h);i++){
      w.t+=1/60;
      w.pack.update();
      lead.update(1/60);wing.update(1/60);
    }
    lead.foam(.5,true);wing.freeze(.5,true);
    w.ui.updateHud(w.hudState());
    w.deck.render();
    return [w.pack.packet()?.armored,lead.foamT,wing.freezeT,w.stats.packsBroken,w.cfg.duration];
  });
  assert.deepEqual(first,[true,0,0,0,150]);
  assert.match(await p.innerText('[data-k=scanHint]'),/PULSO/);
  await p.tap('[data-k=scan]');
  const state=await p.evaluate(()=>{
    const w=__mop.scene();
    w.ui.updateHud(w.hudState());
    const a=w.emerg.alerts().find(a=>a.id==='cerco');
    return [w.stats.packsBroken,Math.round(a.timer),a.timerLabel];
  });
  assert.deepEqual(state,[0,7,'Cierre en']);
  assert.match(await p.innerText('[data-k=scanHint]'),/ESPUMA/);
  await p.tap('[data-k=scan]');
  assert.equal(await p.evaluate(()=>__mop.scene().player.tool),'espuma');
  const end=await p.evaluate(()=>{
    const w=__mop.scene(), h=w.player;
    w.deck.toggle();
    const shots=[];
    for(const t of [0,56]){
      if(t){
        w.t=t;
        w.pack.update();
      }
      const {lead,wing}=w.pack.active;
      h.x=12*16+8;
      h.y=13*16+10;
      h.facing='right';
      h.aim={x:1,y:0};
      Object.assign(wing,{x:h.x+30,y:h.y});
      if(t) w.watch.scan(h);
      lead.update(.016);wing.update(.016);
      if(!t) w.deck.render();
      for(let i=0;i<55 && w.pack.active;i++){
        w.cleaning.use(h,1/60);
        w.cleaning.update(1/60);
      }
      w.cleaning.stopLoops();
      w.missions.update(1);
      shots.push([w.stats.packsBroken,wing.foamT>0,w.missions.challengeGoal().done]);
    }
    return [shots,w.view,!w.pack.packet()];
  });
  assert.deepEqual(end,[[[1,true,false],[2,true,true]],'pov',true]);
});

test('Beta 7.5 · enlace, botas mojadas, captura con carrera y reutilización de la trampa', {timeout:200000}, async t=>{
  const p=await page(t,{touch:true,path:'/?reto=ecos',save:{settings:{view:'deck',viewSet:true,ship:'aurora',master:0,reduceFx:true}}});
  p.setDefaultTimeout(105000);
  const shaderErrors=[];
  p.on('console',m=>{if(/SHADER ERROR|GL_INVALID|VALIDATE_STATUS/i.test(m.text()))shaderErrors.push(m.text().slice(0,200))});
  await p.setViewportSize({width:390,height:644});
  await p.locator('.encounter').waitFor();
  assert.match(await p.innerText('.encounter'),/Ecos de cubierta/i);
  await click(p,'play');
  assert.match(await p.innerText('.brief'), /Atraer 2 ratas por eco/);
  await click(p,'go');
  await p.waitForFunction(()=>__mop.scene().started);
  const result=await p.evaluate(()=>{
    const w=__mop.scene(),h=w.player;
    w.game.loop.sleep();
    const dt=1/60;
    const start={x:h.x,y:h.y};
    const tool=h.tool, entries=[];
    // El tramo inicial del pasillo es transitable en todas las distribuciones.
    for(let i=0;i<2;i++){
      Object.assign(h,{...start,vx:0,vy:0,fallT:0,gaitPhase:0});
      Object.assign(w.touch,{active:true,dx:0,dy:0,aimActive:true,ax:1,ay:0,use:true,run:false});
      w.t+=3;
      h.update(dt);
      const trap=w.traps.at(-1);
      const quiet=!w.echoes.pulse;
      Object.assign(w.touch,{dx:1,use:false,run:true});
      w.cleaning.wet.push({x:start.x+10,y:start.y,t:2});
      h.slipCheck=()=>false;
      for(let j=0;j<36 && !w.echoes.pulse;j++){w.t+=dt; h.update(dt)}
      const lure=w.echoes.lure;
      if(!lure) throw Error('Sin eco tras la carrera '+JSON.stringify([h.x,h.y,h.gaitPhase,trap?.x,trap?.y]));
      const rat=lure.rat;
      const len=rat.path.length, before=h.tools.trampa.charge;
      const from={x:rat.x,y:rat.y};
      if(i===0) {
        w.deck.render();
        w.ui.updateHud(w.hudState());
      }
      Object.assign(w.touch,{dx:0,run:false});
      for(let j=0;j<435 && !trap.caught;j++){
        w.t+=dt;
        w.echoes.update();
        rat.update(dt);
        w.updateGadgets(dt);
      }
      w.updateGadgets(dt);
      w.missions.update(1);
      const moved=Math.hypot(rat.x-from.x,rat.y-from.y);
      const position={x:trap.x,y:trap.y};
      Object.assign(h,position);
      const collect=w.interactions.get(h).gather().find(v=>v.id==='trap:'+trap.id);
      if(collect) collect.act();
      entries.push([quiet,len>0,moved>8,trap.caught===rat,w.stats.echoCaught,w.stats.trapsCaught,
        !w.echoes.pulse,w.missions.challengeGoal().done,before,h.tools.trampa.charge,w.traps.length]);
    }
    const marks=h.boots.prints.length;
    w.ship.gravity=false;
    h.update(dt);
    w.deck.toggle();
    w.deck.render();
    return {tool,entries,marks,cleared:h.boots.prints.length,view:w.view};
  });
  assert.equal(result.tool,'trampa');
  assert.deepEqual(result.entries,[
    [true,true,true,true,1,1,true,false,2,3,0],
    [true,true,true,true,2,2,true,true,2,3,0],
  ]);
  assert.ok(result.marks>=2);
  assert.equal(result.cleared,0);
  assert.equal(result.view,'pov');
  assert.deepEqual(shaderErrors,[]);
});

test('Beta 7.5 · enlaces de fauna válidos y vuelta al menú con id desconocido', {timeout:105000}, async t=>{
  const p=await page(t,{path:'/?reto=coraza',touch:true});
  await p.locator('.encounter').waitFor();
  assert.match(await p.innerText('h2'),/Coraza viva/i);
  await click(p,'back');
  await p.locator('[data-act=story]').waitFor();
  await p.goto(origin+'/?reto=desconocido');
  await p.locator('#boot').waitFor({state:'detached'});
  assert.equal(await p.locator('[data-act=story]').count(),1);
});

test('Beta 7.6 · La embestida, espuma, anclaje mantenido, fisura, esquiva y victoria', {timeout:230000}, async t=>{
  const p=await page(t,{touch:true,path:'/?reto=ariete',save:{settings:{view:'deck',viewSet:true,ship:'aurora',master:0,reduceFx:true}}});
  p.setDefaultTimeout(105000);
  await p.setViewportSize({width:390,height:644});
  await p.locator('.encounter').waitFor();
  assert.match(await p.innerText('.encounter'),/La embestida/i);
  await p.locator('.encounter canvas[aria-busy=false]').waitFor();
  await p.tap('[data-act=play]');
  assert.match(await p.innerText('.brief'),/Bloquear 2 embestidas/);
  await p.tap('[data-act=go]');
  await p.waitForFunction(()=>__mop.scene().started);
  const state=await p.evaluate(()=>{
    const w=__mop.scene(),h=w.player,r=w.ram,d=w.deck, entries=[],dt=1/60;
    w.game.loop.sleep();
    const jump=t=>{ w.t=t;r.update();r.actor?.update(dt); };
    const tool=h.tool;
    const initial={x:h.x,y:h.y};
    for (let i=0;i<3;i++) {
      Object.assign(h,initial);
      jump([7,54,101][i]);
      const q=r.current,c=r.actor;
      if(!q || !c) throw Error('No salió el Ariete '+i);
      const alert=w.emerg.alerts().find(a=>a.id==='ariete:'+q.id);
      if(!alert || !c.ramming || c.label!=='Ariete') throw Error('Falta el aviso');
      const until=q.until;
      const body=w.ship.integrity, hp=h.hp;
      if (i===0) {
        Object.assign(h,{x:c.x,y:c.y-29,facing:'down',aim:{x:0,y:1}});
        for(let j=0;j<52;j++){ w.cleaning.use(h,dt);w.cleaning.update(dt); }
        w.cleaning.stopLoops();
        if (!q.slowed || q.until!==until+4) throw Error('La espuma debe ganar 4 segundos una vez');
      }
      Object.assign(h,{x:q.x,y:q.y+8});
      if (i!==1) {
        w.interaction.update(dt,false);
        if (!i) {
          // Reproduce el cruce del aviso de radio y el casco en vertical sin depender de
          // la sala aleatoria ni del número de fotogramas para estabilizar la cámara.
          const l=w.ui.labels, previous=[l.projectHeight,l.helmet];
          w.ui.message('Comprobando el mamparo y los equipos de esta sala');
          w.ui.updateHud(w.hudState());
          l.projectHeight=()=>({x:163,y:155});
          const dock=[];
          for (const x of [224,194,163]) {
            l.helmet=()=>({x,y:162});
            l.update(w.cameras.main.worldView,1);
            const el=document.querySelector('.wl.prompt');
            const b=el.getBoundingClientRect();
            const bottom=selector=>document.querySelector(selector).getBoundingClientRect().bottom;
            if (!el.textContent.includes('Fijar placa') || b.top<=Math.max(bottom('.hud-msg'),bottom('.hud-alerts')) ||
                b.left<0 || b.right>innerWidth || b.bottom>bottom('.tb.e') ||
                (b.left<x+25 && b.right>x-25)) throw Error('Se oculta la acción de la placa');
            dock.push(el.dataset.dock);
          }
          if(dock.join()!=='left,left,right') throw Error('La indicación salta al cruzar el centro');
          [l.projectHeight,l.helmet]=previous;
        }
        for(let j=0;j<100 && !q.braced;j++){w.t+=dt;w.interaction.update(dt,true);}
        if (!q.braced || Math.abs(q.until-w.t-3)>.001 || r.arm(q,h)) throw Error('Anclaje inválido');
        if(!i) {
          w.ui.toast('Pieza recogida');
          for(const [delta,text] of [[0,'¡Sal de la franja!'],[16,'Fuera de la franja'],[0,'¡Sal de la franja!']]) {
            h.x=q.x+delta;
            w.ui.updateHud(w.hudState());
            const el=document.querySelector('[data-k=dodge]');
            if(el.textContent!==text || !el.checkVisibility({opacityProperty:true,visibilityProperty:true}))
              throw Error('La radio o la recompensa tapa el aviso de esquiva');
          }
          d.follow.set(q.x/16,(q.y+32)/16);
          d.render();
        }
        const side=w.map.isWalkable(q.tx+1,q.ty+1)?1:-1;
        h.x+=side*16;
      }
      jump(q.until+.10);
      jump(q.until+.75);
      jump(q.until+.89);
      w.ui.updateHud(w.hudState());
      if(document.querySelector('.hud-msg.evading')) throw Error('La alarma sigue activa tras el golpe');
      w.missions.update(1);
      const crack=w.emerg.hull.current;
      entries.push([w.stats.ramsBlocked,hp-h.hp,body-w.ship.integrity,!!crack,w.missions.challengeGoal().done]);
      if (crack) {
        if(crack.tx!==q.tx || crack.ty!==q.ty || crack.room!==q.room) throw Error('Daño fuera del mamparo');
        if (!w.interaction.gather().some(it=>it.id==='fatiga:'+crack.id && it.repair==='hull')) throw Error('Sin reparación');
        w.emerg.hull.reinforce(crack);
      }
      jump(q.until+1.6);
      if (r.current || c.ramming) throw Error('No se retiró');
    }
    const plates=w.emerg.hull.plates.length;
    d.toggle(); d.render();
    const error=d.renderer.getContext().getError();
    w.endShift('time');
    return {tool,entries,plates,error,won:__mop.saves.data.missionsDone.includes('c_m_ariete')};
  });
  assert.deepEqual(state,{tool:'espuma',entries:[
    [1,0,0,false,false],[1,14,4,true,false],[2,0,0,false,true]
  ],plates:3,error:0,won:true});
});

test('Beta 7.6 · el invitado fija el amortiguador y ambos reciben la misma placa', {timeout:290000}, async t=>{
  const host=await page(t);
  host.setDefaultTimeout(110000);
  await click(host,'mp'); await click(host,'create');
  const code=await host.innerText('.mp-codebig');
  const guest=await page(t,{touch:true,poll:true,path:'/?reto=ariete&sala='+code});
  guest.setDefaultTimeout(110000);
  await click(guest,'join');
  await guest.locator('.mp-codebig').waitFor();
  await host.waitForFunction(()=>__mop.mp.session.size===2);
  await click(host,'coopchallenge');
  await host.click('[data-ch=m_ariete]');
  const enter=async p=>{
    await click(p,'go');
    await p.waitForFunction(()=>__mop.scene().started);
    await p.evaluate(()=>{const d=__mop.scene().deck, render=d.render.bind(d);
      d.render=mode=>{if(mode!=='frame') render(mode)};
    });
  };
  await Promise.all([enter(host),enter(guest)]);
  await guest.waitForFunction(()=>__mop.scene().clientSync.joined);
  await host.waitForFunction(()=>__mop.scene().players.length===2);
  const cdp=await guest.context().newCDPSession(guest);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions',{
    offline:false,latency:80,downloadThroughput:650000,uploadThroughput:170000,
  });
  await host.evaluate(()=>{const w=__mop.scene();w.t=Math.max(7,w.t);w.ram.update();});
  await guest.waitForFunction(()=>!!__mop.scene().ram.current);
  const coords=await guest.evaluate(()=>{
    const w=__mop.scene(),q=w.ram.current;
    Object.assign(w.player,{x:q.x,y:q.y+8,vx:0,vy:0});
    return [q.id,q.tx,q.ty,w.map.idx(q.tx,q.ty),!!w.ram.actor];
  });
  assert.equal(coords[4],false);
  await guest.waitForFunction(()=>__mop.scene().clientSync.prompt?.label==='Fijar placa');
  await guest.keyboard.down('e');
  await host.waitForFunction(()=>__mop.scene().ram.current?.braced);
  await guest.waitForFunction(()=>__mop.scene().ram.current?.braced);
  await guest.keyboard.up('e');
  await guest.waitForFunction(()=>document.querySelector('[data-k=dodge]').textContent==='¡Sal de la franja!');
  await guest.evaluate(()=>{
    const w=__mop.scene(),q=w.ram.current;
    w.player.x=q.x+(w.map.isWalkable(q.tx+1,q.ty+1)?16:-16);
  });
  await guest.waitForFunction(()=>document.querySelector('.clear-lane [data-k=dodge]')?.textContent==='Fuera de la franja');
  await host.waitForFunction(()=>__mop.scene().stats.ramsBlocked===1);
  await guest.waitForFunction(i=>{
    const w=__mop.scene();
    return !w.ram.current && w.emerg.hull.plates.includes(i);
  },coords[3]);
  assert.deepEqual(await host.evaluate(()=>{
    const w=__mop.scene();
    return [w.stats.ramsBlocked,w.emerg.hull.plates.length,w.emerg.hull.current===null];
  }),[1,1,true]);
  await cdp.detach();
});
