import { fleet, type ShipStyle } from '../../data/fleet';
import { prize, twin, type TwinDoors } from '../../core/twinDoors';
import { isCot } from '../../core/posture';
import type { ShipMap, Prop, Fixture, Door } from '../../world/ShipMap';
import { Tile } from '../../world/ShipMap';
import type { RoomId } from '../../types';
import { Parts, quarter, dark, steel, trim, amber, cyan, red } from './parts';
import { spray } from './atmosphere';
import { Mote } from './effects';
import { heatDamage } from './damage';

/** Caras del mamparo que dan a una casilla transitable. */
export const Face = { South: 1, North: 2, East: 4, West: 8 } as const;
const faces = [
  { bit: Face.South, x: 0, z: 1, turn: 0 },
  { bit: Face.East, x: 1, z: 0, turn: quarter },
  { bit: Face.West, x: -1, z: 0, turn: -quarter },
  { bit: Face.North, x: 0, z: -1, turn: Math.PI },
];

// Las fijaciones y la topología de un turno no cambian al abrir una puerta.
const topology = new WeakMap<ShipMap, { fitted: Set<number>; lows: Float64Array; run: Set<number> }>();
function structure(map: ShipMap) {
  let state = topology.get(map);
  if (!state) {
    state = {
      fitted: new Set(map.fixtures.map(f => map.idx(f.tx, f.ty))),
      lows: new Float64Array(map.w * map.h),
      run: new Set(),
    };
    topology.set(map, state);
  }
  state.run.clear();
  state.lows.fill(-1);
  return state;
}

/** Distancia al hueco de una puerta lateral: menos de 1 dentro de él. */
function sideDoor(d: Door, px: number, pz: number) {
  const first = d.tiles[0],
    last = d.tiles[d.tiles.length - 1];
  const dz = Math.max(first.ty - pz, 0, pz - last.ty - 1);
  return Math.max(Math.abs(px - first.tx - 0.5), dz * 3);
}

/** Reparto estable de los tres modelos de panel: liso, de servicio y ventana, válvula o núcleo. */
const variant = (n: number, plain: boolean) => (plain ? 'a' : n % 3 === 0 ? 'c' : n % 5 === 1 || n % 7 === 2 ? 'b' : 'a');

export function bulkhead(
  k: Parts,
  ship: ShipStyle,
  x: number,
  z: number,
  open: number,
  low: number,
  lamp: boolean,
  power: boolean,
  pov: boolean,
  plain = false,
  corners = open,
) {
  const hull = fleet[ship];
  const led = power ? hull.lamp : red,
    glow = power ? hull.glow : 0x651504;
  const n = Math.abs(Math.floor(x) + Math.floor(z) * 3);
  // Al seccionarse, el mamparo se hunde entero en el suelo hasta dejar solo el zócalo.
  const full = pov ? 2.44 : 1.67;
  const sunk = low * (full - 0.076);
  const h = full - sunk;
  // Las caras de Blender llegan a h y el ala superior de la tapa queda
  // 0,005 por debajo de su origen. Escalonar los tres planos evita que
  // compartan profundidad al desplazar la cámara, incluso con el muro bajo.
  const core = h - 0.024;
  k.part('box', 'alloy', dark, x, core / 2, z, 0.998, core, 0.968);
  if (!pov) k.model(`tapa_${ship}_${n % 4 === 1 ? 'b' : 'a'}`, hull.wall, led, x, h + 0.020, z);
  if (low > 0.98) return;
  for (const f of faces) {
    if (!(open & f.bit) || (!pov && f.bit === Face.North) || (pov && !k.faces(x, z, f.x, f.z))) continue;
    k.model(`muro${pov ? 'alto' : ''}_${ship}_${variant(n + f.x, plain)}`, hull.wall, led, x, -sunk, z, f.turn);
    k.part('plane', 'glow', glow, x + f.x * 0.76, 0.019, z + f.z * 0.76, 1.3, 1, 1, -quarter, f.turn);
    const y = (pov ? 1.94 : 1.4) - sunk;
    if (!lamp || plain || y < 0.2) continue;
    k.model('aplique', hull.wall, led, x, y, z, f.turn);
    k.part('plane', 'glow', glow, x + f.x * 0.71, y, z + f.z * 0.71, 1.8, 0.76, 1, 0, f.turn);
    k.part('plane', 'glow', glow, x + f.x * 1.13, 0.016, z + f.z * 1.13, 2.02, 2.4, 1, -quarter, f.turn);
  }
  // Las esquinas salientes se rematan con un perfil para que no se vea el corte entre paneles.
  for (const [a, b, sx, sz] of [
    [Face.South, Face.East, 1, 1],
    [Face.South, Face.West, -1, 1],
    [Face.North, Face.East, 1, -1],
    [Face.North, Face.West, -1, -1],
  ])
    if (corners & a && corners & b) k.part('bevel', 'alloy', hull.edge, x + sx * 0.515, h / 2, z + sz * 0.515, 0.17, h, 0.17);
}

