import type { GameScene } from '../../scenes/GameScene';
import type { Player } from '../../entities/Player';
import { ARCHETYPES, playerLook, type ProfessionId } from '../../data/crew';
import { CHAR_FRAMES } from '../characters';
import { RESIDUES } from '../../data/residues';
import { saves } from '../../systems/SaveManager';
import { Parts, rubber, steel, trim, dark, amber, cyan, red, quarter } from './parts';

const hex = (s: string) => parseInt(s.slice(1), 16);

function equipment(k: Parts, p: Player, t: number, pov: boolean, color: number) {
  const mop = p.tool === 'fregona' || p.tool === 'superfregona';
  const sw = p.using ? Math.sin(t * 11) : 0;
  const h = pov ? 0.83 : 0.87;
  const reach = pov ? 0.56 : 0.33;
  const upper = h + 0.086,
    lower = h - 0.145;
  const start = { x: -0.27 + sw * 0.078, y: 1.123, z: reach - 0.072 };
  const end = { x: 0.17 + sw * 0.32, y: 0.096, z: (pov ? 1.06 : 0.71) + Math.abs(sw) * 0.16 };
  const gripAt = (height: number) => {
    const f = (height - start.y) / (end.y - start.y);
    return { x: start.x + (end.x - start.x) * f, z: start.z + (end.z - start.z) * f };
  };
  // Las dos manos siguen la misma barra mientras barre y al cambiar de cámara.
  for (const s of [-1, 1]) {
    const y = s < 0 ? upper : lower;
    const { x, z } = mop && !p.carrying ? gripAt(y) : { x: s * 0.18, z: reach + 0.12 };
    k.rod(color, 0.148, s * 0.225, 0.987, 0, s * 0.294, 0.766, 0.101, 'suit');
    k.rod(trim, 0.155, s * 0.26, 0.87, 0.054, s * 0.274, 0.83, 0.07);
    k.part('sphere', 'suit', dark, s * 0.294, 0.766, 0.101, 0.148, 0.161, 0.155);
    k.rod(color, 0.134, s * 0.294, 0.77, 0.1, x, y, z, 'suit');
    if (pov) {
      for (let j = 0; j < 4; j++) {
        const a = 0.38 + j * 0.065,
          b = a + 0.021;
        k.rod(
          j === 1 ? trim : dark,
          0.141,
          s * 0.294 * (1 - a) + x * a,
          0.77 * (1 - a) + y * a,
          0.1 * (1 - a) + z * a,
          s * 0.294 * (1 - b) + x * b,
          0.77 * (1 - b) + y * b,
          0.1 * (1 - b) + z * b,
          'suit',
        );
      }
    }
    k.rod(
      steel,
      0.144,
      x * 0.78 + s * 0.066,
      y * 0.78 + 0.168,
      z * 0.78 + 0.022,
      x * 0.92 + s * 0.024,
      y * 0.92 + 0.061,
      z * 0.92 + 0.008,
    );
    k.part('bevel', 'suit', rubber, x, y, z, 0.135, 0.133, 0.14, 0.12, 0.19 * s);
    for (let i = 0; i < 4; i++)
      k.part('bevel', 'suit', dark, x + 0.019 * s, y + 0.047 - i * 0.032, z + 0.064, 0.109, 0.029, 0.045);
  }
  if (p.carrying) {
    k.part('sphere', 'suit', p.carrying === 'bag' ? dark : 0x938981, 0, 0.79, reach + 0.14, 0.58, 0.7, 0.43);
    k.part('box', 'stripe', 0xffffff, 0, 0.8, reach + 0.34, 0.42, 0.089, 0.03);
  } else if (mop) {
    const { x, z } = end;
    const lo = gripAt(0.58),
      hi = gripAt(1.057);
    k.rod(trim, 0.043, start.x, start.y, start.z, x, 0.096, z);
    k.rod(rubber, 0.054, hi.x, 1.057, hi.z, lo.x, 0.58, lo.z, 'suit');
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
    for (let i = -8; i <= 8; i++) {
      const col = p.toolState.charge > p.toolState.cap * 0.7 ? 0x746347 : i % 3 === 0 ? 0x94a2a3 : 0xdee2dc;
      const xx = x + i * 0.021;
      k.rod(col, 0.036, xx, 0.069, z, xx + i * 0.006, 0.022, z + 0.15 + 0.04 * Math.sin(i), 'suit');
      k.rod(col, 0.033, xx, 0.069, z, xx + i * 0.004, 0.024, z - 0.14 + 0.03 * Math.cos(i * 2), 'suit');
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
    else for (let i = -2; i <= 2; i++)
      k.part('box', 'alloy', trim, i * 0.036, h + 0.09, z, 0.011, 0.02, 0.156);
  } else {
    const col = p.tool === 'crio' ? 0x71d7ff : p.tool === 'espuma' ? red : p.tool === 'aspiradora' ? 0xf29131 : 0x47d899;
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
      k.part('box', 'light', i < charge * 5 ? col : dark, (i - 2) * 0.038, h + 0.185, reach + 0.012, 0.028, 0.008, 0.02);
    if (p.using)
      for (let j = 0; j < 20; j++) {
        const u = (t * 2 + j / 20) % 1,
          f = p.tool === 'aspiradora' ? 1 - u : u;
        k.part('sphere', 'light', col, Math.sin(j * 16) * 0.26 * f, 0.64 * (1 - f), reach + 0.67 + f, 0.046, 0.048, 0.046);
      }
  }
}

function person(k: Parts, color: number, step: number, player?: Player) {
  const flex = Math.abs(step) * 0.025;
  k.part('bevel', 'suit', rubber, 0, 0.59, 0, 0.355, 0.258, 0.25);
  k.part('bevel', 'suit', color, 0, 0.87 + flex, 0, 0.42, 0.48, 0.289);
  k.part('bevel', 'alloy', dark, 0, 0.675 + flex, 0, 0.443, 0.089, 0.321);
  k.part('bevel', 'alloy', trim, 0, 0.68 + flex, 0.163, 0.104, 0.062, 0.032);
  k.part('bevel', 'paint', steel, 0, 0.888, -0.188, 0.42, 0.46, 0.184);
  k.part('bevel', 'alloy', dark, 0, 0.88, -0.279, 0.31, 0.376, 0.052);
  k.part('box', 'light', cyan, 0, 0.93, -0.308, 0.165, 0.027, 0.02);
  for (const s of [-1, 1]) {
    const x = s * 0.112,
      swing = step * s;
    const knee = 0.358 + Math.max(0, swing) * 0.056;
    const ankle = 0.124 + Math.max(0, -swing) * 0.116;
    k.rod(color, 0.183, x, 0.61, 0, x, knee, swing * 0.132, 'suit');
    k.part('sphere', 'paint', dark, x, knee, 0.067 + swing * 0.132, 0.167, 0.154, 0.118);
    k.rod(color, 0.15, x, knee, swing * 0.132, x, ankle, swing * 0.19, 'suit');
    k.rod(steel, 0.161, x, ankle + 0.061, swing * 0.18, x, ankle + 0.11, swing * 0.165);
    k.part('bevel', 'suit', rubber, x, ankle - 0.052, swing * 0.19 + 0.043, 0.178, 0.137, 0.269);
    k.part('bevel', 'alloy', dark, x, ankle - 0.091, swing * 0.19 + 0.04, 0.185, 0.054, 0.276);
    k.part('sphere', 'suit', color, s * 0.22, 1 + flex, 0, 0.185, 0.2, 0.207);
    k.part('box', 'suit', dark, s * 0.111, 0.886 + flex, 0.149, 0.061, 0.37, 0.036);
    k.part('box', 'alloy', steel, s * 0.191, 0.684, 0.122, 0.085, 0.118, 0.126);
    if (!player) {
      k.rod(color, 0.14, s * 0.23, 1, 0, s * 0.286, 0.746, -swing * 0.139, 'suit');
      k.rod(color, 0.114, s * 0.286, 0.746, -swing * 0.139, s * 0.25, 0.58, 0.13 - swing * 0.204, 'suit');
      k.part('sphere', 'suit', rubber, s * 0.25, 0.57, 0.13 - swing * 0.204, 0.126, 0.152, 0.116);
    }
  }
  k.part('bevel', 'alloy', dark, 0, 0.902 + flex, 0.179, 0.159, 0.121, 0.09);
  k.part('box', 'light', cyan, 0, 0.916 + flex, 0.229, 0.098, 0.03, 0.01);
  k.part('drum', 'alloy', steel, 0, 1.117 + flex, 0, 0.357, 0.113, 0.357);
  k.part('drum', 'suit', rubber, 0, 1.16 + flex, 0, 0.376, 0.066, 0.376);
  k.part('sphere', 'paint', color, 0, 1.288 + flex, 0, 0.427, 0.416, 0.422);
  k.part('sphere', 'alloy', rubber, 0, 1.294 + flex, 0.054, 0.434, 0.373, 0.415);
  k.part('sphere', 'glass', 0x416380, 0, 1.287 + flex, 0.092, 0.402, 0.321, 0.37);
  k.part('bevel', 'paint', dark, 0, 1.426 + flex, 0.128, 0.26, 0.055, 0.12, -0.21);
  k.part('box', 'light', cyan, 0, 1.428 + flex, 0.187, 0.178, 0.015, 0.013);
  for (const s of [-1, 1]) {
    k.part('drum', 'alloy', steel, s * 0.208, 1.295 + flex, 0.01, 0.15, 0.069, 0.15, 0, 0, quarter);
    k.part('drum', 'light', cyan, s * 0.244, 1.295 + flex, 0.01, 0.071, 0.011, 0.071, 0, 0, quarter);
  }
}

const aliens: Record<string, number> = {
  glorp: 0x78b635,
  glorp_big: 0x4ab431,
  invasor: 0xb38be8,
  babosa: 0x87d467,
  rata: 0x847267,
  insecto: 0x85352a,
  rogue: 0xbe3441,
  cleanbot: 0x5ebbbc,
  reina: 0x76ad42,
  rey: 0xa25366,
};

export function buildCast(k: Parts, w: GameScene, x: number, z: number, span: number, pov: boolean, heading: number) {
  const near = (a: number, b: number) => Math.abs(x - a) < span && Math.abs(z - b) < (pov ? span : 11);
  const t = w.t;
  for (const d of w.dirt.list) {
    const dx = d.x / 16,
      dz = d.y / 16;
    if (!near(dx, dz)) continue;
    const residue = RESIDUES[d.type];
    const s = Math.min(1.05, 0.24 + 0.53 * Math.sqrt(d.amount));
    const col = hex(residue.colors[0]);
    k.origin(dx, w.ship.zeroG ? 0.22 + 0.12 * Math.sin(t * 2 + d.id) : 0, dz, d.id, s);
    k.shade(0, 0, 1.42, 1.08);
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
  // Tanto el anfitrión como los invitados reciben los mismos identificadores de actor y fotogramas.
  for (const obj of w.children.list) {
    const go = obj as Phaser.GameObjects.Sprite;
    if (!go.visible || !go.texture) continue;
    const key = go.texture.key,
      x = go.x / 16,
      z = go.y / 16;
    if (!near(x, z)) continue;
    const arch = key.startsWith('char_') ? ARCHETYPES[key.slice(5) as ProfessionId] : undefined;
    if (arch) {
      const f = Number(go.frame.name),
        row = Math.floor(f / CHAR_FRAMES),
        index = f % CHAR_FRAMES;
      const down = index === 9 || Math.abs(go.angle) >= 45 || go.isCropped;
      k.shade(x, z, 1.15, 0.85);
      k.origin(
        x,
        down ? 0.227 : 0,
        z,
        row === 0 ? 0 : row === 1 ? Math.PI : go.flipX ? -quarter : quarter,
        0.91,
        down ? quarter : 0,
      );
      person(k, hex(arch.look.top), [0, 0.82, 0, -0.82, 0][index] ?? 0);
      k.origin();
    } else if (aliens[key]) {
      const big = key === 'reina' || key === 'rey' || key === 'glorp_big';
      k.shade(x, z, big ? 2.4 : 1.04, big ? 2 : 0.96);
      k.origin(x, 0.05, z, go.flipX ? -1 : 1, big ? 2 : 1);
      k.part('sphere', 'wet', aliens[key], 0, 0.31, 0, 0.74, 0.57 + 0.12 * Math.sin(t * 5), 0.75);
      for (const s of [-1, 1]) {
        k.part('sphere', 'light', red, s * 0.121, 0.43, 0.306, 0.086, 0.084, 0.085);
        for (let i = 0; i < 3; i++)
          k.rod(
            aliens[key],
            0.072,
            s * 0.21,
            0.19,
            i * 0.146 - 0.125,
            s * 0.43,
            0.01,
            Math.sin(i + t * 6) * 0.14 + i * 0.21 - 0.18,
          );
      }
      k.origin();
    } else if (key === 'fx_trap' || key === 'fx_bodybag' || key === 'fx_bag' || key === 'fx_icecoat' || key === 'fx_foamcoat') {
      k.part(
        'bevel',
        'paint',
        key === 'fx_trap' ? amber : key.includes('coat') ? 0xb7e8ef : dark,
        x,
        0.185,
        z,
        0.54,
        0.35,
        key === 'fx_bodybag' ? 1.16 : 0.56,
      );
    } else if (key === 'fx_sock') {
      k.part('bevel', 'suit', 0xff6655, x, 0.07, z, 0.13, 0.09, 0.37);
      k.part('bevel', 'suit', trim, x + 0.048, 0.069, z + 0.17, 0.24, 0.086, 0.14);
      k.halo(amber, x, 0.12, z, 0.54, 0.51);
    } else if (key === 'fx_wet') {
      k.part('sphere', 'wet', 0x658692, x, 0.022, z, 0.72, 0.034, 0.44);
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
    const col = uniform === 'amarillo' ? 0xffb20d : hex(playerLook(uniform).top ?? '#ffb20d');
    const yaw = fps ? heading : Math.atan2(p.aim.x, p.aim.y);
    const step = Math.sin(p.animT * 11) * Math.min(1, Math.hypot(p.vx, p.vy) / 43);
    const down = p.fallT > 0 || p.dead;
    if (!fps) {
      k.shade(p.x / 16, p.y / 16, 1.41, 1.07);
      k.origin(p.x / 16, down ? 0.22 : p.floatOff / 16, p.y / 16, yaw, 1, down ? quarter : 0);
      person(k, col, step, p);
    } else k.origin(p.x / 16, p.floatOff / 16, p.y / 16, yaw);
    if (!down) equipment(k, p, t, fps, col);
    k.origin();
    if (local && p.reticle.visible)
      k.part('ring', 'light', p.using ? amber : cyan, p.reticle.x / 16, 0.066, p.reticle.y / 16, 0.35, 0.35, 0.71, -quarter);
  }
}
