import * as T from 'three';
import type { ShipStyle } from '../../data/fleet';
import { painted } from './surfaces';
import { dark, steel, type Parts, quarter } from './parts';

const across = 10,
  rows = 15,
  columns = across + 1;
const width = 0.61,
  length = 1.02,
  step = 1 / 90;

/** Lona estampada con remates, costura y ojales. Una textura compartida por todos los soportes. */
function safetyCloth(ship: ShipStyle) {
  const cotton = painted(512, (g) => {
    g.fillStyle = { aurora: '#e85520', fragua: '#f6b343', nexo: '#6062bd' }[ship];
    g.fillRect(0, 0, 512, 512);
    g.fillStyle = '#141f2b';
    g.fillRect(0, 0, 512, 44);
    g.fillRect(0, 424, 512, 88);
    g.fillStyle = '#fff4d6';
    g.save();
    g.scale(1, 0.63);
    g.font = 'bold 61px monospace';
    g.fillText('CUBIERTA', 44, 184);
    g.font = '900 436px "Chakra Petch", sans-serif';
    g.fillText('13', 24, 551, 452);
    g.restore();
    g.fillRect(40, 381, 428, 7);
    for (let x = -56; x < 516; x += 103) {
      g.beginPath();
      g.moveTo(x, 497);
      g.lineTo(x + 43, 497);
      g.lineTo(x + 112, 439);
      g.lineTo(x + 69, 439);
      g.fill();
    }
    g.strokeStyle = '#fef6dfb0';
    g.setLineDash([6, 6]);
    g.lineWidth = 2;
    g.strokeRect(13, 9, 486, 494);
    for (const x of [25, 256, 487]) {
      g.beginPath();
      g.arc(x, 21, 12, 0, 2 * Math.PI);
      g.fillStyle = '#19212c';
      g.fill();
      g.setLineDash([]);
      g.stroke();
    }
    for (let i = 0; i < 512; i += 2) {
      g.fillStyle = i % 4 ? '#ffffff12' : '#17080a1b';
      g.fillRect(i, 0, 1, 512);
      g.fillRect(0, i, 512, 1);
    }
  });
  return new T.MeshStandardMaterial({
    map: cotton,
    side: T.DoubleSide,
    roughness: 0.83,
    metalness: 0.015,
    bumpMap: cotton,
    bumpScale: 0.0014,
  });
}

/** Integración Verlet a paso fijo. Los enlaces diagonales resisten cizalla y los largos evitan doblar la tela sobre sí misma. */
class Cloth {
  readonly mesh: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>;
  private nodes: T.Vector3[] = [];
  private prev: T.Vector3[] = [];
  private links: [number, number, number, number][] = [];
  private delta = new T.Vector3();
  private remainder = 0;

  constructor(material: T.MeshStandardMaterial, x: number) {
    this.mesh = new T.Mesh(new T.PlaneGeometry(width, length, across, rows), material);
    this.mesh.name = 'Lona de cubierta';
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.position.set(x, 1.5, 12.17);
    const link = (a: number, b: number, dx: number, dy: number, stiffness: number) =>
      this.links.push([a, b, Math.hypot((dx * width) / across, (dy * length) / rows), stiffness]);
    for (let j = 0; j <= rows; ++j)
      for (let i = 0; i <= across; ++i) {
        const n = this.nodes.length;
        const p = new T.Vector3(
          (i / across - 0.5) * width * 0.965,
          (-j / rows) * length,
          0.016 * Math.sin(i * 1.4) + j * 0.004,
        );
        this.nodes.push(p);
        this.prev.push(p.clone());
        if (i) link(n, n - 1, 1, 0, 1);
        if (j) link(n, n - columns, 0, 1, 1);
        if (i && j) link(n, n - columns - 1, 1, 1, 0.52);
        if (i < across && j) link(n, n - columns + 1, 1, 1, 0.52);
        if (i > 1) link(n, n - 2, 2, 0, 0.26);
        if (j > 1) link(n, n - columns * 2, 0, 2, 0.26);
      }
    for (const attr of ['position', 'normal']) {
      const buffer = this.mesh.geometry.getAttribute(attr);
      if (buffer instanceof T.BufferAttribute) buffer.setUsage(T.DynamicDrawUsage);
    }
    this.write();
  }