export function buildDeck(
  k: Parts,
  ship: ShipStyle,
  map: ShipMap,
  px: number,
  pz: number,
  span: number,
  power: boolean,
  t: number,
  pov: boolean,
  pairs: TwinDoors,
  echo: RoomId | null,
  motion: boolean,
  gravity: boolean,
  clock: number,
  players: readonly { x: number; y: number; active: boolean; hidden: boolean; floatOff: number }[],
) {
  const hull = fleet[ship];
  const led = power ? hull.lamp : red;
  const near = (x: number, z: number) => Math.abs(x - px) < span && Math.abs(z - pz) < (pov ? span : 11);
  const { fitted, run, lows } = structure(map);
  // En cubierta se bajan los mamparos que quedan por delante de una sala o del pasillo.
  // Los laterales siguen en pie: solo baja el tramo que taparía al conserje al cruzar su puerta.
  const crossing = pov ? undefined : map.doors.find((d) => d.orient === 'v' && k.animation.near(d, sideDoor(d, px, pz)));
  if (crossing) {
    const { tx, ty } = crossing.tiles[crossing.tiles.length - 1];
    for (let z = ty + 1; map.tile(tx, z) === Tile.Wall; z++) run.add(map.idx(tx, z));
  }
  const floor = (x: number, z: number) => map.tile(x, z) === Tile.Floor;
  const sliced = (x: number, z: number) => !pov && ((z + 0.5 > pz && floor(x, z - 1)) || run.has(map.idx(x, z)));
  const lowAt = (x: number, z: number) => {
    const i = map.idx(x, z);
    if (lows[i] < 0) lows[i] = pov ? 0 : k.animation.sink(map, i, sliced(x, z));
    return lows[i];
  };
  // Una cara también queda a la vista junto a un mamparo más bajo o en la jamba de una puerta lateral.
  const seen = (x: number, z: number) => floor(x, z) || (map.tile(x, z) === Tile.Wall && lowAt(x, z) > 0.01);
  const mask = (x: number, z: number, test: (x: number, z: number) => boolean) =>
    (test(x, z + 1) ? Face.South : 0) |
    (test(x, z - 1) ? Face.North : 0) |
    (test(x + 1, z) ? Face.East : 0) |
    (test(x - 1, z) ? Face.West : 0);
  for (let z = Math.max(0, Math.floor(pz - (pov ? span : 11))); z <= Math.min(map.h - 1, pz + (pov ? span : 7)); z++) {
    for (let x = Math.max(0, Math.floor(px - span)); x <= Math.min(map.w - 1, px + span); x++) {
      const tile = map.tile(x, z);
      if (tile === Tile.Void) continue;
      const X = x + 0.5,
        Z = z + 0.5;
      if (!k.inView(X, 1.21, Z, 1.95)) continue;
      if (tile === Tile.Wall) {
        const low = lowAt(x, z);
        const open =
          mask(x, z, seen) |
          (map.tile(x, z + 1) === Tile.Door ? Face.South : 0) |
          (map.tile(x, z - 1) === Tile.Door ? Face.North : 0);
        bulkhead(k, ship, X, Z, open, low, x % 3 === 0, power, pov, fitted.has(map.idx(x, z)), mask(x, z, floor));
        continue;
      }
      const room = map.roomAt[map.idx(x, z)] ?? 'pasillo';
      const plate = room === 'pasillo' || tile === Tile.Door ? ship : room;
      k.model('suelo_' + plate, hull.deck, led, X, 0, Z, plate === ship ? ((x * 13 + z * 3) % 2) * Math.PI : 0);
      if (z === 13 && x % 11 === 5) {
        k.part('plane', 'stencil', 0xe9ebdb, X, 0.009, Z, 0.825, 0.741, 1, -quarter, -quarter);
        for (const side of [-1, 1])
          k.part('plane', 'paint', 0xb7a586, X + side * 0.388, 0.009, Z, 0.03, 0.68, 1, -quarter);
      }
      if (map.tile(x - 1, z) === Tile.Wall) k.shade(X - 0.51, Z, 1.11, 2.04);
      if (map.tile(x + 1, z) === Tile.Wall) k.shade(X + 0.51, Z, 1.11, 2.04);
      if (map.tile(x, z + 1) === Tile.Wall) k.shade(X, Z + 0.49, 1.98, 1.04);
      if (map.tile(x, z - 1) === Tile.Wall) k.shade(X, Z - 0.5, 2.1, 1.25);
      if (pov) {
        k.model('techo_' + ship, hull.wall, led, X, 2.4, Z);
        if (z % 3 === 1 && x % 2 === 0) {
          k.model('plafon', hull.wall, led, X, 2.35, Z);
          k.part('plane', 'glow', power ? hull.glow : 0x661703, X, 2.24, Z, 2.12, 1.22, 1, quarter);
          k.part('plane', 'glow', power ? hull.glow : 0x4c0d0a, X, 0.023, Z, 2, 2.4, 1, -quarter);
        }
      }
      if (z !== 12 && z !== 14) continue;
      // Canaletas del pasillo y, desde el casco, una cuaderna cada cuatro casillas.
      const side = z === 12 ? -1 : 1;
      const turn = side < 0 ? Math.PI : 0;
      if (map.tile(x, z + side) !== Tile.Wall) continue;
      k.model('canal_' + ship, hull.wall, led, X, 0, Z, turn);
      // Banda de tránsito interrumpida en los umbrales, fuera del eje de los rótulos.
      if (map.isWalkable(x, z)) {
        const lane = Z + side * .11;
        k.part('plane', 'paint', dark, X, .008, lane, .958, .081, 1, -quarter);
        k.part('plane', 'paint', hull.stripe, X, .009, lane, .919, .057, 1, -quarter);
        if (x % 3 === 1)
          k.part('plane', 'stripe', 0xffffff, X, .011, lane, .467, .072, 1, -quarter);
        else k.part('plane', 'light', led, X, .011, lane, .112, .018, 1, -quarter);
      }
      if (pov && x % 4 === 0) {
        k.model('cuaderna_' + ship, hull.wall, led, X, 0, Z, turn);
        const face = side < 0 ? 0 : Math.PI;
        k.part('plane', 'glow', power ? hull.glow : 0xa91410, X, 1.3, Z + side * 0.3, 0.46, 1.6, 1, 0, face);
        k.part('plane', 'glow', power ? hull.glow : 0x8e1210, X, 0.022, Z + side * 0.28, 0.89, 2.14, 1, -quarter);
      }
    }
  }
  for (const d of map.doors) {
    const horizontal = d.orient === 'h';
    const width = d.tiles.length;
    const x = d.tiles[0].tx + (horizontal ? width : 1) * 0.5,
      z = d.tiles[0].ty + 0.5;
    if (!near(x, z)) continue;
    // La puerta lateral que se está cruzando se baja con su mamparo para no tapar al conserje.
    // El traje asciende antes de que las botas crucen el marco. Se reserva todo el
    // volumen del umbral, también para los invitados y durante el aterrizaje.
    const clear = !pov && horizontal && k.animation.clearance(d, x, z, width, players);
    const front = !pov && (horizontal ? z > pz || clear : d === crossing);
    const height = front ? 0.148 : pov ? 2.19 : 1.55;
    const lamp = d.locked ? red : cyan;
    k.origin(x, 0, z, horizontal ? 0 : quarter);
    const open = k.animation.door(d, d.locked ? 0 : d.open || Number(d.sprites[0]?.frame.name || 0) / 3);
    const wide = width / 2;
    const tall = front ? 0.148 / 1.6 : 1;
    if (front) {
      // Puerta seccionada: quedan los montantes y las hojas a la altura del zócalo.
      for (const s of [-1, 1]) {
        k.part('bevel', 'alloy', hull.edge, s * wide, 0.08, 0, 0.17, 0.16, 0.86);
        k.part('box', 'light', lamp, s * wide, 0.165, 0, 0.05, 0.012, 0.5);
        k.part('plane', 'stripe', 0xffffff, 0, 0.012, s * 0.42, width, 0.13, 1, -quarter);
      }
    } else k.model(pov ? 'marcoalto' : 'marco', hull.wall, lamp, 0, 0, 0, 0, wide, 1, 1);
    if (open < 0.985)
      for (const s of [-1, 1]) {
        const slide = wide * (1 + 0.95 * open);
        k.model(`hoja${pov ? 'alta' : ''}_${ship}`, hull.wall, lamp, s * slide, 0, 0, s < 0 ? 0 : Math.PI, wide, tall, 1);
        for (const face of pov ? [-1, 1] : [1])
          k.part(
            'plane',
            'glow',
            d.locked ? 0xa71800 : 0x146077,
            s * wide * (0.08 + 0.95 * open),
            height * 0.5,
            face * 0.3,
            0.37,
            height,
            1,
            0,
            face > 0 ? 0 : Math.PI,
          );
      }
    if (horizontal) {
      // El rótulo se monta sobre el marco. Ninguna franja, rejilla o cable del pasillo
      // comparte su superficie. La profundidad sigue ocultándolo tras los personajes.
      const room = map.room(d.a);
      const label = (pov ? room.name : room.def!.short).toUpperCase();
      // Receptor de la caja negra en el montante. Deja libre toda la placa.
      if (echo === room.id) {
        const mx = width / 2 + 0.39;
        const beat = motion ? 0.5 + 0.5 * Math.sin(3.2 * t) : 0.72;
        const green = 0x7affd3;
        if (pov) {
          k.part('bevel', 'alloy', dark, mx, 2.26, 0, 0.62, 0.46, 1.12);
          for (const face of [-1, 1]) for (let i = -2; i <= 2; i++) {
            const h = 0.08 + (2 - Math.abs(i)) * (0.06 + beat * 0.055);
            k.part('box', 'light', green, mx + i * 0.10, 2.26, face * 0.57, 0.052, h, 0.035);
          }
        } else {
          const y = front ? 0.16 : height + 0.026;
          const edge = front ? -0.56 : 0.48;
          k.part('bevel', 'alloy', dark, mx, y, edge, 0.56, 0.10, 0.57);
          for (let i = -2; i <= 2; i++) {
            const len = 0.10 + (2 - Math.abs(i)) * (0.09 + beat * 0.072);
            k.part('box', 'light', green, mx + i * 0.095, y + 0.062, edge, 0.052, 0.025, len);
          }
        }
      }
      const level = pairs.level(room.slot);
      const lit = pairs.linked(room.slot) ? 0x78ffba : prize(room.slot) === 'turbo' ? 0x62eaff : amber;
      const back = pairs.level(twin(room.slot)) === 2 ? lit : dark;
      if (pov) {
        k.part('bevel', 'alloy', dark, 0, 2.294, 0, width, 0.318, 1);
        for (const s of [-1, 1]) {
          k.part('plane', label, 0xffffff, 0, 2.30, s * 0.508, width - 0.16, 0.24, 1, 0, s > 0 ? 0 : Math.PI);
          for (let i = 0; i < 2; i++)
            k.part('box', 'light', level > i ? lit : 0x3e555d, (i - 0.5) * 0.58 * s, 2.16, s * 0.512, 0.52, 0.024, 0.014);
        }
      } else {
        // Al seccionar la pared cercana, apoyar la placa en el borde del umbral.
        // La del fondo se inclina hacia la cámara para que las letras no se aplasten.
        const y = 0.055;
        // En el cruce, trasladar la placa a la pared contigua. El texto y los
        // pilotos siguen juntos y la placa no atraviesa el traje al cambiar de lado.
        // Al cruzar, el cartel conserva el mismo montante a ambos lados de la
        // puerta. La esquina izquierda de la pantalla está reservada a las tareas.
        const low = !clear && front;
        k.origin(x + (clear ? width + 0.62 : 0), low ? 0.128 : clear ? 1.61 : 1.474,
          z + (low ? -0.56 : clear ? 0.67 : 0.49), 0, 1, 0, low ? 0 : 0.72);
        k.part('bevel', 'alloy', dark, 0, 0, 0, width + 0.18, 0.09, 0.60);
        k.part('plane', label, 0xffffff, 0, y, 0, width + 0.08, 0.45, 1, -quarter);
        for (let i = 0; i < 2; i++) {
          k.part('box', 'light', level > i ? lit : 0x435865, (i - 0.5) * 0.84, y, 0.262, 0.78, 0.018, 0.048);
          if (back !== dark) k.part('box', 'light', back, (2 * i - 1) * (width / 2 + 0.069), y, 0, 0.043, 0.015, 0.54);
        }
      }
    }
  }
  k.origin();
  for (const f of map.fixtures) {
    const x = f.tx + 0.5,
      z = f.ty + 0.5;
    if (!near(x, z) || !k.inView(x, 0.9, z + 0.6, 1.2)) continue;
    fixture(k, f, x, !pov && z > pz ? 0.25 : 0.92, z + 0.62, t, motion, gravity, clock);
  }
  for (const p of map.props) {
    const x = p.tx + p.w / 2,
      z = p.ty + p.h / 2;
    if (!near(x, z) || !k.inView(x, 0.8, z, 1.2 + Math.max(p.w, p.h) * 0.7)) continue;
    k.origin(x, 0, z);
    if (p.blocks) k.shade(0, 0, p.w + 1, p.h + 0.95);
    // Los muebles delante del conserje se seccionan a la altura del zócalo.
    const cut = !pov && !isCot(p) && z > pz && z - pz < p.h * 0.5 + 1.86 && Math.abs(x - px) < p.w * 0.5 + 0.61;
    const lowered = k.animation.cut(p, cut);
    equipment(k, p, ship, power, t, lowered, gravity, motion);
    if (!p.state.burnt) heatDamage(k, p, clock, t, 1 - .88*lowered, gravity, motion);
  }
  k.origin();
}

