import * as T from 'three';
import { cotLayout, slipPose, Expression } from '../../core/posture';
import { playerLook, type HatStyle, type ProfessionId } from '../../data/crew';
import type { Player } from '../../entities/Player';
import type { Prop } from '../../world/ShipMap';
import { blend } from '../../core/motion';
import type { Pose } from './motion';
import type { Rig } from './rig';
import { saves } from '../../systems/SaveManager';
import { Footing } from './footing';
import { library, Paint, type Palette } from './models';
import { Mote } from './effects';
import { linen } from './ship';
import { Parts, quarter, amber, cyan, red } from './parts';

const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const UP = V(0, 1, 0);

export function uniformTint(uniform: string) {
  return uniform === 'amarillo' ? 0xf2ac22 : parseInt(playerLook(uniform).top.slice(1), 16);
}

/** Ropa, accesorios y colores de una persona. */
export interface Look {
  body: string[];
  pack: string[];
  glass: string[];
  palette: Palette;
}

const pearl = 0xe9ebe6;
/** Color de cada sombrero del vestuario. La cresta usa el tono del uniforme. */
const hats: Partial<Record<HatStyle, number>> = {
  captain: 0xf4f4ee,
  chef: 0xffffff,
  hardhat: 0xffb21e,
  helmet: 0x4d6e46,
  sunhat: 0xf0dc9c,
  medic: 0xffffff,
  beanie: 0xc4502f,
  alien: 0x7ad88a,
};
const heroes = new Map<string, Look>();

export function heroLook(uniform: string, hat: string) {
  const key = uniform + '/' + hat;
  let look = heroes.get(key);
  if (!look) {
    const color = uniformTint(uniform);
    const topping = hats[hat as HatStyle];
    look = {
      body: [uniform === 'eclipse' || uniform === 'brasa' ? 'cuerpo_eclipse' : 'cuerpo', 'dorsal', 'casco_mop', topping === undefined ? 'cresta' : 'gorro_' + hat],
      pack: ['mochila'],
      glass: [],
      palette: {
        [Paint.Uniform]: color,
        [Paint.Accent]: uniform === 'brasa' ? 0xf6a849 : uniform === 'abisal' ? 0x112f41 : uniform === 'eclipse' ? 0x38536b : pearl,
        [Paint.Skin]: 0xe9b08a,
        [Paint.Hair]: 0x4a2f20,
        [Paint.Hat]: topping ?? color,
        [Paint.Light]: uniform === 'brasa' ? 0xffdf85 : uniform === 'abisal' ? 0x71ffcc : uniform === 'eclipse' ? 0xffb345 : 0x7df0ff,
        [Paint.Helmet]: uniform === 'eclipse' ? 0x244057 : color,
      },
    };
    heroes.set(key, look);
  }
  return look;
}

// Uniforme, acento, casco, piel, pelo, gorro y piezas de cara y cabeza.
type Row = [number, number, number, number, number, number, string];
const crew: Record<ProfessionId, Row> = {
  capitan: [0x2f4a9a, 0xffd23f, 0xeef0ea, 0xe8b48c, 0x8d8a86, 0xffffff, 'cara barba pelo_corto gorro_captain'],
  cientifica: [0xe6ecf2, 0x4ff0ff, 0xe6ecf2, 0xc98d63, 0x3a2418, 0x3a2418, 'cara pelo_mono gafas'],
  ingeniero: [0xe8762c, 0xffd23f, 0xf0a030, 0xd9a077, 0x4a2f1c, 0xffc32e, 'cara pelo_corto bigote gorro_hardhat'],
  cocinero: [0xf4f4f8, 0xff4d5a, 0xf4f4f8, 0xf2c49b, 0x2e2018, 0xffffff, 'cara bigote pelo_corto gorro_chef'],
  turista: [0xff5d9e, 0x3ac6c6, 0xff86b6, 0xf5c7a8, 0xe8c35a, 0xf5e6a8, 'cara pelo_largo gafas gorro_sunhat'],
  inspector: [0x6e7286, 0xd8dcea, 0x8b90a6, 0xe3b495, 0x2a2a35, 0x2a2a35, 'cara pelo_tupe gafas'],
  medica: [0xe8f4f8, 0xff4d5a, 0xf4f8f8, 0xa8714c, 0x1c1418, 0xffffff, 'cara pelo_largo gorro_medic'],
  seguridad: [0x4a6a44, 0x5c7a52, 0x55784c, 0xd49a70, 0x2a2016, 0x3e5a3a, 'cara pelo_corto gorro_helmet'],
  diplomatico: [0x8a4ad8, 0xffd23f, 0x9a62e0, 0x7ad88a, 0x3a9a5a, 0x7ad88a, 'cara_alien gorro_alien'],
  paranoico: [0x8a8a7a, 0xc8a020, 0x9a9a88, 0xe8c0a0, 0x8a7a6a, 0xc8a020, 'cara pelo_corto gafas gorro_beanie'],
  contrabandista: [0x4a3e52, 0x8a5a2e, 0x5a5064, 0xb8865c, 0x14101c, 0x3a3a4a, 'cara barba pelo_corto gorro_beanie'],
  robot: [0x7a86ad, 0x4ff0ff, 0x7a86ad, 0x9aa4c0, 0x56618a, 0x56618a, 'cabeza_robot'],
};
const crewLooks = new Map<ProfessionId, Look>();

