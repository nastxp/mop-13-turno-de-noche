import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Animation } from './motion';
import { surfaces } from './surfaces';

export const dark = 0x18232e,
  steel = 0x718698,
  trim = 0xb5c4c6,
  rubber = 0x10151c;
export const cyan = 0x8df8ff,
  amber = 0xffaa24,
  red = 0xff3622;
export const quarter = Math.PI / 2;

// Perfiles en torno a Y, con radios variables para el tejido de presión y el torso.
function profile(rows: number[][], sides = 16) {
  return new T.LatheGeometry(
    rows.map(([y, r]) => new T.Vector2(r, y)),
    sides,
  );
}
// Borde irregular y menisco bajo. Una sola malla por charco evita los cortes
// de brillo que producen varias elipses superpuestas.
function splash() {
  const geo = new T.SphereGeometry(0.5, 48, 10);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      a = Math.atan2(z, x);
    const r = 1 + 0.168 * Math.sin(a * 3) + 0.089 * Math.cos(a * 5) + 0.1 * Math.sin(a * 7) + 0.043 * Math.sin(a * 12);
    pos.setXYZ(i, x * r, Math.tanh(pos.getY(i) * 5) * 0.5, z * r);
  }
  geo.computeVertexNormals();
  return geo;
}
/** Funda con caída lateral, pliegues y volumen sobre rodillas y pies. */
function duvet() {
  const geo = new T.PlaneGeometry(1, 1, 30, 30);
  const a = geo.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i),
      z = -a.getY(i);
    const edge = (1 - Math.pow(Math.abs(x) * 2, 6)) * (1 - Math.pow(2 * Math.max(z, 0), 12));
    const quilt = 0.8 + 0.1 * Math.cos(z * 5) - 0.085 * Math.cos(21 * x) + 0.028 * Math.sin(38 * z + 12 * x);
    a.setXYZ(i, x, edge * quilt, z);
  }
  geo.computeVertexNormals();
  return geo;
}
/** Caparazón abombado, estrías longitudinales y extremo afilado hacia delante. */
function carapace() {
  const shell = new T.SphereGeometry(0.5, 24, 16);
  const a = shell.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i),
      y = a.getY(i),
      z = a.getZ(i);
    const rib = 0.955 + 0.044 * Math.cos(32 * x + 3 * z);
    const taper = 1 - 0.65 * z;
    a.setXYZ(i, x * taper, y * taper * rib - 0.19 * z * z, z);
  }
  shell.computeVertexNormals();
  return shell;
}

const shapes = () => ({
  carapace: carapace(),
  duvet: duvet(),
  spike: new T.ConeGeometry(0.5, 1, 8),
  fang: profile(
    [
      [-0.5, 0],
      [-0.5, 0.4],
      [-0.33, 0.5],
      [0.13, 0.31],
      [0.5, 0.008],
    ],
    10,
  ),
  splash: splash(),
  shell: new T.SphereGeometry(0.5, 32, 20),
  sleeve: profile([
    [-0.5, 0],
    [-0.5, 0.32],
    [-0.46, 0.41],
    [-0.39, 0.45],
    [-0.32, 0.42],
    [-0.27, 0.46],
    [-0.14, 0.44],
    [0.08, 0.48],
    [0.18, 0.46],
    [0.23, 0.5],
    [0.3, 0.46],
    [0.36, 0.49],
    [0.46, 0.44],
    [0.5, 0.35],
    [0.5, 0],
  ]),
  jacket: profile(
    [
      [-0.5, 0],
      [-0.5, 0.4],
      [-0.41, 0.44],
      [-0.28, 0.405],
      [-0.19, 0.44],
      [-0.15, 0.42],
      [0.12, 0.48],
      [0.28, 0.5],
      [0.37, 0.47],
      [0.47, 0.36],
      [0.5, 0.29],
      [0.5, 0],
    ],
    24,
  ),
  seal: new T.TorusGeometry(0.45, 0.048, 8, 32),
  lens: new T.SphereGeometry(0.5, 32, 16, 0.43, Math.PI - 0.86, 0.66, 1.8),
  box: new T.BoxGeometry(),
  bevel: new RoundedBoxGeometry(1, 1, 1, 1, 0.095),
  drum: new T.CylinderGeometry(0.5, 0.5, 1, 16),
  sphere: new T.SphereGeometry(0.5, 12, 8),
  ring: new T.TorusGeometry(0.48, 0.02, 6, 40),
  plane: new T.PlaneGeometry(),
});
type Shape = keyof ReturnType<typeof shapes>;

/** Un lote reutilizable por superficie y forma, también para las piezas animadas. */
export class Parts {
  readonly animation = new Animation();
  refresh() {
    return this.materials.refresh();
  }
  private geo = shapes();
  private materials = surfaces();
  private batches = new Map<string, T.InstancedMesh>();
  private transform = new T.Object3D();
  private root = new T.Object3D();
  private tint = new T.Color();
  private dir = new T.Vector3();
  private view = new T.Frustum();
  private clip = new T.Matrix4();
  private bound = new T.Sphere();
  private eye = new T.Vector3();
  private volumes: T.Box3[] = [];
  private up = new T.Vector3(0, 1, 0);

