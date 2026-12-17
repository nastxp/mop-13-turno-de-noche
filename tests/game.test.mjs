import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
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
  server = spawn(process.execPath, ['deploy/server.js', '../dist'], {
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
  await p.keyboard.press('Escape');
  assert.equal(await p.inputValue('[data-k=seed]'), 'PRUEBA');
  assert.equal(await p.inputValue('[data-k=camera]'), 'pov');
  await view(p, 'deck');
  await click(p, 'story');
  await click(p, 'go');
  assert.equal(await p.evaluate(() => __mop.scene().view), 'deck');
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
  assert.deepEqual(await p.evaluate(() => __mop.scene().player.available), ['aspiradora', 'desinfectante', 'crio']);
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
  await guest.setViewportSize({ width: 320, height: 640 });
  const use = await guest.locator('[data-t=use]').boundingBox();
  const pause = await guest.locator('[data-t=pause]').boundingBox();
  assert.ok(use.y >= pause.y + pause.height, 'El botón de pausa no debe tapar USAR');
  await guest.tap('[data-t=pause]');
  await click(guest, 'resume');
  await quit(a);
  await guest.locator('.eval').waitFor();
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
  await p.keyboard.press('g');
  assert.ok(await p.evaluate(() => __mop.scene().scanLeft > 0));
  await p.keyboard.press('c');
  await p.waitForFunction(() => __mop.scene().deck.pov);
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
        mix.foley.loop('fire', 1, 0.67);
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
