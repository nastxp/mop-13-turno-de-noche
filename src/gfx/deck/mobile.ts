/** El presupuesto se aplica solo al lienzo 3D. La interfaz mantiene sus píxeles CSS. */
export class MobileBudget {
  private last = 0;
  private slow = 0;
  private steady = 0;
  private settling = 0;
  private changes = 0;
  level = 0;

  constructor(readonly active: boolean) {}

  /** Las pausas, los cambios de orientación y las compilaciones de shaders no son muestras. */
  reset() {
    this.last = this.slow = this.steady = 0;
    this.settling = 12;
  }

  sample(now: number) {
    if (!this.active) return false;
    const dt = now - this.last;
    this.last = now;
    if (dt <= 0 || dt > 350) {
      this.slow = this.steady = 0;
      return false;
    }
    if (this.settling > 0) { this.settling--; return false; }
    // Aislamos tirones puntuales. Una recuperación exige más margen y tiempo
    // que una bajada, así se evita alternar dos resoluciones junto a una puerta.
    this.slow = Math.max(0, this.slow + (dt > 38 ? Math.min(dt, 85) : -dt * 2));
    this.steady = Math.max(0, this.steady + (dt < 23 ? dt : -dt * 5));
    const delta = this.slow >= 1800 && this.level < 2 ? 1 :
      this.steady >= 8500 && this.level > 0 ? -1 : 0;
    if (!delta) return false;
    this.level += delta;
    this.changes++;
    this.reset();
    return true;
  }

  ratio(width: number, height: number, native: number) {
    if (!this.active) return native;
    const base = Math.min(2.25, Math.sqrt(1555200 / Math.max(1, width * height)), native);
    const floor = Math.min(1, base);
    return Math.max(floor, base * (this.level === 0 ? 1 : this.level === 1 ? .84 : .7));
  }

  get shadowSize() { return this.active ? 1536 : 2048; }
  get reflectionScale() { return this.active ? [.55, .46, .38][this.level] : .75; }
  get status() { return this.active ? 'Adaptativo · nivel ' + (this.level + 1) + '/3 · ajustes ' + this.changes : 'Completo'; }
}
