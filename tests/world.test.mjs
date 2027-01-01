import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

// Se cargan los mismos módulos de TypeScript que usa el navegador, sin abrir un puerto.
const vite = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());
const { readArchive, signalSlot, progress, archiveShift, unlocked, rhythm, readWatch, kit } =
  await vite.ssrLoadModule('/src/core/watch.ts');
const { Adviser } = await vite.ssrLoadModule('/src/core/adviser.ts');
const { Wetness } = await vite.ssrLoadModule('/src/gfx/deck/wetness.ts');

const { ShipMap } = await vite.ssrLoadModule('/src/world/ShipMap.ts');
const { Navigation } = await vite.ssrLoadModule('/src/world/Navigation.ts');
const { Rng } = await vite.ssrLoadModule('/src/core/Rng.ts');
const { EVENTS } = await vite.ssrLoadModule('/src/data/events.ts');
const { MISSIONS, STORY, CHALLENGES } = await vite.ssrLoadModule('/src/data/missions.ts');
const { shiftTime } = await vite.ssrLoadModule('/src/config.ts');

const { approachAngle, integrateAxis, predictionTime, stepLength, stickStrength } =
  await vite.ssrLoadModule('/src/core/motion.ts');
const { slipPose, slideAxis, canSleep, cotLayout, sleepingPlace, cues, IMPACT } =
  await vite.ssrLoadModule('/src/core/posture.ts');
const { Pose, Animation } = await vite.ssrLoadModule('/src/gfx/deck/motion.ts');
const { DeckReflection } = await vite.ssrLoadModule('/src/gfx/deck/reflection.ts');
const { coast, liftStep, liftOf, looseStep } = await vite.ssrLoadModule('/src/core/gravity.ts');
const { makeBoard, validBoard, stepBoard, hint } = await vite.ssrLoadModule('/src/core/maintenance.ts');
const { ShiftBonus, dailyShift } = await vite.ssrLoadModule('/src/core/shiftBonus.ts');
const { TwinDoors, countsForDoor, countsForChain, twin, BOOST_SECONDS } = await vite.ssrLoadModule('/src/core/twinDoors.ts');

test('Un solo reflejo respeta el plano de la nave, las fugas, el hielo y la gravedad', async () => {
  const { Scene, PerspectiveCamera, UnsignedByteType } = await import('three');
  const map = new ShipMap(new Rng(1301), { secretLocker: false });
  const scene = new Scene(), camera = new PerspectiveCamera();
  const mirror = new DeckReflection(scene, map, camera, { extensions: { has: () => false } });
  const plane = mirror.surface, target = plane.getRenderTarget();
  assert.equal(scene.children.length, 1);
  assert.equal(target.texture.type, UnsignedByteType);
  let tiles = 0;
  for (let x = 0; x < map.w; x++) for (let z = 0; z < map.h; z++) if (map.isFloorish(x, z)) tiles++;
  assert.equal(plane.geometry.index.count, tiles * 6);
  mirror.resize(3840, 2160);
  assert.deepEqual([target.width, target.height], [1440, 810]);
  const pipe = map.fixtures.find(f => f.kind === 'pipe');
  pipe.leaking = true;
  const player = { x: pipe.tx * 16 + 8, y: (pipe.ty + 2) * 16 };
  const w = { map, player, ship: { gravity: true }, dirt: { list: [] }, cleaning: { wet: [] }, t: 4 };
  const water = () => {
    mirror.update(w, w.t);
    const { data, width } = plane.material.uniforms.uWater.value.image;
    const i = 2 * (Math.floor(player.y / 16 * 12) * width + Math.floor(player.x / 16 * 12));
    return [data[i], data[i + 1]];
  };
  const flow = water();
  assert.ok(flow[0] === 255 && flow[1] > 220);
  pipe.frozenT = 6;
  assert.deepEqual(water(), [0, 0]);
  w.t = 7;
  assert.deepEqual(water(), flow);
  pipe.patched = true;
  assert.deepEqual(water(), [0, 0]);
  w.cleaning.wet = Array.from({ length: 60 }, () => ({ ...player, t: 2 }));
  assert.deepEqual(water(), [127, 0]);
  w.cleaning.wet.length = 0;
  w.dirt.list = [{ ...player, type: 'agua', amount: 1 }];
  assert.deepEqual(water(), [255, 0]);
  w.ship.gravity = false;
  assert.deepEqual(water(), [0, 0]);
  mirror.dispose();
  assert.equal(scene.children.length, 0);
});

test('Las noches, los desafíos y sus sucesos hacen referencia a datos existentes', () => {
  const ids = new Set(EVENTS.map((e) => e.id));
  assert.equal(ids.size, EVENTS.length);
  for (const entry of [...STORY, ...CHALLENGES]) {
    if (entry.mission) assert.ok(MISSIONS[entry.mission], entry.mission);
  }
  for (const mission of Object.values(MISSIONS)) {
    for (const id of mission.forced) assert.ok(ids.has(id), mission.id + ' / ' + id);
  }
  for (const event of EVENTS) {
    for (const id of event.incompatible ?? []) assert.ok(ids.has(id), event.id + ' / ' + id);
  }
});

test('El reloj de a bordo cruza medianoche y respeta los turnos cortos y abiertos', () => {
  assert.equal(shiftTime(0, 480), '22:00');
  assert.equal(shiftTime(120, 480), '00:00');
  assert.equal(shiftTime(192, 480), '01:12');
  assert.equal(shiftTime(96, 240), '01:12');
  assert.equal(shiftTime(240, null), '02:00');
  assert.equal(shiftTime(480, 480), '06:00');
});

test('256 semillas permiten llegar desde el inicio al interior de las nueve zonas', () => {
  for (let seed = 0; seed < 256; seed++) {
    const rng = new Rng(seed);
    const m = new ShipMap(rng, { secretLocker: rng.chance(0.3) });
    const nav = new Navigation(m);
    assert.equal(new Set(m.rooms.map((r) => r.id)).size, 9);
    const { tx, ty } = m.spawn;
    assert.ok(m.isWalkable(tx, ty));
    for (const room of m.rooms) {
      const tiles = room.floorTiles;
      const to = tiles[Math.floor(tiles.length / 2)];
      assert.ok(to && nav.findPath(tx, ty, to.tx, to.ty), seed + ' / ' + room.id);
    }
  }
});

test('El arranque, la inversión y el frenado recorren la misma distancia a 30, 60, 120 y 144 Hz', () => {
  function simulate(hz) {
    let v = 0,
      x = 0;
    const checkpoints = [];
    for (const [speed, traction, seconds] of [
      [62, 16, 1],
      [-62, 24, 0.5],
      [0, 21, 0.5],
    ]) {
      for (let i = 0; i < hz * seconds; i++) {
        const step = integrateAxis(v, speed, traction, 1 / hz);
        v = step.speed;
        x += step.distance;
      }
      checkpoints.push(x, v);
    }
    return checkpoints;
  }
  const expected = simulate(60);
  assert.ok(expected[0] > 58 && expected[0] < 59);
  assert.ok(expected[2] < expected[0] && expected[3] < -61);
  assert.ok(Math.abs(expected[5]) < 0.002);
  for (const hz of [30, 120, 144]) {
    simulate(hz).forEach((value, i) => assert.ok(Math.abs(value - expected[i]) < 1e-8));
  }
  assert.equal(stickStrength(0.1), 0);
  assert.ok(stickStrength(0.5) > 0.4 && stickStrength(0.5) < 0.46);
  assert.equal(stickStrength(1.42), 1);
  assert.ok(stepLength(6) > stepLength(3.875));
});

