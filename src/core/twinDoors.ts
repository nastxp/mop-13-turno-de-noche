/** Los ocho camarotes se distribuyen en dos filas de cuatro, en orden de semilla. */
export const PAIRS = 4;
export const BOOST_SECONDS = 20;
export type Boost = 'turbo' | 'grip';
export const twin = (slot: number) => (slot + PAIRS) % (2 * PAIRS);
export const prize = (slot: number): Boost => slot < PAIRS ? 'turbo' : 'grip';
export const boostName = { turbo: 'Turbo', grip: 'Agarre' } as const;

export const cleaningReach = (base: number, turbo: boolean) => base * (turbo ? 1.45 : 1);
export const cleaningSpeed = (turbo: boolean) => turbo ? 1.65 : 1;

type Stain = { type: string; art: boolean; bornT: number };
export function countsForChain(d: Stain) {
  return !d.art && !['espuma', 'agua', 'hielo', 'huellas'].includes(d.type);
}
// Las huellas y el agua que ya estaban al fichar cuentan para las puertas.
// Las que genera el jugador durante el turno no sirven para recargar.
export function countsForDoor(d: Stain) {
  return countsForChain(d) || (!d.art && d.bornT === 0 && (d.type === 'huellas' || d.type === 'agua'));
}
export type DoorSnapshot = { charge: number[]; turbo: number; grip: number };

export class TwinDoors {
  private charge: number[] = Array(2 * PAIRS).fill(0);
  private until = { turbo: 0, grip: 0 };
  // El informe se calcula exclusivamente en el anfitrión.
  perfectAt: number | null = null;

  level(slot: number) { return this.charge[slot] ?? 0; }
  linked(slot: number) { return this.level(slot) === 2 && this.level(twin(slot)) === 2; }
  get completed() {
    let n = 0;
    for (let i = 0; i < PAIRS; i++) if (this.linked(i)) n++;
    return n;
  }
  active(which: Boost, now: number) { return now < this.until[which]; }
  countdown(now: number) {
    const turbo = Math.ceil(this.until.turbo - now), grip = Math.ceil(this.until.grip - now);
    if (turbo > 0 && grip > 0) return `T ${turbo}s · A ${grip}s`;
    if (turbo > 0) return `Turbo ${turbo} s`;
    return grip > 0 ? `Agarre ${grip} s` : '';
  }
  /** Solo desde la baja efectiva de un residuo, después de quitarlo del mundo. */
  clean(slot: number, last: boolean, now: number): Boost | 'ready' | 'first' | null {
    if (!Number.isInteger(slot) || slot < 0 || slot >= PAIRS * 2 || this.level(slot) === 2) return null;
    this.charge[slot] = last ? 2 : this.level(slot) + 1;
    if (this.level(slot) < 2) return 'first';
    if (!this.linked(slot)) return 'ready';
    const which = prize(slot);
    this.until[which] = Math.max(now, this.until[which]) + BOOST_SECONDS;
    if (this.completed === PAIRS) this.perfectAt = now;
    return which;
  }
  snapshot(): DoorSnapshot { return { charge: this.charge.slice(), ...this.until }; }
  // El reloj viaja en el mismo paquete. Repetir un paquete nunca amplía el efecto.
  sync(data: DoorSnapshot | undefined, now: number) {
    if (!Array.isArray(data?.charge) || data.charge.length !== PAIRS * 2 ||
      !data.charge.every(v => v === 0 || v === 1 || v === 2)) return;
    this.charge = data.charge.slice();
    for (const id of ['turbo', 'grip'] as const) {
      const t = data[id];
      this.until[id] = this.completed && Number.isFinite(t) && t <= now + this.completed * BOOST_SECONDS + 0.1 ? t : 0;
    }
  }
}
