import * as T from 'three';
import type { GameScene } from '../../scenes/GameScene';
import type { RoomId } from '../../types';
import { Tile } from '../../world/ShipMap';
import { fleet } from '../../data/fleet';
import { dark, quarter, red, steel, type Parts } from './parts';
import { Mote } from './effects';
import { Banners } from './fabric';

const clamp = T.MathUtils.clamp;

/** Lluvia local. El regadío y los chorros comparten gotas, pero solo el segundo golpea el suelo. */
export function spray(k: Parts, x: number, y: number, z: number, t: number, gravity: boolean, irrigation = false) {
  const count = irrigation ? 14 : 38;
  const landing = irrigation ? 0.59 : 0.035;
  const height = Math.max(0.02, y - landing);
  const fallTime = Math.sqrt((2 * height) / 9.81);
  for (let i = 0; i < count; ++i) {
    const clock = t * (gravity ? 1 / fallTime : 0.53) + i / count;
    const u = clock % 1;
    const seed = i * 19.35 + Math.floor(clock) * 7.3 + x;
    const vx = Math.sin(seed * 4.12) * (irrigation ? 0.34 : 0.36);
    const vz = Math.cos(seed) * 0.24 + (irrigation ? 0 : 0.72);
    if (!gravity) {
      const r = 0.032 + 0.061 * (1 + Math.cos(i * 5.2)) * 0.5;
      k.motes.add(
        Mote.Bubble,
        x + vx * u,
        y + (0.14 * Math.sin(seed) - (irrigation ? 0.12 : 0)) * u,
        z + vz * u,
        r,
        r,
        0x9fe5ff,
        Math.sin(Math.PI * u) * 0.87,
        0.28,
      );
      continue;
    }
    const age = Math.min(1, u * 1.18);
    const dx = x + vx * age,
      dz = z + vz * age;
    if (age < 1) {
      k.motes.add(
        Mote.Streak,
        dx,
        y - height * age * age,
        dz,
        0.014 + 0.006 * age,
        (0.048 + 0.106 * age) * (irrigation ? 0.65 : 1),
        0xc3eeff,
        irrigation ? 0.64 : 0.82,
        0.31,
        Math.atan2(-vx, 0.38 + age * 2),
      );
    } else {
      const hit = (u - 0.847) * 6.54;
      k.motes.add(
        Mote.Bubble,
        dx,
        landing + 0.046 * Math.sin(hit * Math.PI),
        dz,
        0.058,
        0.042,
        0xc7efff,
        1 - hit,
        0.42,
      );
    }
  }
}

/** Elementos del propio casco. Solo leen el estado del turno y nunca consumen su generador aleatorio. */
export class Atmosphere {
  private sails: Banners;
  private screens: { x: number; z: number; face: number }[] = [];

  constructor(scene: T.Scene, w: GameScene) {
    const anchors: number[] = [];
    const free = (x: number, z: number, wall: number) =>
      w.map.tile(x, wall) === Tile.Wall &&
      w.map.isWalkable(x, z) &&
      !w.map.fixtures.some((f) => f.tx === x && f.ty === wall);
    for (const p of w.map.props) {
      if (p.kind !== 'station') continue;
      const col = p.tx + p.w;
      if (free(col, 12, 11)) anchors.push(col + 0.5);
    }
    this.sails = new Banners(scene, w.shipStyle, anchors);
    for (let x = 4; x < w.map.w - 3; x++) {
      if (x % 6 === 5 && free(x, 12, 11) && !anchors.includes(x + 0.5))
        this.screens.push({ x: x + 0.5, z: 12, face: 1 });
      if (x % 6 === 1 && free(x, 14, 15)) this.screens.push({ x: x + 0.5, z: 15, face: -1 });
    }
  }

