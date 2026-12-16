import { approachAngle, blend, stepLength } from '../../core/motion';

/** Pose visual en casillas. No se envía por la red ni interviene en las colisiones. */
export class Pose {
  stride = 0;
  weight = 0;
  across = 0;
  along = 0;
  use = 0;
  swing = 0;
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
  door(id: object, opening: number) {
    const last = this.doors.get(id) ?? opening;
    const f = this.dt ? last + (opening - last) * blend(32, this.dt) : opening;
    this.doors.set(id, f);
    return f * f * (3 - 2 * f);
  }
}
