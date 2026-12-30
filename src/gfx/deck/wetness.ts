/** Dos canales de la cubierta, independientes de la cámara. Rojo para humedad y verde para la caída de agua.
 *  Una celda recibe el máximo de los trazos solapados, sin depender del orden de dibujo. */
export class Wetness {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8Array<ArrayBuffer>;
  private patches: number[] = [];
  private n = 0;
  private changed = false;
  private static readonly scale = 12;

  constructor(w: number, h: number) {
    this.width = w * Wetness.scale;
    this.height = h * Wetness.scale;
    this.pixels = new Uint8Array(this.width * this.height * 2);
  }

  private value(v: number) {
    if (this.patches[this.n] !== v) this.changed = true;
    this.patches[this.n++] = v;
  }

  add(x: number, z: number, radius: number, strength: number, leak = false) {
    if (!(strength > 0 && radius > 0)) return;
    this.value(x * Wetness.scale - 0.5);
    this.value(z * Wetness.scale - 0.5);
    this.value(radius * Wetness.scale);
    // El secado de cuatro segundos genera como máximo 64 intensidades por trazo.
    this.value(Math.round(64 * Math.min(1, strength)) / 64);
    this.value(Number(leak));
  }

  finish() {
    const dirty = this.changed || this.n !== this.patches.length;
    this.patches.length = this.n;
    this.changed = false;
    this.n = 0;
    if (!dirty) return false;
    const { width, height, pixels, patches: p } = this;
    pixels.fill(0);
    for (let i = 0; i < p.length; i += 5) {
      const cx = p[i], cz = p[i + 1], r = p[i + 2], strength = p[i + 3];
      for (let z = Math.max(0, Math.ceil(cz - r)); z <= Math.min(height - 1, cz + r); z++) {
        for (let x = Math.max(0, Math.ceil(cx - r)); x <= Math.min(width - 1, cx + r); x++) {
          const d = Math.sqrt((x - cx) ** 2 + ((z - cz) * 1.15) ** 2) / r;
          if (d >= 1) continue;
          const index = 2 * (z * width + x);
          pixels[index] = Math.max(pixels[index], 255 * strength * Math.min(1, (1 - d) * 2.4));
          if (p[i + 4]) pixels[index + 1] = Math.max(pixels[index + 1], 255 * (1 - d));
        }
      }
    }
    return true;
  }
}