/** Cuadros eléctricos y tuberías: chispas, chorro a presión, hielo o parche según su estado. */
function fixture(k: Parts, f: Fixture, x: number, y: number, z: number, t: number, motion: boolean, gravity: boolean, time: number) {
  const state = Number(f.sprite?.frame.name || 0);
  const panel = f.kind === 'panel';
  const bad = f.broken || f.leaking;
  const frozen = !panel && f.leaking && (state === 3 || (f.frozenT > 0 && f.frozenT > time));
  const flicker = bad && motion ? Math.max(0, Math.sin(t * 21 + f.id) * Math.sin(t * 7.3)) : 1;
  k.model(panel ? 'averia_panel' : 'averia_tubo', steel, bad && !frozen ? red : f.isGravity ? 0xb58cff : cyan, x, y, z);
  if (frozen) k.model('bloque_hielo', trim, cyan, x, y - 0.24, z + 0.05, 0, 0.62, 0.62, 0.42);
  else if (f.patched) k.model('parche', trim, amber, x, y, z + 0.12, 0, 0.8);
  if (!bad || frozen || f.patched) return;
  k.halo(red, x, y + 0.23, z + 0.27, 1.12, 1.12);
  if (panel) {
    // Chapa abierta y conductores expuestos. El mismo daño en ambas cámaras y en cada réplica.
    const side = f.id % 2 ? 1 : -1;
    const droop = gravity ? .25 : motion ? .08 * Math.sin(t * 1.7 + f.id) : 0;
    k.part('box', 'alloy', dark, x + .18 * side, y + .02, z + .14, .26, .21, .045, 0, -.18 * side, -.13 * side);
    k.part('box', 'alloy', steel, x + .31 * side, y + .04, z + .22, .16, .225, .03, -.2, -1.02 * side, .11 * side);
    for (let i = 0; i < 3; i++) {
      const tilt = .32 * (i - 1) - droop;
      k.part('box', 'alloy', i === 1 ? amber : red, x + .15 * side, y + tilt * .16, z + .21 + i * .019,
        .205, .019, .018, 0, .35 * side, tilt * side);
    }
    // Chispas con impulso inicial y aceleración solo si hay gravedad.
    for (let i = 0; i < 7; i++) {
      const u = (t * 1.5 + i * 0.37 + f.id * 0.13) % 1;
      const cycle = Math.floor(t * 1.5 + i * 0.37 + f.id * 0.13);
      const a = Math.sin(cycle * 12.9 + i * 4.1);
      if (Math.sin(cycle * 7.7 + i) < -0.2) continue;
      k.motes.add(Mote.Streak, x + a * 0.36 * u, y + 0.1 + 0.42 * u - (gravity ? 1.35 * u * u : 0), z + 0.14 + 0.32 * u, 0.018, 0.1 * (1 - u) + 0.02, 0xffc862, 1 - u, 1, a * (0.5 + u * 1.6));
    }
    k.motes.add(Mote.Star, x + 0.08 * Math.sin(f.id), y + 0.06, z + 0.2, 0.75, 0.75, 0xa9e6ff, 0.85 * flicker, 1, t * 3);
    k.motes.add(Mote.Smoke, x, y + 0.45 + 0.05 * Math.sin(t), z + 0.16, 0.42, 0.55, 0x4a5258, 0.35);
  } else {
    spray(k, x, y, z + 0.12, motion ? t : 0, gravity);
    // Chorro a presión que se ensancha y asciende. En gravedad cero conserva el impulso.
    for (let i = 0; i < (motion ? 5 : 1); ++i) {
      const u = motion ? (t * .83 + f.id * .137 + i * .2) % 1 : .45;
      const drift = .19 * Math.sin(t * (motion ? 2 : 0) + f.id + u * 4) * u;
      k.motes.add(Mote.Smoke, x + drift, y - .12 + (gravity ? .79 * u * u : drift),
        z + .18 + u * (gravity ? .39 : .96), .21 + u * .68, .19 + u * .64,
        0xd7f0ff, (motion ? .21 : .31) * Math.sin(Math.PI * u), .14, drift * 2);
    }
  }
}

