import * as T from 'three';

/** Texturas locales. El generador gráfico nunca consume la semilla de la partida. */
export function painted(size: number, draw: (ctx: CanvasRenderingContext2D) => void, color = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!);
  const t = new T.CanvasTexture(c);
  if (color) t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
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

/** Pantalla de diagnóstico. Las curvas y los rótulos son la máscara emisiva,
 * el fondo conserva el negro del cristal incluso con las luces de emergencia. */
function monitor() {
  const panel = painted(512, () => {});
  const material = new T.MeshStandardMaterial({
    color: 0x07121d, roughness: 0.21, metalness: 0.36, emissive: 0xffffff,
    emissiveMap: panel, emissiveIntensity: 1.86,
  });
  const g = panel.image.getContext('2d')!;
  g.scale(1, 1.6);
  let previous = '';
  function update(alarm: boolean, gravity: boolean, oxygen: number, power: number) {
    const o2 = Math.round(oxygen), energy = Math.round(power);
    const key = [alarm, gravity, o2, energy].join('/');
    if (previous === key) return;
    previous = key;
    material.emissiveIntensity = alarm ? 1.42 : 1.86;
    const warning = alarm || !gravity || o2 < 40;
    g.fillStyle = '#01040b';
    g.fillRect(0, 0, 512, 320);
    const accent = warning ? '#ff4725' : '#7bdef6';
    g.fillStyle = accent;
    g.fillRect(0, 0, 512, 6);
    g.fillRect(27, 24, 8, 39);
    g.font = 'bold 43px "Chakra Petch", monospace';
    g.fillText(alarm ? 'RESERVA' : !gravity ? 'GRAVEDAD 0' : o2 < 40 ? 'ALERTA O2' : 'USC   /   13', 49, 59, 306);
    for (let x = 30; x < 484; x += 26) {
      g.fillStyle = '#102537';
      g.fillRect(x, 87, 2, 134);
      if (x > 375 && x - 375 < Math.max(0, energy * 1.1)) {
        g.fillStyle = accent;
        g.fillRect(x, 30, 17, 25);
      }
    }
    for (let y = 87; y <= 221; y += 22) {
      g.fillStyle = '#102537';
      g.fillRect(30, y, 452, 2);
    }
    g.strokeStyle = accent;
    g.lineWidth = 5;
    g.beginPath();
    for (let x = 30; x <= 482; x++) {
      const r = (x - 30) / 452;
      const signal = Math.sin(r * 35) * Math.sin(r * 6.28) ** 4;
      g.lineTo(x, 151 + (alarm ? 0 : 55 * signal + 8 * Math.cos(r * 18)));
    }
    g.stroke();
    g.fillStyle = warning ? '#ff9966' : '#ffba56';
    g.font = 'bold 37px monospace';
    g.fillText('O2 ' + o2 + '%', 27, 283);
    g.fillText('ENERGÍA ' + energy + '%', 225, 283, 260);
    g.fillStyle = '#00000033';
    for (let y = 0; y < 320; y += 4) g.fillRect(0, y, 512, 1);
    panel.needsUpdate = true;
  }
  return { material, update };
}

export function surfaces() {
  const halo = radial();
  let display: ReturnType<typeof monitor> | undefined;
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
    telemetry(alarm: boolean, gravity: boolean, oxygen: number, power: number) {
      if (!display) {
        display = monitor();
        materials.telemetry = display.material;
      }
      display.update(alarm, gravity, oxygen, power);
    },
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
