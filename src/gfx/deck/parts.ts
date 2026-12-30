import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Animation } from './motion';
import { surfaces } from './surfaces';
import { Finish, library, type Palette } from './models';
import { Rigs } from './rig';
import { Motes } from './effects';

export const dark = 0x18232e,
  steel = 0x718698,
  trim = 0xb5c4c6;
export const cyan = 0x8df8ff,
  amber = 0xffaa24,
  red = 0xff3622;
export const quarter = Math.PI / 2;

const shapes = () => ({
  seal: new T.TorusGeometry(0.45, 0.048, 8, 32),
  box: new T.BoxGeometry(),
  bevel: new RoundedBoxGeometry(1, 1, 1, 1, 0.095),
  drum: new T.CylinderGeometry(0.5, 0.5, 1, 32),
  ring: new T.TorusGeometry(0.48, 0.02, 6, 40),
  // Haz flexible entre dos anclajes a cuatro metros. Se instancia por tramo.
  cable: new T.TubeGeometry(new T.CatmullRomCurve3([
    new T.Vector3(-2, 0, 0), new T.Vector3(-1, -0.084, 0.04),
    new T.Vector3(0, -0.114, -0.032), new T.Vector3(1, -0.073, 0.016), new T.Vector3(2, 0, 0),
  ]), 24, 0.022, 8),
  plane: new T.PlaneGeometry(),
});
type Shape = keyof ReturnType<typeof shapes>;

/** Un lote reutilizable por modelo o por forma auxiliar, también para las piezas animadas. */
export class Parts {
  readonly animation = new Animation();
  readonly finishes = new Finish();
  readonly rigs: Rigs;
  readonly motes: Motes;
  /** Colores del casco actual: borde y franja. */
  palette: Palette = {};
  /** Cambia los colores del casco. Los lotes ya creados pasan al material nuevo. */
  repaint(palette: Palette) {
    this.palette = palette;
    this.batches.forEach((b, key) => {
      if (key.includes('|')) b.material = this.finishes.material(palette, key.includes('|v'));
    });
  }
  refresh() {
    return this.finishes.refresh();
  }
  private geo = shapes();
  private materials = surfaces();
  readonly telemetry = this.materials.telemetry;
  private batches = new Map<string, T.InstancedMesh>();
  private changed = new Set<T.InstancedMesh>();
  private mainCamera?: T.Camera;
  private transform = new T.Object3D();
  private root = new T.Object3D();
  private tint = new T.Color();
  private view = new T.Frustum();
  private clip = new T.Matrix4();
  private bound = new T.Sphere();
  private eye = new T.Vector3();
  private volumes: T.Box3[] = [];

  constructor(private scene: T.Scene) {
    this.rigs = new Rigs(scene);
    this.motes = new Motes(scene);
  }

