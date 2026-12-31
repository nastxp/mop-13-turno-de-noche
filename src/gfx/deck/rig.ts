import * as T from 'three';
import { library, silhouettes, Skinned, type Finish, type Palette } from './models';

/** Grupos de huesos que pueden seguir clips distintos: correr con las piernas y trabajar con los brazos. */
const enum Zone {
  Lower,
  Upper,
  Fingers,
}
const zoneOf = (bone: string) =>
  /^(raiz|cadera|muslo|espinilla|pie|punta)/.test(bone)
    ? Zone.Lower
    : /^(dedos|yemas|pulgar)/.test(bone)
      ? Zone.Fingers
      : Zone.Upper;

interface Channel {
  bone: number;
  kind: 'position' | 'quaternion' | 'scale';
  zone: Zone;
  at: T.Interpolant;
}
interface Clip {
  duration: number;
  channels: Channel[];
}
const compiled = new WeakMap<Skinned, Map<string, Clip>>();

function clipsOf(model: Skinned) {
  let clips = compiled.get(model);
  if (clips) return clips;
  clips = new Map();
  const index = new Map(model.bones.map((b, i) => [b.name, i]));
  for (const [name, clip] of model.clips) {
    const channels: Channel[] = [];
    for (const track of clip.tracks) {
      const dot = track.name.lastIndexOf('.');
      const bone = index.get(track.name.slice(0, dot));
      if (bone === undefined) continue;
      channels.push({
        bone,
        kind: track.name.slice(dot + 1) as Channel['kind'],
        zone: zoneOf(track.name),
        at: (track as unknown as { createInterpolant(): T.Interpolant }).createInterpolant(),
      });
    }
    clips.set(name, { duration: clip.duration, channels });
  }
  compiled.set(model, clips);
  return clips;
}

const v1 = new T.Vector3(),
  v2 = new T.Vector3(),
  v3 = new T.Vector3(),
  v4 = new T.Vector3();
const twistAngles = new T.Euler(0, 0, 0, 'YXZ');
const q1 = new T.Quaternion(),
  q2 = new T.Quaternion();
const m1 = new T.Matrix4(),
  m2 = new T.Matrix4();

/** Rotación que lleva la dirección y la normal de reposo a las pedidas. */
function turn(out: T.Quaternion, d0: T.Vector3, n0: T.Vector3, d: T.Vector3, n: T.Vector3) {
  m1.makeBasis(d0, n0, v4.crossVectors(d0, n0)).transpose();
  m2.makeBasis(d, n, v4.crossVectors(d, n)).multiply(m1);
  return out.setFromRotationMatrix(m2);
}

/** Copia animable de un personaje. Mezcla clips por zonas y corrige los brazos con cinemática inversa. */
export class Rig {
  readonly group = new T.Group();
  readonly base = new T.Group();
  readonly bones: T.Bone[] = [];
  used = true;
  idle = 0;
  /** Desfase propio para que dos personajes no respiren a la vez. */
  readonly seed = (Rig.made++ * 0.381966) % 1;
  private static made = 0;
  private byName = new Map<string, T.Bone>();
  private skeleton: T.Skeleton;
  private rest: { p: T.Vector3; q: T.Quaternion; s: T.Vector3; world: T.Vector3; turn: T.Quaternion }[];
  private weight: Float32Array;
  private clips: Map<string, Clip>;
  private opaque?: T.SkinnedMesh;
  private glass?: T.SkinnedMesh;
  private outfit = '';
  private colors?: Palette;

  constructor(readonly model: Skinned) {
    const { armature } = model;
    this.base.position.copy(armature.position);
    this.base.quaternion.copy(armature.quaternion);
    this.base.scale.copy(armature.scale);
    this.group.add(this.base);
    const copy = (b: T.Object3D): T.Object3D => {
      const c = b.clone(false);
      this.byName.set(c.name, c as T.Bone);
      for (const child of b.children) if ((child as T.Bone).isBone) c.add(copy(child));
      return c;
    };
    for (const b of model.bones) if (b.parent === armature) this.base.add(copy(b));
    this.bones = model.bones.map((b) => this.byName.get(b.name)!);
    this.skeleton = new T.Skeleton(this.bones, model.inverses);
    this.group.updateMatrixWorld(true);
    this.rest = this.bones.map((b, i) => {
      // La postura de unión manda: el archivo puede guardar los huesos en mitad de un clip.
      const world = m1.copy(model.inverses[i]).invert();
      const p = new T.Vector3(),
        q = new T.Quaternion(),
        s = new T.Vector3();
      const parent = this.bones.indexOf(b.parent as T.Bone);
      m2.copy(parent < 0 ? this.base.matrixWorld : m2.copy(model.inverses[parent]).invert()).invert();
      m2.multiply(world).decompose(p, q, s);
      return {
        p,
        q,
        s,
        world: new T.Vector3().setFromMatrixPosition(world),
        turn: new T.Quaternion().setFromRotationMatrix(world),
      };
    });
    this.weight = new Float32Array(this.bones.length * 3);
    this.clips = clipsOf(model);
  }

