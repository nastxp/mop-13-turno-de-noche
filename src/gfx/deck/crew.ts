import { drawHull } from './fracture';
import { drawBreach } from './damage';
import { cleaningReach } from '../../core/twinDoors';
import { liftOf } from '../../core/gravity';
import { cues, sleepingPlace } from '../../core/posture';
import { crewLook, crewmate, falling, flailing, heroLook, janitor, rest } from './people';
import { HD } from '../sprites';
import { creatureSize, drawCreature } from './fauna';
import type { Pose } from './motion';
import type { GameScene } from '../../scenes/GameScene';
import { ARCHETYPES, type ProfessionId } from '../../data/crew';
import { CHAR_FRAMES } from '../characters';
import { RESIDUES } from '../../data/residues';
import { saves } from '../../systems/SaveManager';
import { Mote } from './effects';
import { Parts, trim, dark, amber, cyan, red, quarter } from './parts';

const hex = (s: string) => parseInt(s.slice(1), 16);

/** Partículas de la simulación. El mapa es plano: lo que suben o bajan en él se convierte en altura. */
const sparks: Record<string, { kind: (typeof Mote)[keyof typeof Mote]; size: number; add: number; base: number; stretch?: number }> = {
  fx_star: { kind: Mote.Star, size: 0.3, add: 1, base: 0.35 },
  fx_drop: { kind: Mote.Bubble, size: 0.075, add: 0, base: 0.12 },
  fx_spark: { kind: Mote.Streak, size: 0.035, add: 1, base: 0.55, stretch: 3.4 },
  fx_smoke: { kind: Mote.Smoke, size: 0.62, add: 0, base: 0.55 },
  fx_px: { kind: Mote.Chip, size: 0.05, add: 0, base: 0.4 },
  fx_foam: { kind: Mote.Bubble, size: 0.16, add: 0, base: 0.3 },
  fx_zap: { kind: Mote.Star, size: 0.95, add: 1, base: 0.5 },
  fx_flash: { kind: Mote.Star, size: 0.9, add: 1, base: 0.85 },
};
interface Spark {
  x: number;
  y: number;
  scaleX: number;
  alpha: number;
  tint: number;
  life: number;
  lifeCurrent: number;
}
const births = new WeakMap<object, { y: number; left: number }>();

function particles(k: Parts, emitter: Phaser.GameObjects.Particles.ParticleEmitter, near: (x: number, z: number) => boolean) {
  const style = sparks[emitter.texture.key];
  if (!style) return;
  // El modo 1 de Phaser es la mezcla aditiva: solo la usa la bola de fuego de las explosiones.
  const fire = Number(emitter.blendMode) === 1 && style.kind === Mote.Smoke;
  for (const p of (emitter as unknown as { alive: Spark[] }).alive) {
    let born = births.get(p);
    if (!born || p.lifeCurrent > born.left) births.set(p, (born = { y: p.y, left: p.lifeCurrent }));
    born.left = p.lifeCurrent;
    const x = p.x / 16,
      z = born.y / 16;
    if (!near(x, z)) continue;
    const s = style.size * (p.scaleX / HD) * (style.kind === Mote.Smoke ? HD * 2.2 : 1);
    const y = Math.max(0.03, style.base + (born.y - p.y) / 16);
    const age = 1 - p.lifeCurrent / p.life;
    if (fire) {
      // Bola de fuego: blanca al nacer, naranja al crecer y humo oscuro al apagarse.
      const tone = age < 0.22 ? 0xffe9a8 : age < 0.5 ? 0xff9a2e : age < 0.75 ? 0xd2441a : 0x3a2a26;
      const size = 0.3 + age * 0.75;
      k.motes.add(Mote.Smoke, x, y, z, size, size, tone, 0.8 * (1 - age * 0.8), 0.35 * (1 - age));
      continue;
    }
    k.motes.add(
      style.kind,
      x,
      y,
      z,
      s,
      s * (style.stretch ?? 1),
      p.tint & 0xffffff,
      p.alpha * (style.kind === Mote.Smoke ? 0.75 : 1),
      style.add,
      style.kind === Mote.Streak || style.kind === Mote.Chip ? x * 9 + age * 5 : 0,
    );
  }
}