  begin(camera: T.Camera, volumes: T.Box3[], focusX = camera.position.x, focusZ = camera.position.z) {
    // Solo la cámara principal dibuja el suelo y los efectos ópticos.
    camera.layers.enable(1);
    this.mainCamera = camera;
    this.changed.clear();
    this.volumes = volumes;
    this.eye.set(focusX, 1, focusZ);
    this.view.setFromProjectionMatrix(this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.batches.forEach((b) => (b.count = 0));
    this.rigs.begin();
    this.motes.begin();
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

  /** Distancia al foco del juego, independiente de la altura de la cámara de cubierta. */
  far(x: number, y: number, z: number, reach = 10) {
    return (this.eye.x - x) ** 2 + (this.eye.y - y) ** 2 + (this.eye.z - z) ** 2 > reach * reach;
  }

  /** El ojo virtual del reflejo conserva X y Z. El núcleo opaco tapa la cara opuesta en las dos pasadas. */
  faces(x: number, z: number, nx: number, nz: number) {
    const eye = this.mainCamera!.position;
    return (eye.x - x) * nx + (eye.z - z) * nz > -0.5;
  }

  /** Añade una copia de un modelo de Blender, con su color principal y el de sus luces. */
  model(
    name: string,
    color: number,
    light: number,
    x: number,
    y: number,
    z: number,
    ry = 0,
    sx = 1,
    sy = sx,
    sz = sx,
    rx = 0,
    rz = 0,
  ) {
    const p = this.transform;
    p.position.set(x, y, z);
    p.rotation.set(rx, ry, rz, 'YXZ');
    p.scale.set(sx, sy, sz);
    this.put(name, color, light);
  }

  /** Igual que `model`, con la orientación ya resuelta: herramientas que siguen a las manos. */
  held(name: string, color: number, light: number, at: T.Vector3, turn: T.Quaternion, scale = 1) {
    const p = this.transform;
    p.position.copy(at);
    p.quaternion.copy(turn);
    p.scale.setScalar(scale);
    this.put(name, color, light);
  }

  /** Lleva un punto del origen actual a coordenadas de la nave. */
  world(v: T.Vector3) {
    return v.applyMatrix4(this.root.matrix);
  }

  private put(name: string, color: number, light: number) {
    const solid = library.solid(name);
    if (!solid) return;
    const p = this.transform;
    p.updateMatrix();
    p.matrix.premultiply(this.root.matrix);
    const ball = (solid.opaque ?? solid.glass)!.boundingSphere!;
    this.bound.center.copy(ball.center).applyMatrix4(p.matrix);
    this.bound.radius = ball.radius * Math.max(p.scale.x, p.scale.y, p.scale.z) * this.root.scale.x + 0.1;
    // Un objeto fuera de cuadro todavía puede proyectar su sombra dentro.
    if (!this.view.intersectsSphere(this.bound)) return;
    if (this.volumes.length && !this.volumes.some((box) => box.distanceToPoint(this.bound.center) < 0.05)) return;
    const c = this.bound.center;
    // Los LED y los cristales del mamparo no cambian de malla en mitad del encuadre.
    const fixed = name === 'aplique' || name === 'plafon' || name.startsWith('tapa_');
    const far = !fixed && this.far(c.x, c.y, c.z, name.startsWith('muro') ? 7.5 : 5);
    if (solid.opaque) this.copy(name, far ? (solid.opaqueFar ?? solid.opaque) : solid.opaque, false, far, color, light);
    if (solid.glass) this.copy(name, far ? (solid.glassFar ?? solid.glass) : solid.glass, true, far, color, light);
  }

  private copy(name: string, geometry: T.BufferGeometry, glass: boolean, far: boolean, color: number, light: number) {
    const key = name + (glass ? '|v' : '|') + (far ? '~' : '');
    let batch = this.batches.get(key);
    if (!batch || batch.count >= batch.instanceMatrix.count) {
      const prev = batch;
      const n = prev ? prev.count * 2 : 16;
      const geo = new T.BufferGeometry();
      for (const a in geometry.attributes) geo.setAttribute(a, geometry.attributes[a]);
      geo.setIndex(geometry.index);
      const second = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage);
      geo.setAttribute('aSecond', second);
      batch = new T.InstancedMesh(geo, this.finishes.material(this.palette, glass), n);
      batch.count = 0;
      batch.frustumCulled = false;
      // La caja de cada mamparo ya proyecta su silueta. No repetir sus miles de tornillos en la sombra.
      batch.castShadow = !glass && !/^(suelo|canal|techo|muroalto|muro|tapa)_/.test(name);
      batch.receiveShadow = !glass;
      if (name.startsWith('suelo_') || name.startsWith('tapa_')) batch.layers.set(1);
      const proxy = !far && (glass ? library.solid(name)?.glassFar : library.solid(name)?.opaqueFar);
      if (proxy && proxy.index && proxy.getAttribute('position') === geometry.getAttribute('position')) {
        // Los dos índices de Blender usan los mismos vértices. Solo se reduce el trabajo en
        // la sombra y en la imagen desenfocada del metal. La vista principal conserva su malla.
        const restore = () => { geo.index = geometry.index; };
        batch.onBeforeShadow = () => { geo.index = proxy.index; };
        batch.onAfterShadow = restore;
        batch.onBeforeRender = (_r, _s, camera) => {
          geo.index = camera === this.mainCamera ? geometry.index : proxy.index;
        };
        batch.onAfterRender = restore;
      }
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
      batch.setColorAt(0, this.tint);
      if (glass) batch.renderOrder = 2;
      if (prev) {
        batch.count = prev.count;
        batch.instanceMatrix.array.set(prev.instanceMatrix.array);
        batch.instanceColor!.array.set(prev.instanceColor!.array);
        second.array.set(prev.geometry.getAttribute('aSecond').array);
        this.scene.remove(prev);
        this.release(prev);
      }
      this.batches.set(key, batch);
      this.scene.add(batch);
    }
    this.instance(batch, color, light);
  }

  /** Compara en la misma precisión de los atributos para no reenviar lotes inmóviles. */
  private instance(batch: T.InstancedMesh, color: number, light?: number) {
    const i = batch.count++;
    const m = this.transform.matrix.elements;
    const previous = batch.instanceMatrix.array;
    let update = false;
    for (let j = 0; j < 16; ++j) {
      if (previous[i * 16 + j] === Math.fround(m[j])) continue;
      batch.setMatrixAt(i, this.transform.matrix);
      update = true;
      break;
    }
    if (this.tintAt(batch.instanceColor!, i, color)) update = true;
    if (light !== undefined && this.tintAt(batch.geometry.getAttribute('aSecond') as T.BufferAttribute, i, light))
      update = true;
    if (update) this.changed.add(batch);
  }

  private tintAt(attribute: T.BufferAttribute, i: number, hex: number) {
    const c = this.tint.setHex(hex);
    if (attribute.getX(i) === Math.fround(c.r) && attribute.getY(i) === Math.fround(c.g) &&
        attribute.getZ(i) === Math.fround(c.b)) return false;
    attribute.setXYZ(i, c.r, c.g, c.b);
    return true;
  }

  /** Suelta los datos por copia, no los vértices que comparten otros lotes. */
  private release(batch: T.InstancedMesh) {
    for (const a of ['position', 'normal', 'uv', 'color', '_surf']) batch.geometry.deleteAttribute(a);
    batch.geometry.setIndex(null);
    batch.geometry.dispose();
    batch.dispose();
  }

  private emit(shape: Shape, material: string, color: number) {
    const p = this.transform;
    p.updateMatrix();
    p.matrix.premultiply(this.root.matrix);
    this.bound.center.setFromMatrixPosition(p.matrix);
    this.bound.radius = Math.max(p.scale.x, p.scale.y, p.scale.z) * this.root.scale.x * 0.88 + 0.32;
    if (!this.view.intersectsSphere(this.bound)) return;
    if (this.volumes.length && !this.volumes.some((box) => box.containsPoint(this.bound.center))) return;
    if (shape === 'bevel' && this.eye.distanceToSquared(this.bound.center) > 112) shape = 'box';
    const key = shape + '/' + material;
    let batch = this.batches.get(key);
    if (!batch || batch.count >= batch.instanceMatrix.count) {
      const prev = batch;
      const n = prev ? prev.count * 2 : 64;
      batch = new T.InstancedMesh(this.geo[shape], this.materials.material(material), n);
      batch.count = 0;
      batch.frustumCulled = false;
      batch.castShadow = shape !== 'plane' && !['light', 'glow', 'shadow'].includes(material);
      batch.receiveShadow = material !== 'light';
      if (['shadow', 'glow', 'stencil'].includes(material)) batch.layers.set(1);
      if (material === 'shadow') batch.renderOrder = -3;
      if (material === 'glow') batch.renderOrder = 4;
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
    this.instance(batch, color);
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

  shade(x: number, z: number, w: number, d: number) {
    this.part('plane', 'shadow', 0x000000, x, 0.012, z, w, d, 1, -quarter);
  }

  halo(color: number, x: number, y: number, z: number, w: number, h: number) {
    this.part('plane', 'glow', color, x, y, z, w, h, 1, -0.82);
  }

  finish() {
    this.batches.forEach((b) => {
      b.visible = b.count > 0;
      if (!b.visible || !this.changed.has(b)) return;
      b.instanceMatrix.clearUpdateRanges();
      b.instanceMatrix.addUpdateRange(0, b.count * 16);
      b.instanceColor!.clearUpdateRanges();
      b.instanceColor!.addUpdateRange(0, b.count * 3);
      b.instanceMatrix.needsUpdate = true;
      b.instanceColor!.needsUpdate = true;
      const second = b.geometry.getAttribute('aSecond') as T.InstancedBufferAttribute | undefined;
      if (!second) return;
      second.clearUpdateRanges();
      second.addUpdateRange(0, b.count * 3);
      second.needsUpdate = true;
    });
    this.rigs.finish();
    this.motes.finish(this.animation.time);
  }

  dispose() {
    this.batches.forEach((b, key) => (key.includes('|') ? this.release(b) : b.dispose()));
    Object.values(this.geo).forEach((g) => g.dispose());
    this.materials.dispose();
    this.rigs.dispose();
    this.motes.dispose();
    this.finishes.dispose();
  }
}
