import { cleaningReach } from '../../core/twinDoors';
import { liftOf } from '../../core/gravity';
import { cues, sleepingPlace, slipPose } from '../../core/posture';
import { falling, rest, steadyHands } from './postures';
import { HD } from '../sprites';
import { creatureSize, drawCreature } from './fauna';
import { suit, glove, uniformTint } from './suit';
import type { Pose } from './motion';
import type { GameScene } from '../../scenes/GameScene';
import type { Player } from '../../entities/Player';
import { ARCHETYPES, type ProfessionId } from '../../data/crew';
import { CHAR_FRAMES } from '../characters';
import { RESIDUES } from '../../data/residues';
import { saves } from '../../systems/SaveManager';
import { Parts, rubber, steel, trim, dark, amber, cyan, red, quarter } from './parts';

const hex = (s: string) => parseInt(s.slice(1), 16);

export function equipment(
  k: Parts,
  p: Pick<Player, 'tool' | 'toolState' | 'carrying' | 'using'>,
  t: number,
  pov: boolean,
  color: number,
  pose: Pose,
) {
  const mop = p.tool === 'fregona' || p.tool === 'superfregona';
  const sw = Math.sin(pose.swing) * pose.use;
  const sway = Math.sin(pose.stride) * pose.weight;
  const h = (pov ? 0.866 : 0.87) + pose.lift + Math.sin(t * 2.35) * 0.005;
  const reach = (pov ? 0.56 : 0.33) + sway * 0.016;
  const upper = h + 0.086,
    lower = h - 0.145;
  const start = { x: -0.27 + sw * 0.106 + sway * 0.026, y: 1.146 + pose.lift, z: reach - 0.072 };
  const end = { x: 0.136 + sw * 0.38 + sway * 0.022, y: 0.096, z: (pov ? 1.06 : 0.71) + Math.abs(sw) * 0.16 };
  const gripAt = (height: number) => {
    const f = (height - start.y) / (end.y - start.y);
    return { x: start.x + (end.x - start.x) * f, z: start.z + (end.z - start.z) * f };
  };
  // Las dos manos siguen la misma barra mientras barre y al cambiar de cámara.
  for (const s of [-1, 1]) {
    const y = s < 0 ? upper : lower;
    const { x, z } = mop && !p.carrying ? gripAt(y) : { x: s * 0.18, z: reach + 0.12 };
    const remaining = p.toolState.charge / Math.max(1, p.toolState.cap);
    glove(k, color, s, x, y, z, pov, p.tool === 'fregona' ? 1 - remaining : remaining);
  }
  if (p.carrying) {
    k.part('sphere', 'suit', p.carrying === 'bag' ? dark : 0x938981, 0, 0.79, reach + 0.14, 0.58, 0.7, 0.43);
    k.part('box', 'stripe', 0xffffff, 0, 0.8, reach + 0.34, 0.42, 0.089, 0.03);
  } else if (mop) {
    const { x, z } = end;
    if (pose.float < 0.035) k.shade(x, z, 0.81, 0.55);
    const lo = gripAt(0.58),
      hi = gripAt(1.057);
    k.rod(trim, 0.043, start.x, start.y, start.z, x, 0.096, z);
    k.rod(rubber, 0.054, hi.x, 1.057, hi.z, lo.x, 0.58, lo.z, 'suit');
    const ferrule = gripAt(0.29);
    k.rod(dark, 0.056, x, 0.096, z, ferrule.x, 0.29, ferrule.z, 'gasket');
    for (let i = 0; i < 4; i++) {
      const y = 0.42 + i * 0.028;
      const a = gripAt(y),
        b = gripAt(y + 0.015);
      k.rod(i % 2 ? rubber : amber, 0.048, a.x, y, a.z, b.x, y + 0.015, b.z, 'paint');
    }
    for (let i = 0; i < 10; i++) {
      const v = 0.75 + 0.014 * i,
        a = gripAt(v),
        b = gripAt(v + 0.007);
      k.rod(steel, 0.055, a.x, v, a.z, b.x, v + 0.007, b.z);
    }
    k.rod(amber, 0.06, start.x, start.y, start.z, hi.x, 1.057, hi.z, 'paint');
    k.part('sphere', 'suit', rubber, start.x, start.y, start.z, 0.064, 0.06, 0.064);
    k.part('drum', 'alloy', steel, x, 0.115, z, 0.125, 0.14, 0.125);
    k.part('bevel', 'paint', p.tool === 'superfregona' ? cyan : amber, x, 0.085, z, 0.384, 0.069, 0.154);
    k.part('box', 'alloy', steel, x, 0.056, z, 0.399, 0.025, 0.166);
    for (const s of [-1, 1]) k.part('drum', 'alloy', rubber, x + s * 0.146, 0.122, z, 0.038, 0.012, 0.038);
    for (let i = -8; i <= 8; i++) {
      const col = p.toolState.charge > p.toolState.cap * 0.7 ? 0x746347 : i % 3 === 0 ? 0x94a2a3 : 0xdee2dc;
      const xx = x + i * 0.021;
      k.rod(col, 0.036, xx, 0.069, z, xx + i * 0.008 - sw * 0.06, 0.022, z + 0.15 + 0.04 * Math.sin(i), 'suit');
      k.rod(col, 0.033, xx, 0.069, z, xx + i * 0.005 - sw * 0.044, 0.024, z - 0.14 + 0.03 * Math.cos(i * 2), 'suit');
    }
  } else if (p.tool === 'trampa' || p.tool === 'robot') {
    // Los dos dispositivos desplegables se transportan plegados entre las manos.
    const robot = p.tool === 'robot';
    const z = reach + 0.13;
    k.part('drum', 'suit', rubber, 0, h - 0.063, z, 0.47, 0.084, 0.47);
    k.part('drum', 'paint', robot ? trim : amber, 0, h, z, 0.455, 0.094, 0.455);
    k.part('drum', 'alloy', dark, 0, h + 0.065, z, 0.362, 0.044, 0.362);
    k.part('ring', 'light', robot ? cyan : red, 0, h + 0.091, z, 0.26, 0.26, 0.355, -quarter);
    if (robot) k.part('sphere', 'glass', steel, 0, h + 0.08, z, 0.2, 0.15, 0.2);
    else for (let i = -2; i <= 2; i++) k.part('box', 'alloy', trim, i * 0.036, h + 0.09, z, 0.011, 0.02, 0.156);
  } else {
    const col =
      p.tool === 'crio' ? 0x71d7ff : p.tool === 'espuma' ? red : p.tool === 'aspiradora' ? 0xf29131 : 0x47d899;
    k.part('bevel', 'paint', col, 0, h, reach + 0.13, 0.391, 0.29, 0.45);
    k.part('bevel', 'alloy', dark, 0, h + 0.062, reach + 0.17, 0.336, 0.231, 0.321);
    k.part('plane', 'screen', 0xffffff, 0, h + 0.184, reach + 0.14, 0.235, 0.21, 1, -quarter);
    k.rod(steel, 0.133, 0, h, reach + 0.27, 0, h - 0.19, reach + 0.66);
    k.rod(col, 0.173, 0, h - 0.15, reach + 0.59, 0, h - 0.19, reach + 0.67, 'paint');
    if (p.tool === 'aspiradora') {
      k.part('bevel', 'suit', rubber, 0, h - 0.19, reach + 0.68, 0.448, 0.113, 0.17, 0.23);
      k.part('box', 'alloy', trim, 0, h - 0.134, reach + 0.674, 0.4, 0.016, 0.12, 0.23);
    } else {
      for (const side of [-1, 1]) {
        const x = side * 0.193;
        k.rod(col, 0.108, x, h + 0.067, reach + 0.012, x, h + 0.067, reach + 0.325, 'paint');
        k.rod(trim, 0.111, x, h + 0.067, reach + 0.075, x, h + 0.067, reach + 0.102);
      }
    }
    const charge = p.toolState.charge / Math.max(1, p.toolState.cap);
    for (let i = 0; i < 5; i++)
      k.part(
        'box',
        'light',
        i < charge * 5 ? col : dark,
        (i - 2) * 0.038,
        h + 0.185,
        reach + 0.012,
        0.028,
        0.008,
        0.02,
      );
    if (p.using)
      for (let j = 0; j < 20; j++) {
        const u = (t * 2 + j / 20) % 1,
          f = p.tool === 'aspiradora' ? 1 - u : u;
        k.part(
          'sphere',
          'light',
          col,
          Math.sin(j * 16) * 0.26 * f,
          0.64 * (1 - f),
          reach + 0.67 + f,
          0.046,
          0.048,
          0.046,
        );
      }
  }
}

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
    k.origin(dx, 0, dz, d.id, s);
    k.shade(0, 0, 1.42, 1.08);
    if (w.ship.zeroG) k.origin(dx, 0.32 + 0.12 * Math.sin(t * 2 + d.id), dz, d.id, s);
    if (!residue.solid && !w.ship.zeroG) {
      k.part('splash', 'wet', col, 0, 0.026, 0, 0.891, 0.026, 0.713);
      for (let j = 0; j < 7; j++) {
        const a = d.id * 37 + j * 2.35,
          r = 0.413 + 0.154 * Math.abs(Math.sin(j * 4));
        const size = 0.04 + 0.094 * Math.abs(Math.sin(j * 3.8));
        k.part(
          'sphere',
          'wet',
          j % 3 === 0 ? hex(residue.colors[1]) : col,
          Math.sin(a) * r,
          0.026,
          Math.cos(a) * r,
          size,
          0.025,
          size * 0.73,
        );
      }
    } else
      for (let j = 0; j < 7; j++) {
        const radius = 0.07 + j * 0.055,
          a = d.id * 77 + j * 2.35;
        const r = 0.64 - j * 0.079;
        k.part(
          residue.solid ? 'bevel' : 'sphere',
          residue.solid ? 'paint' : 'wet',
          j % 3 === 1 ? hex(residue.colors[1]) : col,
          Math.sin(a) * radius,
          0.03,
          Math.cos(a) * radius,
          r,
          residue.solid ? 0.12 : 0.044,
          r * 0.75,
          0,
          a,
        );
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
    if (d.electrified || residue.glow) k.halo(d.electrified ? cyan : col, 0, 0.082, 0, 1.31, 1.08);
  }
  k.origin();
  const secret = w.secrets.prophetToilet;
  if (secret && !w.secrets.usedProphecy) k.halo(0xb675fb, secret.tx + 0.5, 0.89, secret.ty + 0.5, 1.08, 1.23);
  for (const fire of w.emerg.fires.values()) {
    const x = fire.tx + 0.5,
      z = fire.ty + 0.5;
    if (!near(x, z)) continue;
    for (let j = 0; j < 7; j++) {
      const f = (t * 1.6 + j / 7) % 1;
      k.part(
        'sphere',
        'light',
        j % 2 ? 0xff8222 : 0xffdd71,
        x + 0.21 * Math.sin(j * 5),
        0.12 + f * 0.7,
        z + 0.19 * Math.cos(j * 2.3),
        0.24 * (1 - f),
        0.62 * (1 - f),
        0.23 * (1 - f),
      );
    }
    k.halo(0xff5200, x, 0.47, z + 0.12, 2.1, 2.4);
  }
  for (const b of w.emerg.breaches)
    if (!b.sealed) {
      k.part('ring', 'light', red, b.x / 16, 0.66, b.y / 16 + 0.58, 0.83, 1, 0.95);
      k.halo(red, b.x / 16, 0.75, b.y / 16 + 0.6, 1.6, 1.6);
    }
  const puddles = new Set<number>();
  // Tanto el anfitrión como los invitados reciben los mismos identificadores de actor y fotogramas.
  for (const obj of w.children.list) {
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
        rest(k, bed, hex(arch.look.top), arch.look.hat, arch.id);
        continue;
      }
      const sliding = cue?.[0] === 'slip';
      const down = !sliding && (index === 9 || Math.abs(go.angle) >= 45);
      if (!k.inView(x, 0.75 + height, z, 1.34)) continue;
      const yaw = row === 0 ? 0 : row === 1 ? Math.PI : go.flipX ? -quarter : quarter;
      const pose = k.animation.pose(go, x, z, sliding ? cue[2] / 1000 : yaw, 19, false, down ? quarter : 0, height);
      if (sliding) {
        falling(k, pose, hex(arch.look.top), arch.look.hat, arch.id, cue[1] / 1000, pose.yaw);
        continue;
      }
      const h = pose.float;
      const tilt = saves.data.settings.reduceFx || down ? 0 : h * Math.sin(t * 1.12 + x + z * 0.61);
      k.shade(pose.x, pose.z, 1.13 - h * 0.51, 0.86 - h * 0.34);
      k.origin(pose.x, h + 0.22 * Math.sin(pose.roll), pose.z, pose.yaw, 0.94, pose.roll + tilt * 0.53, -h * 0.48);
      suit(k, pose, hex(arch.look.top), arch.look.hat, arch.id);
      k.origin();
    } else if (creatureSize[key]) {
      const cue = cues.get(go);
      const animal = cue?.[0] === 'hunt';
      const size = creatureSize[key] * (animal ? Math.min(2, go.scaleX / HD) * go.alpha : 1);
      if (size < 0.01 || !k.inView(x, 0.42 + height, z, size * 1.35)) continue;
      const yaw = animal ? cue[1] / 1000 : go.flipX ? -quarter : quarter;
      const pose = k.animation.pose(go, x, z, yaw, 23, false, 0, height);
      drawCreature(k, key, pose, size, animal ? cue[2] : 0, w.shipStyle);
      k.origin();
    } else if (
      key === 'fx_trap' ||
      key === 'fx_bodybag' ||
      key === 'fx_bag' ||
      key === 'fx_icecoat' ||
      key === 'fx_foamcoat'
    ) {
      k.part(
        'bevel',
        'paint',
        key === 'fx_trap' ? amber : key.includes('coat') ? 0xb7e8ef : dark,
        x,
        0.185 + height,
        z,
        0.54,
        0.35,
        key === 'fx_bodybag' ? 1.16 : 0.56,
      );
    } else if (key === 'fx_sock') {
      k.part('bevel', 'suit', 0xff6655, x, 0.07 + height, z, 0.13, 0.09, 0.37);
      k.part('bevel', 'suit', trim, x + 0.048, 0.069 + height, z + 0.17, 0.24, 0.086, 0.14);
      k.halo(amber, x, 0.12 + height, z, 0.54, 0.51);
    } else if (key === 'fx_wet') {
      const key = Math.round(x * 5) + Math.round(z * 5) * 512;
      if (puddles.has(key)) continue;
      puddles.add(key);
      const size = Math.sqrt(go.alpha);
      k.part('splash', 'water', 0x7197a1, x, 0.019, z, size * 0.88, 0.013, size * 0.69, 0, x + z);
    } else if (key === 'fx_foam' || key === 'fx_mist' || key === 'fx_spark' || key === 'fx_zap' || key === 'fx_bolt') {
      k.halo(key === 'fx_spark' ? amber : cyan, x, 0.42, z, 0.351, 0.42);
    } else if (key === 'emote' || key === 'fx_ghost') {
      k.part('sphere', 'light', amber, x, 1.61, z + 1, 0.092, 0.096, 0.092);
    }
  }
  for (const p of w.players) {
    if (p.hidden || !p.active || !near(p.x / 16, p.y / 16)) continue;
    const local = p === w.player,
      fps = local && pov;
    const uniform = local ? saves.data.look.uniform : p.sprite.texture.key.split('_')[3];
    const col = uniformTint(uniform);
    const bed = sleepingPlace(p.sprite, w.map.props);
    const hat = local ? saves.data.look.hat : p.texKey.split('_')[4];
    if (bed) {
      if (!fps) rest(k, bed, col, hat);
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
    if (sliding) {
      if (fps) {
        if (!saves.data.settings.reduceFx)
          steadyHands(k, eyeX, eyeZ, heading, slipPose(p.fallPhase).eye, p.fallPhase, col);
      } else {
        falling(k, pose, col, hat, undefined, p.fallPhase, pose.yaw, p.tool === 'fregona' || p.tool === 'superfregona');
      }
      continue;
    }
    if (!fps) {
      if (pov && Math.hypot(pose.x - eyeX, pose.z - eyeZ) < 0.48) continue;
      k.shade(pose.x + 0.064, pose.z + 0.04, 1.42 - pose.float * 0.57, 1.15 - pose.float * 0.47);
      k.origin(pose.x, pose.float + 0.24 * Math.sin(pose.roll), pose.z, pose.yaw, 1, pose.roll);
      suit(k, pose, col, hat);
    } else k.origin(eyeX, pose.float, eyeZ, yaw);
    if (!down) equipment(k, p, t, fps, col, pose);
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