  bone(name: string) {
    return this.byName.get(name)!;
  }

  /** Viste al personaje. Solo cambia la malla cuando cambian las prendas o la distancia. */
  wear(finish: Finish, palette: Palette, opaque: string[], glass: string[], far: boolean, only?: RegExp) {
    const key = opaque.join() + '/' + glass.join() + far + (only?.source ?? '');
    if (key === this.outfit && palette === this.colors) return;
    this.colors = palette;
    this.outfit = key;
    const set = (mesh: T.SkinnedMesh | undefined, names: string[], clear: boolean) => {
      const geo = names.length ? this.model.outfit(names, far, only) : undefined;
      if (!geo) {
        if (mesh) mesh.visible = false;
        return mesh;
      }
      if (!mesh) {
        mesh = new T.SkinnedMesh(geo);
        mesh.frustumCulled = false;
        mesh.castShadow = !clear;
        mesh.receiveShadow = !clear;
        mesh.bind(this.skeleton, new T.Matrix4());
        // La cámara directa tiene la capa 1. Los brazos POV no tienen índice alternativo.
        const actor = mesh;
        let saved: T.BufferAttribute | null = null;
        const simplify = () => {
          const proxy = silhouettes.get(actor.geometry);
          if (proxy) { saved = actor.geometry.index; actor.geometry.index = proxy; }
        };
        const restore = () => {
          if (saved) { actor.geometry.index = saved; saved = null; }
        };
        actor.onBeforeShadow = simplify;
        actor.onAfterShadow = restore;
        actor.onBeforeRender = (_r, _s, camera) => { if (!camera.layers.isEnabled(1)) simplify(); };
        actor.onAfterRender = restore;
        this.group.add(mesh);
      }
      // Los brazos recortados de POV no deben salir flotando en el reflejo.
      mesh.layers.set(only ? 1 : 0);
      mesh.geometry = geo;
      mesh.visible = true;
      mesh.material = finish.material(palette, clear, !!only);
      return mesh;
    };
    this.opaque = set(this.opaque, opaque, false);
    this.glass = set(this.glass, glass, true);
  }

  /** Empieza una postura. Después se suman capas con `layer` y se cierra con `settle`. */
  start() {
    this.weight.fill(0);
    this.used = true;
    this.group.position.set(0, 0, 0);
    this.group.quaternion.identity();
    this.group.scale.setScalar(1);
  }

  /** Mezcla un clip en su fase u, de 0 a 1, con un peso por zona. */
  layer(name: string, u: number, lower: number, upper = lower, fingers = upper) {
    const clip = this.clips.get(name);
    if (!clip) return;
    const t = (u - Math.floor(u)) * clip.duration;
    for (const c of clip.channels) {
      const w = c.zone === Zone.Lower ? lower : c.zone === Zone.Upper ? upper : fingers;
      if (w < 0.004) continue;
      const slot = c.bone * 3 + (c.kind === 'position' ? 0 : c.kind === 'quaternion' ? 1 : 2);
      const sum = (this.weight[slot] += w);
      const f = w / sum;
      const r = c.at.evaluate(t) as unknown as number[];
      const b = this.bones[c.bone];
      if (c.kind === 'quaternion') {
        q1.set(r[0], r[1], r[2], r[3]);
        if (f > 0.999) b.quaternion.copy(q1);
        else b.quaternion.slerp(q1, f);
      } else {
        v1.set(r[0], r[1], r[2]);
        const v = c.kind === 'position' ? b.position : b.scale;
        if (f > 0.999) v.copy(v1);
        else v.lerp(v1, f);
      }
    }
  }

  settle() {
    this.bones.forEach((b, i) => {
      const r = this.rest[i];
      if (!this.weight[i * 3]) b.position.copy(r.p);
      if (!this.weight[i * 3 + 1]) b.quaternion.copy(r.q);
      if (!this.weight[i * 3 + 2]) b.scale.copy(r.s);
    });
  }

  /** Giro añadido en ejes del personaje: X inclina hacia delante, Y mira a los lados, Z ladea. */
  twist(name: string, x: number, y: number, z: number) {
    const b = this.byName.get(name);
    if (!b) return;
    b.parent!.getWorldQuaternion(q1);
    q2.setFromEuler(twistAngles.set(x, y, z));
    // Del espacio del personaje al del hueso padre: p⁻¹ · giro · p
    b.quaternion.premultiply(q1).premultiply(q2).premultiply(q1.invert());
  }

