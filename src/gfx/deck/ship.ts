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

function bulkhead(k: Parts, x: number, z: number, front: boolean, lamp: boolean, power: boolean, pov: boolean) {
  const y = front ? 0.21 : pov ? 2.44 : 1.67;
  k.part('box', 'alloy', dark, x, y / 2, z, 1, y, 0.94);
  k.part('bevel', 'alloy', steel, x, y, z, 0.99, 0.08, 0.92);
  k.part('box', 'paint', rubber, x, y + 0.05, z, 0.9, 0.03, 0.62);
  for (const s of [-1, 1]) {
    k.part('box', 'alloy', steel, x, y + 0.07, z + 0.21 * s, 0.95, 0.055, 0.07);
    k.part('box', 'alloy', dark, x + 0.33 * s, y + 0.07, z, 0.066, 0.055, 0.76);
  }
  if (front) return;
  if (pov) {
    for (const s of [-1, 1]) {
      k.part('bevel', 'alloy', steel, x, 1.14, z + s * 0.47, 0.93, 2.1, 0.105);
      k.part('bevel', 'panel', 0x5d7781, x, 1.2, z + s * 0.51, 0.8, 1.75, 0.093);
      k.part('plane', 'panel-code', 0xffffff, x + 0.14, 1.29, z + s * 0.564, 0.28, 0.2, 1, 0, s === 1 ? 0 : Math.PI);
      k.part('box', 'alloy', steel, x, 1.537, z + s * 0.56, 0.76, 0.023, 0.023);
      k.part('box', 'paint', rubber, x, 0.31, z + s * 0.57, 0.91, 0.12, 0.038);
      for (let i = 0; i < 6; i++) k.part('box', 'alloy', rubber, x, 0.5 + i * 0.046, z + s * 0.57, 0.49, 0.024, 0.021);
      k.part('box', 'alloy', steel, x, 1.81, z + s * 0.576, 0.96, 0.175, 0.1);
      k.part('box', 'light', power ? cyan : red, x, 0.18, z + s * 0.56, 0.82, 0.039, 0.08);
      k.part('drum', 'alloy', 0x855536, x, 2.07, z + s * 0.54, 0.131, 1, 0.131, 0, 0, quarter);
      k.part('bevel', 'alloy', steel, x + s * 0.47, 1.21, z, 0.116, 2.34, 0.86);
      k.part('box', 'paint', dark, x + s * 0.54, 1.21, z, 0.088, 1.86, 0.59);
      if (lamp) k.part('box', 'light', power ? cyan : red, x, 1.814, z + s * 0.637, 0.68, 0.056, 0.03);
    }
  }
  k.part('bevel', 'panel', 0x798894, x, 0.84, z + 0.47, 0.94, 1.22, 0.13);
  k.part('bevel', 'panel', 0x536477, x, 0.81, z + 0.52, 0.74, 0.85, 0.065);
  k.part('box', 'alloy', rubber, x, 0.25, z + 0.51, 0.99, 0.18, 0.18);
  k.part('box', 'alloy', trim, x - 0.47, 0.86, z + 0.53, 0.085, 1.56, 0.23);
  k.part('box', 'paint', dark, x - 0.47, 0.79, z + 0.628, 0.063, 0.87, 0.06);
  for (let i = 0; i < 4; i++) k.part('box', 'alloy', dark, x, 0.6 + i * 0.063, z + 0.56, 0.54, 0.031, 0.044);
  k.part('drum', 'alloy', steel, x, 1.46, z + 0.5, 0.105, 1, 0.105, 0, 0, quarter);
  k.part('drum', 'alloy', 0xc6773f, x, 1.57, z + 0.49, 0.073, 1, 0.073, 0, 0, quarter);
  if (lamp) {
    k.part('bevel', 'alloy', rubber, x, 1.3, z + 0.57, 0.86, 0.21, 0.23);
    k.part('box', 'light', power ? 0xeaffff : red, x, 1.29, z + 0.7, 0.69, 0.07, 0.07);
    k.halo(power ? 0x408ba9 : 0x9c210c, x, 1.29, z + 0.75, 2, 0.8);
    k.part('plane', 'glow', power ? 0x1d4358 : 0x401108, x, 0.025, z + 1.1, 1.8, 2, 1, -quarter);
  }
}