test('El casco sigue el giro corto, la puerta se interpola y un salto de red no genera una zancada', () => {
  const yaw = approachAngle(Math.PI - 0.02, -Math.PI + 0.02, 24, 1 / 60);
  assert.ok(yaw > Math.PI - 0.02 && yaw < Math.PI);
  const a = new Animation(),
    key = {};
  a.tick(1 / 60);
  assert.equal(a.door(key, 0), 0);
  const f = a.door(key, 1);
  assert.ok(f > 0 && f < 1);
  a.tick(0);
  assert.equal(a.door(key, 1), 1);
  const pose = new Pose(3, 5, 0);
  pose.update(3.2, 5, 0.3, 1 / 30, 19, false, 0, 0);
  assert.ok(pose.x > 3 && pose.x < 3.2 && pose.stride > 0);
  const before = pose.stride;
  pose.update(14, 7, 0.6, 1 / 60, 19, false, 0, 0);
  assert.deepEqual([pose.x, pose.z, pose.weight, pose.stride], [14, 7, 0, before]);
  assert.equal(predictionTime(-1), 0);
  assert.equal(predictionTime(0.04), 0.04);
  assert.ok(predictionTime(0.12) > predictionTime(0.16));
  assert.equal(predictionTime(0.25), 0);
});
test('El impulso y la frenada del resbalón no dependen de la frecuencia de dibujo', () => {
  function slide(v, fps) {
    let x = 0,
      t = 0;
    while (t < 1.3) {
      const dt = Math.min(1 / fps, 1.3 - t);
      const step = slideAxis(v, t, 1.3, dt);
      x += step.distance;
      v = step.speed;
      t += dt;
    }
    return x;
  }
  const at60 = slide(74, 60);
  assert.ok(at60 > 18 && at60 < 31);
  for (const fps of [20, 30, 60, 90, 144]) {
    assert.ok(Math.abs(at60 - slide(74, fps)) < 1e-8);
    assert.ok(Math.abs(at60 + slide(-74, fps)) < 1e-8);
    assert.ok(slide(38, fps) < at60);
  }
  const start = slipPose(0),
    impact = slipPose(IMPACT),
    end = slipPose(1);
  assert.ok(slipPose(0.14).kick > 0.9);
  assert.ok(impact.hip < 0.23 && impact.pitch < -1);
  assert.ok(slipPose(IMPACT + 0.05).hip > impact.hip);
  assert.ok(slipPose(0.73).tuck > 0.8);
  assert.equal(end.hip, start.hip);
  assert.ok(Math.abs(end.pitch) < 1e-8 && Math.abs(end.eye - start.eye) < 1e-8);
  for (let i = 0; i <= 100; i++) assert.ok(slipPose(i / 100).eye > 0.25);
});

test('El cabecero y los pies caben en la cama, con una sola reserva y una pose remota por identificador', () => {
  const sprite = {};
  for (const kind of ['bed', 'medBed', 'medPod']) {
    const bed = { id: 7, kind, tx: 32, ty: 2, w: 1, h: 2, spots: [{ taken: null }, { taken: null }] };
    const b = cotLayout(bed);
    assert.equal(b.x, 32.5);
    assert.ok(b.z + b.pillow - 0.2 > bed.ty && b.z + b.pillow < b.z);
    assert.ok(b.z + b.heel + 0.13 < bed.ty + bed.h && b.heel > 0);
    assert.equal(canSleep(bed), kind === 'bed');
    bed.spots[1].taken = sprite;
    assert.equal(canSleep(bed), false);
    cues.set(sprite, ['bed', bed.id]);
    assert.equal(sleepingPlace(sprite, [bed]), bed);
    cues.set(sprite, ['slip', 240, 1000]);
    assert.equal(sleepingPlace(sprite, [bed]), undefined);
  }
});

test('La guardia usa una fecha UTC y alterna tres naves sin tocar la campaña', () => {
  const d = Date.UTC(2026, 11, 17);
  assert.deepEqual(dailyShift(d), dailyShift(d + 86399999));
  assert.equal(new Set([0, 1, 2].map((n) => dailyShift(d + 86400000 * n).ship)).size, 3);
  assert.equal(dailyShift(d).duration, 180);
});

test('Prima compartida, plazos, límite de cobros y rachas interrumpidas', () => {
  const b = new ShiftBonus();
  for (const t of [0, 1, 2, 15]) b.clean(t, 100);
  assert.equal(b.status(15), null);
  for (const t of [16, 17, 18]) b.clean(t, 100);
  assert.equal(b.status(18).phase, 'offer');
  assert.equal(b.accept(27), false);
  assert.equal(b.credits, 12);
  for (const t of [82, 83, 84, 85]) b.clean(t, 100);
  assert.equal(b.accept(86), true);
  assert.equal(b.accept(87), false);
  for (const t of [88, 89, 90, 91, 92, 93]) b.clean(t, 100);
  assert.equal(b.credits, 48);
  assert.equal(b.completed, 1);
  for (const t of [155, 156, 157, 158, 159]) b.clean(t, 100);
  assert.equal(b.credits, 48);
  assert.equal(b.accept(159), false);
  const c = new ShiftBonus();
  for (let i = 0; i < 4; i++) c.clean(i, 60);
  assert.ok(c.accept(4));
  c.advance(49);
  assert.equal(c.credits, 0);
  assert.equal(c.status(49).phase, 'expired');
  for (let i = 0; i < 4; i++) c.clean(i + 110, 12);
  assert.equal(c.credits, 12);
});

test('Inercia sin gravedad, succión, rebote por ejes y aterrizaje', () => {
  const traces = [30, 60, 120, 144].map((hz) => {
    const body = { vx: 0, vy: 0, x: 0, y: 0 };
    const noWall = (dx, dy) => {
      body.x += dx;
      body.y += dy;
      return { hitX: false, hitY: false };
    };
    for (let i = 0; i < hz; i++) {
      coast(body, 1 / hz, 0, i === 0, { x: 0, y: 8 }, noWall);
      liftStep(body, true, i / hz, 1, 1 / hz);
    }
    assert.ok(body.x > 10 && body.y > 4 && liftOf(body) > 5);
    coast(body, 0.04, 0, false, { x: 0, y: 0 }, () => ({ hitX: true, hitY: false }));
    assert.ok(body.vx < 0 && body.vy > 0);
    liftStep(body, false, 1, 1, 0.05);
    assert.ok(liftOf(body) > 0 && liftOf(body) < 8);
    for (let i = 0; i < hz; i++) liftStep(body, false, 1 + i / hz, 1, 1 / hz);
    assert.equal(liftOf(body), 0);
    return body;
  });
  for (const b of traces) assert.ok(Math.hypot(b.x - traces[0].x, b.y - traces[0].y) < 1e-8);
  const local = {
    ship: { zeroG: true },
    t: 0,
    map: { isSolidPx: (x, y) => x >= 8 || y >= 8 },
    emerg: { pullAt: () => ({ x: 0, y: 0 }) },
  };
  const object = { x: 7, y: 0 },
    sprite = {},
    v = { vx: 32, vy: 0 };
  looseStep(local, object, sprite, 0.05, 0, 0, 0, v);
  assert.ok(object.x < 8 && v.vx < 0 && liftOf(sprite) > 0);
  local.ship.zeroG = false;
  for (let i = 0; i < 30; i++) looseStep(local, object, sprite, 0.05);
  assert.deepEqual(object, { x: 7, y: 0 });
  assert.equal(liftOf(sprite), 0);
});

test('Paneles resolubles con y sin mejoras, sin aceptar pasos fuera del tablero', () => {
  for (const kind of ['drain', 'pipe', 'hull', 'reactor', 'circuit']) {
    for (let seed = 0; seed < 128; seed++)
      for (const mul of [1, 0.6, 0.67, 0.402]) {
        const b = makeBoard(kind, 1, String(seed), mul);
        assert.ok(validBoard(b));
        assert.equal(stepBoard(b, 42), 'invalid');
        assert.equal(stepBoard(b, 1.2), 'invalid');
        assert.equal(b.revision, 0);
        if (kind === 'drain') assert.equal(stepBoard(b, 2), 'retry');
        if (kind === 'hull') assert.equal(stepBoard(b, (hint(b) + 1) % 6), 'retry');
        let status;
        for (let i = 0; i < 18; i++) {
          status = stepBoard(b, hint(b));
          if (status === 'done') break;
          assert.notEqual(status, 'invalid');
        }
        assert.equal(status, 'done', JSON.stringify(b));
      }
  }
  assert.equal(validBoard({ kind: '__proto__', cells: [1], ticket: 1, revision: 0, target: 3 }), false);
});