  private index(name: string) {
    return this.bones.indexOf(this.byName.get(name)!);
  }

  private setWorld(b: T.Bone, q: T.Quaternion) {
    b.parent!.getWorldQuaternion(q1).invert();
    b.quaternion.copy(q1.multiply(q));
    b.updateMatrixWorld(true);
  }

  /** Cierra una mano en torno a una barra. `axis` es hacia donde mira el pulgar y `fingers` hacia donde sale la palma. */
  grab(side: 'L' | 'R', point: T.Vector3, axis: T.Vector3, fingers: T.Vector3, pole: T.Vector3) {
    const g = side === 'L' ? 1 : -1;
    const ids = ['brazo', 'antebrazo', 'mano'].map((n) => this.index(n + side));
    if (ids[0] < 0) return;
    const [upper, fore, hand] = ids.map((i) => this.bones[i]);
    const [r0, r1, r2] = ids.map((i) => this.rest[i]);
    // Mano: base de reposo (dedos, pulgar, palma) hacia la base del agarre.
    const sin = Math.sin(0.5934),
      cos = Math.cos(0.5934);
    const f0 = new T.Vector3(sin * g, -cos, 0),
      t0 = new T.Vector3(0, 0, 1);
    const t = axis.clone().normalize();
    const f = fingers.clone().addScaledVector(t, -fingers.dot(t)).normalize();
    const n = new T.Vector3().crossVectors(f, t).multiplyScalar(g);
    const wrist = point.clone().addScaledVector(f, -0.078).addScaledVector(n, -0.04);
    // Codo por el teorema del coseno, abierto hacia `pole`.
    const s = upper.getWorldPosition(new T.Vector3());
    const a = r1.world.distanceTo(r0.world),
      b = r2.world.distanceTo(r1.world);
    const reach = new T.Vector3().subVectors(wrist, s);
    const d = Math.min(reach.length(), (a + b) * 0.9985);
    reach.normalize();
    const out = pole.clone().addScaledVector(reach, -pole.dot(reach)).normalize();
    const along = (a * a - b * b + d * d) / (2 * d);
    const off = Math.sqrt(Math.max(0, a * a - along * along));
    const elbow = s.clone().addScaledVector(reach, along).addScaledVector(out, off);
    const tip = s.clone().addScaledVector(reach, d);
    const u0 = v1.subVectors(r1.world, r0.world).normalize().clone(),
      w0 = v2.subVectors(r2.world, r1.world).normalize().clone();
    const n0 = v3.crossVectors(u0, w0).normalize().clone();
    const u = elbow.clone().sub(s).normalize(),
      w = tip.clone().sub(elbow).normalize();
    const hinge = new T.Vector3().crossVectors(u, w).normalize();
    this.setWorld(upper, turn(q2, u0, n0, u, hinge).multiply(r0.turn));
    this.setWorld(fore, turn(q2, w0, n0, w, hinge).multiply(r1.turn));
    this.setWorld(hand, turn(q2, f0, t0, f, t).multiply(r2.turn));
  }

  place(x: number, y: number, z: number, yaw: number, scale = 1, roll = 0, pitch = 0) {
    this.group.position.set(x, y, z);
    this.group.rotation.set(pitch, yaw, roll, 'YXZ');
    this.group.scale.setScalar(scale);
  }

  dispose() {
    this.skeleton.dispose();
    this.group.removeFromParent();
  }

  /** Las prendas se guardan entre turnos. Al cerrar la vista se sueltan de su tarjeta gráfica. */
  release() {
    this.opaque?.geometry.dispose();
    this.glass?.geometry.dispose();
    this.dispose();
  }
}

/** Un esqueleto por actor. Los que dejan de verse se ocultan y se liberan pasados unos segundos. */
export class Rigs {
  private people = new Map<object, Map<string, Rig>>();
  constructor(private scene: T.Scene) {}

  get(id: object, actor: string): Rig | null {
    const model = library.actor(actor);
    if (!model) return null;
    let set = this.people.get(id);
    if (!set) this.people.set(id, (set = new Map()));
    let rig = set.get(actor);
    if (!rig) {
      rig = new Rig(model);
      this.scene.add(rig.group);
      set.set(actor, rig);
    }
    rig.start();
    return rig;
  }

  begin() {
    for (const set of this.people.values()) for (const rig of set.values()) rig.used = false;
  }

  finish() {
    for (const [id, set] of this.people) {
      for (const [name, rig] of set) {
        rig.group.visible = rig.used;
        rig.idle = rig.used ? 0 : rig.idle + 1;
        if (rig.idle < 600) continue;
        rig.dispose();
        set.delete(name);
      }
      if (!set.size) this.people.delete(id);
    }
  }

  dispose() {
    for (const set of this.people.values()) for (const rig of set.values()) rig.release();
    this.people.clear();
  }
}
