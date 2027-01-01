import { blend } from './motion';

/** El regulador corta la carrera una sola vez. Las botas de agarre aportan su propio impulso. */
export class SuitMotion {
  recovering = false;
  load = 0;
  breath = 0;
  recoil = 0;
  knock = 0;
  private phase = 0;
  private jet = false;
  private impulse = 0;
  private hurt = false;

  run(requested: boolean, stamina: number, grip: boolean) {
    if (stamina <= 3) this.recovering = true;
    else if (stamina >= 22) this.recovering = false;
    return requested && (grip || !this.recovering);
  }

  update(dt: number, stamina: number, oxygen: number, hit: boolean, jet: boolean) {
    if (dt <= 0) return false;
    const target = Math.min(1, Math.max(0, (78 - stamina) / 74, (56 - oxygen) / 49));
    this.load += (target - this.load) * blend(target > this.load ? 4.5 : 1.65, dt);
    this.phase += dt * (.245 + this.load * .43);
    const inhale = this.phase >= 1;
    this.phase %= 1;
    // Inspiración corta y espiración larga. La fase no salta al soltar la carrera.
    const u = this.phase < .38 ? this.phase / .38 : (1 - this.phase) / .62;
    this.breath = -Math.cos(Math.PI * u) * this.load;
    if (hit && !this.hurt) this.knock = 1;
    this.hurt = hit;
    this.knock *= Math.exp(-8 * dt);
    if (jet && !this.jet) this.impulse = 1;
    this.jet = jet;
    this.impulse *= Math.exp(-15 * dt);
    this.recoil += ((jet ? .23 : 0) + this.impulse - this.recoil) * blend(31, dt);
    return inhale && this.load > .34;
  }
}

export type Print = { x: number; z: number; yaw: number; time: number; wet: number; splash: boolean };

/** Humedad de la suela. No genera residuos, puntos ni nuevas zonas de resbalón. */
export class BootTrail {
  readonly prints: Print[] = [];
  private water = 0;
  private last = -Infinity;
  clear() {
    this.water = 0;
    this.prints.length = 0;
  }
  land(x: number, z: number, yaw: number, left: boolean, water: number, time: number) {
    const splash = water > .18;
    this.water = splash ? Math.min(1, .52 + water) :
      this.water * .6 * Math.exp(-Math.max(0,time - this.last) * .52);
    this.last = time;
    if (this.water < .095) return;
    const offset = left ? .105 : -.105;
    if (this.prints.length === 12) this.prints.shift();
    this.prints.push({
      x: x + offset * Math.cos(yaw), z: z - offset * Math.sin(yaw), yaw, time, wet: this.water, splash,
    });
  }
}
