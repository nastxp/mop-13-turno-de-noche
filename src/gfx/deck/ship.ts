import { fleet, type ShipStyle } from '../../data/fleet';
import { prize, twin, type TwinDoors } from '../../core/twinDoors';
import { facade, aisle } from './architecture';
import { cotLayout, isCot } from '../../core/posture';
import type { ShipMap, Prop } from '../../world/ShipMap';
import { Tile } from '../../world/ShipMap';
import type { RoomId } from '../../types';
import { Parts, quarter, dark, rubber, steel, trim, amber, cyan, red } from './parts';

const decks: Record<RoomId, number> = {
  puente: 0x7d99b3,
  pasillo: 0x92a6b1,
  laboratorio: 0x92cbd2,
  banos: 0x91aba9,
  ingenieria: 0xab8980,
  dormitorios: 0xa39ca0,
  comedor: 0xc3b091,
  enfermeria: 0xd3dfdd,
  hidroponico: 0x91ada1,
};

export function bulkhead(
  k: Parts,
  ship: ShipStyle,
  x: number,
  z: number,
  front: boolean,
  lamp: boolean,
  power: boolean,
  pov: boolean,
) {
  const hull = fleet[ship];
  const y = front ? 0.076 : pov ? 2.44 : 1.67;
  k.part('box', 'alloy', dark, x, y / 2, z, 1, y, 0.94);
  k.part('bevel', 'alloy', steel, x, y, z, 0.99, 0.08, 0.92);
  k.part('box', 'paint', rubber, x, y + 0.05, z, 0.9, 0.03, 0.62);
  for (const s of [-1, 1]) {
    k.part('box', 'alloy', steel, x, y + 0.07, z + 0.21 * s, 0.95, 0.055, 0.07);
    k.part('box', 'alloy', dark, x + 0.33 * s, y + 0.07, z, 0.066, 0.055, 0.76);
  }
  const n = Math.floor(x) + Math.floor(z) * 3;
  const maintenance = n % 5 === 1 || n % 7 === 2;
  const metal = n % 4 === 0 ? hull.edge : hull.wall;
  const light = power ? hull.lamp : red;
  if (!pov) {
    k.part('plane', maintenance ? 'service' : 'panel', hull.wall, x, y + 0.094, z, 0.82, 0.59, 1, -quarter);
    if (n % 4 === 1) k.part('plane', 'stripe', 0xefe9d4, x, y + 0.099, z - 0.22, 0.76, 0.048, 1, -quarter);
  }
  if (front) return;
  for (const s of pov ? [-1, 1] : [1]) {
    const rot = s > 0 ? 0 : Math.PI;
    const h = pov ? 1.79 : 1.04;
    const side = (distance: number) => z + s * distance;
    k.part('bevel', 'alloy', steel, x, 0.3 + h * 0.5, side(0.476), 0.954, h + 0.12, 0.104);
    k.part('bevel', 'gasket', rubber, x, 0.3 + h * 0.5, side(0.531), 0.902, h, 0.052);
    k.part(
      'plane',
      maintenance ? 'service' : 'panel',
      maintenance ? 0xefeae5 : metal,
      x,
      0.3 + h * 0.5,
      side(0.56),
      0.856,
      h - 0.052,
      1,
      0,
      rot,
    );
    k.part('box', 'alloy', rubber, x, 0.216, side(0.55), 0.986, 0.156, 0.125);
    k.part('box', 'alloy', trim, x - 0.478, 0.15 + h * 0.52, side(0.532), 0.056, h + 0.34, 0.142);
    k.part('box', 'gasket', dark, x - 0.478, 0.15 + h * 0.5, side(0.611), 0.033, h * 0.74, 0.048);
    k.part('box', 'light', power ? hull.lamp : red, x, 0.187, side(0.615), 0.689, 0.021, 0.015);
    k.part('plane', 'glow', power ? hull.glow : 0x651504, x, 0.019, side(0.76), 1.3, 1, 1, -quarter);
    facade(k, ship, x, h, z, s, n, power);
    if (!maintenance && n % 3 !== 0 && ship === 'fragua') {
      k.part('plane', 'panel-code', 0xe8edee, x + 0.166, 0.32 + h * 0.658, side(0.569), 0.231, 0.154, 1, 0, rot);
    }
    const rail = pov ? 2.16 : 1.43;
    for (const j of [0, 1]) {
      const r = rail + j * 0.105;
      k.rod(j === 1 ? hull.stripe : hull.edge, j ? 0.069 : 0.113, x - 0.5, r, side(0.521), x + 0.5, r, side(0.521));
      k.rod(rubber, j ? 0.086 : 0.133, x - 0.375, r, side(0.521), x - 0.327, r, side(0.521), 'gasket');
    }
    if (lamp) {
      const ly = pov ? 1.942 : 1.302;
      k.part('bevel', 'alloy', rubber, x, ly, side(0.551), 0.924, 0.156, 0.193);
      k.part('box', 'light', light, x, ly, side(0.658), 0.732, 0.064, 0.046);
      k.part('plane', 'glow', power ? hull.glow : 0xb53913, x, ly, side(0.707), 1.8, 0.758, 1, 0, rot);
      k.part('plane', 'glow', power ? hull.glow : 0x64200f, x, 0.016, side(1.13), 2.02, 2.4, 1, -quarter);
      for (const i of [-1, 1]) k.part('box', 'alloy', dark, x + i * 0.302, ly, side(0.691), 0.017, 0.12, 0.028);
    }
    if (pov) {
      k.part('bevel', 'alloy', steel, x + s * 0.47, 1.21, z, 0.116, 2.34, 0.86);
      k.part('plane', 'panel', metal, x + s * 0.535, 1.16, z, 0.82, 1.79, 1, 0, s * quarter);
      k.part('box', 'light', light, x + s * 0.55, 0.184, z, 0.038, 0.023, 0.55);
    }
  }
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
) {
  const hull = fleet[ship];
  const near = (x: number, z: number) => Math.abs(x - px) < span && Math.abs(z - pz) < (pov ? span : 11);
  for (let z = Math.max(0, Math.floor(pz - (pov ? span : 11))); z <= Math.min(map.h - 1, pz + (pov ? span : 7)); z++) {
    for (let x = Math.max(0, Math.floor(px - span)); x <= Math.min(map.w - 1, px + span); x++) {
      const tile = map.tile(x, z);
      if (tile === Tile.Void) continue;
      const X = x + 0.5,
        Z = z + 0.5;
      if (!k.inView(X, 1.21, Z, 1.95)) continue;
      if (tile === Tile.Wall) {
        const front = !pov && Z > pz && (map.isFloorish(x, z - 1) || Math.abs(px - X) < 1.2);
        bulkhead(k, ship, X, Z, front, x % 3 === 0, power, pov);
        continue;
      }
      const room = map.roomAt[map.idx(x, z)] ?? 'pasillo';
      const rot = ((x * 13 + z * 3) % 4) * quarter;
      k.part(
        'plane',
        ship === 'fragua' && (x + z) % 4 === 1 ? 'service' : 'deck',
        (x + z) % 5 === 1 ? decks[room] : hull.deck,
        X,
        0,
        Z,
        1,
        1,
        1,
        -quarter,
        rot,
      );
      if (z === 13 && x % 11 === 5) {
        k.part('plane', 'stencil', 0xe9ebdb, X, 0.009, Z, 0.825, 0.741, 1, -quarter, -quarter);
        for (const side of [-1, 1])
          k.part('plane', 'paint', 0xb7a586, X + side * 0.388, 0.009, Z, 0.03, 0.68, 1, -quarter);
      }
      if (map.tile(x - 1, z) === Tile.Wall) k.shade(X - 0.51, Z, 1.11, 2.04);
      if (map.tile(x + 1, z) === Tile.Wall) k.shade(X + 0.51, Z, 1.11, 2.04);
      if (map.tile(x, z + 1) === Tile.Wall) k.shade(X, Z + 0.49, 1.98, 1.04);
      if (pov) {
        k.part('plane', (x + 2 * z) % 5 === 0 ? 'service' : 'panel', hull.wall, X, 2.46, Z, 1, 1, 1, quarter);
        if (z % 3 === 1 && x % 2 === 0) {
          k.part('bevel', 'alloy', rubber, X, 2.406, Z, 0.96, 0.1, 0.52);
          k.part('plane', 'glow', power ? hull.glow : 0x661703, X, 2.311, Z, 2.12, 1.22, 1, quarter);
          k.part('plane', 'glow', power ? hull.glow : 0x4c0d0a, X, 0.023, Z, 2, 2.4, 1, -quarter);
          for (const s of [-1, 1])
            k.part('box', 'light', power ? hull.lamp : 0x9e2915, X, 2.35, Z + s * 0.121, 0.82, 0.04, 0.092);
        }
        if (x % 4 === 0) {
          k.part('bevel', 'alloy', dark, X, 2.284, Z, 0.16, 0.29, 1);
          k.part('box', 'alloy', steel, X, 2.14, Z, 0.19, 0.05, 1);
          if (z === 12 || z === 14) {
            const edge = z === 12 ? -1 : 1;
            k.part('box', 'alloy', dark, X, 2.05, Z + edge * 0.29, 0.16, 0.21, 0.63, -edge * 0.72);
            k.part('box', 'alloy', dark, X, 1.2, Z + edge * 0.48, 0.18, 2.23, 0.17);
            k.part('box', 'light', power ? hull.lamp : red, X, 1.45, Z + edge * 0.382, 0.072, 0.63, 0.03);
            k.part(
              'plane',
              'glow',
              power ? hull.glow : 0xa91410,
              X,
              1.45,
              Z + edge * 0.35,
              0.46,
              1.46,
              1,
              0,
              edge === 1 ? Math.PI : 0,
            );
            k.part(
              'plane',
              'stripe',
              0xd1beb1,
              X,
              0.677,
              Z + edge * 0.384,
              0.139,
              0.29,
              1,
              0,
              edge === 1 ? Math.PI : 0,
            );
            k.part('plane', 'glow', power ? hull.glow : 0x8e1210, X, 0.022, Z + edge * 0.28, 0.89, 2.14, 1, -quarter);
          }
        }
        if (x % 4 === 0) k.part('drum', 'alloy', steel, X + 0.445, 2.32, Z, 0.11, 1, 0.11, quarter);
      }
      if (z === 12 || z === 14) {
        const a = z === 12 ? -1 : 1;
        aisle(k, ship, X, Z, a, power);
        if (x % 4 === 0)
          for (const side of [-1, 1]) {
            k.part('plane', 'paint', 0xe3e6dc, X, 0.012, Z + side * 0.082, 0.096, 0.23, 1, -quarter, side * 0.67);
          }
      }
      if (map.tile(x, z - 1) === Tile.Wall) k.shade(X, Z - 0.5, 2.1, 1.25);
    }
  }
  for (const d of map.doors) {
    const horizontal = d.orient === 'h';
    const width = d.tiles.length;
    const x = d.tiles[0].tx + (horizontal ? width : 1) * 0.5,
      z = d.tiles[0].ty + 0.5;
    if (!near(x, z)) continue;
    const front = !pov && horizontal && z > pz;
    const height = front ? 0.148 : pov ? 2.19 : 1.55;
    const lamp = d.locked ? red : cyan;
    k.origin(x, 0, z, horizontal ? 0 : quarter);
    k.part('plane', 'stripe', 0xffffff, 0, 0.012, 0.42, width, 0.145, 1, -quarter);
    k.part('plane', 'stripe', 0xffffff, 0, 0.012, -0.42, width, 0.145, 1, -quarter);
    const open = k.animation.door(d, d.locked ? 0 : d.open || Number(d.sprites[0]?.frame.name || 0) / 3);
    for (const s of [-1, 1]) {
      const dx = s * width * (0.25 + 0.46 * open);
      k.part('bevel', 'alloy', steel, s * width * 0.5, height / 2, 0, 0.15, height, 0.8);
      k.part('box', 'light', lamp, s * width * 0.5, height * 0.75, 0.42, 0.056, height * 0.45, 0.041);
      if (open > 0.96) continue;
      k.part('bevel', 'alloy', dark, dx, height / 2, 0, width * 0.49, height, 0.4);
      k.part('bevel', 'paint', 0x819199, dx, height / 2, 0.205, width * 0.42, height * 0.76, 0.12);
      k.part('box', 'light', lamp, dx - s * width * 0.21, height * 0.5, 0.27, 0.024, height * 0.64, 0.034);
      for (const face of pov ? [-1, 1] : [1]) {
        k.part(
          'plane',
          'panel',
          0x95afb9,
          dx,
          height * 0.51,
          0.274 * face,
          width * 0.386,
          height * 0.721,
          1,
          0,
          face > 0 ? 0 : Math.PI,
        );
        k.part(
          'plane',
          'stripe',
          0xe9d196,
          dx,
          height * 0.37,
          0.28 * face,
          width * 0.387,
          0.073,
          1,
          0,
          face > 0 ? 0 : Math.PI,
        );
        k.part(
          'plane',
          'glow',
          d.locked ? 0xa71800 : 0x146077,
          dx - s * width * 0.21,
          height * 0.5,
          face * 0.31,
          0.37,
          height,
          1,
          0,
          face > 0 ? 0 : Math.PI,
        );
      }
      k.part('box', 'light', lamp, dx, height, 0.01, width * 0.4, 0.014, 0.028);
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
        k.part('box', 'alloy', dark, 0, 2.294, 0, width, 0.318, 1);
        for (const s of [-1, 1]) {
          k.part('plane', label, 0xffffff, 0, 2.30, s * 0.508, width - 0.16, 0.24, 1, 0, s > 0 ? 0 : Math.PI);
          for (let i = 0; i < 2; i++)
            k.part('box', 'light', level > i ? lit : 0x3e555d, (i - 0.5) * 0.58 * s, 2.16, s * 0.512, 0.52, 0.024, 0.014);
        }
      } else {
        // Al seccionar la pared cercana, apoyar la placa en el borde del umbral.
        // La del fondo se inclina hacia la cámara para que las letras no se aplasten.
        const y = 0.055;
        k.origin(x, front ? 0.128 : height - 0.076, z + (front ? -0.56 : 0.49), 0, 1, 0, front ? 0 : 0.72);
        k.part('box', 'alloy', dark, 0, 0, 0, width + 0.18, 0.09, 0.60);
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
    if (!near(x, z)) continue;
    const c = f.broken || f.leaking ? red : cyan;
    const y = !pov && z > pz ? 0.25 : 0.92;
    k.part('bevel', 'alloy', dark, x, y, z + 0.59, 0.69, 0.76, 0.24);
    if (f.kind === 'panel') {
      k.part('plane', 'screen', c, x, y + 0.05, z + 0.72, 0.49, 0.39, 1);
      k.part('box', 'light', c, x, y - 0.25, z + 0.73, 0.48, 0.045, 0.03);
    } else {
      k.part('ring', 'paint', 0xe04629, x, y, z + 0.8, 0.48, 0.48, 0.94);
      k.rod(steel, 0.12, x, y - 0.39, z + 0.72, x, y + 0.39, z + 0.72);
    }
    if (c === red) k.halo(red, x, y + 0.23, z + 0.87, 1.12, 1.12);
  }
  for (const p of map.props) {
    const x = p.tx + p.w / 2,
      z = p.ty + p.h / 2;
    if (!near(x, z) || !k.inView(x, 0.8, z, 1.2 + Math.max(p.w, p.h) * 0.7)) continue;
    k.origin(x, 0, z);
    if (p.blocks) k.shade(0, 0, p.w + 1, p.h + 0.95);
    // Recorte de los muebles delante del conserje.
    const cut = !pov && !isCot(p) && z > pz && z - pz < p.h * 0.5 + 1.86 && Math.abs(x - px) < p.w * 0.5 + 0.61;
    if (cut) k.part('bevel', 'alloy', steel, 0, 0.085, 0, p.w - 0.05, 0.17, p.h - 0.05);
    else equipment(k, p, power, t);
  }
  k.origin();
}

export function linen(p: Prop) {
  return p.kind === 'bed' ? [0x42598c, 0x904360, 0x2b7064, 0xa9702a][p.variant % 4] : 0x428e94;
}

function equipment(k: Parts, p: Prop, power: boolean, t: number) {
  const w = p.w - 0.1,
    d = p.h - 0.1;
  const c = power && !p.state.broken ? cyan : red;
  const box = (color: number, y: number, h: number, fw = w, fd = d, x = 0, z = 0, mat = 'paint') =>
    k.part('bevel', mat, color, x, y, z, fw, h, fd);
  const drum = (color: number, y: number, h: number, r: number, mat = 'alloy') =>
    k.part('drum', mat, color, 0, y, 0, r, h, r);
  const screen = (x: number, y: number, z: number, width: number, h: number) => {
    box(rubber, y, h + 0.09, width + 0.09, 0.12, x, z, 'alloy');
    k.part('plane', 'screen', c, x, y, z + 0.066, width, h, 1);
  };
  switch (p.kind) {
    case 'table':
    case 'counter':
    case 'bench':
    case 'console':
    case 'holoTable':
    case 'reactorConsole':
      box(dark, 0.32, 0.6, w - 0.24, d - 0.24, 0, 0, 'alloy');
      box(trim, 0.63, 0.1);
      box(steel, 0.69, 0.04, w - 0.08, d - 0.08, 0, 0, 'alloy');
      if (p.kind === 'table') {
        for (const x of [-0.54, 0.54]) k.part('drum', 'paint', 0xd3e0e0, x, 0.72, 0, 0.38, 0.04, 0.38);
        k.part('drum', 'paint', 0xb36347, 0, 0.8, 0.14, 0.12, 0.19, 0.12);
      } else if (p.kind === 'counter') {
        for (let i = 0; i < 4; i++) k.part('drum', 'alloy', rubber, i - 1.5, 0.72, 0, 0.61, 0.038, 0.61);
      } else if (p.kind === 'bench') {
        box(dark, 0.735, 0.053, w * 0.77, 0.36, 0, -0.1, 'alloy');
        for (let i = 0; i < 7; i++) {
          const x = i * 0.251 - 0.749,
            h = 0.19 + (i % 3) * 0.07;
          k.part('drum', 'glass', i % 2 ? 0xa9dfe9 : 0xf5984a, x, 0.762 + h * 0.5, -0.1, 0.139, h, 0.139);
          k.part('drum', 'paint', trim, x, 0.763 + h, -0.1, 0.11, 0.053, 0.11);
          k.part('drum', 'light', i % 2 ? cyan : amber, x, 0.86, -0.1, 0.141, 0.02, 0.141);
        }
        screen(w * 0.32, 1.017, -0.29, 0.385, 0.369);
        k.part('plane', 'service', trim, 0, 0.343, d * 0.388, w * 0.78, 0.48, 1);
      } else {
        for (let i = 0; i < p.w; i++) {
          const x = i - (p.w - 1) / 2;
          screen(x, 1.02, -0.26, 0.79, 0.51);
          k.part('plane', 'screen', 0xffffff, x, 0.718, 0.18, 0.62, 0.27, 1, -quarter);
        }
        k.halo(0x1f595b, 0, 1.1, 0, w * 1.6, 1);
      }
      break;
    case 'bed':
    case 'medBed':
    case 'medPod': {
      const { surface: y, pillow } = cotLayout(p);
      const color = linen(p);
      box(dark, (y - 0.14) / 2, y - 0.14);
      box(steel, y - 0.147, 0.06, w + 0.026, d, 0, 0, 'alloy');
      box(0xcdd4d7, y - 0.07, 0.14, w - 0.04, d - 0.05, 0, 0, 'suit');
      box(color, y + 0.028, 0.056, 0.829, 1.204, 0, 0.273, 'suit');
      box(0xe8edeb, y + 0.053, 0.113, 0.681, 0.391, 0, pillow, 'suit');
      box(steel, y - 0.057, 0.358, w + 0.02, 0.076, 0, -0.92, 'alloy');
      box(c, y + 0.054, 0.021, 0.42, 0.019, 0, -0.877, 'light');
      box(0xcbd6d3, y + 0.059, 0.021, 0.816, 0.047, 0, -0.235, 'suit');
      for (const s of [-1, 1]) {
        box(dark, y - 0.134, 0.112, 0.037, 1.85, s * 0.454, 0, 'gasket');
        if (p.kind !== 'bed') box(trim, y + 0.022, 0.113, 0.034, 1.08, s * 0.442, 0.207, 'alloy');
        if (p.kind === 'medPod') {
          box(steel, y + 0.083, 0.268, 0.086, 1.74, s * 0.45, 0, 'alloy');
          box(c, y + 0.221, 0.014, 0.042, 1.27, s * 0.45, 0, 'light');
        }
      }
      break;
    }
    case 'gravityGen':
    case 'reactor':
    case 'tank':
    case 'hydroTank':
    case 'medScanner': {
      const r = Math.min(w, d);
      const light = p.kind === 'reactor' ? 0xff7926 : p.kind === 'hydroTank' ? 0x4af084 : c;
      drum(dark, 0.16, 0.32, r);
      drum(0x26546b, 0.87, 1.12, r * 0.84, 'glass');
      for (const y of [0.29, 0.42, 1.17, 1.36]) drum(light, y, 0.034, r * 0.91, 'light');
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + t * (p.kind === 'gravityGen' ? 0.6 : 0);
        box(steel, 0.86, 1.1, 0.06, 0.06, Math.sin(a) * r * 0.45, Math.cos(a) * r * 0.45, 'alloy');
      }
      drum(steel, 1.42, 0.16, r);
      drum(rubber, 1.52, 0.055, 0.77 * r);
      drum(light, 1.555, 0.02, 0.52 * r, 'light');
      k.halo(light, 0, 1.61, 0.02, r * 1.6, r * 1.2);
      break;
    }
    case 'barrel':
    case 'bin':
    case 'toilet':
    case 'sink':
      drum(p.kind === 'barrel' ? 0xab572a : trim, 0.35, 0.64, 0.65, 'paint');
      for (const y of [0.08, 0.58, 0.67]) drum(dark, y, 0.071, 0.7);
      drum(rubber, 0.72, 0.045, 0.58);
      if (p.kind === 'bin') {
        drum(Number(p.sprite?.frame.name) === 1 ? amber : cyan, 0.57, 0.03, 0.71, 'light');
        if (Number(p.sprite?.frame.name) === 1) k.part('sphere', 'suit', dark, 0, 0.73, 0, 0.57, 0.39, 0.51);
      }
      if (p.kind === 'toilet' || p.kind === 'sink') {
        box(trim, 0.65, 0.76, 0.63, 0.26, 0, -0.28);
        drum(0x7abdca, 0.746, 0.018, 0.4, 'glass');
      }
      break;
    case 'plantBed':
    case 'plant':
      box(steel, 0.25, 0.5, w - 0.1, d - 0.1);
      box(0x302a1a, 0.52, 0.06, w - 0.14, d - 0.12);
      for (let i = 0; i < 18 * p.w; i++) {
        const a = i * 2.39;
        k.part(
          'sphere',
          'suit',
          i % 2 ? 0x6bb248 : 0x346835,
          Math.sin(a) * w * 0.36,
          0.74 + Math.sin(i) * 0.12,
          Math.cos(a) * 0.26,
          0.18,
          0.72,
          0.12,
          0.62,
          a,
        );
      }
      break;
    case 'vent':
      box(dark, 0.018, 0.032);
      for (let j = 0; j < 10; j++) box(steel, 0.044, 0.035, 0.76, 0.036, 0, -0.36 + 0.08 * j, 'alloy');
      break;
    case 'pipes':
      for (let i = 0; i < 6; i++) {
        const x = i * 0.28 - 0.68;
        k.rod(i % 3 ? steel : 0xb5734c, 0.22, x, 0, 0.15, x, 1.62, 0.15);
        k.rod(trim, 0.23, x, 1.6, 0.15, x, 1.6, -0.49);
        for (const y of [0.24, 1.24]) k.rod(rubber, 0.26, x, y, 0.15, x, y + 0.09, 0.15);
      }
      break;
    case 'captainChair':
      drum(steel, 0.25, 0.49, 0.26);
      box(dark, 0.49, 0.14, 0.71, 0.65);
      box(dark, 0.87, 0.91, 0.72, 0.18, 0, -0.29);
      for (const s of [-1, 1]) box(trim, 0.69, 0.12, 0.11, 0.5, 0.36 * s, 0, 'alloy');
      break;
    default: {
      const service = p.kind === 'station',
        med = p.kind === 'medkit' || p.kind === 'medCabinet';
      const hue = service ? 0xda8b16 : med ? 0xeaeded : p.kind === 'chute' ? 0xb9431b : 0x556b7c;
      const h = med ? 1.03 : 1.36;
      box(dark, 0.12, 0.23, w, 0.81, 0, 0, 'alloy');
      box(hue, h / 2 + 0.1, h, w, 0.72);
      box(steel, h + 0.13, 0.088, w + 0.02, 0.8, 0, 0, 'alloy');
      for (let j = 0; j < 6; j++) box(dark, 0.31 + j * 0.043, 0.02, w * 0.66, 0.03, 0, 0.365);
      if (med) {
        box(red, 0.84, 0.13, 0.43, 0.037, 0, 0.36);
        box(red, 0.84, 0.45, 0.12, 0.037, 0, 0.361);
      } else if (p.kind === 'locker' || p.kind === 'secretLocker') {
        box(trim, 0.89, 0.26, 0.06, 0.09, 0.22, 0.38);
        box(p.kind === 'secretLocker' ? amber : cyan, 1.24, 0.039, 0.41, 0.035, 0, 0.36, 'light');
      } else if (p.kind === 'chute') box(rubber, 0.95, 0.46, w * 0.83, 0.06, 0, 0.36);
      else {
        screen(service ? -0.38 : 0, 1, 0.416, service ? 0.72 : 0.51, 0.46);
        if (service) {
          k.part('plane', 'service', 0xededed, -0.383, 0.465, 0.39, 0.69, 0.36, 1);
          k.part('plane', 'panel', 0xffc460, -w / 2 - 0.003, 0.85, 0, 0.626, 1.09, 1, 0, -quarter);
          k.part('plane', 'service', trim, w / 2 + 0.003, 0.85, 0, 0.626, 1.09, 1, 0, quarter);
          box(rubber, 0.71, 0.864, 0.72, 0.035, 0.44, 0.372, 'gasket');
          for (const s of [-1, 1]) {
            box(steel, 0.803, 1.23, 0.081, 0.099, s * (w / 2 - 0.053), 0.388, 'alloy');
            box(c, 0.797, 0.787, 0.018, 0.02, s * (w / 2 - 0.053), 0.448, 'light');
            box(rubber, 1.35, 0.16, 0.223, 0.118, s * (w / 2 - 0.109), 0.369, 'gasket');
            for (const h of [0.31, 1.365])
              k.part('drum', 'alloy', trim, s * (w / 2 - 0.093), h, 0.448, 0.05, 0.023, 0.05, quarter);
          }
          box(dark, 1.405, 0.093, w - 0.36, 0.19, 0, 0.406, 'alloy');
          box(c, 1.407, 0.029, w - 0.473, 0.037, 0, 0.505, 'light');
          k.halo(power ? 0x427580 : 0x6c2a15, 0, 1.389, 0.546, 1.96, 0.483);
          k.part('plane', 'glow', power ? 0x327695 : 0x531516, -0.38, 0.011, 0.681, 1.31, 1.22, 1, -quarter);
          k.part('plane', 'MOP  /  13', 0xffffff, 0.49, 1.18, 0.37, 0.71, 0.196, 1);
          for (let i = 0; i < 3; i++)
            k.rod(i === 1 ? amber : steel, 0.082, 0.23 + i * 0.23, 0.26, 0.47, 0.23 + i * 0.23, 0.96, 0.47);
          for (let i = 0; i < 3; i++) {
            const x = 0.23 + i * 0.23;
            for (const y of [0.34, 0.842]) k.rod(trim, 0.099, x, y, 0.47, x, y + 0.061, 0.47);
            k.rod(i === 1 ? amber : cyan, 0.087, x, 0.66, 0.47, x, 0.73, 0.47, 'light');
          }
          k.part('plane', 'panel', 0xdad7c0, 0, h + 0.179, 0, w - 0.08, 0.7, 1, -quarter);
          k.part('plane', 'stripe', 0xebbf8d, 0, h + 0.185, 0.258, w - 0.12, 0.114, 1, -quarter);
        }
      }
    }
  }
}