export function crewLook(role: ProfessionId) {
  let look = crewLooks.get(role);
  if (!look) {
    const [uniform, accent, helmet, skin, hair, hat, parts] = crew[role];
    const bare = role === 'robot';
    look = {
      body: ['cuerpo', 'pantalla', ...(bare ? [] : ['casco']), ...parts.split(' ')],
      pack: ['mochila'],
      glass: bare ? [] : ['casco_vidrio'],
      palette: {
        [Paint.Uniform]: uniform,
        [Paint.Accent]: accent,
        [Paint.Skin]: skin,
        [Paint.Hair]: hair,
        [Paint.Hat]: hat,
        [Paint.Light]: 0x7df0ff,
        [Paint.Helmet]: helmet,
      },
    };
    crewLooks.set(role, look);
  }
  return look;
}

function dressed(k: Parts, id: object, look: Look, x: number, y: number, z: number, pack = true) {
  const rig = k.rigs.get(id, 'traje');
  rig?.wear(k.finishes, look.palette, pack ? [...look.body, ...look.pack] : look.body, look.glass, k.far(x, y + 0.8, z));
  return rig;
}

/** Transiciones suaves entre andar, trabajar y salir corriendo con los brazos en alto. */
class Mood {
  readonly feet = new Footing();
  work = 0;
  panic = 0;
  gaze = 0;
  hips = 0;
  voice = 0;
  alert = 0;
  irritation = 0;
  cover = 0;
  shield = 0;
  brace = 0;
  focus = 0;
  turn = 0;
  hurt = 0;
  calm = 0;
  update(work: boolean, panic: boolean, dt: number) {
    const f = dt ? blend(11, dt) : 1;
    this.work += (Number(work) - this.work) * f;
    this.panic += (Number(panic) - this.panic) * f;
  }
}
const moods = new WeakMap<Pose, Mood>();

const wrap = (u: number) => u - Math.floor(u);