test('Sellos por nave, orden de objetivos, Zen sin rachas y datos antiguos', async () => {
  const { earnStamps, readMask, stampCount, nextGoal } = await vite.ssrLoadModule('/src/core/passport.ts');
  assert.equal(earnStamps(5, 0, 5), 0);
  assert.equal(earnStamps(6, 0, 0), 1);
  assert.equal(earnStamps(0, 1, 0), 2);
  assert.equal(earnStamps(6, 1, 6), 7);
  for (const mask of [undefined, null, 2.5, '7', -1, 8, 15]) assert.equal(readMask(mask), 0);
  const book = { aurora: 3, fragua: 7 };
  assert.match(nextGoal(book, 'aurora'), /Encadena/);
  assert.match(nextGoal(book, 'aurora', true), /Nexo/);
  assert.equal(stampCount(book), 5);
  book.aurora |= 7;
  book.aurora |= 7;
  book.nexo = 7;
  assert.equal(stampCount(book), 9);
  assert.match(nextGoal(book, 'nexo', true), /Eclipse/);
});

test('El invitado conserva su récord y no duplica sellos ni cobra sesiones vacías', async () => {
  const { saves } = await vite.ssrLoadModule('/src/systems/SaveManager.ts');
  const day = '2026-12-19';
  const report = { mode: 'diaria', night: 1, grade: 'ACEPTABLE', total: 14, xp: 60, stamps: 5, dailyScore: 400 };
  saves.settle(report, 'nexo', day, true);
  assert.deepEqual(report.personal, { fresh: 5, previous: undefined });
  const repeat = { ...report, dailyScore: 360 };
  assert.equal(saves.settle(repeat, 'nexo', day, true), 1);
  assert.deepEqual(repeat.personal, { fresh: 0, previous: 400 });
  const d = saves.data;
  assert.deepEqual([d.daily.score, d.level, d.xp, d.shifts, d.credits], [400, 2, 20, 2, 28]);
  const before = JSON.stringify(d);
  saves.settle({ ...report, total: 0, xp: 0, empty: true, stamps: 7 }, 'aurora', day, true);
  assert.equal(JSON.stringify(d), before);
});

test('Puertas gemelas · 64 distribuciones, cuatro parejas reales y una sola activación por columna', () => {
  for (let seed = 0; seed < 64; seed++) {
    const rng = new Rng(seed + 1);
    const rooms = new ShipMap(rng, { secretLocker: seed % 2 === 0 }).rooms.filter(r => r.slot >= 0);
    const pairs = new TwinDoors();
    const order = rng.shuffle(rooms.slice());
    const completed = new Set();
    const expected = { turbo: 0, grip: 0 };
    for (const r of order) {
      const mate = rooms.find(other => other.slot === twin(r.slot));
      assert.equal(r.x, mate.x);
      assert.notEqual(r.y, mate.y);
      assert.equal(pairs.clean(r.slot, false, 5), 'first');
      const final = completed.has(mate.slot);
      const power = r.slot < 4 ? 'turbo' : 'grip';
      assert.equal(pairs.clean(r.slot, false, 5), final ? power : 'ready');
      if (final) expected[power]++;
      completed.add(r.slot);
      assert.equal(pairs.clean(r.slot, true, 6), null);
      assert.equal(pairs.completed, expected.turbo + expected.grip);
    }
    assert.equal(pairs.completed, 4);
    assert.equal(pairs.perfectAt, 5);
    for (const power of ['turbo', 'grip']) {
      const end = 5 + expected[power] * BOOST_SECONDS;
      assert.equal(pairs.active(power, end - 0.001), expected[power] > 0);
      assert.equal(pairs.active(power, end), false);
    }
  }
});

test('Puertas gemelas · última mancha, residuos válidos, pasillo, reloj y resincronización', () => {
  const valid = (type, bornT = 0, art = false) => countsForDoor({ type, bornT, art });
  for (const type of ['agua', 'huellas']) {
    assert.equal(valid(type), true);
    assert.equal(valid(type, 1), false);
    assert.equal(countsForChain({ type, bornT: 0, art: false }), false);
  }
  assert.equal(valid('cafe', 4), true);
  assert.equal(valid('cafe', 1, true), false);
  for (const type of ['espuma', 'hielo']) assert.equal(valid(type), false);
  const a = new TwinDoors(), b = new TwinDoors();
  for (const slot of [-1, 8, 1.5, NaN]) assert.equal(a.clean(slot, true, 1), null);
  assert.equal(a.clean(4, true, 1), 'ready');
  assert.equal(a.clean(0, true, 150), 'turbo');
  const msg = a.snapshot();
  b.sync(undefined, 2);
  b.sync(msg, 150);
  b.sync(msg, 160);
  assert.equal(b.countdown(169.3), 'Turbo 1 s');
  assert.equal(b.countdown(170), '');
  b.sync({ ...msg, charge: [1,2] }, 171);
  b.sync({ ...msg, charge: Array(8).fill(3) }, 171);
  assert.equal(b.completed, 1);
  b.sync({ ...msg, turbo: Infinity, grip: 9999 }, 172);
  assert.equal(b.countdown(172), '');
  msg.charge[0] = 0;
  assert.equal(a.completed, 1);
  assert.equal(b.completed, 1);
});

test('Puertas gemelas · mejor ruta por nave y modalidad sin premiar abandonos ni sobrescribir tiempos mejores', async () => {
  const { saves } = await vite.ssrLoadModule('/src/systems/SaveManager.ts');
  const store = new saves.constructor();
  const finish = (seconds, team = false, guest = false, extra = {}) => {
    const report = { mode: 'story', reason: 'time', xp: 0, total: 0, doors: { pairs: 4, seconds, team }, ...extra };
    store.settle(report, 'nexo', undefined, guest);
    return report.personal;
  };
  assert.equal(finish(112).newRoute, true);
  assert.equal(finish(119).newRoute, false);
  assert.equal(finish(95, true).newRoute, true);
  assert.equal(finish(90, true, true).newRoute, true);
  assert.equal(finish(90, true, true).newRoute, false);
  for (const extra of [{empty:true}, {reason:'quit'}, {reason:'death'}, {reason:'destroyed'}, {doors:{pairs:3,seconds:20}}]) {
    assert.equal(finish(20, false, false, extra).routeBest, undefined);
  }
  for (const t of [NaN, 0, 0.1, -3, Infinity, '3']) assert.equal(finish(t).routeBest, undefined);
  assert.equal(finish(100, false, false, {reason:'quit', mode:'zen'}).newRoute, true);
  assert.deepEqual(store.data.routes, { nexo: { solo:100, team:90 } });
  assert.equal(store.data.credits, 0);
});

