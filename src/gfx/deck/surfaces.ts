import * as T from 'three';
import { hullMaterials } from './materials';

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

/** Paneles de mantenimiento, avisos de seguridad y pantallas de diagnóstico. */
function markings(label: string) {
  return painted(512, (g) => {
    if (label === 'patch' || label === 'stencil') {
      const patch = label === 'patch';
      if (patch) {
        g.fillStyle = '#142027';
        g.fillRect(0, 0, 512, 512);
        g.strokeStyle = '#ffd375';
        g.lineWidth = 12;
        g.strokeRect(16, 16, 480, 480);
        g.font = 'bold 117px "Chakra Petch",sans-serif';
        g.fillStyle = '#ffbf4a';
        g.textAlign = 'center';
        g.fillText('MOP', 256, 150);
      }
      g.fillStyle = patch ? '#f5f7df' : '#dad7c1';
      g.font = patch ? 'bold 325px "Chakra Petch",sans-serif' : 'bold 446px "Chakra Petch",sans-serif';
      g.textAlign = 'center';
      g.fillText('13', 256, patch ? 443 : 416, 422);
      if (!patch) {
        g.clearRect(352, 0, 14, 512);
        g.clearRect(0, 230, 512, 8);
        for (let i = 0; i < 2000; i++) g.clearRect((i * i * 13.172) % 512, (i * 353.638) % 512, (i % 7) + 1, 2);
      }
      return;
    }
    if (label === 'panel-code') {
      g.fillStyle = '#192329';
      g.fillRect(0, 0, 512, 512);
      g.fillStyle = '#b9ccce';
      g.font = 'bold 68px monospace';
      g.fillText('USC / 13', 42, 118);
      g.fillStyle = '#dfa128';
      g.fillRect(37, 149, 438, 21);
      g.fillStyle = '#93a4a8';
      for (let j = 0; j < 7; j++) g.fillRect(37, 218 + j * 32, 272 + Math.sin(j * 19) * 122, 9);
      g.fillStyle = '#c98525';
      g.beginPath();
      g.moveTo(420, 366);
      g.lineTo(369, 459);
      g.lineTo(471, 459);
      g.fill();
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
    if (label === 'screen') {
      g.fillStyle = '#03233a';
      g.fillRect(0, 0, 512, 512);
      g.fillStyle = '#77edf8';
      g.font = 'bold 34px monospace';
      g.fillText('USC   /   SYS 13', 24, 55);
      g.fillRect(24, 78, 458, 3);
      for (let i = 0; i < 15; i++) g.fillRect(28, 114 + i * 24, 54 + Math.abs(Math.sin(i * 42)) * 120, 7);
      g.strokeStyle = '#59fada';
      g.lineWidth = 9;
      for (let r = 1; r < 5; r++) {
        g.beginPath();
        g.arc(353, 270, 24 * r, 1.8 * r, 1.8 * r + 5.1);
        g.stroke();
      }
      g.fillStyle = '#ffc24a';
      g.fillRect(235, 428, 240, 20);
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
  const hull = hullMaterials();
  const materials: Record<string, T.Material> = {
    ...hull.materials,
    chitin: new T.MeshStandardMaterial({
      map: hull.materials.shell.map,
      bumpMap: hull.materials.shell.bumpMap,
      bumpScale: 0.011,
      metalness: 0.22,
      roughness: 0.305,
      color: new T.Color().setScalar(1.7),
    }),
    gasket: new T.MeshStandardMaterial({ roughness: 0.79, metalness: 0.09 }),
    visor: new T.MeshStandardMaterial({ metalness: 0.94, roughness: 0.107, envMapIntensity: 2.12 }),
    glass: new T.MeshStandardMaterial({ metalness: 0.88, roughness: 0.13 }),
    water: new T.MeshStandardMaterial({
      roughness: 0.083,
      metalness: 0.61,
      transparent: true,
      opacity: 0.43,
      depthWrite: false,
    }),
    wet: new T.MeshStandardMaterial({ metalness: 0.32, roughness: 0.18 }),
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
    refresh: hull.refresh,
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
