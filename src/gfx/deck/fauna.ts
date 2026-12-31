import { type ShipStyle } from '../../data/fleet';
import { Parts, cyan } from './parts';
import type { Pose } from './motion';
import { Hunt } from '../../core/posture';
import { blend } from '../../core/motion';
import { Paint, type Palette } from './models';

/** Modelo, prendas y casillas que recorre un ciclo completo de pasos. */
const species: Record<string, { file: string; parts: string[]; gait: number }> = {
  rata: { file: 'rata', parts: ['rata'], gait: 0.82 },
  invasor: { file: 'invasor', parts: ['invasor'], gait: 1.15 },
  insecto: { file: 'insecto', parts: ['insecto'], gait: 0.62 },
  glorp: { file: 'glorp', parts: ['glorp'], gait: 1.02 },
  glorp_big: { file: 'glorp', parts: ['glorp', 'glorp_cuernos'], gait: 1.1 },
  babosa: { file: 'babosa', parts: ['babosa'], gait: 0.9 },
  reina: { file: 'reina', parts: ['reina'], gait: 1.9 },
  cleanbot: { file: 'robots', parts: ['cleanbot'], gait: 1 },
  rogue: { file: 'robots', parts: ['rogue'], gait: 1 },
  rey: { file: 'robots', parts: ['rey'], gait: 1.6 },
};

// Piel, segundo tono y brillo de cada especie en cada nave.
type Tones = Record<ShipStyle, [number, number, number]>;
const tones: Record<string, Tones> = {
  rata: {
    aurora: [0x676978, 0x392937, 0xff361b],
    fragua: [0x795243, 0x332427, 0xff5d13],
    nexo: [0x466064, 0x232531, 0x9dff41],
  },
  invasor: {
    aurora: [0x29354d, 0x8d99a5, 0x67efff],
    fragua: [0x48252a, 0xae6249, 0xff6512],
    nexo: [0x193742, 0x688877, 0x59ffca],
  },
  insecto: {
    aurora: [0x5e6fba, 0xb7ecff, 0x9af0ff],
    fragua: [0x7a3d2a, 0xc98a3a, 0xffa03a],
    nexo: [0x2f625c, 0x8cfff3, 0x6dffc4],
  },
  glorp: {
    aurora: [0x8f8ad6, 0x5560a8, 0xb7ecff],
    fragua: [0x7fa445, 0x4a5a2a, 0xffb52a],
    nexo: [0x3fa584, 0x245a52, 0x8cffd8],
  },
  glorp_big: {
    aurora: [0xa878cc, 0x5a4a9a, 0xff9ae0],
    fragua: [0xb0963a, 0x6a4a2a, 0xff5322],
    nexo: [0x6aa848, 0x2a5a3a, 0xd8ff5a],
  },
  babosa: {
    aurora: [0x9f95c0, 0x6a5a9e, 0xc8e8ff],
    fragua: [0xb99a4a, 0x7a5a8a, 0xb5ff5a],
    nexo: [0x5a9f8a, 0x2a5f70, 0x8cffd8],
  },
  reina: {
    aurora: [0x807eb8, 0xb86aa8, 0xb7ecff],
    fragua: [0x6f8a4a, 0xb8456a, 0xffd24a],
    nexo: [0x3d8068, 0x2aa88e, 0x8cffd8],
  },
};
const machines: Record<string, Palette> = {
  cleanbot: { [Paint.Uniform]: 0x2fb6bd, [Paint.Accent]: 0xe9ebe6, [Paint.Skin]: 0x9fb0b8, [Paint.Light]: cyan },
  rogue: { [Paint.Uniform]: 0xe75a27, [Paint.Accent]: 0x3a3f48, [Paint.Skin]: 0x8a8078, [Paint.Light]: 0xff3a24 },
  rey: { [Paint.Uniform]: 0xb02f44, [Paint.Accent]: 0xffd23f, [Paint.Skin]: 0x7a3a40, [Paint.Light]: 0xff4a24 },
};
const palettes = new Map<string, Palette>();
function paletteOf(key: string, ship: ShipStyle) {
  if (machines[key]) return machines[key];
  let p = palettes.get(key + ship);
  if (!p) {
    const [skin, accent, light] = tones[key][ship];
    p = { [Paint.Uniform]: skin, [Paint.Skin]: skin, [Paint.Accent]: accent, [Paint.Light]: light };
    palettes.set(key + ship, p);
  }
  return p;
}