test('Turno vivo · descarta archivos inválidos, limita niveles y permite dos vías de desbloqueo', () => {
  const d = readArchive({ filtro: -1, doble: '1', tapes: 0.3, last: 'filtro' });
  assert.deepEqual(d, { turbina: 0, filtro: 0, doble: 0, tapes: 0 });
  assert.equal(unlocked(d), false);
  const a = archiveShift(d, { build: 'turbina', done: true });
  assert.equal(a.last, 'turbina');
  assert.equal(unlocked(a), false);
  assert.ok(unlocked(archiveShift(a, { build: 'filtro', done: true })));
  assert.equal(archiveShift(d, { build: 'doble', done: true }).doble, 0);
  assert.equal(archiveShift(readArchive({ turbina: 2 }), { build: 'turbina', done: true }).turbina, 2);
  assert.deepEqual(kit('doble', 2), { radius: 11, saving: 18 });
  assert.equal(progress('doble', 1, 4), 2);
  assert.equal(progress('doble', 8, 0), 3);
  assert.equal(progress('doble', 3, 1), 4);
  const s = { build: 'filtro', pace: 'calma', part: 2, tape: 0, rooms: 1, pairs: 4, done: true };
  assert.equal(readWatch({ ...s, build: '__proto__' }), undefined);
  assert.equal(readWatch(s).done, false);
  const b = archiveShift(d, readWatch(s));
  assert.ok(unlocked(b));
  assert.equal(archiveShift(b, readWatch(s)).tapes, 1);
  assert.equal(signalSlot('ECO13', 'aurora', { ...b, tapes: 3 }), -1);
  for (const ship of ['aurora', 'fragua', 'nexo']) {
    assert.ok(signalSlot('eco13', ship, d) >= 0);
    for (let i = 0; i < 100; i++) assert.ok(signalSlot(String(i), ship, a) >= 0);
  }
});
test('Turno vivo · prioridad de respiro, margen inicial y calma en Zen', () => {
  assert.equal(rhythm(44, 100, 100, 0, 9, false), 'calma');
  assert.equal(rhythm(65, 100, 100, 0, 5, false), 'pulso');
  assert.equal(rhythm(65, 100, 100, 0, 5, true), 'calma');
  for (const sample of [
    [30, 100, 0],
    [100, 39, 0],
    [85, 100, 3],
  ])
    assert.equal(rhythm(65, ...sample, 8, false), 'respiro');
});
test('Turno vivo · sin peticiones por defecto, cadencia, máximo de ocho y cierre tras errores', async (t) => {
  const data = { actions: [{}, {}] },
    pass = 'solo-prueba-local';
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({ choice: 1, tone: 'amable' }));
  const a = new Adviser();
  a.optIn('sk-xxxxxxxxxxxxxxxxxxxxx');
  assert.equal(await a.choose(1, data), null);
  assert.equal(mock.mock.callCount(), 0);
  a.optIn(pass);
  assert.equal(await a.choose(1, { actions: [{}] }), null);
  for (let i = 0; i < 8; i++) {
    assert.equal((await a.choose(i * 35, data)).choice, 1);
    assert.equal(await a.choose(i * 35 + 1, data), null);
  }
  assert.equal(a.ready(500), false);
  assert.equal(mock.mock.callCount(), 8);
  const b = new Adviser();
  b.optIn(pass);
  mock.mock.mockImplementation(async () => Response.json({ choice: 23, tone: 'seco' }));
  assert.equal(await b.choose(10, data), null);
  assert.equal(await b.choose(45, data), null);
  assert.equal(b.enabled, false);
  const c = new Adviser();
  c.optIn(pass);
  mock.mock.mockImplementation(
    async (_, init) =>
      new Promise((resolve, reject) => init.signal.addEventListener('abort', () => reject(Error('closed')))),
  );
  const waiting = c.choose(10, data);
  c.close();
  assert.equal(await waiting, null);
  assert.equal(c.enabled, false);
});

test('La cubierta conserva charcos, traza cruces sin sumar capas y limpia la huella al secarse', () => {
  const field = new Wetness(30, 8);
  const stamp = () => {
    for (let x = 0; x < 24; x++) field.add(x + .5, 2.5, .55, .8);
  };
  stamp();
  assert.equal(field.finish(), true);
  const first = field.pixels.slice();
  for (let x = 0; x < 24; x++) assert.ok(first[2 * (30 * field.width + 12 * x + 6)] > 180);
  stamp();
  assert.equal(field.finish(), false);
  stamp();
  field.add(5.5, 2.5, .55, .5);
  field.finish();
  assert.deepEqual(field.pixels, first);
  field.add(.04, .09, 1, 1, true);
  field.finish();
  assert.ok(field.pixels[1] > 220);
  assert.ok(!field.pixels[2 * field.width - 1]);
  assert.equal(field.finish(), true);
  assert.ok(field.pixels.every(x => !x));
  assert.equal(field.finish(), false);
});

test('El piloto distingue la espera inicial y la caída del servicio', async t => {
  const a = new Adviser();
  a.optIn('prueba-chatarra-1234');
  assert.match(a.status(0, 0), /varias opciones/);
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 503 }));
  const answer = a.choose(1, { actions: [{}, {}] });
  assert.match(a.status(1, 0), /Consultando/);
  assert.equal(await answer, null);
  assert.match(a.status(2, 0), /IA local · Piloto sin servicio/);
});

test('La cadencia excluye las pausas, mantiene dos cámaras independientes y limita la memoria', async () => {
  const { Cadence } = await vite.ssrLoadModule('/src/core/cadence.ts');
  const deck = new Cadence(), pov = new Cadence();
  for (let i = 0; i <= 20; i++) deck.draw(i * 20);
  assert.deepEqual(deck.stats(), { count: 20, fps: 50, p95: 20, slow: 0 });
  assert.equal(pov.stats(), undefined);
  deck.suspend();
  deck.draw(9000);
  assert.equal(deck.stats().slow, 0);
  deck.draw(9080);
  assert.equal(deck.stats().slow, 1);
  for (let i = 1; i <= 240; i++) deck.draw(9080 + i * 25);
  assert.deepEqual(deck.stats(), { count: 240, fps: 40, p95: 25, slow: 0 });
});

test('Fatiga · 256 naves con tres avisos alcanzables, ayudas únicas y placas persistentes', async () => {
  const { HullStress } = await vite.ssrLoadModule('/src/systems/HullStress.ts');
  for (let seed = 0; seed < 256; seed++) {
    const rng = new Rng(seed),
      map = new ShipMap(rng, { secretLocker: seed % 2 === 0 });
    const nav = new Navigation(map),
      player = { active: true, dead: false, ...map.tileCenter(map.spawn.tx, map.spawn.ty) };
    const w = {
      rng,
      map,
      nav,
      rules: new Set(['fatiga']),
      t: 0,
      players: [player],
      creatures: [],
      crew: [],
      ship: { integrity: 90, oxygen: 100 },
      cfg: { mode: 'desafio', duration: 180 },
      netRole: 'solo',
      stats: { emergencies: 0, emergenciesResolved: 0, cracksRepaired: 0 },
      emerg: { breaches: [], breachIn: () => false, fireAt: () => false },
      ui: { message() {} },
      soundAt() {},
      director: { canSpawnCreature: () => false },
      minPlayerHp: () => 100,
    };
    const h = new HullStress(w);
    const guest = new HullStress({ ...w, netRole: 'client' });
    const sites = new Set();
    for (const t of [12, 71, 130]) {
      w.t = t - 0.1;
      h.update(0.1);
      assert.equal(h.current, null);
      w.t = t;
      h.update(0.1);
      const q = h.current;
      assert.ok(q && q.left === 32, 'Falta la fisura en ' + seed + ' / ' + t);
      assert.ok(nav.findPath(Math.floor(player.x / 16), Math.floor(player.y / 16), q.tx, q.ty + 1));
      assert.ok(!sites.has(map.idx(q.tx, q.ty)));
      sites.add(map.idx(q.tx, q.ty));
      assert.ok(!h.start());
      Object.assign(player, { x: q.x, y: q.y + 8 });
      h.update(17);
      assert.ok(h.scan(player));
      assert.ok(!h.scan(player));
      assert.equal(q.elapsed, 17);
      assert.equal(q.left, 25);
      guest.sync(structuredClone(h.snapshot()));
      guest.update(100);
      assert.ok(!guest.scan(player));
      guest.reinforce(guest.current);
      assert.equal(guest.current.id, q.id);
      h.reinforce(q);
      h.reinforce(q);
      guest.sync(structuredClone(h.snapshot()));
      assert.equal(guest.current, null);
      assert.deepEqual(guest.plates, h.plates);
    }
    w.t = 179;
    h.update(0.1);
    assert.deepEqual(
      [h.current, w.stats.cracksRepaired, w.stats.emergenciesResolved, w.ship.integrity],
      [null, 3, 3, 100],
    );
    w.rules.clear();
    assert.ok(!h.eligible());
    w.t = 100;
    assert.ok(h.eligible());
    w.cfg.mode = 'diaria';
    assert.ok(!h.start());
    w.cfg.mode = 'zen';
    w.rules.add('zen');
    assert.ok(!h.start());
    for (let n = 0; n < 40; n++) h.burn(n);
    assert.equal(h.burns.length, 16);
  }
});

const { readCampaign, recordNight, outcome, spread, atmosphericFlow } = await vite.ssrLoadModule('/src/core/campaign.ts');

