import { Color, Vector3, type PointLight } from 'three';
import { blend } from '../../core/motion';
import type { RoomId } from '../../types';
import type { GameScene } from '../../scenes/GameScene';

/** Un solo rebote, incluso en móvil. La fuente anterior conserva prioridad
 * cerca de un empate. Para cambiar de pared se atenúa antes de recolocarse. */
export class IncidentLight {
  private at = new Vector3();
  private tint = new Color();
  private current = '';
  private init = false;
  private x = 0;
  private z = 0;
  private strength = 0;
  private score = 0;
  private choice = '';

  private offer(key: string, x: number, y: number, z: number, color: number, intensity: number) {
    const d2 = (x - this.x) ** 2 + (z - this.z) ** 2;
    const held = key === this.current;
    if (d2 > (held ? 31 : 25)) return;
    const weight = (intensity / (4 + d2)) * (held ? 1.48 : 1);
    if (weight <= this.score) return;
    this.choice = key;
    this.score = weight;
    this.at.set(x, y, z);
    this.tint.setHex(color);
    this.strength = intensity;
  }

  update(
    light: PointLight,
    w: GameScene,
    room: RoomId,
    x: number,
    z: number,
    fill: number,
    level: number,
    t: number,
    dt: number,
    fx: boolean,
  ) {
    this.x = x;
    this.z = z;
    this.choice = 'fill';
    this.score = 0;
    this.at.set(x - 1.54, 1.67, z + 2);
    this.strength = 3.1 * level;
    this.tint.setHex(room === 'ingenieria' ? 0xff5516 : room === 'hidroponico' ? 0x74ffb2 : fill);
    for (const [id, f] of w.emerg.fires)
      if (f.room === room)
        this.offer('fire' + id, f.tx + 0.5, 0.89, f.ty + 0.5, 0xff6420, 6.4 * Math.min(1.15, 0.16 + 0.84 * f.i));
    for (const b of w.emerg.breaches)
      if (!b.sealed && b.room === room)
        this.offer('b' + b.id, b.x / 16, 1.48, b.y / 16 + 0.45, 0x52d3ff, 6.8 - 3.1 * b.seal);
    const ram=w.ram?.current;
    if (ram?.room===room) {
      const strike=ram.hitAt && fx ? Math.max(0,1-(w.t-ram.hitAt)*3) : 0;
      this.offer('ram'+ram.id,ram.x/16,1.04,ram.y/16+1,ram.braced?0x49dce8:0xff701e,4.7+strike*5.5);
    }
    const hot = w.logbook?.surge?.prop;
    if (hot && hot.room === room) this.offer('s' + hot.id, hot.tx + hot.w / 2, 1.39, hot.ty + hot.h / 2, 0xff912e, 7.3);
    const e = w.pack?.echo;
    if (e && w.t < e.until) {
      const strength = 4.2 + 1.6 * Math.max(0, 1 - (e.until - w.t) / 4);
      const glow = e.armored ? (e.openUntil > w.t ? 0x4ceafa : 0xff932d) : 0xff3650;
      if (w.map.roomAtPx(e.a.x, e.a.y) === room) this.offer('lead', e.a.x / 16, 1.52, e.a.y / 16, glow, strength);
      if (w.map.roomAtPx(e.b.x, e.b.y) === room) this.offer('wing', e.b.x / 16, 1.52, e.b.y / 16, glow, strength);
    }
    const change = this.choice !== this.current;
    if (this.init && change && light.position.distanceToSquared(this.at) > 2.25 && light.intensity > 0.38) {
      // No arrastrar una luz intensa por encima del casco del jugador.
      light.intensity *= 1 - blend(14, dt);
      return;
    }
    const f = this.init ? blend(10, dt) : 1;
    if (!this.init || (change && light.intensity <= 0.38) || (!change && this.choice === 'fill'))
      light.position.copy(this.at);
    else light.position.lerp(this.at, f);
    if (fx && this.choice.startsWith('fire')) this.strength *= 1 + 0.05 * Math.sin(t * 5.1) + 0.035 * Math.sin(t * 8.4);
    light.color.lerp(this.tint, f);
    light.intensity += (this.strength - light.intensity) * f;
    this.current = this.choice;
    this.init = true;
  }
}