  update(k: Parts, w: GameScene, room: RoomId, px: number, pz: number, pov: boolean, level: number, motion: boolean) {
    const power = level > 0.35,
      hull = fleet[w.shipStyle];
    const t = motion ? k.animation.time : 0;
    const corridor = w.emerg.blackoutT > 0 ? 0 : w.ship.roomLight('pasillo');
    const emergency = corridor <= 0.35 || !w.ship.gravity || w.ship.oxygen < 40;
    const lamp = power ? hull.lamp : red;
    k.origin();
    this.sails.update(k, w.ship.gravity, corridor > 0.35, motion, px, pz, pov);
    k.telemetry(corridor <= 0.35, w.ship.gravity, w.ship.oxygen, w.ship.power);
    for (const { x, z, face } of this.screens) {
      if ((!pov && (face < 0 || pz < 11.5)) || Math.abs(px - x) > 16 || !k.inView(x, 1, z, 0.77)) continue;
      k.origin(x, pov ? 1.31 : 0.99, z, face > 0 ? 0 : Math.PI);
      k.part('bevel', 'alloy', steel, 0, 0, 0.09, 0.79, 0.58, 0.14);
      k.part('bevel', 'alloy', dark, 0, 0.019, 0.155, 0.748, 0.478, 0.066);
      k.part('plane', 'telemetry', 0xffffff, 0, 0.02, 0.189, 0.679, 0.423, 1);
      k.part('plane', 'glow', emergency ? 0x7d1406 : hull.glow, 0, 0, 0.205, 1.05, 0.72, 1);
      k.part('box', 'light', emergency ? red : hull.lamp, -0.261, -0.252, 0.166, 0.13, 0.018, 0.013);
      for (let i = 0; i < 6; i++) k.part('box', 'paint', dark, 0.125 + i * 0.036, -0.25, 0.164, 0.017, 0.045, 0.012);
    }
    k.origin();
    // Trenzado de conducciones, abrazaderas y pilotos por cuaderna.
    if (pov)
      for (let i = 4; i + 4 < w.map.w; i += 4) {
        const x = i + 2.5;
        if (Math.abs(x - px) > 16 || !k.inView(x, 2.24, 13.5, 2.42)) continue;
        for (const side of [-1, 1]) {
          const z = 13.5 + side * 0.76;
          const tint = w.shipStyle === 'fragua' ? 0xd38647 : hull.stripe;
          k.part('cable', 'alloy', dark, x, 2.328, z, 1, 1.24, 1.16);
          k.part('cable', 'alloy', tint, x, 2.325, z + side * 0.07, 1, 0.84, 1);
          k.part('drum', 'alloy', steel, x, 2.309, z - side * 0.086, 0.079, 4, 0.079, 0, 0, quarter);
          k.part('bevel', 'alloy', dark, x - 2, 2.32, z, 0.14, 0.2, 0.34);
          k.part('box', 'light', lamp, x - 2, 2.216, z, 0.062, 0.009, 0.19);
        }
      }

    // Los haces siguen una fila de plafones del recinto actual. Al cambiar de
    // tramo, la luz que se sustituye ya se ha atenuado a cero.
    const sector = w.map.room(room);
    const row = clamp(Math.round((pz - 1.5) / 3) * 3 + 1.5, sector.y + 0.5, sector.y + sector.h - 0.5);
    const col = Math.round((px - 0.5) / 4) * 4 + 0.5;
    const finish = k.finishes;
    finish.haze.setHex(lamp).multiplyScalar(power ? 1.36 : 0.52);
    for (let j = 0; j < 3; j++) {
      const x = col + (j === 0 ? 0 : j === 1 ? -4 : 4);
      const available = w.map.roomAtPx(x * 16, row * 16) === room;
      const fade = (1 - T.MathUtils.smoothstep(Math.abs(px - x), 3.75, 5.95))
        * (1 - T.MathUtils.smoothstep(Math.abs(pz - row), .87, 1.5));
      const density = (pov ? 0.104 : 0.041) * (power ? level : 0.44) * hull.fog * fade;
      finish.shafts[j].set(x, 1.67, row, available ? density * (1 + 0.055 * Math.cos(x + t * 1.7)) : 0);
      if (!motion || !available || !power || !k.inView(x, 1, row, 1.3)) continue;
      for (let i = 0; i < 12; ++i) {
        const a = i * 7.5 + x,
          y = 0.2 + ((t * 0.071 + i * 0.627) % 1.88);
        k.motes.add(
          Mote.Glow,
          x + 0.52 * Math.cos(t * 0.22 + a),
          y,
          row + 0.46 * Math.sin(a * 31 + t * 0.19),
          0.021,
          0.021,
          lamp,
          0.68 * fade * Math.sin(((y - 0.2) * Math.PI) / 1.88),
          1,
        );
      }
    }
  }

  dispose() {
    this.sails.dispose();
  }
}