test('Bitácora de la nave, saneamiento de partidas antiguas, soldaduras y cinco desenlaces', () => {
  const clean = readCampaign({wear: 70, faults: ['x', 'puente:console:2', 'puente:console:2'],
    bonds: {'Paz': 200, 'Sol': -1, 'constructor': 5}, endings: ['puerto','otro','puerto']});
  assert.equal(clean.wear, 18);
  assert.deepEqual(clean.faults, ['puente:console:2']);
  assert.deepEqual(clean.bonds, {Paz:100, Sol:0});
  assert.deepEqual(clean.endings, ['puerto']);
  const zero = readCampaign();
  assert.equal(outcome(zero, 'taller'), 'relevo');
  assert.equal(outcome({...zero, repairs:3}, 'taller'), 'taller');
  assert.equal(outcome({...zero, rescues:1}, 'rescate'), 'familia');
  assert.equal(outcome({...zero, specimens:3}, 'ciencia'), 'reserva');
  assert.equal(outcome({...zero, wear:14, specimens:10}, 'ciencia'), 'puerto');
  const stats = {cracksRepaired:0, breachesSealed:0, welds:1, panelsRepaired:0, crewRescued:2, creaturesCaptured:3, deaths:0};
  const day = recordNight(clean, 82, stats, [], {Paz:65}, 'taller', false);
  assert.equal(day.c.wear, 14);
  assert.deepEqual(day.c.faults, []);
  assert.equal(day.c.bonds.Paz, 65);
  assert.equal(day.ending, undefined);
  const last = recordNight(day.c, 86, stats, [], {}, 'ciencia', true);
  assert.deepEqual(last.c.endings, ['puerto','reserva']);
  assert.equal(last.c.specimens, 0);
  assert.equal(last.c.rescues, 0);
  assert.equal(day.c.specimens, 3);
});

test('El flujo de una brecha y la propagación responden al sellado, oxígeno y material', () => {
  const flow = (air=100, seal=0, age=10, isolated=false) => atmosphericFlow(air,seal,age,isolated);
  assert.ok(flow(100,0,0) > flow());
  assert.ok(flow() > flow(100,0,10,true));
  assert.ok(flow(50) < flow() && flow(100,0.5) < flow());
  assert.equal(flow(100,1), 0);
  assert.equal(flow(0), 0);
  const fire = (room, oxygen=100, fuel=false, wet=false) => spread(room,oxygen,fuel,wet,1);
  assert.equal(fire('dormitorios',12,true),0);
  assert.ok(fire('dormitorios') > fire('banos'));
  assert.ok(fire('banos',100,true) > fire('banos'));
  assert.ok(fire('dormitorios',100,false,true) < fire('dormitorios'));
  assert.ok(fire('puente',35) < fire('puente'));
});

test('La herramienta se retrae ante un obstáculo y vuelve gradualmente al despejarse', () => {
  const pose = new Pose();
  pose.retract(0.1, 0.016);
  assert.equal(pose.fold, 1);
  pose.retract(2, 0.016);
  assert.ok(pose.fold > 0 && pose.fold < 1);
  for (let i=0;i<60;i++) pose.retract(2,0.016);
  assert.ok(pose.fold < 0.001);
});

test('El cartel conserva su lado al rozar el umbral y vuelve cuando queda libre', () => {
  const view = new Animation(), door = {}, other = {};
  const p = { x: 0, y: 0, active: true, hidden: false, floatOff: 0 };
  const clear = (x, z = 0, id = door) => {
    p.x = x * 16;
    p.y = z * 16;
    return view.clearance(id, 0, 0, 2, [p]);
  };
  assert.equal(clear(1.7), false);
  assert.equal(clear(1.6), true);
  assert.equal(clear(1.7, 0, other), false);
  for (const x of [1.65, 1.61, 1.64, 1.8]) assert.equal(clear(x), true);
  assert.equal(clear(1.87), false);
  assert.equal(clear(0, 1.69), false);
  p.floatOff = 9;
  assert.equal(clear(0, 1.69), true);
  p.hidden = true;
  assert.equal(clear(0), false);
});

test('El paso cambia de sentido sin saltar de pie y el cuerpo recupera el equilibrio', () => {
  const p = new Pose(0, 0, 0);
  const move = (dz, heading = 0, lift = 0) => p.update(0, p.z + dz, heading, 1/60, 0, false, 0, lift);
  for (let i = 0; i < 6; i++) move(.05);
  assert.ok(p.leanForward > .1);
  for (let i = 0; i < 48; i++) move(.05);
  for (let i = 0; i < 5; i++) move(0);
  assert.ok(p.leanForward < -.1);
  for (let i = 0; i < 100; i++) move(0);
  assert.ok(Math.abs(p.leanForward) < .001);
  move(0, Math.PI / 2);
  assert.ok(p.lookAhead > 0);
  move(.05, 0, .6);
  assert.equal(p.lookAhead, 0);
  assert.equal(p.leanForward, 0);
  move(5);
  assert.equal(p.leanForward, 0);
  p.along = 1;
  p.stride = 1.34;
  const before = p.legCycle();
  p.along = -1;
  p.stride += .07;
  const after = p.legCycle();
  assert.ok(Math.abs(after - before + .07 / (2 * Math.PI)) < 1e-8);
  p.across = 1;
  p.along = -.14;
  p.legCycle();
  assert.equal(p.backwards, true);
  p.along = 0;
  p.legCycle();
  assert.equal(p.backwards, false);
});

const { MobileBudget } = await vite.ssrLoadModule('/src/gfx/deck/mobile.ts');
const { CreatureBalance } = await vite.ssrLoadModule('/src/core/creatureMotion.ts');
const { Hunt } = await vite.ssrLoadModule('/src/core/posture.ts');

test('El ajuste móvil filtra tirones, pausas y giros y se recupera con margen', () => {
  const full = new MobileBudget(false), adaptive = new MobileBudget(true);
  assert.equal(full.ratio(390, 644, 3), 3);
  assert.equal(full.shadowSize, 2048);
  assert.equal(full.reflectionScale, .75);
  assert.equal(adaptive.shadowSize, 1536);
  const start = adaptive.ratio(390, 644, 3);
  assert.equal(start, 2.25);
  assert.equal(adaptive.ratio(644, 390, 3), start);
  assert.ok(adaptive.ratio(1024, 1366, 3) ** 2 * 1024 * 1366 <= 1555201);
  let t = 1;
  const draw = (count, dt) => {
    for (let i=0; i<count; i++) {
      t += dt;
      adaptive.sample(t);
      full.sample(t);
    }
  };
  draw(70, 16);
  draw(1, 200);
  draw(22, 16);
  draw(20, 52);
  adaptive.reset();
  draw(1, 3000);
  draw(20, 52);
  assert.equal(adaptive.level, 0);
  draw(30, 52);
  assert.equal(adaptive.level, 1);
  draw(90, 52);
  assert.equal(adaptive.level, 2);
  assert.equal(full.level, 0);
  assert.ok(adaptive.ratio(390, 644, 3) < start);
  assert.equal(adaptive.ratio(390, 644, 1), 1);
  assert.equal(adaptive.ratio(390, 644, .5), .5);
  draw(200, 16);
  assert.equal(adaptive.level, 2);
  draw(380, 16);
  assert.equal(adaptive.level, 1);
  draw(600, 16);
  assert.equal(adaptive.level, 0);
  assert.equal(adaptive.ratio(390,644,3), start);
});

test('El apoyo tras un salto, la inercia de la cola y la respuesta a los golpes siguen a la criatura', () => {
  const a = new CreatureBalance();
  const advance = (flags=0, lift=0, turn=0) => a.update(flags,1/60,lift,turn,0);
  advance(Hunt.Pounce,0,1);
  assert.ok(a.turn > a.tail && a.tail > 0);
  assert.equal(a.landing,0);
  for (let i=0; i<5; i++) advance();
  assert.ok(a.landing > .7);
  for (let i=0; i<20; i++) advance();
  assert.equal(a.landing,0);
  advance(Hunt.Pounce, .6);
  advance(0,.6);
  assert.equal(a.landing,0);
  advance(Hunt.Stunned | Hunt.Impact | Hunt.FromLeft);
  assert.ok(a.recoil > 0);
  advance(Hunt.Frozen);
  assert.equal(a.impact,0);
  assert.equal(a.tail,0);
  advance(Hunt.Impact);
  assert.ok(a.recoil < 0);
  advance(Hunt.Dead);
  assert.equal(a.impact,0);
  const motion = fps => {
    const m = new CreatureBalance();
    m.update(Hunt.Pounce,1/fps,0,0,0);
    for(let i=0; i<fps/10; i++) m.update(0,1/fps,0,0,0);
    return m.landing;
  };
  assert.ok(Math.abs(motion(30)-motion(120)) < .00001);
});

