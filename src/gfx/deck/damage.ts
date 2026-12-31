import { atmosphericFlow } from '../../core/campaign';
import type { Breach } from '../../systems/EmergencySystem';
import type { GameScene } from '../../scenes/GameScene';
import type { Prop } from '../../world/ShipMap';
import { Mote } from './effects';
import { amber, cyan, dark, type Parts, quarter, red, trim } from './parts';

// Altura y frente de los ocho muebles reparables de muebles.glb, en casillas.
const profiles: Record<string, [number, number]> = {
  bench: [1.25, .43], coffee: [1.55, .403], console: [1.26, .415], counter: [1.06, .491],
  locker: [1.66, .41], plantBed: [1.16, .442], table: [.87, .38], vending: [1.65, .44],
};

/** Herraje sobre el frontal. El refuerzo queda visible hasta terminar el turno. */
export function heatDamage(k: Parts, p: Prop, clock: number, t: number, tall: number, gravity: boolean, motion: boolean) {
  const heat = p.state.heat ?? 0;
  const welded = p.state.weldedAt;
  if (!heat && welded === undefined) return;
  const [height, face] = profiles[p.kind];
  const x = (p.id % 2 ? .27 : -.27) * p.w, z = face + .026;
  const y = .37 * height * tall;
  if (welded !== undefined) {
    const cooling = Math.max(0, 1 - (clock - welded) / 4);
    k.part('box', 'alloy', 0x47535b, x, y, z, .34, .18 * tall, .05, 0, 0, -.09);
    for (const s of [-1, 1]) k.part('box', 'alloy', trim, x + .126*s, y - .011*s, z+.032, .036, .036, .022, 0, 0, .7);
    k.part('box', cooling > 0 ? 'light' : 'alloy', cooling > .5 ? 0xffc073 : cooling > 0 ? 0xe87536 : trim,
      x, y, z + .032, .155, .028, .016, 0, 0, -.09);
    if (cooling > 0) k.halo(0xff7021, x, y, z + .08, .73*cooling, .48*cooling);
  }
  if (!heat || tall < .45) return;
  const critical = heat >= .6;
  const color = critical ? 0xff7026 : amber;
  const width = .24 + heat * .19;
  // El metal se oscurece alrededor de la costura, después empieza a humear.
  k.part('box', 'alloy', critical ? 0x302725 : 0x654942, x, y, z + .057, width, (.055 + heat*.22)*tall, .031, 0, 0, -.13);
  k.part('box', 'light', color, x, y, z+.079, width*.84*heat, .022 + .026*heat, .021, 0, 0, -.13);
  k.halo(color, x, y+.05, z+.11, heat*.93, heat*.65);
  if (!motion || heat < .3) return;
  const worldX = p.tx + p.w/2 + x, worldZ = p.ty + p.h/2 + z;
  for (let i=0; i<(critical ? 4 : 2); i++) {
    const u = (t*.58 + p.id*.07 + i*.27) % 1;
    const drift = Math.sin(i*2.7 + t*.94 + p.id);
    k.motes.add(Mote.Smoke, worldX + drift*u*.24, y + u*(gravity ? 1.17 : .22),
      worldZ + .12 + u*(gravity ? .15 : .74), .09+.39*u, .12+.54*u,
      critical ? 0x60534b : 0xb1a89e, heat*.5*Math.sin(Math.PI*u), .025, drift*u);
  }
}

/** La espuma va estrechando el boquete desde los bordes. El caudal visual
 * sigue la misma presión, aislamiento y fracción sellada que la simulación. */
export function drawBreach(k: Parts, w: GameScene, b: Breach, bx: number, bz: number, t: number, reduced: boolean) {
  if (b.sealed) {
    k.model('parche', trim, cyan, bx, .75, bz);
    return;
  }
  const seal = b.seal;
  const doors = w.map.room(b.room).doors;
  const flow = atmosphericFlow(w.ship.oxygen, seal, b.t, doors.length > 0 && doors.every(d => d.locked));
  const strength = Math.min(1, flow);
  const lamp = seal >= .75 ? amber : red;
  k.model('brecha', dark, lamp, bx, .75, bz, 0, 1 - .88*seal, 1 - .22*seal, 1 - .8*seal);
  const glow = .42 + 1.18*strength;
  k.halo(lamp, bx, .8, bz+.12, glow, glow);
  for (const s of [-1, 1]) {
    const edge = bx + s*.39;
    k.part('box', 'alloy', 0x536673, edge, .75, bz+.035, .053, .81, .085, 0, 0, s*.07);
    if (seal <= .01) continue;
    for (let i=0; i<5; ++i) {
      const extent = Math.min(1, seal * (1 + .094*Math.cos(b.id+i*5+s)));
      const width = .385 * extent;
      const y = .43 + .158*i;
      k.part('bevel', 'alloy', i%2 ? 0x9caeb5 : 0xc2cacc, edge - s*width*.5, y, bz+.082,
        width+.014, .167, .101 + .009*i, 0, s*.062, s*.035);
      k.part('box', 'light', cyan, edge - s*width, y, bz+.165, .018, .086, .022, 0, 0, s*.065);
    }
  }
  if (reduced || strength < .012) return;
  for (let i=0; i<18; i++) {
    const u = (t*1.14 + i/18) % 1, angle = i*2.4 + b.id;
    const radius = (1-u) * (.44 + strength * 1.23);
    const alpha = Math.sin(Math.PI*u) * strength;
    const smoke = i%5 === 0;
    k.motes.add(smoke ? Mote.Smoke : Mote.Streak, bx+Math.cos(angle)*radius, .75+Math.sin(angle)*radius*.41,
      bz+.17+(1-u)*.91, smoke ? .15+radius*.31 : .022, smoke ? .12+radius*.33 : .04+.19*radius,
      0xcfeaff, alpha*(smoke ? .27 : .68), smoke ? .15 : .6, angle+quarter);
  }
}
