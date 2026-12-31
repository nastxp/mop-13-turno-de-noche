import { blend, integrateAxis } from './motion';
import type { GameScene } from '../scenes/GameScene';

type Vector = { x: number; y: number };
type Velocity = { vx: number; vy: number };
type Move = (dx: number, dy: number) => { hitX: boolean; hitY: boolean };

// Altura en píxeles de simulación. Se replica aparte de las coordenadas del suelo.
const heights = new WeakMap<object, number>();
export const liftOf = (sprite: object) => heights.get(sprite) ?? 0;
export function setLift(sprite: object, value: number) {
  if (value > 0) heights.set(sprite, value);
  else heights.delete(sprite);
}

export function liftStep(sprite: object, zero: boolean, t: number, phase: number, dt: number) {
  const prior = liftOf(sprite);
  if (!zero && !prior) return 0;
  const target = zero ? 7.7 + 1.86 * Math.sin(t * 1.47 + phase) + 0.75 * Math.cos(t * 0.77 + phase) : 0;
  const h = prior + (target - prior) * blend(zero ? 3.8 : 8, dt);
  const height = !zero && h < 0.035 ? 0 : h;
  setLift(sprite, height);
  return height;
}

/** Sin tracción, un impulso inicial separa incluso a los que estaban quietos.
 * El pilotaje permite corregir el rumbo sin borrar la inercia en cada fotograma. */
export function coast(
  body: Velocity,
  dt: number,
  phase: number,
  launch: boolean,
  pull: Vector,
  move: Move,
  goalX = 0,
  goalY = 0,
  steering = 0,
  max = 68,
) {
  if (launch && Math.hypot(body.vx, body.vy) < 6) {
    body.vx += 12 * Math.cos(phase);
    body.vy += 12 * Math.sin(phase);
  }
  const drag = 0.087 + steering;
  const x = integrateAxis(body.vx, (steering * goalX + pull.x * 1.25) / drag, drag, dt);
  const y = integrateAxis(body.vy, (steering * goalY + pull.y * 1.25) / drag, drag, dt);
  const limit = Math.max(1, Math.hypot(x.speed, y.speed) / max);
  const hit = move(x.distance / limit, y.distance / limit);
  body.vx = (x.speed / limit) * (hit.hitX ? -0.62 : 1);
  body.vy = (y.speed / limit) * (hit.hitY ? -0.62 : 1);
  return hit;
}

const drifting = new WeakMap<object, Velocity & { phase: number }>();

/** Un objeto recogido deja de tener una trayectoria propia. */
export function resetDrift(sprite: object, height = 0) {
  drifting.delete(sprite);
  setLift(sprite, height);
}

/** Objetos sin Actor. La posición que se ve también es la de captura o recogida. */
export function looseStep(
  w: GameScene,
  body: Vector,
  sprite: object,
  dt: number,
  goalX = 0,
  goalY = 0,
  steering = 0,
  carry?: Velocity,
) {
  if (!w.ship.zeroG) {
    // Incluso con gravedad, los residuos voluminosos y las bolsas libres resbalan hacia el escape.
    if (!steering && w.emerg?.breaches?.length) {
      const pull = w.emerg.pullAt(body.x,body.y);
      if (Math.hypot(pull.x,pull.y)>2) {
        const x = body.x + pull.x*dt*.61, y = body.y + pull.y*dt*.61;
        if (!w.map.isSolidPx(x,body.y)) body.x=x;
        if (!w.map.isSolidPx(body.x,y)) body.y=y;
        liftStep(sprite,false,w.t,0,dt);
        drifting.delete(sprite);
        return true;
      }
    }
    if (liftOf(sprite)) {
      liftStep(sprite, false, w.t, 0, dt);
      drifting.delete(sprite);
    }
    return false;
  }
  let v = drifting.get(sprite);
  const launch = !v;
  if (!v) {
    v = { vx: carry?.vx ?? 0, vy: carry?.vy ?? 0, phase: body.x * 0.37 + body.y * 0.19 };
    drifting.set(sprite, v);
  }
  liftStep(sprite, true, w.t, v.phase, dt);
  const move = (dx: number, dy: number) => {
    const hitX = w.map.isSolidPx(body.x + dx, body.y);
    if (!hitX) body.x += dx;
    const hitY = w.map.isSolidPx(body.x, body.y + dy);
    if (!hitY) body.y += dy;
    return { hitX, hitY };
  };
  coast(v, dt, v.phase, launch, w.emerg.pullAt(body.x, body.y), move, goalX, goalY, steering, 42);
  if (carry) {
    carry.vx = v.vx;
    carry.vy = v.vy;
  }
  return true;
}