test('Iluminación · evita alternar entre dos fuegos, respeta las salas y se suaviza al cambiar de foco', async () => {
  const {IncidentLight}=await vite.ssrLoadModule('/src/gfx/deck/incident.ts');
  const {PointLight}=await import('three');
  const light=new PointLight(), incident=new IncidentLight();
  const fires=new Map([[1,{room:'dormitorios',tx:8,ty:8,i:1}],[2,{room:'dormitorios',tx:12,ty:8,i:1}]]);
  const w={emerg:{fires,breaches:[]},logbook:{},pack:{},t:0};
  const frame=(x,room='dormitorios',fx=false)=>{
    w.t+=1/60;
    incident.update(light,w,room,x,8.5,0xff8844,1,w.t,1/60,fx);
  };
  frame(10.47);
  for(let i=0;i<80;i++) {
    frame(10.5+(i%2===0?.025:-.025));
    assert.equal(light.position.x,8.5);
    assert.equal(light.intensity,6.4);
  }
  let dimmed=false;
  for(let i=0;i<80;i++) {
    const prev=light.position.x;
    frame(12);
    if(light.position.x!==prev) {
      assert.ok(light.intensity<1.6);
      dimmed=true;
    }
  }
  assert.ok(dimmed && light.position.x===12.5 && light.intensity>6.39);
  w.emerg.breaches=[{id:7,room:'pasillo',x:12*16,y:8*16,seal:.2,sealed:false}];
  for(let i=0;i<90;i++) frame(12,'pasillo');
  assert.equal(light.color.getHex(),0x52d3ff);
  w.emerg.breaches[0].sealed=true;
  w.logbook.surge={prop:{room:'pasillo',id:10,tx:12,ty:8,w:1,h:1}};
  for(let i=0;i<90;i++) frame(12,'pasillo');
  assert.equal(light.color.getHex(),0xff912e);
  w.logbook.surge=undefined;
  for(let i=0;i<90;i++) frame(12,'pasillo');
  assert.ok(Math.abs(light.intensity-3.1)<.01);
});

test('Caza en pareja · rutas transitables en distintas naves, sin sumar por retirada ni atravesar mamparos', async () => {
  const {PackHunt}=await vite.ssrLoadModule('/src/systems/PackHunt.ts');
  for(let seed=1;seed<=24;seed++){
    const rng=new Rng(seed),map=new ShipMap(rng),nav=new Navigation(map);
    const start=seed%2===0 ? map.spawn : rng.pick(rng.pick(map.rooms).floorTiles);
    const at=(x,y)=>({x,y,vx:0,vy:0,tile(){return {tx:Math.floor(this.x/16),ty:Math.floor(this.y/16)}}});
    const {x,y}=map.tileCenter(start.tx,start.ty);
    const p={...at(x,y),active:true,vx:seed%3===0?36:0};
    const w={map,nav,rng,started:true,ship:{zeroG:false},t:7,netRole:'host',watch:{enabled:true,data:{}},
      players:[p],player:p,crew:[],creatures:[],rules:new Set(['cerco']),emerg:{fireAt(){}},
      logbook:{shot(){}},soundAt(){},stats:{packsBroken:0,story:[]},
      spawnCreature(species,x,y){
        const c={...at(x,y),species,alive:true,setEmote(){},retreat(){this.state='escape'}};
        w.creatures.push(c);
        return c;
      }};
    const hunt=new PackHunt(w);
    w.netRole='client';
    hunt.update();
    assert.equal(w.creatures.length,0);
    w.netRole='host';
    hunt.update();
    const a=hunt.active;
    assert.ok(a,'Falta ruta en semilla '+seed);
    assert.equal(hunt.scan(p),false);
    for(const c of [a.lead,a.wing]){
      assert.ok(c.path.length>0);
      assert.ok(c.path.every(s=>map.isWalkable(s.tx,s.ty)));
    }
    const before=hunt.packet();
    w.ship.zeroG=true;
    hunt.update();
    assert.ok(!hunt.active && !hunt.packet());
    assert.equal(w.stats.packsBroken,0);
    w.t=18;
    w.ship.zeroG=false;
    hunt.update();
    assert.ok(hunt.active);
    const {lead,wing}=hunt.active;
    assert.notEqual(lead,a.lead);
    assert.equal(hunt.round,1);
    const replica=new PackHunt({...w,t:8,netRole:'client'});
    replica.remote=before;
    assert.ok(replica.inRange({...p,x:before.a.x,y:before.a.y}));
    assert.equal(replica.scan(p),false);
    const wall=map.rooms.flatMap(r=>r.floorTiles).find(t=>map.isWalkable(t.tx+2,t.ty) && !map.isWalkable(t.tx+1,t.ty));
    if(wall){
      Object.assign(p,map.tileCenter(wall.tx,wall.ty));
      Object.assign(lead,map.tileCenter(wall.tx+2,wall.ty));
      Object.assign(wing,{x:lead.x,y:lead.y});
      assert.equal(hunt.scan(p),false);
    }
    Object.assign(p,{x:lead.x,y:lead.y});
    assert.equal(hunt.scan(p),true);
    assert.equal(hunt.scan(p),false);
    assert.equal(w.stats.packsBroken,1);
  }
});

test('Beta 7.4 · las botas del GLB mantienen el apoyo y las placas tienen dos bisagras', async t => {
  const { Footing } = await vite.ssrLoadModule('/src/gfx/deck/footing.ts');
  const { AnimationMixer, Vector3, Quaternion } = await import('three');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const { readFile } = await import('node:fs/promises');
  const load = async name => {
    const bytes = await readFile('src/gfx/deck/models/' + name + '.glb');
    return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(bytes).buffer, '');
  };
  const alien = (await load('invasor')).scene;
  for (const side of ['L','R']) {
    const bone = alien.getObjectByName('valva'+side);
    assert.equal(bone.parent.name, 'torax');
    for (const key of ['coraza','coraza~','ariete','ariete~']) {
      const mesh = alien.getObjectByName(key);
      const slot = mesh.skeleton.bones.indexOf(bone);
      assert.ok(slot >= 0);
      assert.ok(mesh.geometry.attributes.skinIndex.array.includes(slot));
    }
  }
  const model = await load('traje');
  const rig = {bone:n=>model.scene.getObjectByName(n)};
  const clip = model.animations.find(c=>c.name==='correr');
  const mixer = new AnimationMixer(model.scene);
  mixer.clipAction(clip).play();
  for (const hz of [30,60,90,144]) {
    const feet = new Footing();
    const pose = new Pose(0,0,0);
    pose.weight = 1;
    const stride = 2*stepLength(3.875);
    let anchor, raw=0, corrected=0, count=0;
    for (let frame=0;frame<2*hz;frame++) {
      const time = frame/hz;
      pose.z = 3.875*time;
      const phase = (pose.z/stride)%1;
      mixer.setTime(phase*clip.duration);
      const cycle = (phase+.75)%1, contact = cycle%.5;
      const side = cycle<.5?'L':'R';
      const [a,b,c] = ['muslo','espinilla','pie'].map(n=>rig.bone(n+side));
      const saved = [a,b,c].map(n=>n.quaternion.clone());
      const point = () => c.getWorldPosition(new Vector3()).add(new Vector3(0,0,pose.z));
      const before = point(), angle = c.getWorldQuaternion(new Quaternion());
      feet.update(rig,pose,phase,1,time);
      const after = point();
      assert.ok(c.getWorldQuaternion(new Quaternion()).angleTo(angle)<.0001);
      if (contact>=.36) {
        assert.ok(before.distanceTo(after)<1e-6);
        anchor = undefined;
      } else if (!anchor) anchor=before;
      else if (contact>=.065 && contact<=.22) {
        raw+=Math.abs(before.z-anchor.z);
        corrected+=Math.abs(after.z-anchor.z);
        count++;
      }
      [a,b,c].forEach((n,i)=>n.quaternion.copy(saved[i]));
    }
    t.diagnostic(hz+' Hz, deriva media en casillas '+(raw/count).toFixed(4)+' → '+(corrected/count).toFixed(4));
    assert.ok(count>10 && raw>.01 && corrected < raw*.65);
    for(const state of [{float:.2,roll:0},{float:0,roll:.5},{float:0,roll:0,weight:0}]){
      Object.assign(pose,state);
      feet.update({bone(){throw Error('Se intentó fijar la bota en el aire o al caer')}},pose,.4,1,3);
    }
  }
});

