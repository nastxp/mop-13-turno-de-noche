import { Matrix4, Quaternion, Vector3, MathUtils, type Bone } from 'three';
import type { Pose } from './motion';
import type { Rig } from './rig';

// La evaluación de cada pierna es síncrona. No se crean vectores por personaje y fotograma.
const hip = new Vector3(), knee = new Vector3(), ankle = new Vector3();
const axis = new Vector3(), bend = new Vector3(), target = new Vector3();
const upper = new Vector3(), lower = new Vector3(), nextKnee = new Vector3();
const qHip = new Quaternion(), qKnee = new Quaternion(), qBoot = new Quaternion(), delta = new Quaternion();
const rotation = new Matrix4();
const world = (b: Bone, q: Quaternion) => q.setFromRotationMatrix(rotation.extractRotation(b.matrixWorld));

/** Solución de dos segmentos que conserva el plano de flexión y la orientación de la suela. */
export function solveLeg(thigh: Bone, shin: Bone, boot: Bone, dx: number, dy: number, dz: number) {
  // El llamador ya actualizó la rama desde la raíz hasta la bota.
  hip.setFromMatrixPosition(thigh.matrixWorld);
  knee.setFromMatrixPosition(shin.matrixWorld);
  ankle.setFromMatrixPosition(boot.matrixWorld);
  const a = upper.subVectors(knee, hip).length(), b = lower.subVectors(ankle, knee).length();
  target.set(dx, dy, dz).add(ankle);
  const reach = axis.subVectors(target, hip).length();
  if (reach < .001 || Math.min(a, b) < .001) return;
  axis.multiplyScalar(1 / reach);
  const d = MathUtils.clamp(reach, Math.abs(a - b) + .0001, a + b - .0001);
  // Girar el plano original hacia el nuevo objetivo evita invertir una rodilla casi estirada.
  const old = bend.subVectors(ankle, hip).normalize();
  delta.setFromUnitVectors(old, axis);
  const along = upper.dot(old);
  bend.multiplyScalar(-along).add(upper).applyQuaternion(delta);
  if (bend.lengthSq() < 1e-8) return;
  const h = (a * a + d * d - b * b) / (2 * d);
  nextKnee.copy(axis).multiplyScalar(h).addScaledVector(bend.normalize(), Math.sqrt(Math.max(0, a * a - h * h)));
  target.copy(axis).multiplyScalar(d).sub(nextKnee);
  world(thigh, qHip);
  world(shin, qKnee);
  world(boot, qBoot);
  qHip.premultiply(delta.setFromUnitVectors(upper.normalize(), nextKnee.normalize()));
  qKnee.premultiply(delta.setFromUnitVectors(lower.normalize(), target.normalize()));
  thigh.quaternion.copy(world(thigh.parent! as Bone, delta).invert()).multiply(qHip);
  shin.quaternion.copy(qHip.invert()).multiply(qKnee);
  boot.quaternion.copy(qKnee.invert()).multiply(qBoot);
}

/** El clip correr de traje.py apoya cada pie durante el 36 % de la zancada. */
export class Footing {
  private side = '';
  private x = 0;
  private z = 0;
  private last = -1;
  update(rig: Rig, pose: Pose, phase: number, scale: number, time: number) {
    const cycle = (phase + .75) % 1;
    const contact = cycle % .5;
    if (!scale || pose.weight < .15 || pose.float > .012 || Math.abs(pose.roll) > .015 || contact >= .36) {
      this.side = '';
      return;
    }
    const side = cycle < .5 ? 'L' : 'R';
    const boot = rig.bone('pie' + side), thigh = rig.bone('muslo' + side), shin = rig.bone('espinilla' + side);
    if (!boot || !thigh || !shin) return;
    boot.updateWorldMatrix(true, false);
    ankle.setFromMatrixPosition(boot.matrixWorld);
    const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw);
    const x = pose.x + scale * (ankle.x * c + ankle.z * s);
    const z = pose.z + scale * (ankle.z * c - ankle.x * s);
    const gap = Math.hypot(x - this.x, z - this.z);
    const plant = this.side !== side || time - this.last > .15 || gap > .32;
    this.last = time;
    if (plant) {
      this.side = side;
      this.x = x;
      this.z = z;
      return;
    }
    // Al pasar del talón a la puntera la bota puede rodar libremente.
    const influence = MathUtils.smoothstep(contact, 0, .055) * (1 - MathUtils.smoothstep(contact, .23, .36))
      * MathUtils.smoothstep(pose.weight, .15, .82);
    const strength = influence * Math.min(1, .095 / Math.max(gap, .001)) / scale;
    const dx = (this.x - x) * strength, dz = (this.z - z) * strength;
    const dy = MathUtils.clamp(.115 - ankle.y, -.012, .025) * influence;
    if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > .0001)
      solveLeg(thigh, shin, boot, dx * c - dz * s, dy, dz * c + dx * s);
  }
}
