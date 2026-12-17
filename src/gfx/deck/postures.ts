import { cotLayout, ease, slipPose } from '../../core/posture';
import type { Prop } from '../../world/ShipMap';
import type { ProfessionId } from '../../data/crew';
import type { Pose } from './motion';
import { helmet, suit } from './suit';
import { linen } from './ship';
import { Parts, rubber, steel, trim, dark, amber, quarter } from './parts';

/** El casco se apoya en la almohada. La mochila y las herramientas se quitan para dormir. */
export function rest(k: Parts, bed: Prop, color: number, hat: string, role?: ProfessionId) {
  const b = cotLayout(bed);
  const breath = 0.006 * Math.sin(k.animation.time * 1.72 + bed.id);
  k.origin(b.x, b.neck + breath, b.z + b.heel, 0, b.scale, 0, -quarter);
  helmet(k, color, hat, role);
  k.part('jacket', 'suit', color, 0, 1.019, 0, 0.448, 0.296, 0.243);
  for (const s of [-1, 1]) {
    k.part('bevel', 'shell', color, s * 0.235, 1.03, 0.014, 0.185, 0.213, 0.197);
    k.part('drum', 'alloy', steel, s * 0.149, 1.078, 0.117, 0.037, 0.082, 0.037);
  }
  k.origin(b.x, b.surface, b.z);
  const cloth = linen(bed);
  k.part('duvet', 'suit', cloth, 0, 0.061, 0.329, 0.844, 0.366 + breath, 1.133);
  // El borde doblado cierra la sección de la manta en el pecho.
  k.part('bevel', 'suit', cloth, 0, 0.201, -0.202, 0.772, 0.314, 0.11);
  k.part('bevel', 'suit', 0xd1dad9, 0, 0.357 + breath, -0.203, 0.732, 0.062, 0.105);
  for (const s of [-1, 1]) {
    k.part('bevel', 'suit', cloth, s * 0.348, 0.204, -0.182, 0.093, 0.261, 0.129, 0, 0, s * 0.14);
    k.part('bevel', 'suit', cloth, s * 0.367, 0.102, 0.303, 0.081, 0.178, 1.058);
  }
  k.origin();
}

type Fall = ReturnType<typeof slipPose>;

/** Dos segmentos rígidos por pierna. Una bota sale disparada y la otra se recoge. */
function legs(k: Parts, f: Fall, color: number, s: number) {
  const x = s * 0.112;
  const thigh = f.flat * 1.55 + f.kick * (s > 0 ? 0.73 : 0.17) + f.tuck * 0.368;
  const shin = thigh - 0.096 - f.kick * (s > 0 ? 0.217 : 0.86) - f.tuck * (s > 0 ? 1.224 : 1.824);
  const spread = f.flat * s * 0.087;
  const ky = f.hip - 0.252 * Math.cos(thigh),
    kz = 0.028 + 0.252 * Math.sin(thigh);
  const ay = Math.max(0.111, ky - 0.25 * Math.cos(shin)),
    az = kz + 0.25 * Math.sin(shin);
  const ax = x + spread,
    kx = x + spread * 0.65;
  k.rod(color, 0.193, x, f.hip, 0, kx, ky, kz, 'suit', 'sleeve');
  k.rod(rubber, 0.17, kx, ky, kz, ax, ay, az, 'gasket', 'sleeve');
  k.part('sphere', 'gasket', rubber, kx, ky, kz, 0.185, 0.18, 0.18);
  k.part(
    'bevel',
    'paint',
    steel,
    kx,
    ky + 0.069 * Math.sin(thigh),
    kz + 0.072 * Math.cos(thigh),
    0.15,
    0.152,
    0.081,
    -thigh,
  );
  const pitch = Math.max(0, shin);
  k.part(
    'drum',
    'alloy',
    trim,
    ax,
    ay + 0.064 * Math.cos(pitch),
    az - 0.064 * Math.sin(pitch),
    0.174,
    0.044,
    0.174,
    -pitch,
  );
  k.part(
    'bevel',
    'gasket',
    rubber,
    ax,
    ay + 0.04 * Math.sin(pitch),
    az + 0.048 * Math.cos(pitch),
    0.18,
    0.181,
    0.268,
    -pitch,
  );
  k.part(
    'bevel',
    'alloy',
    steel,
    ax,
    ay + 0.141 * Math.sin(pitch),
    az + 0.141 * Math.cos(pitch),
    0.179,
    0.093,
    0.081,
    -pitch,
  );
  k.part(
    'bevel',
    'gasket',
    dark,
    ax,
    ay - 0.081 * Math.cos(pitch),
    az + 0.09 * Math.sin(pitch),
    0.187,
    0.056,
    0.285,
    -pitch,
  );
  k.shade(ax, az, 0.37, 0.45);
}