test('Beta 7.4 · placas cerradas, pulso compartido, cierre, compensación y huida', async () => {
  const {PackHunt}=await vite.ssrLoadModule('/src/systems/PackHunt.ts');
  const rng=new Rng(1234), map=new ShipMap(rng), nav=new Navigation(map);
  const at=(x,y)=>({x,y,vx:0,vy:0,tile(){return {tx:Math.floor(this.x/16),ty:Math.floor(this.y/16)}}});
  const q=map.tileCenter(map.spawn.tx, map.spawn.ty);
  const p={...at(q.x,q.y),active:true};
  const w={map,nav,rng,started:true,ship:{zeroG:false},t:7,netRole:'host',watch:{enabled:true,data:{}},
    players:[p],player:p,crew:[],creatures:[],rules:new Set(['coraza']),emerg:{fireAt(){}},
    logbook:{shot(){}},soundAt(){},stats:{packsBroken:0,story:[]},
    spawnCreature(species,x,y){
      const c={...at(x,y),species,alive:true,setEmote(){},retreat(){this.state='escape'},provoke(){this.state='attack'}};
      w.creatures.push(c);
      return c;
    }};
  const hunt=new PackHunt(w);
  hunt.update();
  let a=hunt.active;
  assert.ok(a.armored && a.lead.carapace && a.wing.carapace);
  assert.equal(hunt.scan(p),false);
  assert.equal(hunt.stop(a.lead,'espuma'),true);
  assert.equal(hunt.stop(a.wing,'hielo'),true);
  Object.assign(a.lead,q);
  assert.ok(hunt.scan(p));
  assert.equal(w.stats.packsBroken,0);
  assert.equal(hunt.packet().openUntil,w.t+7);
  const replica=new PackHunt({...w,netRole:'client'});
  replica.remote=hunt.packet();
  assert.ok(replica.echo.armored && replica.echo.openUntil===a.openUntil);
  assert.equal(replica.scan(p),false);
  w.t++;
  assert.equal(hunt.scan(p),false);
  w.t=a.openUntil;
  assert.equal(hunt.stop(a.lead,'espuma'),true);
  hunt.update();
  assert.equal(hunt.packet().openUntil,0);
  w.t=a.until;
  hunt.update();
  assert.equal(w.stats.packsBroken,0);
  assert.equal(a.lead.state,'attack');
  w.t=56;
  hunt.update();
  a=hunt.active;
  assert.equal(a.until-w.t,18);
  Object.assign(a.wing,q);
  w.t=a.until-.1;
  assert.equal(hunt.scan(p),true);
  assert.equal(a.openUntil,a.until);
  assert.equal(a.until-w.t,4);
  assert.equal(hunt.stop(a.wing,'espuma'),false);
  hunt.stop(a.lead,'hielo');
  assert.equal(w.stats.packsBroken,1);
  assert.ok(!hunt.packet() && a.wing.state==='escape');
  w.t=108;
  hunt.update();
  assert.equal(hunt.active.until-w.t,17);
  w.ship.zeroG=true;
  hunt.update();
  assert.equal(hunt.round,2);
  assert.equal(w.stats.packsBroken,1);
});

const { SuitMotion, BootTrail } = await vite.ssrLoadModule('/src/core/suitMotion.ts');
const { EchoTraps } = await vite.ssrLoadModule('/src/systems/EchoTraps.ts');

test('Beta 7.5 · carrera mantenida a 30, 60 y 144 Hz, respiración y retroceso', () => {
  for (const hz of [30,60,144]) {
    const suit = new SuitMotion();
    let stamina=100, last=true, breaths=0, transitions=[];
    for (let frame=0;frame<11*hz;frame++) {
      const on=suit.run(true,stamina,false);
      if (last!==on) transitions.push(frame/hz);
      if (on && !last) assert.ok(stamina>=22);
      last=on;
      stamina+=(on?-20:9)/hz;
      if (suit.update(1/hz,stamina,100,false,false)) breaths++;
    }
    assert.equal(transitions.length,4);
    assert.ok(transitions.every((sec,i)=>!i || sec-transitions[i-1]>.9));
    assert.ok(breaths>=3 && breaths<7);
    assert.equal(suit.run(true,1,false),false);
    assert.equal(suit.run(true,1,true),true);
    assert.equal(suit.run(false,1,true),false);
    suit.update(1/hz,100,100,true,true);
    assert.ok(suit.knock>.7 && suit.recoil>.1);
    for(let i=0;i<4*hz;i++) suit.update(1/hz,100,100,true,false);
    assert.ok(suit.load<.01 && suit.knock<.01 && suit.recoil<.01);
    for(let i=0;i<hz;i++) suit.update(1/hz,100,8,false,false);
    assert.ok(suit.load>.9);
  }
});

test('Beta 7.5 · huellas alternas, secado, límite y retirada en gravedad cero', () => {
  const b=new BootTrail();
  b.land(2,2,0,false,0,0);
  assert.equal(b.prints.length,0);
  b.land(2,2,0,true,.8,1);
  b.land(2,3,0,false,0,1.3);
  const [wet,dry]=b.prints;
  assert.ok(wet.splash && !dry.splash && wet.wet>dry.wet && wet.x>2 && dry.x<2);
  b.land(2,4,0,true,0,10);
  assert.equal(b.prints.length,2);
  for(let i=0;i<20;i++) b.land(2,i,0,i%2===0,.9,11+i*.2);
  assert.equal(b.prints.length,12);
  b.clear();
  b.land(2,2,0,false,0,16);
  assert.equal(b.prints.length,0);
});

function echoWorld(seed) {
  const rng=new Rng(seed),map=new ShipMap(rng,{secretLocker:seed%2===0}),nav=new Navigation(map);
  const pos=map.tileCenter(map.spawn.tx,map.spawn.ty),p={...pos,active:true};
  const w={map,nav,rng,started:true,ship:{zeroG:false},t:7,netRole:'host',players:[p],player:p,
    creatures:[],rules:new Set(['ecos']),cfg:{mode:'desafio'},traps:[{...pos}],
    emerg:{fireAt(){}},logbook:{shot(){}},soundAt(){},floatText(){},stats:{echoCaught:0,story:[]},
    spawnCreature(species,x,y){
      const c={x,y,species,alive:true,size:1,rageT:0,state:'wander',
        lure(t,path){this.pathI=0;this.path=path;this.listening=true},
        releaseLure(){this.listening=false}};
      w.creatures.push(c);
      return c;
    }};
  return {w,p,echo:new EchoTraps(w),trap:w.traps[0]};
}

test('Beta 7.5 · en 128 naves el señuelo propone una ruta transitable y solo suma una vez', () => {
  for(let seed=0;seed<128;seed++) {
    const {w,p,echo,trap}=echoWorld(seed);
    assert.equal(echo.strike(p),true,'semilla '+seed);
    assert.equal(echo.strike(p),false);
    assert.equal(w.creatures.length,1);
    const rat=w.creatures[0];
    assert.ok(rat.path.length>0 && rat.path.length<=11);
    assert.ok(rat.path.every(q=>w.map.isWalkable(q.tx,q.ty)));
    assert.deepEqual(rat.path.at(-1),{tx:w.map.spawn.tx,ty:w.map.spawn.ty});
    assert.equal(echo.pulse.until,w.t+7);
    echo.caught(trap,rat);
    echo.caught(trap,rat);
    assert.equal(w.stats.echoCaught,1);
    assert.equal(echo.pulse,undefined);
    assert.equal(rat.listening,false);
  }
});