export function buildDeck(
  k: Parts,
  map: ShipMap,
  px: number,
  pz: number,
  span: number,
  power: boolean,
  t: number,
  pov: boolean,
) {
  const near = (x: number, z: number) => Math.abs(x - px) < span && Math.abs(z - pz) < (pov ? span : 11);
  for (let z = Math.max(0, Math.floor(pz - (pov ? span : 11))); z <= Math.min(map.h - 1, pz + (pov ? span : 7)); z++) {
    for (let x = Math.max(0, Math.floor(px - span)); x <= Math.min(map.w - 1, px + span); x++) {
      const tile = map.tile(x, z);
      if (tile === Tile.Void) continue;
      const X = x + 0.5,
        Z = z + 0.5;
      if (tile === Tile.Wall) {
        const front = !pov && Z > pz && (map.isFloorish(x, z - 1) || Math.abs(px - X) < 1.2);
        bulkhead(k, X, Z, front, x % 3 === 0, power, pov);
        continue;
      }
      const room = map.roomAt[map.idx(x, z)] ?? 'pasillo';
      k.part('plane', 'deck', decks[room], X, 0, Z, 1, 1, 1, -quarter);
      if (pov) {
        k.part('plane', 'deck', 0x475765, X, 2.46, Z, 1, 1, 1, quarter);
        if (z % 3 === 1 && x % 2 === 0) {
          k.part('bevel', 'alloy', rubber, X, 2.406, Z, 0.96, 0.1, 0.52);
          for (const s of [-1, 1])
            k.part('box', 'light', power ? 0xeaffff : 0x9e2915, X, 2.35, Z + s * 0.121, 0.82, 0.04, 0.092);
        }
        if (x % 4 === 0) {
          k.part('bevel', 'alloy', dark, X, 2.284, Z, 0.16, 0.29, 1);
          k.part('box', 'alloy', steel, X, 2.14, Z, 0.19, 0.05, 1);
          if (z === 12 || z === 14) {
            const edge = z === 12 ? -1 : 1;
            k.part('box', 'alloy', dark, X, 2.05, Z + edge * 0.29, 0.16, 0.21, 0.63, -edge * 0.72);
            k.part('box', 'alloy', dark, X, 1.2, Z + edge * 0.48, 0.18, 2.23, 0.17);
            k.part('box', 'light', power ? amber : red, X, 1.45, Z + edge * 0.382, 0.072, 0.63, 0.03);
            k.part('box', 'light', power ? amber : red, X, 1.45, Z + edge * 0.412, 0.2, 0.6, 0.015);
          }
        }
        if (x % 4 === 0) k.part('drum', 'alloy', steel, X + 0.445, 2.32, Z, 0.11, 1, 0.11, quarter);
      }
      if (z === 12 || z === 14) {
        const a = z === 12 ? -1 : 1;
        k.part('box', 'paint', 0xe8a435, X, 0.006, Z + a * 0.26, 1, 0.01, 0.051);
        k.part('box', 'alloy', rubber, X, 0.012, Z + a * 0.36, 1, 0.02, 0.1);
        k.part('box', 'light', power ? cyan : red, X, 0.025, Z + a * 0.36, 0.48, 0.015, 0.022);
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
    const height = front ? 0.26 : pov ? 2.19 : 1.55;
    const lamp = d.locked ? red : cyan;
    k.origin(x, 0, z, horizontal ? 0 : quarter);
    k.part('plane', 'stripe', 0xffffff, 0, 0.012, 0.42, width, 0.145, 1, -quarter);
    k.part('plane', 'stripe', 0xffffff, 0, 0.012, -0.42, width, 0.145, 1, -quarter);
    const open = d.locked ? 0 : Math.max(d.open, Number(d.sprites[0]?.frame.name || 0) / 3);
    for (const s of [-1, 1]) {
      const dx = s * width * (0.25 + 0.46 * open);
      k.part('bevel', 'alloy', steel, s * width * 0.5, height / 2, 0, 0.15, height, 0.8);
      k.part('box', 'light', lamp, s * width * 0.5, height * 0.75, 0.42, 0.056, height * 0.45, 0.041);
      if (open > 0.96) continue;
      k.part('bevel', 'alloy', dark, dx, height / 2, 0, width * 0.49, height, 0.4);
      k.part('bevel', 'paint', 0x819199, dx, height / 2, 0.205, width * 0.42, height * 0.76, 0.12);
      k.part('box', 'light', lamp, dx - s * width * 0.21, height * 0.5, 0.27, 0.024, height * 0.64, 0.034);
      k.part('box', 'light', lamp, dx, height, 0.01, width * 0.4, 0.014, 0.028);
    }
    if (horizontal) {
      const label = map.room(d.a).name.toUpperCase();
      if (pov) {
        k.part('box', 'alloy', dark, 0, 2.294, 0, width, 0.318, 1);
        for (const s of [-1, 1])
          k.part('plane', label, 0xffffff, 0, 2.29, s * 0.508, width - 0.16, 0.25, 1, 0, s > 0 ? 0 : Math.PI);
      }
      k.part('plane', label, 0xffffff, 0, 0.026, front ? -0.76 : 0.76, 1.88, 0.32, 1, -quarter);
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
    if (!near(x, z)) continue;
    k.origin(x, 0, z);
    if (p.blocks) k.shade(0, 0, p.w + 1, p.h + 0.95);
    // Recorte de los muebles delante del conserje.
    const cut = !pov && z > pz && z - pz < p.h * 0.5 + 1 && Math.abs(x - px) < p.w * 0.5 + 0.32;
    if (cut) k.part('bevel', 'alloy', steel, 0, 0.085, 0, p.w - 0.05, 0.17, p.h - 0.05);
    else equipment(k, p, power, t);
  }
  k.origin();
}

function equipment(k: Parts, p: Prop, power: boolean, t: number) {
  const w = p.w - 0.1,
    d = p.h - 0.1;
  const c = power && !p.state.broken ? cyan : red;
  const box = (color: number, y: number, h: number, fw = w, fd = d, x = 0, z = 0, mat = 'paint') =>
    k.part('bevel', mat, color, x, y, z, fw, h, fd);
  const drum = (color: number, y: number, h: number, r: number, mat = 'alloy') => k.part('drum', mat, color, 0, y, 0, r, h, r);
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
        for (let i = 0; i < 7; i++)
          k.part('drum', 'glass', i % 2 ? 0xa9dfe9 : 0xf5984a, i * 0.27 - 0.8, 0.92, -0.1, 0.18, 0.4, 0.18);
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
    case 'medPod':
      box(dark, 0.2, 0.39);
      box(trim, 0.45, 0.16, w - 0.09, d - 0.1, 0, 0, 'suit');
      box(p.kind === 'bed' ? 0x37536e : 0x428e94, 0.55, 0.09, w - 0.06, 1.13, 0, 0.28, 'suit');
      box(0xe4e9e9, 0.58, 0.13, 0.61, 0.33, 0, -0.65, 'suit');
      if (p.kind === 'medPod') for (const z of [-0.58, 0.58]) box(steel, 0.83, 0.14, w + 0.12, 0.14, 0, z, 'alloy');
      break;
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
          k.part('plane', 'MOP  /  13', 0xffffff, 0.49, 1.18, 0.37, 0.71, 0.196, 1);
          for (let i = 0; i < 3; i++)
            k.rod(i === 1 ? amber : steel, 0.082, 0.23 + i * 0.23, 0.26, 0.47, 0.23 + i * 0.23, 0.96, 0.47);
          k.part('plane', 'stripe', 0xffffff, 0, h + 0.179, 0, w - 0.12, 0.36, 1, -quarter);
        }
      }
    }
  }
}
