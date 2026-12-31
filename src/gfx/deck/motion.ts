import { approachAngle, blend, stepLength } from '../../core/motion';

/** Pose visual en casillas. No se envía por la red ni interviene en las colisiones. */
export class Pose {
  stride = 0;
  weight = 0;
  across = 0;
  along = 0;
  use = 0;
  swing = 0;
  fold = 0;
  leanForward = 0;
  leanSide = 0;
  lookAhead = 0;
  private sustainedForward = 0;
  private sustainedSide = 0;
  private previousStride?: number;
  private step = 0;
  backwards = false;

  /** Cambiar de sentido invierte el avance del ciclo sin saltar al pie opuesto.
   * La pequeña banda lateral conserva el apoyo cuando tiembla la palanca. */
  legCycle() {
    const speed = Math.hypot(this.across, this.along);
    if (speed > .08) {
      const forward = this.along / speed;
      if (forward < -.23) this.backwards = true;
      else if (forward > -.08) this.backwards = false;
    }
    const delta = this.previousStride === undefined ? this.stride : this.stride - this.previousStride;
    this.previousStride = this.stride;
    this.step += this.backwards ? -delta : delta;
    return this.step / (2 * Math.PI);
  }
  /** El equipo se recoge de inmediato ante una pared y se extiende suavemente al salir. */
  retract(clearance: number, dt: number) {
    const target = Math.min(1, Math.max(0, (1.3 - clearance) / 0.97));
    this.fold = !dt || target >= this.fold ? target : this.fold + (target - this.fold) * blend(10, dt);
  }
  get lift() {
    return (1 + Math.cos(2 * this.stride)) * 0.014 * this.weight;
  }
  roll = 0;
  float = 0;

  constructor(
    public x: number,
    public z: number,
    public yaw: number,
  ) {}

  update(
    x: number,
    z: number,
    yaw: number,
    dt: number,
    smooth: number,
    using: boolean,
    down: number,
    elevation: number,
  ) {
    const far = Math.hypot(x - this.x, z - this.z) > 1.65;
    const f = !smooth || far || !dt ? 1 : blend(smooth, dt);
    const dx = (x - this.x) * f,
      dz = (z - this.z) * f;
    this.x += dx;
    this.z += dz;
    this.yaw = far || !dt ? yaw : approachAngle(this.yaw, yaw, using ? 28 : 18, dt);
    const travel = far ? 0 : Math.min(dt * 7.5, Math.hypot(dx, dz));
    const rate = travel / Math.max(0.001, dt);
    const k = far ? 1 : blend(16, dt);
    const gait = down || elevation > 0.08 ? 0 : Math.min(1, rate / 2.45);
    this.weight += (gait - this.weight) * k;
    if (gait) this.stride += (travel * Math.PI) / stepLength(rate);
    const ax = Math.sin(this.yaw),
      az = Math.cos(this.yaw);
    const norm = far ? 0 : 1 / Math.max(dt * 3.85, travel, 0.001);
    this.across += ((dx * az - dz * ax) * norm - this.across) * k;
    this.along += ((dz * az + dx * ax) * norm - this.along) * k;
    // El pecho responde al cambio de velocidad. Las botas conservan su
    // apoyo y el cuerpo vuelve al centro cuando se estabiliza el paso.
    const grounded = !far && dt > 0 && !down && elevation < .08;
    const ease = grounded ? blend(5.5, dt) : 1;
    this.sustainedForward += (this.along - this.sustainedForward) * ease;
    this.sustainedSide += (this.across - this.sustainedSide) * ease;
    this.leanForward = this.along - this.sustainedForward;
    this.leanSide = this.across - this.sustainedSide;
    this.lookAhead += ((grounded ? Math.sin(yaw - this.yaw) : 0) - this.lookAhead) * (grounded ? blend(22, dt) : 1);
    this.use += (Number(using) - this.use) * blend(18, dt);
    this.swing += dt * (7.5 + this.use * 3.5);

    this.roll += (down - this.roll) * (far || !dt ? 1 : blend(18, dt));
    this.float += (elevation - this.float) * (far || !dt ? 1 : blend(14, dt));
    return this;
  }
}

export class Animation {
  private people = new WeakMap<object, Pose>();
  private doors = new WeakMap<object, number>();
  time = 0;
  dt = 0;

  tick(dt: number) {
    this.dt = dt;
    this.time += dt;
  }
  pose(id: object, x: number, z: number, yaw: number, smooth: number, using = false, down = 0, elevation = 0) {
    let pose = this.people.get(id);
    if (!pose) {
      pose = new Pose(x, z, yaw);
      this.people.set(id, pose);
    }
    return pose.update(x, z, yaw, this.dt, smooth, using, down, elevation);
  }
  /** Los sprites solo miran a cuatro lados. Al andar, el cuerpo se orienta hacia donde avanza de verdad. */
  heading(id: object, x: number, z: number, yaw: number) {
    const last = this.people.get(id);
    if (!last) return yaw;
    const dx = x - last.x,
      dz = z - last.z;
    if (dx * dx + dz * dz < 0.0012) return last.weight > 0.3 ? last.yaw : yaw;
    const way = Math.atan2(dx, dz);
    return Math.cos(way - yaw) > 0.2 ? way : yaw;
  }
  private ease(id: object, target: number, rate: number) {
    const last = this.doors.get(id) ?? target;
    const f = this.dt ? last + (target - last) * blend(rate, this.dt) : target;
    this.doors.set(id, f);
    return f * f * (3 - 2 * f);
  }
  door(id: object, opening: number) {
    return this.ease(id, opening, 32);
  }
  /** Cruce de una puerta lateral, con margen de salida para que no parpadee en el umbral. */
  near(id: object, distance: number) {
    const inside = distance < (this.crossed === id ? 1.15 : 0.92);
    if (inside) this.crossed = id;
    else if (this.crossed === id) this.crossed = null;
    return inside;
  }
  private crossed: object | null = null;
  private aside = new WeakSet<object>();

  /** Al salir, hace falta dejar un pequeño margen antes de volver a centrar el rótulo.
   * Cada puerta conserva su estado aunque otros jugadores estén cruzando otra. */
  clearance(door: object, x: number, z: number, width: number,
    players: readonly { x: number; y: number; active: boolean; hidden: boolean; floatOff: number }[]) {
    const margin = this.aside.has(door) ? 0.24 : 0;
    const occupied = players.some(p => p.active && !p.hidden &&
      Math.abs(p.x / 16 - x) < width / 2 + 0.62 + margin &&
      Math.abs(p.y / 16 - z) < 1.20 + Math.min(0.65, p.floatOff / 16) + margin);
    if (occupied) this.aside.add(door);
    else this.aside.delete(door);
    return occupied;
  }
  private tiles = new WeakMap<object, Map<number, object>>();
  /** Un mamparo se hunde y vuelve a subir con suavidad. */
  sink(map: object, tile: number, low: boolean) {
    let ids = this.tiles.get(map);
    if (!ids) this.tiles.set(map, (ids = new Map()));
    let id = ids.get(tile);
    if (!id) ids.set(tile, (id = {}));
    return this.ease(id, Number(low), 17);
  }
  /** Un mueble baja al pasar por detrás y vuelve a subir, sin saltos. */
  cut(id: object, low: boolean) {
    return this.ease(id, Number(low), 14);
  }
}