/** Postura de pie: respiración, zancada, trabajo, pánico, ingravidez y desmayo. */
function stand(k: Parts, rig: Rig, pose: Pose, working: boolean, scared: boolean, attention = 0, scale = 0) {
  let mood = moods.get(pose);
  if (!mood) moods.set(pose, (mood = new Mood()));
  mood.update(working, scared, k.animation.dt);
  const t = k.animation.time;
  const free = Math.min(1, pose.float * 2.8);
  const limp = Math.min(1, Math.abs(pose.roll) / quarter);
  const run = pose.weight * (1 - free);
  // Marcha atrás y de lado: la cadera se orienta al paso y el torso sigue mirando al frente.
  const speed = Math.hypot(pose.along, pose.across);
  let way = speed > 0.05 ? Math.atan2(pose.across, pose.along) : 0;
  const phase = wrap(pose.legCycle());
  const back = pose.backwards;
  if (back) way -= Math.sign(way) * Math.PI;
  const aim = Math.max(-1.05, Math.min(1.05, way)) * run * Math.min(1, speed * 2);
  mood.hips += (aim - mood.hips) * (k.animation.dt ? blend(15, k.animation.dt) : 1);
  const hips = mood.hips * (1 - limp);
  const idle = wrap(t / 4 + rig.seed);
  const calm = (1 - mood.work) * (1 - mood.panic),
    up = 1 - limp;
  rig.layer('reposo', idle, up * (1 - free) * (1 - run), up * (1 - free) * (1 - run) * calm);
  rig.layer('correr', phase, up * run, up * run * calm);
  rig.layer('flotar', wrap(t / 4.6 + rig.seed), up * free, up * free * calm);
  rig.layer('trabajar', wrap(t / 2.4 + rig.seed), 0, up * mood.work * (1 - mood.panic));
  rig.layer('panico', wrap(t / 0.8 + rig.seed), 0, up * mood.panic);
  rig.layer('derrota', 0, limp);
  rig.settle();
  if (Math.abs(hips) > 0.01) {
    rig.twist('cadera', 0, hips, 0);
    rig.twist('espalda', 0, -hips, 0);
  }
  mood.feet.update(rig, pose, phase, scale, t);
  // La atención se reparte entre cuello y torso. Pánico, trabajo y caída tienen prioridad.
  mood.gaze += (attention - mood.gaze) * blend(8, k.animation.dt);
  const turn = mood.gaze * calm * up * (1 - 0.48 * run);
  if (Math.abs(turn) > 0.001) {
    rig.twist('pecho', 0, turn * 0.19, 0);
    rig.twist('cabeza', 0, turn * 0.81, -turn * 0.065);
  }
  if (up > .5) {
    const balance = up * (1 - free) * (1 - .55 * mood.work);
    const pitch = pose.leanForward * balance;
    const bank = pose.leanSide * balance;
    rig.twist('espalda', pose.along * .07 * run + pitch * .21, 0, -pose.across * .05 * run - bank * .19);
    // El casco mira hacia la curva antes que el torso y compensa la frenada.
    if (Math.abs(bank) + Math.abs(pitch) + Math.abs(pose.lookAhead) > .005)
      rig.twist('cabeza', -.10 * pitch, .31 * pose.lookAhead * calm * balance, .095 * bank);
  }
}

function blink(rig: Rig, t: number, closed: boolean) {
  const eyes = rig.bone('ojos');
  if (eyes) eyes.scale.y *= closed || wrap(t * 0.23 + rig.seed) < 0.028 ? 0.12 : 1;
}