  constructor(private scene: T.Scene) {}

  begin(camera: T.Camera, volumes: T.Box3[]) {
    this.volumes = volumes;
    this.eye.copy(camera.position);
    this.view.setFromProjectionMatrix(this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.batches.forEach((b) => (b.count = 0));
    this.origin();
  }

  origin(x = 0, y = 0, z = 0, angle = 0, scale = 1, roll = 0, pitch = 0, pivot = 0) {
    this.root.position.set(x, y, z);
    this.root.rotation.set(pitch, angle, roll, 'YXZ');
    if (pivot) this.root.translateY(-pivot * scale);
    this.root.scale.setScalar(scale);
    this.root.updateMatrix();
  }

  inView(x: number, y: number, z: number, r: number) {
    this.bound.center.set(x, y, z);
    this.bound.radius = r;
    return (
      this.view.intersectsSphere(this.bound) &&
      (!this.volumes.length || this.volumes.some((box) => box.distanceToPoint(this.bound.center) < r))
    );
  }

  private emit(shape: Shape, material: string, color: number) {
    const p = this.transform;
    p.updateMatrix();
    p.matrix.premultiply(this.root.matrix);
    this.bound.center.setFromMatrixPosition(p.matrix);
    this.bound.radius = Math.max(p.scale.x, p.scale.y, p.scale.z) * this.root.scale.x * 0.88 + 0.32;
    if (!this.view.intersectsSphere(this.bound)) return;
    if (this.volumes.length && !this.volumes.some((box) => box.containsPoint(this.bound.center))) return;
    if (this.eye.distanceToSquared(this.bound.center) > 112) {
      if (shape === 'bevel') shape = 'box';
      if (shape === 'sleeve') shape = 'drum';
      if (shape === 'shell' || shape === 'carapace') shape = 'sphere';
    }
    const key = shape + '/' + material;
    let batch = this.batches.get(key);
    if (!batch || batch.count >= batch.instanceMatrix.count) {
      const prev = batch;
      const n = prev ? prev.count * 2 : 64;
      batch = new T.InstancedMesh(this.geo[shape], this.materials.material(material), n);
      batch.count = 0;
      batch.frustumCulled = false;
      batch.castShadow = shape !== 'plane' && !['light', 'glow', 'shadow', 'deck', 'water'].includes(material);
      batch.receiveShadow = material !== 'light';
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
      batch.setColorAt(0, this.tint);
      if (prev) {
        batch.count = prev.count;
        batch.instanceMatrix.array.set(prev.instanceMatrix.array);
        batch.instanceColor!.array.set(prev.instanceColor!.array);
        this.scene.remove(prev);
        prev.dispose();
      }
      this.batches.set(key, batch);
      this.scene.add(batch);
    }
    batch.setMatrixAt(batch.count, p.matrix);
    batch.setColorAt(batch.count++, this.tint.setHex(color));
  }

  part(
    shape: Shape,
    material: string,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const p = this.transform;
    p.position.set(x, y, z);
    p.rotation.set(rx, ry, rz, 'YXZ');
    p.scale.set(w, h, d);
    this.emit(shape, material, color);
  }

  rod(
    color: number,
    r: number,
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    c: number,
    material = 'alloy',
    shape: Shape = 'drum',
  ) {
    const p = this.transform;
    this.dir.set(a - x, b - y, c - z);
    p.position.set((x + a) / 2, (y + b) / 2, (z + c) / 2);
    p.scale.set(r, this.dir.length(), r);
    p.quaternion.setFromUnitVectors(this.up, this.dir.normalize());
    this.emit(shape, material, color);
  }

  shade(x: number, z: number, w: number, d: number) {
    this.part('plane', 'shadow', 0x000000, x, 0.012, z, w, d, 1, -quarter);
  }

  halo(color: number, x: number, y: number, z: number, w: number, h: number) {
    this.part('plane', 'glow', color, x, y, z, w, h, 1, -0.82);
  }

  finish() {
    this.batches.forEach((b) => {
      b.visible = b.count > 0;
      if (!b.visible) return;
      b.instanceMatrix.clearUpdateRanges();
      b.instanceMatrix.addUpdateRange(0, b.count * 16);
      b.instanceColor!.clearUpdateRanges();
      b.instanceColor!.addUpdateRange(0, b.count * 3);
      b.instanceMatrix.needsUpdate = true;
      b.instanceColor!.needsUpdate = true;
    });
  }

  dispose() {
    this.batches.forEach((b) => b.dispose());
    Object.values(this.geo).forEach((g) => g.dispose());
    this.materials.dispose();
  }
}
