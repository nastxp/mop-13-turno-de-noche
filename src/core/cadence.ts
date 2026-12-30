/** Intervalos entre imágenes 3D enviadas al navegador. No cuenta los pasos de simulación
 * en los que la GPU seguía ocupada. Solo se ordenan muestras al abrir la pausa. */
export class Cadence {
  private intervals = new Float32Array(240);
  private cursor = 0;
  private length = 0;
  private last?: number;

  suspend() { this.last = undefined; }

  draw(now: number) {
    if (this.last !== undefined && now > this.last) {
      this.intervals[this.cursor] = now - this.last;
      this.cursor = (this.cursor + 1) % this.intervals.length;
      this.length = Math.min(this.length + 1, this.intervals.length);
    }
    this.last = now;
  }

  stats() {
    if (this.length < 20) return;
    const values = this.intervals.slice(0, this.length).sort();
    const total = values.reduce((sum, value) => sum + value, 0);
    return {
      count: this.length,
      fps: Math.round(this.length * 10000 / total) / 10,
      p95: Math.round(values[Math.ceil(this.length * .95) - 1]),
      slow: values.reduce((sum, value) => sum + Number(value > 50), 0),
    };
  }
}