/** Gestos aditivos sobre el ciclo de marcha. El cliente recibe el mismo estado que el anfitrión. */
function express(rig: Rig, m: Mood, flags: number, t: number, dt: number, bearing: number) {
  const f = dt ? blend(10, dt) : 1;
  m.voice += (Number(!!(flags & Expression.Speaking)) - m.voice) * f;
  m.alert += (Number(!!(flags & Expression.Alert)) - m.alert) * f;
  m.hurt += (Number(!!(flags & Expression.Hurt)) - m.hurt) * f;
  m.irritation += (Number(!!(flags & Expression.Angry)) - m.irritation) * f;
  m.calm += (Number(!!(flags & (Expression.Reassured | Expression.Grateful))) - m.calm) * f;
  m.cover += (Number(!!(flags & Expression.Cover)) - m.cover) * f;
  m.shield += (Number(!!(flags & Expression.Shield)) - m.shield) * f;
  m.brace += (Number(!!(flags & Expression.Brace)) - m.brace) * f;
  m.focus += (Number(!!(flags & Expression.Focus)) - m.focus) * f;
  if (m.irritation + m.alert + m.voice + m.calm + m.hurt + m.cover + m.focus + m.brace + m.shield < .005) return;
  // El cuello inicia la mirada. Para mirar atrás mantiene el hombro elegido
  // aunque la dirección cruce el corte de +π a −π entre dos muestras.
  let angle = Math.atan2(Math.sin(bearing),Math.cos(bearing));
  if (Math.abs(angle)>2.58 && Math.abs(m.turn)>.35) angle=Math.sign(m.turn)*Math.abs(angle);
  m.turn += (T.MathUtils.clamp(angle,-1.13,1.13)-m.turn)*f;
  const turn = m.turn*m.focus*(1-.5*m.work);
  const free = (1-m.work)*(1-.73*m.panic)*(1-m.cover);
  const shield = m.shield*free;
  const brace = m.brace*free;
  rig.twist('cabeza',.17*shield,.74*turn,-.055*turn-.16*shield);
  rig.twist('pecho',.09*shield-.15*brace,.26*turn,-.13*brace*turn);
  rig.twist('brazoL',-1.11*shield-.43*brace,.27*shield,.24*shield+.59*brace);
  rig.twist('antebrazoL',-1.13*shield-.47*brace,-.55*shield,-.42*shield);
  rig.twist('brazoR',-.25*brace,0,-.52*brace);
  rig.twist('antebrazoR',-.39*brace,0,0);
  const beat = t + rig.seed * 5, syllable = Math.max(0, .54 + .37 * Math.sin(beat * 24) + .24 * Math.sin(beat * 17));
  const mouth = rig.bone('labios');
  if (mouth) mouth.scale.y *= 1 + m.voice * syllable * 2.45 + m.alert * .47;
  if (m.irritation > .01) {
    rig.twist('cabeza',-.12*m.irritation,Math.sin(beat*7.5)*.11*m.irritation,0);
    rig.twist('brazoR',-.18*m.irritation,0,.24*m.irritation);
  }
  if (m.cover > .01) {
    const signal = m.cover * (1 - m.panic);
    rig.twist('pecho', .065 * signal, -.18 * signal, .04 * signal);
    rig.twist('brazoR', -1.08 * signal, 0, -.38 * signal);
    rig.twist('antebrazoR', -.82 * signal, .23 * signal * Math.sin(beat * 12), 0);
  }
  const brow = -.40*m.irritation + m.alert * .27 + m.hurt * .24 - m.calm * .12;
  rig.twist('cejaL', 0, 0, brow + .18 * m.voice * syllable);
  rig.twist('cejaR', 0, 0, -brow - .08 * m.voice);
  const nod = m.voice * .082 * Math.sin(beat * 6.4) + m.calm * .067 * Math.sin(beat * 4);
  rig.twist('cabeza', nod + .18 * m.hurt - .09 * m.alert, .18 * (1-m.focus) * m.alert * Math.sin(beat * 4.3), .09 * m.calm);
  rig.twist('pecho', .17 * m.hurt + .04 * m.alert, .05 * nod, -.09 * m.hurt);
  const guard = (1 - m.shield) * (1 - m.brace) * (1 - m.panic) * (1 - m.work) * Math.max(m.alert * .6, m.hurt, .52 * m.voice);
  rig.twist('brazoL', -.41 * guard, .15 * guard, -.09 * guard);
  rig.twist('antebrazoL', -.82 * guard, -.27 * guard, -.18 * guard);
}

export function crewmate(k: Parts, id: object, role: ProfessionId, pose: Pose, frame: number, tilt: number, watch?: Pose, flags = 0, bearing?: number) {
  const h = pose.float;
  const y = h + 0.2 * Math.sin(Math.abs(pose.roll));
  const rig = dressed(k, id, crewLook(role), pose.x, y, pose.z);
  if (!rig) return;
  let attention = 0;
  if (watch && frame < 5 && !(flags & Expression.Focus)) {
    const dx = watch.x - pose.x, dz = watch.z - pose.z;
    const bearing = Math.atan2(dx, dz) - pose.yaw;
    const angle = Math.atan2(Math.sin(bearing), Math.cos(bearing));
    // Evita giros cuando alguien pasa por detrás o se solapan los dos personajes.
    const distance = Math.hypot(dx, dz);
    if (distance > 0.28)
      attention = T.MathUtils.clamp(angle, -0.96, 0.96) * (1 - T.MathUtils.smoothstep(Math.abs(angle), 1.15, 1.93))
        * (1 - T.MathUtils.smoothstep(distance, 1.8, 3.4));
  }
  stand(k, rig, pose, frame === 5 || frame === 6, frame === 7 || frame >= 10, attention,
    !tilt && !k.far(pose.x, .8, pose.z, 7) ? .94 : 0);
  if (frame !== 8 && frame !== 9) express(rig, moods.get(pose)!, flags, k.animation.time, k.animation.dt,
    bearing === undefined ? 0 : bearing / 1000 - pose.yaw);
  blink(rig, k.animation.time, frame === 8 || frame === 9);
  rig.place(pose.x, y, pose.z, pose.yaw, 0.94, pose.roll + tilt * 0.53, -h * 0.3);
}

