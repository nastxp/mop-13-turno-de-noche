import { integrateAxis } from './motion';
import type { Prop } from '../world/ShipMap';

/** Los sprites de un invitado no tienen una instancia local de Crew o Creature. */
export const Expression = { Speaking: 1, Alert: 2, Hurt: 4, Reassured: 8, Angry: 16, Grateful: 32, Cover: 64, Shield: 128, Brace: 256, Focus: 512 } as const;
export type Cue = ['mood', number, number?] | ['bed', number] | ['slip', number, number] | ['hunt', number, number];
export const cues = new WeakMap<object, Cue>();

export function canSleep(p: Pick<Prop, 'kind' | 'spots'>) {
  // Las dos entradas laterales pertenecen a la misma litera.
  return p.kind === 'bed' && p.spots.every((s) => !s.taken);
}
export function isCot(p: Pick<Prop, 'kind'>) {
  return p.kind === 'bed' || p.kind === 'medBed' || p.kind === 'medPod';
}

export function sleepingPlace(actor: object, props: Prop[]) {
  const cue = cues.get(actor);
  return cue?.[0] === 'bed' ? props.find((p) => p.id === cue[1] && isCot(p)) : undefined;
}

/** Cabecero al norte. Medidas en casillas respecto al centro de la cama. */
export function cotLayout(bed: Pick<Prop, 'tx' | 'ty' | 'w' | 'h' | 'kind'>) {
  const medical = bed.kind !== 'bed';
  const surface = medical ? 0.621 : 0.526;
  const pillow = -bed.h * 0.5 + 0.384;
  const scale = 0.923;
  return {
    x: bed.tx + bed.w * 0.5,
    z: bed.ty + bed.h * 0.5,
    surface,
    pillow,
    scale,
    heel: pillow + 1.337 * scale,
    neck: surface + 0.301,
  };
}

export const IMPACT = 0.275;
export const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
export function ease(a: number, b: number, n: number) {
  const u = clamp01((n - a) / (b - a));
  return u * u * (3 - 2 * u);
}

/** La bota patina primero. Tras el golpe, el traje frena contra cubierta.
 * Se divide el intervalo en el instante de impacto, incluso con fotogramas largos. */
export function slideAxis(v: number, elapsed: number, duration: number, dt: number) {
  const glide = Math.max(0, Math.min(dt, duration * IMPACT - elapsed));
  const a = integrateAxis(v, 0, 1.55, glide);
  const b = integrateAxis(a.speed, 0, 8.7, dt - glide);
  return { speed: b.speed, distance: a.distance + b.distance };
}

/** Curvas de una caída sobre la espalda, en tiempo normalizado del incidente.
 * La pelvis cae con aceleración, rebota al contactar y se incorpora en dos apoyos. */
export function slipPose(u: number) {
  const lost = ease(0, 0.15, u);
  const drop = clamp01((u - 0.036) / (IMPACT - 0.036));
  const bounce = Math.sin(Math.PI * clamp01((u - IMPACT) / 0.119));
  const sit = ease(0.53, 0.755, u),
    rise = ease(0.739, 1, u);
  const back = ease(0.047, 0.354, u);
  const settle = ease(0.348, 0.46, u);
  const flail = ease(0, 0.14, u) * (1 - ease(0.19, 0.42, u));
  const tuck = ease(0.51, 0.764, u) * (1 - rise);
  const impact = Math.sin(Math.PI * clamp01((u - IMPACT) / 0.099));
  const hip = 0.629 - 0.406 * drop * drop + 0.055 * bounce + 0.406 * rise;
  const pitch = -1.42 * back + 0.063 * settle + 1.357 * sit + 0.43 * tuck;
  const flat = lost * (1 - rise);
  const side = Math.sin(Math.PI * clamp01(u / 0.57));
  const kick = lost * (1 - ease(0.17, 0.43, u));
  const eye = hip + Math.cos(pitch) * 0.706;
  return {
    hip,
    pitch,
    flat,
    kick,
    flail,
    tuck,
    bounce,
    impact,
    side,
    eye,
    roll: 0.109 * side - 0.05 * impact - 0.06 * tuck,
    look: 0.205 * back * (1 - sit) - 0.187 * tuck - 0.063 * impact,
  };
}

export const Hunt = {
  Threat: 1,
  Windup: 2,
  Pounce: 4,
  Bite: 8,
  Stunned: 16,
  Frozen: 32,
  Dead: 64,
  Eating: 128,
  Skidding: 256,
  Listening: 512,
  Impact: 1024,
  FromLeft: 2048,
  Stalking: 4096,
  Armored: 8192,
  Exposed: 16384,
  Ram: 32768,
} as const;