function flames(k: Parts, x: number, z: number, t: number, id: number, intensity: number, zeroG: boolean, still: boolean) {
  const scale = .31 + .69*Math.sqrt(Math.min(1.2, Math.max(0, intensity)));
  if (still) t = 0;
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + id,
      r = i ? scale * (zeroG ? .33 : .27) : 0;
    const h = scale*((i ? .72 : 1.25) + .14 * Math.sin(t*5 + i*2 + id)) * (zeroG ? .68 : 1);
    k.motes.add(Mote.Flame, x + Math.sin(a)*r, zeroG ? .18*scale : .01, z + Math.cos(a)*r*.8,
      scale * (i ? .62 : .95), h, 0xffffff, .86, .25);
  }
  k.part('plane', 'glow', 0x9c3006, x, .024, z, 2.8*scale, 2.8*scale, 1, -quarter);
  k.halo(0x5c1c04, x, .6*scale, z+.05, 2*scale, 2.3*scale);
  if (still) return;
  if (zeroG) {
    for (let i=0; i<6; i++) {
      const u=(t*.32+i/6)%1, a=i*2.4+id;
      k.motes.add(Mote.Smoke,x+Math.cos(a)*u*.65,.34+u*.36,z+Math.sin(a)*u*.65,
        .21+u*.52,.24+u*.5,0x41404a,.37*scale*Math.sin(u*Math.PI));
    }
    return;
  }
  for (let i = 0; i < 7; i++) {
    const u = (t * 0.55 + i / 7 + id * 0.13) % 1;
    k.motes.add(Mote.Streak, x + 0.3 * Math.sin(i * 7 + u * 4), scale * (.3 + u * 1.5), z + 0.2 * Math.cos(i * 5), 0.026, 0.07, 0xffb650, 1 - u, 1, Math.sin(i + u * 6));
  }
  for (let i = 0; i < 3; i++) {
    const u = (t * 0.33 + i / 3 + id * 0.21) % 1;
    k.motes.add(Mote.Smoke, x + 0.16 * Math.sin(i * 4 + u * 3), .95*scale + u * 1.15, z, 0.5 + u * 0.9, 0.55 + u, 0x23262a, 0.5 * scale * Math.sin(Math.PI * u));
  }
}

/** Objetos sueltos: modelo, color de sus luces y altura de apoyo. */
const loose: Record<string, [string, number, number]> = {
  fx_trap: ['trampa', red, 0],
  fx_bodybag: ['bolsa_cuerpo', amber, 0],
  fx_icecoat: ['bloque_hielo', 0xbdf1ff, 0.02],
  fx_foamcoat: ['espuma_bulto', 0xffffff, 0],
  fx_sock: ['calcetin', amber, 0],
  fx_cup: ['taza', amber, 0.86],
};