/** El casco se apoya en la almohada. La mochila y las herramientas se quitan para dormir. */
export function rest(k: Parts, id: object, bed: Prop, look: Look) {
  const b = cotLayout(bed);
  const rig = dressed(k, id, look, b.x, b.surface, b.z, false);
  if (!rig) return;
  const breath = wrap(k.animation.time / 3.7 + rig.seed);
  rig.layer('dormir', breath, 1);
  rig.settle();
  blink(rig, 0, true);
  rig.place(b.x, b.surface + 0.115, b.z + b.heel, 0, b.scale, 0, -quarter);
  k.model('edredon', linen(bed), cyan, b.x, b.surface, b.z, 0, 1, 1.24 + 0.03 * Math.sin(breath * Math.PI * 2), 1);
}

/** Resbalón completo. La fase es la misma que calcula la simulación. */
export function falling(k: Parts, id: object, pose: Pose, look: Look, phase: number, scale: number, mop: string | null) {
  const f = slipPose(phase);
  k.origin(pose.x, 0, pose.z, pose.yaw, scale);
  k.shade(0, -0.16 * f.flat, 0.98 + f.flat * 0.51, 0.98 + 1.23 * f.flat);
  if (mop) {
    // La fregona se escapa de las manos y golpea el suelo antes que el conserje.
    const lying = Math.min(1, phase / 0.29) * (1 - Math.max(0, (phase - 0.78) / 0.22));
    const base = V(-0.5, 0.02, 0.664),
      tip = V(-0.42 + 0.26 * (1 - lying), 0.05 + 1.08 * (1 - lying) + 0.1 * f.bounce, 0.664 - 0.47 * (1 - lying) - 1.18 * lying);
    k.held(mop, 0xffffff, cyan, base, new T.Quaternion().setFromUnitVectors(UP, tip.sub(base).normalize()));
    strands(k, id, mop, k.world(base.clone()), pose.yaw, 0, scale);
  }
  k.origin();
  const rig = dressed(k, id, look, pose.x, 0.4, pose.z);
  if (!rig) return;
  rig.layer('caida', Math.min(0.9999, Math.max(0, phase)), 1);
  rig.settle();
  blink(rig, k.animation.time, f.impact > 0.2);
  rig.place(pose.x, 0, pose.z, pose.yaw, scale);
}

/** Flecos con inercia: se abren contra el sentido del barrido. */
function strands(k: Parts, id: object, tool: string, at: T.Vector3, yaw: number, drag: number, scale = 1) {
  const rig = k.rigs.get(id, tool + '_flecos');
  if (!rig) return;
  rig.wear(k.finishes, {}, [tool + '_flecos'], [], k.far(at.x, at.y, at.z));
  rig.settle();
  rig.twist('fleco_F', 0, -drag * 0.7, 0);
  rig.twist('fleco_B', 0, drag * 0.7, 0);
  rig.bone('fleco_L').scale.multiplyScalar(1 - drag * 0.26);
  rig.bone('fleco_R').scale.multiplyScalar(1 + drag * 0.26);
  rig.place(at.x, at.y, at.z, yaw, scale);
}

type Holder = Pick<Player, 'tool' | 'toolState' | 'carrying' | 'using'> & Partial<Pick<Player,'suit'>>;
const ARMS = /^(brazo|antebrazo|mano|dedos|yemas|pulgar)/;

