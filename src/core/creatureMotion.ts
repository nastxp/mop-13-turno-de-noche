import { blend } from './motion';
import { Hunt } from './posture';

/** Solo modifica el esqueleto. El alcance del salto y las colisiones pertenecen al anfitrión. */
export class CreatureBalance {
  private flight = false;
  private sinceLanding = 1;
  private hit = false;
  private sinceHit = 1;
  private side = 1;
  landing = 0;
  impact = 0;
  recoil = 0;
  turn = 0;
  tail = 0;

  update(flags: number, dt: number, lift: number, look: number, lateral: number) {
    if (flags & (Hunt.Frozen | Hunt.Dead)) {
      this.flight = this.hit = false;
      this.sinceLanding = this.sinceHit = 1;
      this.landing = this.impact = this.recoil = this.turn = this.tail = 0;
      return;
    }
    const pounce = !!(flags & Hunt.Pounce);
    const struck = !!(flags & Hunt.Impact);
    if (this.flight && !pounce && lift < .05 && !struck) this.sinceLanding = 0;
    this.flight = pounce;
    if (struck && !this.hit) {
      this.sinceHit = 0;
      this.side = flags & Hunt.FromLeft ? 1 : -1;
    }
    this.hit = struck;
    this.sinceLanding += dt;
    this.sinceHit += dt;
    // Flexión al apoyar y un pequeño rebote amortiguado al recibir un golpe.
    const u = Math.min(1, this.sinceLanding/.29), h = Math.min(1, this.sinceHit/.32);
    this.landing = lift > .05 || pounce || u >= 1 ? 0 : Math.sin(Math.PI * u) * (1-u) * 1.65;
    this.impact = h >= 1 ? 0 : Math.sin(2.35*Math.PI*h) * Math.exp(-3.3*h) * 1.8;
    this.recoil = this.impact * this.side;
    const target = flags & Hunt.Stunned ? 0 : Math.max(-1, Math.min(1, look + lateral*.32));
    this.turn += (target - this.turn) * blend(18,dt);
    this.tail += (this.turn - this.tail) * blend(6,dt);
  }
}