export function linen(p: Prop) {
  return p.kind === 'bed' ? [0x4f6db0, 0xa84a6f, 0x34877a, 0xc7873a][p.variant % 4] : 0x4fa3aa;
}

/** Piezas que giran dentro de su mueble: modelo, altura, velocidad y vaivén. */
const spinning: Partial<Record<Prop['kind'], [number, number, number]>> = {
  holoTable: [1.1, 0.45, 0.025],
  gravityGen: [0.86, 0.85, 0.03],
  reactor: [0.89, -1.3, 0.012],
};

/** `cut` va de 0, entero, a 1, seccionado. */
function equipment(k: Parts, p: Prop, ship: ShipStyle, power: boolean, t: number, cut: number, gravity: boolean, motion: boolean) {
  if (p.state.burnt) {
    const h = 1 - cut * .86;
    k.model(p.kind, 0x453e39, red, 0, 0, 0, 0, 1, h * .65, 1);
    // Soporte vencido, chapa arrancada y baliza de reparación en la huella del mueble.
    for (const sign of [-1,1]) {
      k.part('box','alloy',0x342c28, sign * p.w*.23, .28*h, .06, .105, .52*h, .125, 0,0,sign*.55);
      k.part('box','stripe',0xefa951,sign*p.w*.18,.13*h,p.h*.44,.30,.075*h,.065,0,0,sign*.24);
    }
    k.part('box','light',amber,0,.81*h,0,.16,.07,.17);
    if (motion && cut < .5) {
      for (let i=0;i<3;i++) {
        const u=(t*.42+i/3+p.id*.27)%1;
        k.motes.add(Mote.Smoke,p.tx+p.w/2+.11*Math.sin(5*u+i),.63+u*.88,p.ty+p.h/2,.12+.26*u,.17+.28*u,0x897d73,.37*(1-u),.02);
      }
    }
    return;
  }
  const on = power && !p.state.broken;
  const own: Partial<Record<Prop['kind'], number>> = {
    reactor: 0xff8a34,
    hydroTank: 0x58f09a,
    tank: 0x62f0c8,
    plantBed: 0xe58cff,
    vending: 0xffb84a,
  };
  const light = on ? (own[p.kind] ?? cyan) : red;
  const tall = 1 - 0.88 * cut;
  // Las losas del jardín sobresalen un poco: la rejilla se apoya encima.
  const rise = p.kind === 'vent' && p.room === 'hidroponico' ? 0.05 : 0;
  k.model(p.kind, isCot(p) ? linen(p) : fleet[ship].wall, light, 0, rise, 0, 0, 1, tall, 1);
  if (cut > 0.5) return;
  const spin = spinning[p.kind];
  if (spin && cut < 0.02) {
    const speed = on ? spin[1] : spin[1] * 0.08;
    k.model(p.kind + '_giro', steel, light, 0, spin[0] + spin[2] * Math.sin(t * 1.4), 0, t * speed);
    k.halo(on ? (p.kind === 'reactor' ? 0xb04312 : 0x23636b) : 0x7d1a10, 0, spin[0] + 0.3, 0.1, p.w * 1.1, 1.3);
  }
  const glow = (color: number, y: number, z: number, w: number, h: number) =>
    k.part('plane', 'glow', on ? color : 0x531516, 0, y, z, w, h, 1);
  switch (p.kind) {
    case 'bin':
      if (Number(p.sprite?.frame.name) === 1) k.model('bin_lleno', dark, amber, 0, 0, 0);
      break;
    case 'console':
    case 'reactorConsole':
    case 'bench':
      k.halo(on ? 0x1b5560 : 0x4c140e, 0, 1.1, 0, p.w * 1.2, 0.95);
      break;
    case 'tank':
    case 'hydroTank':
      glow(p.kind === 'tank' ? 0x1f6a5c : 0x1f6e3d, 0.82, 0.46, 1.5, 1.7);
      if (on)
        for (let i = 0; i < 5; i++) {
          const u = (t * 0.32 + i * 0.23 + p.id * 0.17) % 1;
          const s = 0.03 + 0.025 * Math.sin(i * 3);
          k.motes.add(Mote.Bubble, p.tx + 0.5 + Math.sin(i * 9 + u * 7) * 0.16, 0.42 + u * 0.8, p.ty + 0.5 + Math.cos(i * 5) * 0.2, s, s, 0xd8fff2, 0.75);
        }
      break;
    case 'vending':
      glow(0x8a5a1c, 0.95, 0.5, 1.3, 1.5);
      break;
    case 'plantBed':
      // El tubo del modelo de Blender está a 1,135 m sobre el bancal.
      if (cut > .01) break;
      for (const offset of [-.88, 0, .88]) {
        k.part('drum', 'alloy', dark, offset, 1.087, 0, .082, .063, .082);
        if (on) spray(k, p.tx + p.w / 2 + offset, 1.054, p.ty + p.h / 2, motion ? t : 0, gravity, true);
      }
      k.halo(on ? 0x5a2c68 : 0x40120e, 0, 0.95, 0, 3.4, 1.2);
      break;
    case 'station':
      k.halo(on ? 0x427580 : 0x6c2a15, 0, 1.389, 0.546, 1.96, 0.483);
      break;
    case 'counter':
    case 'coffee':
      if (on)
        for (let i = 0; i < 3; i++) {
          const u = (t * 0.28 + i / 3) % 1;
          k.motes.add(Mote.Smoke, p.tx + p.w * (p.kind === 'counter' ? 0.31 : 0.5) + 0.06 * Math.sin(t + i * 2), 0.95 + u * 0.7, p.ty + 0.45, 0.16 + u * 0.34, 0.2 + u * 0.4, 0xe9f2f5, 0.22 * Math.sin(Math.PI * u));
        }
      break;
  }
}