/** La primera alternancia de cámara ya encuentra las dos mallas y los dos programas de iluminación. */
export function prepareSuit(k: Parts, uniform: string, hat: string, pov: boolean) {
  const suit = library.actor('traje');
  const look = heroLook(uniform, hat);
  const body = suit?.outfit([...look.body, ...look.pack], false);
  const arms = suit?.outfit([look.body[0]], false, ARMS);
  if (!arms || !body) throw new Error('Falta el traje');
  const other = new T.SkinnedMesh(pov ? body : arms, k.finishes.material(look.palette, false, !pov));
  // compile recorre también objetos invisibles. No se dibuja ni se duplica el esqueleto.
  other.visible = false;
  return other;
}
const pole = { R: V(-0.75, -0.62, -0.3), L: V(0.75, -0.62, -0.3) };
const forward = V(0, 0, 1);
const palms = {
  // Bajo el objeto, con las palmas hacia arriba.
  under: { R: [V(-1, 0, 0), V(0.25, 0, 1)], L: [V(1, 0, 0), V(-0.25, 0, 1)] },
  // A los lados, con los pulgares arriba.
  sides: { R: [UP, V(0.3, 0, 1)], L: [UP, V(-0.3, 0, 1)] },
} as const;
const aerosol = { crio: 0x9be4ff, espuma: 0xf4f7f4, desinfectante: 0x7dffb0, aspiradora: 0xd9c9a2 } as const;

/**
 * Conserje de pie con su herramienta. En primera persona solo se dibujan los brazos,
 * adelantados respecto al cuerpo para que las manos queden dentro del visor.
 */