/** El paso se calcula por distancia. Respiración, olfateo y temblores usan tiempo local. */
class Instinct {
  t: number;
  coil = 0;
  leap = 0;
  bite = 0;
  slump = 0;
  skid = 0;
  threat = 0;
  listen = 0;
  walk = 0;
  phase = 0;
  constructor(p: Pose) {
    this.t = (p.x * 4.13 + p.z * 2.7) % 9;
  }
  update(p: Pose, flags: number, dt: number) {
    const immobile = flags & (Hunt.Frozen | Hunt.Dead);
    const follow = (a: number, target: number, rate: number) => a + (target - a) * (dt ? blend(rate, dt) : 1);
    if (!immobile) this.t += dt;
    this.coil = follow(this.coil, flags & Hunt.Windup ? 1 : 0, 20);
    this.leap = follow(this.leap, flags & Hunt.Pounce ? 1 : 0, 27);
    this.bite = follow(
      this.bite,
      flags & Hunt.Bite ? 1 : flags & Hunt.Eating ? 0.38 + 0.31 * Math.sin(22 * this.t) : 0,
      33,
    );
    this.slump = follow(this.slump, flags & Hunt.Dead ? 1 : flags & Hunt.Stunned ? 0.55 : 0, 13);
    this.skid = follow(this.skid, flags & Hunt.Skidding ? 1 : 0, 10);
    this.listen = follow(this.listen, flags & Hunt.Listening ? 1 : 0, 7);
    this.threat = follow(this.threat, flags & Hunt.Threat ? 1 : 0, 9);
    this.walk = immobile || this.slump > 0.3 ? 0 : p.weight * (1 - this.coil) * (1 - this.leap);
    if (!immobile) this.phase = p.stride;
  }
}
const movement = new WeakMap<Pose, Instinct>();
const wrap = (u: number) => u - Math.floor(u);

/**
 * Cada organismo conserva su volumen de colisión y las señales de ataque del servidor.
 * Los estados de caza reparten el peso entre clips; el paso avanza con la distancia real.
 */
export function drawCreature(k: Parts, id: object, key: string, p: Pose, size: number, flags: number, ship: ShipStyle) {
  const kind = species[key];
  const lifted = p.float;
  const scale = size * (1 - Math.min(0.38, lifted * 0.52));
  k.shade(p.x, p.z, 1.3 * scale, 1.16 * scale);
  const rig = k.rigs.get(id, kind.file);
  if (!rig) return;
  rig.wear(k.finishes, paletteOf(key, ship), kind.parts, [], k.far(p.x, p.float + size * 0.4, p.z));
  let a = movement.get(p);
  if (!a) movement.set(p, (a = new Instinct(p)));
  a.update(p, flags, k.animation.dt * (ship === 'nexo' ? 1.21 : ship === 'aurora' ? 0.9 : 1));
  let left = 1;
  const take = (clip: string, u: number, share: number) => {
    const w = left * Math.max(0, Math.min(1, share));
    left -= w;
    rig.layer(clip, u, w);
  };
  take('muerte', 0, a.slump);
  take('salto', 0, a.leap);
  take('mordisco', 0, a.bite);
  take('acecho', wrap(a.t), a.coil + a.listen * .42);
  take('andar', wrap(a.phase / (3.35 * kind.gait * size)), a.walk * (1 - 0.25 * a.threat));
  take('amenaza', wrap(a.t / 1.5), a.threat);
  take('reposo', wrap(a.t / 3 + rig.seed), 1);
  rig.settle();
  // El cráneo anticipa el giro y luego se fija en la presa. El ataque conserva
  // los tiempos de la simulación incluso si se está interpolando una réplica.
  if ((key === 'rata' || key === 'invasor') && !(flags & (Hunt.Frozen | Hunt.Dead | Hunt.Stunned))) {
    const rat = key === 'rata';
    const alert = (1 - a.leap) * (1 - a.bite) * (1 - a.coil);
    const sniff = Math.pow(Math.max(0, Math.sin(a.t * 3.6 + rig.seed * 8)), 4) * alert;
    const scan = (1 - a.threat) * alert * Math.sin(a.t * (rat ? 7.3 : 2.4));
    rig.twist('cabeza', rat ? sniff * .18 : -.12 * a.coil, scan * (.21 + .31 * a.listen), rat ? 0 : .16 * sniff);
    rig.twist('mandibula', -(rat ? .09 : .21) * (a.coil + .4 * a.threat), 0, 0);
    if (rat) {
      rig.twist('orejaL', .32 * sniff - a.listen * .54, 0, -.18 * a.threat);
      rig.twist('orejaR', -.18 * sniff + a.listen * .27, 0, .18 * a.threat);
      rig.twist('cola1', 0, .17 * Math.sin(a.t * 6.7) * alert, 0);
    } else {
      rig.twist('cuello', .16 * a.coil - .19 * a.listen, -.13 * scan, -.08 * sniff);
      const spread = a.threat * .24 + a.bite * .49 + a.listen * (.27 + .14 * Math.sin(a.t * 11));
      rig.twist('queliceroL', -.08 * a.listen, spread, 0);
      rig.twist('queliceroR', -.08 * a.listen, -spread, 0);
      rig.twist('aguijon', .25 * a.coil, a.listen * .35 * Math.sin(a.t * 5), 0);
    }
  }
  const tilt = lifted * Math.sin(k.animation.time * 1.81 + p.x + 0.62 * p.z);
  const spin = a.skid * 0.45 + a.slump * 0.12;
  rig.place(
    p.x,
    (0.118 * a.leap + 0.1 * spin) * size + lifted,
    p.z,
    p.yaw + 0.33 * a.skid,
    size,
    spin + tilt * 0.62,
    -0.107 * a.leap + lifted * 0.3,
  );
}
export const creatureSize: Record<string, number> = {
  glorp: 0.884,
  glorp_big: 0.969,
  invasor: 1.04,
  babosa: 1.13,
  rata: 0.918,
  insecto: 0.48,
  rogue: 1,
  cleanbot: 1,
  reina: 2,
  rey: 2,
};