export function buildCast(
  k: Parts,
  w: GameScene,
  x: number,
  z: number,
  span: number,
  pov: boolean,
  heading: number,
  localPose: Pose,
) {
  const near = (a: number, b: number) => Math.abs(x - a) < span && Math.abs(z - b) < (pov ? span : 11);
  const t = k.animation.time;
  const eyeX = x,
    eyeZ = z;
  const scanAge = 9 - w.scanLeft;
  const scanning = scanAge < 3.5;
  const radius = saves.data.settings.reduceFx ? 7 : Math.min(7, scanAge * 9);
  if (scanning && radius < 7 && radius > 0.05) {
    k.origin(w.scanX, 0.096, w.scanZ);
    k.part('ring', 'light', cyan, 0, 0, 0, 2 * radius, 2 * radius, 0.065, quarter);
  }
  for (const d of w.dirt.list) {
    const dx = d.x / 16,
      dz = d.y / 16;
    if (!near(dx, dz)) continue;
    const residue = RESIDUES[d.type];
    const s = Math.min(1.05, 0.24 + 0.53 * Math.sqrt(d.amount));
    const col = hex(residue.colors[0]);
    k.origin(dx, 0, dz, d.id * 2.4, s);
    if (residue.solid || w.ship.zeroG) k.shade(0, 0, 1.42, 1.08);
    if (w.ship.zeroG) k.origin(dx, 0.32 + 0.12 * Math.sin(t * 2 + d.id), dz, d.id * 2.4, s, 0.3 * Math.sin(t + d.id));
    if (d.type !== 'agua' || !w.ship.gravity) k.model('r_' + d.type, trim, d.electrified ? cyan : hex(residue.colors[1] ?? residue.colors[0]), 0, 0.004, 0);
    if (d.electrified)
      for (let i = 0; i < 3; i++) {
        const a = Math.floor(t * 9 + i * 3) * 2.4 + i;
        k.motes.add(Mote.Star, dx + 0.3 * s * Math.sin(a), 0.12, dz + 0.3 * s * Math.cos(a), 0.34, 0.34, 0x9fe8ff, 0.9, 1, a);
      }
    if (scanning && !d.art && (dx - w.scanX) ** 2 + (dz - w.scanZ) ** 2 <= radius ** 2) {
      const hue = d.electrified || residue.corrosive ? red : residue.solid ? amber : cyan;
      const marker = 1.36 * Math.min(1, (3.5 - scanAge) * 3);
      k.part('ring', 'light', hue, 0, 0.142, 0, marker, marker, 0.146, quarter);
      k.part('plane', 'glow', hue, 0, 0.131, 0, marker, marker, 1, -quarter);
      if (residue.solid) k.part('box', 'light', hue, 0, 0.31, 0, 0.066, 0.235, 0.066);
      if (d.electrified || residue.corrosive) {
        for (const side of [-1, 1]) k.part('box', 'light', red, 0, 0.24, 0, 0.54, 0.055, 0.069, 0, side * 0.8);
      }
    }
    if (d.electrified || residue.glow) k.part('plane', 'glow', d.electrified ? cyan : col, 0, 0.13, 0, 1.6, 1.4, 1, -quarter);
  }
  k.origin();
  const secret = w.secrets.prophetToilet;
  if (secret && !w.secrets.usedProphecy) k.halo(0xb675fb, secret.tx + 0.5, 0.89, secret.ty + 0.5, 1.08, 1.23);
  for (const fire of w.emerg.fires.values()) {
    const x = fire.tx + 0.5,
      z = fire.ty + 0.5;
    if (!near(x, z)) continue;
    flames(k, x, z, t, fire.tx * 7 + fire.ty, fire.i, w.ship.zeroG, saves.data.settings.reduceFx);
  }
  drawHull(k, w, near, saves.data.settings.reduceFx, t);
  for (const b of w.emerg.breaches) {
    const bx = b.x / 16,
      bz = b.y / 16 + 0.14;
    if (!near(bx, bz)) continue;
    k.origin();
    drawBreach(k, w, b, bx, bz, t, saves.data.settings.reduceFx);
  }
  // Tanto el anfitrión como los invitados reciben los mismos identificadores de actor y fotogramas.
  for (const obj of w.children.list) {
    if (obj.type === 'ParticleEmitter') {
      particles(k, obj as Phaser.GameObjects.Particles.ParticleEmitter, near);
      continue;
    }
    const go = obj as Phaser.GameObjects.Sprite;
    if (!go.visible || !go.texture) continue;
    const key = go.texture.key,
      x = go.x / 16,
      z = go.y / 16;
    if (!near(x, z)) continue;
    const height = liftOf(go) / 16;
    const arch = key.startsWith('char_') ? ARCHETYPES[key.slice(5) as ProfessionId] : undefined;
    if (arch) {
      // Los tripulantes pueden cruzar al jugador sin bloquear la simulación.
      if (pov && Math.hypot(x - eyeX, z - eyeZ) < 0.48) continue;
      const f = Number(go.frame.name),
        row = Math.floor(f / CHAR_FRAMES),
        index = f % CHAR_FRAMES;
      const cue = cues.get(go);
      const bed = sleepingPlace(go, w.map.props);
      if (bed) {
        if (k.inView(x, 0.6, z, 1.5)) rest(k, go, bed, crewLook(arch.id));
        continue;
      }
      const sliding = cue?.[0] === 'slip';
      const down = !sliding && (index === 9 || Math.abs(go.angle) >= 45);
      if (!k.inView(x, 0.75 + height, z, 1.34)) continue;
      const side = row === 0 ? 0 : row === 1 ? Math.PI : go.flipX ? -quarter : quarter;
      const yaw = sliding ? cue[2] / 1000 : k.animation.heading(go, x, z, side);
      const pose = k.animation.pose(go, x, z, yaw, 19, false, down ? quarter : 0, height);
      if (sliding) {
        falling(k, go, pose, crewLook(arch.id), cue[1] / 1000, 0.94, null);
        continue;
      }
      const h = pose.float;
      const tilt = saves.data.settings.reduceFx || down ? 0 : h * Math.sin(t * 1.12 + x + z * 0.61);
      k.shade(pose.x, pose.z, 1.13 - h * 0.51, 0.86 - h * 0.34);
      const nearby = !w.player.hidden && !w.player.dead && !down &&
        Math.abs(pose.x - localPose.x) < 3.4 && Math.abs(pose.z - localPose.z) < 3.4 &&
        w.map.roomAtPx(pose.x * 16, pose.z * 16) === w.map.roomAtPx(w.player.x, w.player.y);
      crewmate(k, go, arch.id, pose, index, tilt, nearby ? localPose : undefined, cue?.[0] === 'mood' ? cue[1] : 0,
        cue?.[0] === 'mood' ? cue[2] : undefined);
    } else if (creatureSize[key]) {
      const cue = cues.get(go);
      const animal = cue?.[0] === 'hunt';
      const size = creatureSize[key] * (animal ? Math.min(2, go.scaleX / HD) * go.alpha : 1);
      if (size < 0.01 || !k.inView(x, 0.42 + height, z, size * 1.35)) continue;
      const yaw = animal ? cue[1] / 1000 : k.animation.heading(go, x, z, go.flipX ? -quarter : quarter);
      const pose = k.animation.pose(go, x, z, yaw, 23, false, 0, height);
      k.origin();
      drawCreature(k, go, key, pose, size, animal ? cue[2] : 0, w.shipStyle, saves.data.settings.reduceFx);
    } else if (loose[key]) {
      const [name, light, y] = loose[key];
      if (!k.inView(x, 0.4 + height, z, 1.2)) continue;
      const coat = key.endsWith('coat');
      // La orientación que tenía al soltarlo se conserva aunque derive en ingravidez.
      const yaw = key === 'fx_bodybag' ? go.rotation : coat ? 0 : x * 3 + z;
      k.origin(x, y + height, z, yaw, 1, height * 0.4 * Math.sin(t + x));
      k.model(name, dark, light, 0, 0, 0);
      if (key === 'fx_sock') k.halo(amber, 0, 0.12, 0, 0.54, 0.51);
      if (key === 'fx_trap') k.part('plane', 'glow', red, 0, 0.1, 0, 0.7, 0.7, 1, -quarter);
      if (coat) k.motes.add(Mote.Smoke, x, 0.35 + height, z, 1.2, 0.7, 0xe2f6ff, 0.22);
      k.origin();
    } else if (key === 'emote') {
      // El bocadillo sale de la cabeza y se balancea un poco para llamar la atención.
      const bob = 0.03 * Math.sin(t * 4 + x);
      k.motes.add(Mote.Emote, x + 0.12, 1.83 + height + bob, z + 1.04, 0.46, 0.46, 0xffffff, 1, 0, 0.05 * Math.sin(t * 3), Number(go.frame.name));
    } else if (key === 'fx_ghost') {
      const y = 0.9 + Math.max(0, 1.2 - go.alpha) * 0.9;
      for (let i = 0; i < 4; i++)
        k.motes.add(Mote.Smoke, x + 0.05 * Math.sin(t * 3 + i), y + 0.32 - i * 0.2, z + 0.6, 0.42 - i * 0.03, 0.42, 0xd8f4ff, go.alpha * 0.7, 0.35);
      for (const side of [-1, 1]) k.motes.add(Mote.Glow, x + side * 0.07, y + 0.36, z + 0.7, 0.1, 0.14, 0x05222e, go.alpha);
    } else if (sparks[key] && go.alpha > 0.02) {
      const { kind, size, add, base } = sparks[key];
      k.motes.add(kind, x, base + height, z, size, size, go.tintTopLeft & 0xffffff, go.alpha, add);
    }
  }
  // Marcas de talón y puntera ancladas a la cubierta. Las gotas siguen una parábola corta.
  if (!w.ship.zeroG) {
    const reduced = saves.data.settings.reduceFx;
    for (const p of w.players) for (const mark of p.boots.prints) {
      const dt = w.t - mark.time;
      if (dt < 0 || dt > 2.45 || !near(mark.x,mark.z)) continue;
      const strength = mark.wet * (1 - dt / 2.45);
      k.origin(mark.x,.017,mark.z,mark.yaw);
      k.part('plane','shadow',0x082339,0,0,-.074,.201*strength,.16*strength,1,-quarter);
      k.part('plane','shadow',0x103953,0,0,.065,.252*strength,.219*strength,1,-quarter);
      k.part('plane','glow',0x134564,-.032,0,.085,.11*strength,.145*strength,1,-quarter);
      if (reduced || !mark.splash || dt>.45) continue;
      const u = dt/.45;
      if (w.deck?.lightMode) {
        const diameter = (.18 + 1.06*u)*mark.wet;
        k.part('ring','glow',0x27657f,0,.008,0,diameter,diameter,.025,quarter);
      }
      for (let j=0; j<5; ++j) {
        const angle = mark.yaw + 2.4*j;
        const radius = (.075 + .43*u)*mark.wet;
        const y = .034 + (1.7 + (j%3)*.28)*dt - 5.2*dt*dt;
        if (y>0) k.motes.add(Mote.Bubble,mark.x+Math.sin(angle)*radius,y,mark.z+Math.cos(angle)*radius,
          .045,.058,0xacebff,(1-u)*mark.wet,.1);
      }
    }
    const lure = w.echoes?.pulse;
    if (lure && lure.until>w.t && near(lure.x/16,lure.y/16)) {
      k.origin(lure.x/16,.069,lure.y/16);
      k.part('ring','light',cyan,0,0,0,.86,.86,.05,quarter);
      const u = reduced ? .46 : (7-(lure.until-w.t))/.57 % 1;
      const radius = .94+u*1.72;
      k.part('ring','glow',0x399bc2,0,.012,0,radius,radius,.045,quarter);
      k.part('plane','glow',0x076677,0,.018,0,1.58,1.58,1,-quarter);
    }
    k.origin();
  }
  for (const p of w.players) {
    if (p.hidden || !p.active || !near(p.x / 16, p.y / 16)) continue;
    const local = p === w.player,
      fps = local && pov;
    const uniform = local ? saves.data.look.uniform : p.sprite.texture.key.split('_')[3];
    const bed = sleepingPlace(p.sprite, w.map.props);
    const look = heroLook(uniform, local ? saves.data.look.hat : p.texKey.split('_')[4]);
    if (bed) {
      if (!fps) rest(k, p, bed, look);
      continue;
    }
    const sliding = p.isDown && !p.dead;
    const yaw = sliding ? p.fallYaw : fps ? heading : Math.atan2(p.aim.x, p.aim.y);
    const down = p.fallT > 0 || p.dead;
    const pose = local
      ? localPose
      : k.animation.pose(
          p,
          p.x / 16,
          p.y / 16,
          yaw,
          p.kind === 'remote' ? 23 : 0,
          p.using,
          p.dead ? quarter : 0,
          p.floatOff / 16,
        );
    const mops = p.tool === 'fregona' || p.tool === 'superfregona' ? p.tool : null;
    if (sliding) {
      if (!fps) falling(k, p, pose, look, p.fallPhase, 1, mops);
      else if (!saves.data.settings.reduceFx) flailing(k, p, look, eyeX, eyeZ, heading, p.fallPhase);
      continue;
    }
    if (!down) {
      const px = fps ? eyeX : pose.x, pz = fps ? eyeZ : pose.z;
      const dx = Math.sin(fps ? heading : pose.yaw), dz = Math.cos(fps ? heading : pose.yaw);
      let distance = 1.4;
      for (let i = 1; i <= 12; i++) {
        const d = i * 0.11;
        const tx = px + dx * d, tz = pz + dz * d;
        const blocked = (lateral: number) => !w.map.isWalkable(Math.floor(tx + dz * lateral), Math.floor(tz - dx * lateral));
        if (blocked(0) || blocked(0.24) || blocked(-0.24)) { distance = d; break; }
      }
      pose.retract(distance, k.animation.dt);
    }
    if (!fps) {
      if (pov && Math.hypot(pose.x - eyeX, pose.z - eyeZ) < 0.48) continue;
      k.shade(pose.x + 0.064, pose.z + 0.04, 1.42 - pose.float * 0.57, 1.15 - pose.float * 0.47);
      janitor(k, p, pose, look, p, false, pose.x, pose.z, down);
    } else if (!down) {
      pose.yaw = yaw;
      janitor(k, p, pose, look, p, true, eyeX, eyeZ, false);
    }
    if (!down && w.pairs.active('grip', w.t) && !w.ship.zeroG && !fps) {
      k.origin(pose.x, 0.073, pose.z, yaw);
      for (const side of [-1, 1]) {
        k.part('plane', 'glow', amber, side * 0.14, 0, -0.07, 0.34, 0.84, 1, -quarter);
        k.part('box', 'light', amber, side * 0.14, 0.005, -0.21, 0.05, 0.017, 0.21);
      }
    }
    if (!down && w.pairs.active('turbo', w.t) && p.using && (p.tool === 'fregona' || p.tool === 'superfregona')) {
      const head = p.mopHead();
      const reach = w.watch.extend(cleaningReach(p.tool === 'superfregona' ? 40 : 19, true));
      k.origin(head.x / 16, 0.1 + pose.float, head.y / 16);
      k.part('ring', 'light', 0x6eedff, 0, 0, 0, 2 * reach / 16, 2 * reach / 16, 0.033, quarter);
      k.part('plane', 'glow', 0x1699ee, 0, 0, 0, 1.55, 1.55, 1, -quarter);
    }
    if (!down && w.pairs.active('turbo', w.t) && p.using && p.tool === 'aspiradora') {
      const h = p.hand();
      k.origin((h.x + p.aim.x * 8) / 16, 0.1 + pose.float, (h.y + 5 + p.aim.y * 8) / 16);
      k.part('plane', 'glow', 0x1699ee, 0, 0, 0, 1.8, 1.8, 1, -quarter);
    }
    k.origin();
    if (local && p.reticle.visible)
      k.part(
        'ring',
        'light',
        p.using ? amber : cyan,
        p.reticle.x / 16,
        0.066,
        p.reticle.y / 16,
        0.35,
        0.35,
        0.71,
        -quarter,
      );
  }
}