  private advance(t: number, gravity: boolean, draft: number, dx: number, dz: number) {
    const d = this.delta;
    for (let i = columns; i < this.nodes.length; i++) {
      const v = this.nodes[i],
        before = this.prev[i];
      d.subVectors(v, before).multiplyScalar(0.984);
      before.copy(v);
      const wind = draft * Math.sin(t * 3.3 + v.y * 4.2 + v.x * 6.3);
      d.x += (wind * 0.9 + draft * 0.45) * step * step;
      d.y += (gravity ? -9.81 : 0.8 + wind) * step * step;
      d.z += (draft * 1.23 + wind * 1.62 + (gravity ? 0 : 1.82)) * step * step;
      v.add(d);
    }
    for (let pass = 0; pass < 4; pass++) {
      for (const [a, b, rest, strength] of this.links) {
        const p = this.nodes[a],
          q = this.nodes[b];
        if (a < columns) continue;
        d.subVectors(q, p);
        const correction = (1 - rest / Math.max(0.00001, d.length())) * strength * (b < columns ? 1 : 0.5);
        p.addScaledVector(d, correction);
        if (b >= columns) q.addScaledVector(d, -correction);
      }
      for (let i = columns; i < this.nodes.length; i++) {
        const p = this.nodes[i];
        // Mamparo y volumen de paso del jugador.
        p.z = Math.max(-0.027, p.z);
        p.y = Math.min(0.32, p.y);
        if (dz > 0 && dz < 1.45 && Math.abs(dx - p.x) < 0.3)
          p.z = Math.min(p.z, Math.max(0, dz - Math.sqrt(0.09 - (dx - p.x) ** 2)));
      }
    }
  }

  private write() {
    const geo = this.mesh.geometry;
    const pos = geo.attributes.position;
    this.nodes.forEach((v, i) => pos.setXYZ(i, v.x, v.y, v.z));
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  update(k: Parts, gravity: boolean, power: boolean, motion: boolean, px: number, pz: number) {
    const x = this.mesh.position.x;
    const dx = px - x,
      dz = pz - this.mesh.position.z;
    const air = power ? 0.67 + 0.33 * Math.sin(x + k.animation.time * 2) : 0;
    this.remainder += k.animation.dt;
    if (this.remainder < step) return;
    while (this.remainder >= step) {
      this.remainder -= step;
      this.advance(k.animation.time + x - this.remainder, gravity, motion ? air : 0, dx, dz);
    }
    this.write();
  }
}

export class Banners {
  private fabric: T.MeshStandardMaterial;
  private items: Cloth[] = [];

  constructor(
    private scene: T.Scene,
    ship: ShipStyle,
    anchors: number[],
  ) {
    this.fabric = safetyCloth(ship);
    for (const x of anchors) {
      const cloth = new Cloth(this.fabric, x);
      this.items.push(cloth);
      scene.add(cloth.mesh);
    }
  }

  update(k: Parts, gravity: boolean, power: boolean, motion: boolean, px: number, pz: number, pov: boolean) {
    for (const c of this.items) {
      const x = c.mesh.position.x,
        z = c.mesh.position.z;
      const y = (c.mesh.position.y = pov ? 1.94 : 1.5);
      c.mesh.visible = (pov || pz >= 11.5) && Math.abs(px - x) < 16 && k.inView(x, y - 0.44, z, 1.05);
      if (!c.mesh.visible) continue;
      c.update(k, gravity, power, motion, px, pz);
      k.part('drum', 'alloy', steel, x, y, z, 0.043, 0.7, 0.043, 0, 0, quarter);
      for (const dx of [-0.32, 0.32]) k.part('bevel', 'alloy', dark, x + dx, y, z - 0.065, 0.07, 0.1, 0.19);
    }
  }

  dispose() {
    for (const cloth of this.items) {
      cloth.mesh.removeFromParent();
      cloth.mesh.geometry.dispose();
    }
    this.fabric.map?.dispose();
    this.fabric.dispose();
  }
}
