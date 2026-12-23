import * as T from 'three';

/** Texturas locales. El generador gráfico nunca consume la semilla de la partida. */
function painted(size: number, draw: (ctx: CanvasRenderingContext2D) => void, color = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!);
  const t = new T.CanvasTexture(c);
  if (color) t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Rótulos de sala, franjas de seguridad y el número de la cubierta. */
function markings(label: string) {
  return painted(512, (g) => {
    if (label === 'stencil') {
      g.fillStyle = '#dad7c1';
      g.font = 'bold 446px "Chakra Petch",sans-serif';
      g.textAlign = 'center';
      g.fillText('13', 256, 416, 422);
      g.clearRect(352, 0, 14, 512);
      g.clearRect(0, 230, 512, 8);
      for (let i = 0; i < 2000; i++) g.clearRect((i * i * 13.172) % 512, (i * 353.638) % 512, (i % 7) + 1, 2);
      return;
    }
    if (label === 'stripe') {
      g.fillStyle = '#101317';
      g.fillRect(0, 0, 512, 512);
      g.fillStyle = '#f9a919';
      for (let x = -64; x < 512; x += 64) {
        g.beginPath();
        g.moveTo(x, 512);
        g.lineTo(x + 32, 512);
        g.lineTo(x + 96, 0);
        g.lineTo(x + 64, 0);
        g.fill();
      }
      return;
    }
    g.fillStyle = '#0a171f';
    g.fillRect(0, 0, 512, 512);
    g.fillStyle = '#ffc154';
    g.fillRect(0, 0, 9, 512);
    g.textAlign = 'center';
    g.fillStyle = '#f2fcff';
    g.font = 'bold 87px "Chakra Petch", sans-serif';
    g.scale(1, 4);
    g.fillText(label, 259, 94, 470);
  });
}

function radial() {
  return painted(128, (g) => {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, '#fff');
    grad.addColorStop(0.24, '#ffffffaa');
    grad.addColorStop(0.65, '#ffffff28');
    grad.addColorStop(1, '#ffffff00');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  });
}

/** Entorno HDR de estudio con tragaluces fríos y ventanales cálidos en el metal. */
export function hangar() {
  const w = 256,
    h = 128;
  const data = new Uint16Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const x = i % w,
      y = Math.floor(i / w);
    const cold = y > 82 && y < 89 && x % 64 < 46;
    const warm = y > 53 && y < 77 && x % 64 < 3;
    const a = y > 65 ? 0.15 : 0.045;
    const rgb = cold ? [9, 15, 20] : warm ? [12, 6, 2] : [a * 0.63, a, a * 1.35];
    for (let j = 0; j < 4; j++) data[i * 4 + j] = T.DataUtils.toHalfFloat(rgb[j] ?? 1);
  }
  const t = new T.DataTexture(data, w, h, T.RGBAFormat, T.HalfFloatType);
  t.mapping = T.EquirectangularReflectionMapping;
  t.needsUpdate = true;
  return t;
}

export function surfaces() {
  const halo = radial();
  const materials: Record<string, T.Material> = {
    // Piezas auxiliares sin modelo propio: zócalos, rótulos, remates y señales.
    alloy: new T.MeshStandardMaterial({ metalness: 0.62, roughness: 0.46 }),
    paint: new T.MeshStandardMaterial({ metalness: 0.2, roughness: 0.58 }),
    water: new T.MeshStandardMaterial({
      roughness: 0.083,
      metalness: 0.61,
      transparent: true,
      opacity: 0.43,
      depthWrite: false,
    }),
    light: new T.MeshBasicMaterial({ toneMapped: false }),
    stencil: new T.MeshStandardMaterial({
      map: markings('stencil'),
      roughness: 0.73,
      transparent: true,
      depthWrite: false,
      opacity: 0.67,
    }),
    stripe: new T.MeshStandardMaterial({ map: markings('stripe'), roughness: 0.54, metalness: 0.21 }),
    shadow: new T.MeshBasicMaterial({ map: halo, transparent: true, opacity: 0.94, depthWrite: false }),
    glow: new T.MeshBasicMaterial({
      map: halo,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  };
  return {
    material(key: string) {
      return (materials[key] ??= new T.MeshBasicMaterial({ map: markings(key), toneMapped: false }));
    },
    dispose() {
      const textures = new Set<T.Texture>();
      for (const m of Object.values(materials)) {
        for (const v of Object.values(m)) if (v instanceof T.Texture) textures.add(v);
        m.dispose();
      }
      textures.forEach((t) => t.dispose());
    },
  };
}
