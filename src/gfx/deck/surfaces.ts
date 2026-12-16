import * as T from 'three';
import { Rng } from '../../core/Rng';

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

function steel(relief: boolean) {
  const rng = new Rng(133);
  return painted(
    512,
    (g) => {
      const rect = (color: string, x: number, y: number, w: number, h: number, r = 0) => {
        g.fillStyle = color;
        g.beginPath();
        g.roundRect(x, y, w, h, r);
        g.fill();
      };
      rect('#13161b', 0, 0, 512, 512);
      rect('#686f72', 3, 3, 506, 506, 15);
      rect('#eaf3f7', 5, 5, 502, 499, 14);
      rect('#a5a9ae', 7, 7, 498, 496, 13);
      rect('#86898e', 19, 19, 474, 474, 34);
      rect('#b3b5b8', 21, 21, 470, 470, 32);
      for (let i = 0; i < 4; i++) {
        g.translate(512, 0);
        g.rotate(Math.PI / 2);
        rect('#565b60', 37, 37, 17, 17, 8);
        rect('#d2d7dd', 39, 39, 13, 13, 6);
        rect('#191e25', 42, 42, 7, 7, 3);
        rect('#505860', 218, 9, 76, 8, 4);
        rect('#131821', 226, 10, 60, 4);
        rect('#c2c6c8', 94, 29, 100, 2);
        if (i % 2) for (let j = 0; j < 5; j++) rect('#494f55', 227 + j * 13, 40, 8, 35, 3);
      }
      for (let i = 0; i < 180; i++) {
        const px = rng.range(0, 512),
          py = rng.range(0, 512);
        const smear = g.createRadialGradient(px, py, 0, px, py, rng.range(9, 124));
        smear.addColorStop(0, '#1d242917');
        smear.addColorStop(1, '#11172200');
        g.fillStyle = smear;
        g.fillRect(0, 0, 512, 512);
      }
      for (let i = 0; i < 3800; i++) {
        rect(rng.chance(0.5) ? '#1119250a' : '#ffffff10', rng.int(0, 512), rng.int(0, 512), rng.int(1, 174), 1);
      }
      for (let i = 0; i < 180; i++) {
        const x = rng.next() * 512,
          y = rng.next() * 512;
        g.strokeStyle = rng.chance(0.5) ? '#11192540' : '#ffffff55';
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + rng.range(-28, 28), y + rng.range(-28, 28));
        g.stroke();
      }
    },
    !relief,
  );
}

/** Paneles de mantenimiento, avisos de seguridad y pantallas de diagnóstico. */
function markings(label: string) {
  return painted(512, (g) => {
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
    g.fillStyle = '#d9faff';
    g.font = 'bold 76px sans-serif';
    g.scale(1, 4);
    g.fillText(label, 260, 90, 456);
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
    panel: new T.MeshStandardMaterial({ map: steel(false), roughness: 0.42, metalness: 0.55 }),
    deck: new T.MeshStandardMaterial({
      map: steel(false),
      bumpMap: steel(true),
      bumpScale: 0.055,
      roughness: 0.32,
      metalness: 0.69,
    }),
    alloy: new T.MeshStandardMaterial({ metalness: 0.72, roughness: 0.31 }),
    paint: new T.MeshStandardMaterial({ metalness: 0.36, roughness: 0.44 }),
    suit: new T.MeshStandardMaterial({ roughnessMap: steel(true), roughness: 0.92, metalness: 0.18 }),
    glass: new T.MeshStandardMaterial({ metalness: 0.88, roughness: 0.13 }),
    wet: new T.MeshStandardMaterial({ metalness: 0.32, roughness: 0.18 }),
    light: new T.MeshBasicMaterial({ toneMapped: false }),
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
