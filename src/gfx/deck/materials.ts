import * as T from 'three';

/** El atlas local se decodifica una sola vez. Los lienzos sobreviven al cambio de turno,
 * las texturas de GPU pertenecen al renderizador del turno. */
const hull = new Image();
hull.src = new URL('./hull.webp', import.meta.url).href;
const channels = new Map<string, { albedo: HTMLCanvasElement; surface: HTMLCanvasElement }>();

function canvas(size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

function readPlate(x: number, y: number, margin: number, size: number) {
  const id = [x, y, margin, size].join('/');
  let pair = channels.get(id);
  if (!pair) {
    pair = { albedo: canvas(size), surface: canvas(size) };
    const { albedo, surface } = pair;
    const g = albedo.getContext('2d', { willReadFrequently: true })!;
    g.fillStyle = '#bfc3c5';
    g.fillRect(0, 0, size, size);
    const physical = surface.getContext('2d')!;
    physical.fillStyle = '#aaaaaa';
    physical.fillRect(0, 0, size, size);
    const decode = () => {
      const w = hull.naturalWidth / 2;
      if (!w) return;
      g.drawImage(hull, x * w + margin, y * w + margin, w - margin * 2, w - margin * 2, 0, 0, size, size);
      // Canal rojo para el relieve, verde para la rugosidad. Los surcos acumulan polvo.
      const pixels = g.getImageData(0, 0, size, size);
      const data = pixels.data;
      for (let i = 0; i < data.length; i += 4) {
        const lum = (data[i] + 2 * data[i + 1] + data[i + 2]) * 0.25;
        data[i] = lum;
        data[i + 1] = Math.min(252, Math.max(100, 352 - lum));
        data[i + 2] = 255;
      }
      physical.putImageData(pixels, 0, 0);
    };
    if (hull.complete) decode();
    else hull.addEventListener('load', decode, { once: true });
    channels.set(id, pair);
  }
  return pair;
}

export function hullMaterials() {
  const pending: T.Texture[] = [];
  function texture(c: HTMLCanvasElement, color: boolean) {
    const t = new T.CanvasTexture(c);
    if (color) t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    pending.push(t);
    return t;
  }
  function plate(
    x: number,
    y: number,
    margin: number,
    size: number,
    metalness: number,
    roughness: number,
    bumpScale: number,
  ) {
    const { albedo, surface } = readPlate(x, y, margin, size);
    const micro = texture(surface, false);
    return new T.MeshStandardMaterial({
      map: texture(albedo, true),
      bumpMap: micro,
      bumpScale,
      roughnessMap: micro,
      roughness,
      metalness,
    });
  }
  const materials = {
    deck: plate(0, 0, 1, 640, 0.64, 0.45, 0.012),
    panel: plate(1, 0, 3, 640, 0.36, 0.59, 0.012),
    service: plate(0, 1, 2, 640, 0.48, 0.64, 0.019),
    alloy: plate(0, 0, 112, 256, 0.74, 0.39, 0.005),
    suit: plate(1, 1, 12, 512, 0.03, 0.98, 0.004),
    paint: plate(0, 0, 106, 256, 0.28, 0.53, 0.003),
    shell: plate(1, 1, 115, 256, 0.33, 0.41, 0.0015),
  };
  // Las pinturas comparten grano, sin el oscurecimiento de la chapa expuesta.
  materials.paint.color.setScalar(1.86);
  materials.shell.color.setScalar(1.43);
  materials.alloy.color.setScalar(1.45);
  materials.suit.color.setScalar(1.52);
  let ready = hull.complete;
  return {
    materials,
    refresh() {
      if (ready || !hull.complete) return false;
      ready = true;
      for (const t of pending) t.needsUpdate = true;
      return true;
    },
  };
}