function brace(k: Parts, f: Fall, color: number, s: number) {
  const sx = 0.228 * s,
    sy = f.hip + 0.4 * Math.cos(f.pitch),
    sz = 0.4 * Math.sin(f.pitch);
  const ex = s * (0.282 + 0.16 * f.flat),
    ey = Math.max(0.107, sy - 0.237 + 0.33 * f.flail - 0.101 * f.tuck),
    ez = sz + 0.078 - 0.17 * f.tuck;
  const hx = ex + s * (0.173 * f.flat - 0.091 * f.tuck),
    hy = Math.max(0.069, ey - 0.154 + (0.38 + s * 0.08) * f.flail),
    hz = ez + 0.166 - 0.208 * f.tuck;
  k.rod(color, 0.162, sx, sy, sz, ex, ey, ez, 'suit', 'sleeve');
  k.part('sphere', 'gasket', rubber, ex, ey, ez, 0.16, 0.16, 0.16);
  k.rod(color, 0.144, ex, ey, ez, hx, hy, hz, 'suit', 'sleeve');
  k.rod(steel, 0.146, ex * 0.28 + hx * 0.72, ey * 0.28 + hy * 0.72, ez * 0.28 + hz * 0.72, hx, hy, hz, 'alloy');
  k.part('bevel', 'gasket', rubber, hx, hy, hz, 0.143, 0.124, 0.167, -f.flail, s * f.flat * 0.72);
  for (let i = 0; i < 4; i++)
    k.part('bevel', 'suit', dark, hx + (i - 1.5) * 0.032, hy - 0.013, hz + 0.081, 0.03, 0.063, 0.071);
}

export function falling(
  k: Parts,
  pose: Pose,
  color: number,
  hat: string,
  role: ProfessionId | undefined,
  phase: number,
  yaw: number,
  mop = false,
) {
  const f = slipPose(phase),
    scale = role ? 0.94 : 1;
  k.origin(pose.x, 0, pose.z, yaw, scale);
  k.shade(0, -0.16 * f.flat, 0.98 + f.flat * 0.51, 0.98 + 1.23 * f.flat);
  for (const s of [-1, 1]) {
    legs(k, f, color, s);
    brace(k, f, color, s);
  }
  if (mop) {
    const y = 0.047 + 0.97 * (1 - ease(0, 0.29, phase) + ease(0.78, 1, phase)) + 0.105 * f.bounce;
    const z = 0.116 - 0.751 * f.flat;
    k.rod(steel, 0.041, -0.42, y, z, -0.52, 0.083, 0.664);
    k.rod(rubber, 0.055, -0.42, y, z, -0.445, 0.75 * y + 0.021, 0.75 * z + 0.166, 'gasket');
    k.part('bevel', 'paint', amber, -0.52, 0.069, 0.664, 0.385, 0.066, 0.136);
    for (let i = -5; i <= 5; i++)
      k.rod(trim, 0.042, -0.52 + i * 0.031, 0.033, 0.591, -0.52 + i * 0.039, 0.023, 0.82, 'suit');
  }
  // Inclinar sólo el tronco sobre las caderas, sin hacer girar al actor desde los pies.
  k.origin(pose.x, f.hip * scale, pose.z, yaw, scale, f.roll * 0.39, f.pitch, 0.629);
  suit(k, pose, color, hat, role, true);
  k.origin();
}

/** Las palmas entran por los lados al perder el equilibrio dentro del casco. */
export function steadyHands(k: Parts, x: number, z: number, yaw: number, eye: number, phase: number, color: number) {
  const f = slipPose(phase);
  const catchFall = f.flail + f.tuck * 0.67;
  if (catchFall < 0.04) return;
  k.origin(x, eye, z, yaw);
  for (const s of [-1, 1]) {
    const h = -0.55 + 0.47 * catchFall + s * 0.022;
    const a = s * (0.39 - 0.136 * catchFall);
    k.rod(color, 0.164, s * 0.31, -0.48, 0, a, h, 0.44, 'suit', 'sleeve');
    k.rod(steel, 0.161, a, h - 0.042, 0.405, a, h, 0.45);
    k.part('bevel', 'gasket', rubber, a, h, 0.475, 0.151, 0.167, 0.103, -0.24, s * 0.47);
    for (let i = 0; i < 4; i++) {
      const d = (i - 1.5) * 0.035;
      k.rod(dark, 0.032, a + d, h + 0.05, 0.486, a + 1.4 * d, h + 0.182 - Math.abs(d) * 0.7, 0.51, 'gasket');
    }
    k.rod(dark, 0.043, a - 0.052 * s, h, 0.478, a - 0.11 * s, h + 0.075, 0.501, 'gasket');
  }
  k.origin();
}