export function janitor(k: Parts, id: object, pose: Pose, look: Look, p: Holder, pov: boolean, x: number, z: number, down: boolean) {
  const t = k.animation.time;
  const y = pose.float + (pov ? 0 : 0.22 * Math.sin(Math.abs(pose.roll)));
  const rig = k.rigs.get(id, 'traje');
  if (!rig) return;
  if (pov) rig.wear(k.finishes, look.palette, [look.body[0]], [], false, ARMS);
  else rig.wear(k.finishes, look.palette, [...look.body, ...look.pack], look.glass, k.far(x, y + 0.8, z));
  // Dentro del casco los hombros bajan y se adelantan: quedan fuera de cuadro y las manos a la vista.
  const fold = pose.fold;
  const lift = pov ? -0.13 - 0.08 * fold : 0,
    ahead = pov ? 0.13 - 0.22 * fold : 0;
  stand(k, rig, pose, false, false, 0, pov || down ? 0 : 1);
  const yaw = pose.yaw;
  k.origin(x, y, z, yaw, 1, pose.roll);
  if (down) {
    rig.place(x, y, z, yaw, 1, pose.roll);
    return;
  }
  const use = pose.use;
  const sw = Math.sin(pose.swing) * use;
  const sway = Math.sin(pose.stride) * pose.weight;
  const suit = saves.data.settings.reduceFx ? undefined : p.suit;
  const breath = suit?.breath ?? 0, load = suit?.load ?? 0, hit = suit?.knock ?? 0;
  const kick = (suit?.recoil ?? 0) * (1 - fold);
  const breathe = Math.sin(t * 1.57 + rig.seed * 6) * .006 + pose.lift
    + breath * .016 - .024 * load - .036 * hit;
  if (!pov && suit) {
    // El torso recoge el impacto antes que las manos. El objetivo y la cámara siguen bajo control.
    rig.twist('espalda', .115*load - .048*breath - .22*hit, .09*hit, -.095*hit);
    rig.twist('pecho', -.034*breath - .072*kick, 0, .045*hit);
    rig.twist('cabeza', -.074*load + .067*breath + .165*hit, 0, .095*hit);
  }
  const grab = (side: 'L' | 'R', at: T.Vector3, axis: T.Vector3, fingers: T.Vector3) =>
    rig.grab(side, at.clone().sub(V(0, lift, ahead)), axis, fingers, pole[side]);
  const fist = () => {
    rig.layer('agarrar', 0.5, 0, 0, 1000);
  };
  const charge = p.toolState.charge / Math.max(1, p.toolState.cap);
  const mop = p.tool === 'fregona' || p.tool === 'superfregona';
  if (p.carrying) {
    const body = p.carrying === 'body';
    const at = V(0, (body ? 0.74 : pov ? 0.42 : 0.5) + breathe, 0.37 + ahead - (pov ? 0.15 : 0.21) * fold);
    k.held(body ? 'bolsa_cuerpo' : 'bolsa', 0x59636b, amber, at, new T.Quaternion().setFromAxisAngle(UP, body ? quarter : 0));
    rig.twist('espalda', -0.09, 0, sway * 0.05);
    fist();
    for (const s of ['L', 'R'] as const) {
      const g = s === 'L' ? 1 : -1;
      const [axis, fingers] = body ? palms.under[s] : palms.sides[s];
      grab(s, body ? at.clone().add(V(g * 0.21, 0.02, 0.02)) : at.clone().add(V(g * 0.215, 0.33, 0)), axis, fingers);
    }
  } else if (mop) {
    const head = V(0.11 + sw * 0.37 + sway * 0.02, 0.012, (pov ? 0.98 : 0.67) + Math.abs(sw) * 0.13);
    head.z += (0.10 - head.z) * fold;
    head.x *= 1 - fold * 0.75;
    head.y += 0.17 * fold;
    if (pose.float < 0.035 && fold < 0.45) k.shade(head.x, head.z, 0.81, 0.62);
    const tip = V((pov ? -0.2 : -0.16) + sw * 0.1 + sway * 0.025, (pov ? 1.2 : 1.15) + breathe, (pov ? 0.46 : 0.2) + Math.abs(sw) * 0.05);
    // La inercia afecta al mango. La base sigue apoyada en el suelo y
    // las dos manos se resuelven después sobre la posición final del palo.
    const lag = (1 - fold) * (1 - .7 * use) * (pov ? .35 : 1);
    tip.x -= lag * (pose.leanSide * .095 + pose.lookAhead * .057);
    tip.z -= lag * pose.leanForward * .08;
    tip.z += (0.025 - tip.z) * fold;
    const axis = tip.clone().sub(head).normalize();
    const turn = new T.Quaternion().setFromUnitVectors(UP, axis);
    if (!pov) {
      rig.twist('pecho', 0.05 * use, sw * 0.26 - 0.1, 0);
      rig.twist('cabeza', 0.1 * use, -sw * 0.1 + 0.06, 0);
    }
    const tint = p.tool === 'superfregona' ? cyan : charge > 0.7 ? red : cyan;
    k.held(p.tool, 0xffffff, tint, head, turn);
    fist();
    grab('R', head.clone().addScaledVector(axis, 1.055), axis, V(0.8, 0, 0.5));
    grab('L', head.clone().addScaledVector(axis, 0.8), axis, V(-0.8, 0.1, 0.55));
    strands(k, id, p.tool, k.world(head.clone()), yaw, Math.cos(pose.swing) * use);
    if (p.using && pose.float < 0.035)
      for (let i = 0; i < 6; i++) {
        const u = wrap(t * 1.7 + i / 6),
          a = i * 2.4;
        const at = k.world(V(head.x + Math.cos(a) * (0.13 + 0.16 * u), 0.05 + 0.13 * Math.sin(Math.PI * u), head.z + Math.sin(a) * (0.13 + 0.16 * u)));
        const s = 0.035 + 0.02 * Math.sin(i * 5);
        k.motes.add(Mote.Bubble, at.x, at.y, at.z, s, s, 0xe6fbff, 1 - u);
      }
  } else if (p.tool === 'trampa' || p.tool === 'robot') {
    const at = V(0, 0.86 + breathe, 0.36 + ahead - 0.18 * fold);
    if (p.tool === 'trampa') k.held('trampa', 0xffffff, red, at, new T.Quaternion());
    else {
      const bot = k.rigs.get(id, 'robots');
      if (bot) {
        bot.wear(k.finishes, { [Paint.Uniform]: 0x2fb6bd, [Paint.Accent]: pearl, [Paint.Light]: cyan }, ['cleanbot'], [], false);
        bot.layer('reposo', wrap(t / 3), 1);
        bot.settle();
        const q = k.world(at.clone());
        bot.place(q.x, q.y, q.z, yaw, 0.72);
      }
    }
    fist();
    for (const s of ['L', 'R'] as const) grab(s, at.clone().add(V(s === 'L' ? 0.2 : -0.2, 0.01, 0)), palms.under[s][0], palms.under[s][1]);
  } else {
    // Pistolas: empuñadura en la derecha, cañón en la izquierda y el pecho girado para que ambas alcancen.
    const at = V(pov ? -0.09 : -0.075, (pov ? 0.97 : 0.9) + breathe + sway * 0.012, (pov ? 0.4 : 0.26) - .064*kick + .004*use*Math.sin(t*23));
    at.z += (0.08 - at.z) * fold;
    const pitch = .1 - .16 * use - .105*kick + 1.18 * fold;
    const turn = new T.Quaternion().setFromAxisAngle(V(1, 0, 0), pitch);
    const low = charge < 0.23;
    k.held(p.tool, 0xffffff, low ? red : p.tool === 'aspiradora' ? cyan : aerosol[p.tool as keyof typeof aerosol], at, turn);
    if (!pov) {
      rig.twist('pecho', 0.03, -0.34, 0);
      rig.twist('cabeza', 0.06, 0.24, 0);
    }
    fist();
    const vac = p.tool === 'aspiradora';
    const grip = (v: T.Vector3) => v.applyQuaternion(turn).add(at);
    const right = vac ? V(0, 0.128, -0.055) : V(0, -0.105, -0.055),
      left = V(0, p.tool === 'espuma' ? -0.03 : -0.05, p.tool === 'espuma' ? 0.17 : 0.215);
    if (vac) grab('R', grip(right), V(0, 0.1, 1), V(0.35, -1, 0.1));
    else grab('R', grip(right), V(0, 1, 0.28), V(0.25, 0, 1));
    grab('L', grip(left), forward, V(-1, 0.25, 0));
    if (p.using) {
      const col = aerosol[p.tool as keyof typeof aerosol] ?? cyan;
      const nozzle = V(0, vac ? -0.23 : -0.09, vac ? 0.56 : 0.47).applyQuaternion(turn).add(at);
      for (let j = 0; j < 22; j++) {
        const u = wrap(t * (vac ? 2.6 : 2.1) + j / 22),
          f = vac ? 1 - u : u;
        const a = Math.sin(j * 16.3) * 0.36 * f,
          b = Math.cos(j * 9.1) * 0.16 * f;
        const at = k.world(V(nozzle.x + a, Math.max(0.06, nozzle.y * (1 - f * f) + b + 0.06 * f), nozzle.z + f * 1.12));
        const s = p.tool === 'espuma' ? (j % 3 ? 0.16 + 0.26 * f : 0.08) : vac ? 0.05 + 0.05 * f : 0.12 + 0.36 * f;
        k.motes.add(
          p.tool === 'espuma' ? (j % 3 ? Mote.Smoke : Mote.Bubble) : vac ? Mote.Chip : Mote.Smoke,
          at.x,
          at.y,
          at.z,
          vac ? s * 0.5 : s,
          vac ? s * 0.5 : s,
          col,
          (vac ? 0.8 : 0.62) * Math.sin(Math.PI * Math.min(1, u + 0.12)),
          p.tool === 'crio' ? 0.4 : 0,
          j + t,
        );
      }
    }
  }
  if (pov) {
    const q = k.world(V(0, lift, ahead));
    rig.place(q.x, q.y, q.z, yaw);
  } else rig.place(x, y, z, yaw, 1, pose.roll);
}

/** Durante un resbalón los brazos entran por los lados del visor. */
export function flailing(k: Parts, id: object, look: Look, x: number, z: number, yaw: number, phase: number) {
  const rig = k.rigs.get(id, 'traje');
  if (!rig) return;
  const f = slipPose(phase);
  rig.wear(k.finishes, look.palette, [look.body[0]], [], false, ARMS);
  rig.layer('caida', Math.min(0.9999, Math.max(0, phase)), 1);
  rig.settle();
  // La cámara no se desplaza al tumbarse. El cuerpo se corrige para que el casco siga en su sitio.
  const back = Math.sin(f.pitch) * 0.7;
  rig.place(x - Math.sin(yaw) * back, 0, z - Math.cos(yaw) * back, yaw);
}
