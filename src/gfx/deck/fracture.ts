import { drawRam } from './ram';
import { MAP_W, TILE } from '../../config';
import type { GameScene } from '../../scenes/GameScene';
import { Mote } from './effects';
import { amber, cyan, dark, type Parts, red, trim } from './parts';

// Las ramas se abren en el espacio de la pared. No dependen del ángulo de la cámara.
const seam = [
  [-0.045, 0.39, 0.04, 0.57],
  [0.04, 0.57, -0.03, 0.61],
  [-0.03, 0.61, -0.085, 0.76],
  [-0.085, 0.76, 0.063, 0.87],
  [0.063, 0.87, 0.018, 0.96],
  [0.018, 0.96, 0.154, 1.12],
  [-0.085, 0.76, -0.197, 0.84],
  [-0.197, 0.84, -0.23, 0.97],
  [0.04, 0.57, 0.181, 0.64],
  [0.181, 0.64, 0.285, 0.535],
  [0.154, 1.12, 0.12, 1.24],
  [-0.045, 0.39, -0.18, 0.34],
];

export function drawHull(
  k: Parts,
  w: GameScene,
  near: (x: number, z: number) => boolean,
  reduced: boolean,
  t: number,
) {
  const { current: q, plates, burns } = w.emerg.hull;
  const ram=w.ram?.current;
  if (ram && near(ram.x/TILE,ram.y/TILE+ram.length/2) &&
      k.inView(ram.x/TILE,.7,ram.y/TILE+ram.length/2,ram.length/2+1.5))
    drawRam(k,ram,w.t,reduced);
  if (!q && !plates.length && !burns.length) return;
  k.origin();
  for (const tile of burns) {
    const x = (tile % MAP_W) + 0.5,
      z = Math.floor(tile / MAP_W) + 0.5;
    if (!near(x, z) || !k.inView(x, 0, z, 1)) continue;
    k.shade(x, z, 1.67, 1.39);
    k.shade(x + 0.18 * Math.sin(tile), z - 0.09, 0.89, 0.83);
    for (let i = 0; i < 4; ++i) {
      const a = tile * 1.32 + i * 1.57;
      k.part(
        'box',
        'alloy',
        0x2a2525,
        x + Math.sin(a) * 0.23,
        0.018,
        z + Math.cos(a) * 0.23,
        0.032,
        0.008,
        0.29,
        0,
        a,
      );
    }
  }
  for (const tile of plates) {
    const x = (tile % MAP_W) + 0.5,
      z = Math.floor(tile / MAP_W) + 1.14;
    if (near(x, z) && k.inView(x, 0.8, z, 1)) k.model('parche', trim, cyan, x, 0.75, z);
  }
  if (!q) return;
  const x = q.x / TILE,
    z = q.y / TILE + 0.14;
  if (!near(x, z) || !k.inView(x, 0.91, z, 1.6)) return;
  const age = q.elapsed / 32;
  const hot = q.left < 9 ? red : amber;
  const sign = q.id % 2 ? 1 : -1;
  // Chapa rasgada y listones de anclaje. Aristas inclinadas para que recojan la luz del pasillo.
  k.part('bevel', 'alloy', 0x2d3942, x, 0.785, z - 0.05, 0.82, 1.11, 0.124);
  for (const side of [-1, 1]) {
    const bend = 0.035 + age * 0.097;
    k.part(
      'bevel',
      'alloy',
      0x697983,
      x + side * 0.191,
      0.785,
      z + 0.013,
      0.366,
      1.02,
      0.049,
      side * bend * 0.32,
      side * bend,
      side * 0.011,
    );
    for (let j = 0; j < 3; j++) {
      k.part('box', 'alloy', dark, x + side * 0.263, 1.15 - 0.041 * j, z + 0.054, 0.126, 0.017, 0.013);
      k.part(
        'box',
        'alloy',
        0x342d2a,
        x + side * (0.154 + 0.07 * j),
        0.404,
        z + 0.059,
        0.04,
        0.095,
        0.013,
        0,
        0,
        -0.4,
      );
      k.part(
        'box',
        'light',
        0x994209,
        x + side * (0.184 + 0.07 * j),
        0.405,
        z + 0.066,
        0.025,
        0.089,
        0.009,
        0,
        0,
        -0.4,
      );
    }
    for (const y of [0.32, 1.24]) {
      k.part('box', 'alloy', dark, x + side * 0.344, y, z + 0.054, 0.063, 0.063, 0.042, 0, 0, 0.68);
      k.part('box', 'alloy', trim, x + side * 0.344, y, z + 0.081, 0.036, 0.036, 0.016, 0, 0, 0.68);
    }
  }
  for (let i = 0; i < seam.length; ++i) {
    const part = Math.min(1, 6 + age * 8 - i);
    if (part <= 0) break;
    const [ax, ay, bx, by] = seam[i];
    const dx = (bx - ax) * part * sign,
      dy = (by - ay) * part;
    const mx = x + ax * sign + dx / 2,
      my = ay + dy / 2;
    const angle = Math.atan2(dy, dx),
      len = Math.hypot(dx, dy);
    const branch = i >= 6 ? 0.53 : 1;
    const width = (0.065 + age * 0.036) * branch,
      skew = 0.014 * Math.sin(i * 19);
    k.part('box', 'alloy', 0x231914, mx, my, z + 0.057 + skew, len + 0.023, width * 1.43, 0.052, 0, 0, angle);
    k.part('box', 'alloy', 0x100c0a, mx, my, z + 0.087 + skew, len + 0.015, width, 0.019, 0, 0, angle);
    k.part(
      'box',
      'light',
      i % 3 === 1 ? hot : 0xe94e08,
      mx,
      my,
      z + 0.113,
      len + 0.009,
      width * (0.2 + 0.12 * age),
      0.009,
      0,
      0,
      angle,
    );
    const edge = (i % 2 ? -0.53 : 0.49) * width;
    k.part(
      'box',
      'alloy',
      i % 3 ? 0x918479 : 0x47382d,
      mx - edge * Math.sin(angle),
      my + edge * Math.cos(angle),
      z + 0.099 + skew,
      len * 0.73,
      0.016,
      0.028,
      skew * 25,
      0.13,
      angle,
    );
  }
  for (const side of [-1, 1]) {
    const px = x + side * 0.39;
    k.part('bevel', 'alloy', trim, px, 0.78, z + 0.047, 0.083, 0.32, 0.11, 0, side * age * 0.46);
    k.part('box', 'light', q.scanned ? cyan : hot, px, 0.78, z + 0.111, 0.031, 0.18, 0.019);
    if (q.brace)
      k.part('box', 'alloy', trim, x, 0.8 + side * 0.39, z + 0.15, 0.91, 0.068, 0.072, 0, 0, 0.085 * side);
  }
  k.halo(hot, x, 0.81, z + 0.143, 0.47 + age * 0.38, 0.61);
  if (reduced) return;
  const gravity = w.ship.zeroG ? 0 : 1;
  for (let i = 0; i < 7; ++i) {
    const u = (t * (i < 3 ? 0.71 : 1.58) + i * 0.38197 + q.id * 0.19) % 1;
    const fade = Math.sin(Math.PI * u),
      drift = Math.sin(i * 7.6 + q.id);
    if (i < 3) {
      const size = 0.15 + 0.63 * u;
      k.motes.add(
        Mote.Smoke,
        x + drift * u * 0.21,
        0.71 + u * (0.21 + gravity * 0.79),
        z + 0.16 + u * 0.38,
        size,
        size * 1.16,
        0xbce5fa,
        fade * (0.16 + age * 0.23),
        0.08,
        drift * u,
      );
    } else {
      const y = 0.81 + 0.55 * u - 1.58 * gravity * u * u;
      if (y > 0.055)
        k.motes.add(
          Mote.Streak,
          x + drift * u * 0.58,
          y,
          z + 0.15 + 0.65 * u,
          0.018,
          0.087,
          0xffc475,
          fade * (0.6 + 0.4 * age),
          1,
          Math.atan2(-drift * 0.58, 0.55 - gravity * 3.16 * u),
        );
    }
  }
}