test('Beta 7.5 · el eco se anula al perder la ruta, la gravedad, la presa o el plazo', () => {
  for (const reason of ['fire','gravity','timeout','pickup','other','elsewhere','stunned','blocked']) {
    const {w,p,echo,trap}=echoWorld(102);
    assert.ok(echo.strike(p));
    const rat=w.creatures[0];
    if(reason==='fire') w.emerg.fireAt=()=>true;
    if(reason==='blocked') w.map.isWalkable=()=>false;
    if(reason==='gravity') w.ship.zeroG=true;
    if(reason==='timeout') w.t+=7;
    if(reason==='pickup') echo.cancel(trap);
    if(reason==='other') echo.caught(trap,{});
    if(reason==='elsewhere') echo.caught({},rat);
    if(reason==='stunned') rat.listening=false;
    echo.update();
    assert.equal(echo.pulse,undefined,reason);
    echo.caught(trap,rat);
    assert.equal(w.stats.echoCaught,0);
  }
});

test('Beta 7.5 · solo el desafío genera ratas y solo el anfitrión decide la captura', () => {
  const {w,p,echo,trap}=echoWorld(13);
  w.netRole='client';
  assert.equal(echo.strike(p),false);
  w.netRole='host';
  w.rules.clear();
  assert.equal(echo.strike(p),false);
  assert.equal(w.creatures.length,0);
  w.t+=2;
  w.rules.add('ecos');
  assert.ok(echo.strike(p));
  echo.cancel(trap);
  w.rules.clear();
  w.t+=2;
  assert.ok(echo.strike(p));
  assert.equal(w.creatures.length,1);
  echo.cancel(trap);
  w.t+=2;
  w.cfg.mode='diaria';
  assert.equal(echo.strike(p),false);
});

const { RamAttack, chooseLane, inLane, ramY, RUSH }=await vite.ssrLoadModule('/src/systems/RamAttack.ts');
function ramWorld(seed=9) {
  const {w,p}=echoWorld(seed);
  Object.assign(p,{hp:100,hurt(n){this.hp-=n}});
  const hull={plates:[],current:null,protect(i){this.plates.push(i)},fracture(q){this.current=q}};
  Object.assign(w,{crew:[],rules:new Set(['ariete']),emerg:{hull,breaches:[],fireAt(){},breachIn(){}},
    ui:{message(){}},shake(){},fx:{sparks(){},debris(){},smoke(){}},
    stats:{story:[],ramsBlocked:0,emergenciesResolved:0},
    ship:{integrity:100,damage(n){this.integrity-=n}},
    spawnCreature(species,x,y){const c={species,x,y,alive:true,retreat(){this.left=true}}; w.creatures.push(c);return c;}});
  const ram=new RamAttack(w);
  return {w,p,ram,hull};
}

test('Beta 7.6 · las flechas de esquiva siguen el fuego y nunca atraviesan obstáculos', async ()=>{
  const {drawRam}=await vite.ssrLoadModule('/src/gfx/deck/ram.ts');
  const {w}=ramWorld();
  const q={x:168,y:176,tx:10,ty:10,room:'banos',length:5,braced:true,until:w.t+3};
  const fire=new Set();
  w.emerg.fireAt=(x,y)=>fire.has(x+','+y);
  w.map.isWalkable=(x,y)=>!(x===9 && y===11);
  w.map.roomAtPx=()=>'banos';
  const marks=[];
  const k={origin(){},halo(){},part(shape,material,tint,x,y,z){
    if(shape==='box' && material==='light' && y===.026) marks.push([Math.sign(x),Math.floor(z)+1]);
  }};
  const exits=()=>{marks.length=0;drawRam(k,q,w,true);return marks.slice();};
  assert.deepEqual(exits(),[[1,1]]);
  fire.add('11,11');
  assert.deepEqual(exits(),[[-1,2],[1,2]]);
  fire.add('10,12');
  assert.deepEqual(exits(),[]);
  fire.clear();
  q.braced=false;
  assert.deepEqual(exits(),[]);
  w.t+=1.2;
  assert.deepEqual(exits(),[[1,1]]);
});

test('Beta 7.6 · tres mamparos accesibles con salida y sin fuego en 128 naves',()=>{
  for(let seed=0;seed<128;seed++) {
    const {w,p,hull}=ramWorld(seed);
    const visited=new Set();
    for(let i=0;i<3;i++) {
      const q=chooseLane(w,p,visited);
      assert.ok(q,'semilla '+seed);
      assert.ok(q.length>=4 && q.length<=6);
      assert.equal(q.steps,w.nav.findPath(Math.floor(p.x/16),Math.floor(p.y/16),q.tx,q.ty+1).length);
      assert.ok(!visited.has(q.room));
      for(let j=1;j<=q.length;j++)assert.ok(w.map.isWalkable(q.tx,q.ty+j));
      assert.ok([-1,1].some(dx=>w.map.isWalkable(q.tx+dx,q.ty+1)));
      assert.ok(!hull.plates.includes(w.map.idx(q.tx,q.ty)));
      hull.protect(w.map.idx(q.tx,q.ty));
      visited.add(q.room);
      Object.assign(p,{x:q.x,y:q.y+8});
    }
    w.emerg.fireAt=()=>true;
    assert.equal(chooseLane(w,p),undefined);
  }
});

test('Beta 7.6 · barrido sin atravesar personas, mismo impacto a 15, 30, 60 y 144 Hz',()=>{
  for(const hz of [15,30,60,144]){
    const {w,p,ram,hull}=ramWorld(22);
    ram.update();
    const q=ram.current, c=ram.actor;
    assert.ok(q && c);
    p.x=q.x;
    p.y=q.y+36;
    const side={...p,x:p.x+16};
    w.players.push(side);
    assert.ok(inLane(q,p) && !inLane(q,side));
    assert.equal(c.y,ramY(q,w.t));
    w.t=q.until;
    while(w.t<q.until+RUSH+.18) {
      ram.update();
      w.t+=1/hz;
    }
    assert.equal(p.hp,86);
    assert.equal(side.hp,100);
    assert.equal(w.ship.integrity,96);
    assert.equal(hull.current,q);
    assert.equal(w.stats.ramsBlocked,0);
    assert.equal(w.stats.story.length,1);
    w.t+=.7;
    ram.update();
    assert.ok(c.left && !ram.current);
  }
});

test('Beta 7.6 · solo una placa y una bonificación por oleada, incluso con dos personas',()=>{
  const {w,p,ram,hull}=ramWorld();
  ram.update();
  const q=ram.current;
  assert.equal(q.until,w.t+18);
  ram.slow();ram.slow();
  assert.equal(q.until,w.t+22);
  assert.equal(ram.arm(q,p),false);
  Object.assign(p,{x:q.x,y:q.y+8});
  w.t=q.until-.1;
  assert.equal(ram.arm(q,p),true);
  assert.equal(ram.arm(q,{...p}),false);
  ram.slow();
  assert.equal(q.until,w.t+3);
  assert.equal(w.stats.ramsBlocked,0);
  p.x+=16;
  w.t=q.until+RUSH+.02;
  ram.update();ram.update();
  assert.equal(w.stats.ramsBlocked,1);
  assert.equal(w.stats.emergenciesResolved,1);
  assert.equal(hull.plates.length,1);
  assert.equal(p.hp,100);
  assert.equal(hull.current,null);
});

test('Beta 7.6 · gravedad cero anula la carga, la réplica no puede armar y hay reintento',()=>{
  const {w,p,ram}=ramWorld();
  w.netRole='client';
  ram.update();
  assert.equal(ram.current,undefined);
  w.netRole='host';
  ram.update();
  const first=ram.current;
  Object.assign(p,{x:first.x,y:first.y+8});
  w.netRole='client';
  assert.equal(ram.arm(first,p),false);
  w.netRole='host';
  assert.ok(ram.arm(first,p));
  w.ship.zeroG=true;
  w.t=first.until+.3;
  ram.update();
  assert.ok(!ram.current);
  w.ship.zeroG=false;
  w.t+=5;
  ram.update();
  assert.ok(ram.current.id!==first.id);
  assert.equal(ram.arm(first,p),false);
  assert.equal(w.stats.ramsBlocked,0);
  assert.equal(w.ship.integrity,100);
});

test('Beta 7.6 · no invade el modo Zen, la diaria o la primera noche',()=>{
  for (const mode of ['zen','diaria','historia','desafio']) {
    const {w,ram}=ramWorld();
    w.rules.clear();
    w.cfg={mode,night:1};
    w.t=155;
    ram.update();
    assert.equal(ram.current,undefined);
  }
});
