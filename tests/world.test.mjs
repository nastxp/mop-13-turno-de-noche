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
const { ShipMap } = await vite.ssrLoadModule('/src/world/ShipMap.ts');
const { Navigation } = await vite.ssrLoadModule('/src/world/Navigation.ts');
const { Rng } = await vite.ssrLoadModule('/src/core/Rng.ts');
const { EVENTS } = await vite.ssrLoadModule('/src/data/events.ts');
const { MISSIONS, STORY, CHALLENGES } = await vite.ssrLoadModule('/src/data/missions.ts');
const { shiftTime } = await vite.ssrLoadModule('/src/config.ts');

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
