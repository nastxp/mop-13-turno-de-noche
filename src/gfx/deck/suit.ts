import { playerLook, type HatStyle, type ProfessionId } from '../../data/crew';
import type { Pose } from './motion';
import { Parts, rubber, steel, trim, dark, amber, cyan, red, quarter } from './parts';

export function uniformTint(uniform: string) {
  return uniform === 'amarillo' ? 0xffb20d : parseInt(playerLook(uniform).top.slice(1), 16);
}

const ink = 0x18202a;
const pearl = 0xeee7d8;

export function helmet(k: Parts, color: number, hat: string, role?: ProfessionId) {
  const engineer = hat === 'hardhat',
    captain = hat === 'captain',
    medic = hat === 'medic';
  const rim = engineer || captain ? amber : medic ? 0xb34234 : trim;
  const housing = medic || hat === 'chef' || captain ? pearl : engineer ? 0xff9f15 : color;
  k.part('drum', 'alloy', dark, 0, 1.148, 0, 0.355, 0.109, 0.355);
  k.part('seal', 'alloy', rim, 0, 1.178, 0, 0.386, 0.36, 0.33, quarter);
  if (role === 'robot') {
    k.part('bevel', 'alloy', steel, 0, 1.34, 0, 0.37, 0.31, 0.304);
    k.part('bevel', 'glass', ink, 0, 1.348, 0.115, 0.39, 0.166, 0.14);
    for (const s of [-1, 1]) k.part('drum', 'light', cyan, s * 0.068, 1.34, 0.192, 0.05, 0.01, 0.05, quarter);
    k.part('drum', 'paint', amber, 0.1, 1.55, 0, 0.016, 0.16, 0.016);
    k.part('sphere', 'light', red, 0.1, 1.64, 0, 0.036, 0.036, 0.036);
    return;
  }
  k.part('shell', 'shell', housing, 0, 1.337, -0.009, 0.397, 0.408, 0.407);
  k.part('shell', 'gasket', ink, 0, 1.339, 0.042, 0.394, 0.364, 0.417);
  k.part('lens', 'alloy', rim, 0, 1.339, 0.051, 0.413, 0.363, 0.43);
  k.part('lens', 'visor', captain ? 0x997946 : 0x365373, 0, 1.34, 0.068, 0.407, 0.338, 0.427);
  // Carril superior, junta, luz de trabajo y dos conectores de comunicaciones.
  k.part('bevel', 'paint', housing, 0, 1.496, -0.029, 0.145, 0.096, 0.264, 0.04);
  k.part('bevel', 'alloy', dark, 0, 1.477, 0.135, 0.194, 0.06, 0.12, -0.36);
  k.part('bevel', 'light', 0xffe6c1, 0, 1.475, 0.198, 0.133, 0.019, 0.016, -0.36);
  k.part('box', 'alloy', dark, 0, 1.481, 0.208, 0.006, 0.029, 0.005);
  k.part('seal', 'gasket', rubber, 0, 1.208, 0.073, 0.331, 0.337, 0.33, quarter + 0.2);
  for (const s of [-1, 1]) {
    k.part('drum', 'gasket', rubber, s * 0.19, 1.338, 0.008, 0.176, 0.052, 0.176, 0, 0, quarter);
    k.part('drum', 'alloy', steel, s * 0.219, 1.338, 0.008, 0.125, 0.027, 0.125, 0, 0, quarter);
    k.part('seal', 'alloy', trim, s * 0.236, 1.338, 0.008, 0.106, 0.106, 0.106, 0, quarter);
    k.part('drum', 'light', s < 0 ? cyan : amber, s * 0.236, 1.338, 0.008, 0.05, 0.01, 0.05, 0, 0, quarter);
    k.rod(ink, 0.031, s * 0.191, 1.316, -0.024, s * 0.167, 1.239, -0.105, 'gasket');
    k.rod(ink, 0.033, s * 0.167, 1.239, -0.105, s * 0.166, 1.101, -0.203, 'gasket');
    k.part('bevel', 'paint', rim, s * 0.113, 1.451, -0.095, 0.035, 0.071, 0.103, 0.38);
  }
  if (medic) {
    for (const a of [0, quarter]) k.part('box', 'paint', red, 0, 1.547, -0.03, 0.107, 0.009, 0.033, 0, a);
  } else if (captain || engineer || hat === 'sunhat') {
    k.part('drum', 'paint', housing, 0, 1.473, -0.01, 0.453, 0.04, 0.447);
    k.part('drum', 'alloy', rim, 0, 1.498, -0.01, 0.361, 0.019, 0.36);
  } else if (hat === 'chef') {
    for (let i = 0; i < 5; i++)
      k.part(
        'sphere',
        'suit',
        pearl,
        Math.cos(i * 1.257) * 0.082,
        1.533,
        Math.sin(i * 1.257) * 0.082,
        0.175,
        0.164,
        0.175,
      );
  } else if (hat === 'alien') {
    for (const s of [-1, 1]) k.rod(cyan, 0.016, 0.091 * s, 1.47, 0, 0.177 * s, 1.632, -0.114, 'light');
  } else if (hat === 'beanie') {
    k.part('sphere', 'suit', 0xba4d32, 0, 1.472, -0.024, 0.355, 0.198, 0.35);
  } else if (hat === 'helmet') {
    k.part('seal', 'paint', housing, 0, 1.326, 0.115, 0.424, 0.339, 0.426);
  }
}

/** Se conserva la altura de los ojos y se calcula la flexión de cada rodilla
 * desde el pie. El paso admite avance, marcha atrás y desplazamiento lateral. */
export function suit(
  k: Parts,
  pose: Pose,
  color: number,
  hat: HatStyle | string,
  role?: ProfessionId,
  falling = false,
) {
  const hero = !role;
  const accent = role === 'medica' ? 0xd04332 : role === 'capitan' ? amber : pearl;
  const phase = pose.stride;
  const free = Math.min(1, pose.float * 2.8);
  const wave = Math.sin(k.animation.time * 1.43 + pose.x * 0.86 + pose.z);
  const bob = falling ? 0 : pose.lift;
  const lean = falling ? 0 : pose.along * 0.048;
  const breath = Math.sin(k.animation.time * 2.35) * 0.005;
  k.part('jacket', 'gasket', ink, 0, 0.61 + bob, 0, 0.363, 0.244, 0.268);
  k.part('jacket', 'suit', color, 0, 0.903 + bob + breath, lean * 0.4, 0.447, 0.501, 0.333, lean);
  k.part('drum', 'gasket', rubber, 0, 0.689 + bob, 0, 0.424, 0.081, 0.345);
  k.part('bevel', 'alloy', trim, 0, 0.686 + bob, 0.166, 0.118, 0.074, 0.042);
  k.part('bevel', 'paint', ink, 0, 0.685 + bob, 0.195, 0.062, 0.032, 0.024);
  // Mochila modular con cierres, depósitos y una luz de estado.
  k.part('bevel', 'alloy', ink, 0, 0.922 + bob, -0.184, 0.376, 0.467, 0.2);
  k.part('bevel', 'paint', color, 0, 0.911 + bob, -0.241, 0.324, 0.409, 0.126);
  k.part('plane', 'service', trim, 0, 0.9 + bob, -0.307, 0.275, 0.343, 1, 0, Math.PI);
  k.part('bevel', 'light', cyan, 0, 1.041 + bob, -0.312, 0.155, 0.018, 0.012);
  for (const s of [-1, 1]) {
    const x = s * 0.112;
    const swing = Math.sin(phase) * s;
    if (!falling) {
      const lift = Math.max(0, Math.cos(phase) * s) * pose.weight;
      const fx = x + pose.across * swing * 0.205 * (1 - free) + s * free * 0.061,
        fz = pose.along * swing * 0.322 * (1 - free) + free * (0.082 + s * wave * 0.143);
      const ankle = 0.115 + lift * 0.128 + free * (0.105 + s * wave * 0.06);
      if (pose.float < 0.035 && pose.roll < 0.08 && lift < 0.58) k.shade(fx, fz + 0.047, 0.45, 0.57);
      const knee = 0.376 + lift * 0.073,
        kneeZ = 0.046 + fz * 0.54 + lift * 0.087 + free * 0.108;
      const kneeX = x + (fx - x) * 0.47;
      k.rod(color, 0.193, x, 0.629 + bob, 0, kneeX, knee, kneeZ, 'suit', 'sleeve');
      k.rod(ink, 0.171, kneeX, knee, kneeZ, fx, ankle, fz, 'gasket', 'sleeve');
      k.part('sphere', 'gasket', rubber, kneeX, knee, kneeZ, 0.184, 0.174, 0.179);
      k.part('bevel', 'paint', steel, kneeX, knee, kneeZ + 0.073, 0.153, 0.143, 0.078, -0.12);
      k.part('bevel', 'suit', color, kneeX, knee + 0.116, kneeZ + 0.044, 0.131, 0.121, 0.113);
      k.part('drum', 'alloy', trim, fx, ankle + 0.063, fz, 0.166, 0.036, 0.17);
      k.part('bevel', 'gasket', ink, fx, ankle - 0.029, fz + 0.047, 0.178, 0.128, 0.26, 0.26 * lift);
      k.part('bevel', 'paint', steel, fx, ankle - 0.037, fz + 0.143, 0.173, 0.086, 0.093, 0.26 * lift);
      k.part('bevel', 'gasket', rubber, fx, ankle - 0.087, fz + 0.055, 0.186, 0.055, 0.287, 0.26 * lift);
    }
    k.part('sphere', 'suit', color, s * 0.213, 1.025 + bob, 0, 0.192, 0.201, 0.215);
    k.part('bevel', 'shell', color, s * 0.233, 1.063 + bob, 0.001, 0.153, 0.124, 0.223, 0, 0, -s * 0.205);
    k.part('bevel', 'paint', accent, s * 0.27, 1.045 + bob, 0.024, 0.056, 0.03, 0.19, 0, 0, -s * 0.205);
    k.part('bevel', 'gasket', ink, s * 0.127, 0.936 + bob, 0.135, 0.061, 0.398, 0.056, 0, 0, -s * 0.115);
    k.part('bevel', 'alloy', steel, s * 0.11, 0.845 + bob, 0.165, 0.074, 0.062, 0.033);
    k.part('bevel', 'suit', dark, s * 0.185, 0.677 + bob, 0.094, 0.1, 0.132, 0.122);
    k.part('drum', 'alloy', trim, s * 0.189, 0.924 + bob, -0.197, 0.084, 0.307, 0.084);
    for (const y of [0.812, 1.036]) k.part('drum', 'gasket', dark, s * 0.189, y + bob, -0.197, 0.092, 0.032, 0.092);
    if (!hero && !falling) {
      const sway = -swing * pose.weight;
      const shoulder = free * (1.43 + s * wave * 0.35);
      const elbow = shoulder + free * 0.84;
      const ex = s * (0.276 + 0.219 * Math.sin(shoulder)),
        ey = 1.022 - 0.256 * Math.cos(shoulder);
      const hx = ex + s * (0.177 * Math.sin(elbow) - 0.028),
        hy = ey - 0.212 * Math.cos(elbow);
      k.rod(color, 0.157, s * 0.229, 1.022, 0, ex, ey, sway * 0.146, 'suit', 'sleeve');
      k.rod(color, 0.142, ex, ey, sway * 0.146, hx, hy, 0.136 + sway * 0.22, 'suit', 'sleeve');
      k.part('bevel', 'gasket', rubber, hx, hy - 0.018, 0.14 + sway * 0.22, 0.116, 0.153, 0.117, 0, 0, s * elbow);
    }
  }
  k.part('bevel', 'alloy', dark, 0, 0.978 + bob, 0.184, 0.178, 0.197, 0.058);
  k.part('plane', hero ? 'patch' : 'screen', 0xffffff, 0, 0.981 + bob, 0.215, 0.146, 0.152, 1);
  k.part('box', 'light', role === 'medica' ? red : cyan, 0, 0.858 + bob, 0.198, 0.106, 0.012, 0.013);
  helmet(k, color, hat, role);
}

/** Antebrazo textil y guante articulado alrededor del mango. */
export function glove(
  k: Parts,
  color: number,
  s: number,
  x: number,
  y: number,
  z: number,
  pov: boolean,
  charge: number,
) {
  const ex = s * 0.304,
    ey = 0.777,
    ez = 0.094;
  k.rod(color, 0.174, s * 0.217, 1.029, 0, ex, ey, ez, 'suit', 'sleeve');
  k.part('shell', 'gasket', ink, ex, ey, ez, 0.171, 0.179, 0.17);
  k.rod(color, 0.161, ex, ey, ez, x, y, z, 'suit', 'sleeve');
  const band = (m: string, c: number, a: number, b: number, w: number) => {
    k.rod(
      c,
      w,
      ex + (x - ex) * a,
      ey + (y - ey) * a,
      ez + (z - ez) * a,
      ex + (x - ex) * b,
      ey + (y - ey) * b,
      ez + (z - ez) * b,
      m,
    );
  };
  band('paint', pearl, 0.43, 0.49, 0.156);
  band('gasket', rubber, 0.654, 0.892, 0.177);
  band('alloy', steel, 0.61, 0.697, 0.18);
  band('alloy', trim, 0.855, 0.888, 0.169);
  if (pov) {
    for (let j = 0; j < 5; j++) band('gasket', j === 3 ? steel : dark, 0.708 + j * 0.028, 0.723 + j * 0.028, 0.183);
    const a = 0.575;
    const wx = ex + (x - ex) * a,
      wy = ey + (y - ey) * a + 0.076,
      wz = ez + (z - ez) * a;
    k.part('bevel', 'alloy', steel, wx, wy, wz, 0.118, 0.039, 0.127);
    k.part('bevel', 'glass', ink, wx, wy + 0.017, wz, 0.101, 0.022, 0.111);
    if (s === -1) {
      for (let j = 0; j < 5; j++)
        k.part(
          'box',
          'light',
          j < charge * 5 ? (charge > 0.23 ? cyan : amber) : dark,
          wx,
          wy + 0.029,
          wz - 0.033 + j * 0.016,
          0.069,
          0.004,
          0.009,
        );
    } else k.part('plane', 'patch', 0xffffff, wx, wy + 0.029, wz, 0.09, 0.094, 1, -quarter, Math.PI);
    for (const edge of [-1, 1])
      for (const end of [-1, 1])
        k.part('drum', 'alloy', trim, wx + edge * 0.048, wy + 0.023, wz + end * 0.054, 0.008, 0.007, 0.008);
  }
  k.part('shell', 'gasket', rubber, x + 0.027 * s, y, z - 0.025, 0.142, 0.149, 0.124);
  for (let i = 0; i < 4; i++) {
    const fy = y + 0.045 - i * 0.031;
    const fz = z + 0.025 - (i === 3 ? 0.008 : 0);
    k.rod(0x263037, 0.038, x + s * 0.068, fy - 0.005, z - 0.016, x + s * 0.058, fy, fz, 'gasket', 'sleeve');
    k.rod(0x38414a, 0.036, x + s * 0.058, fy, fz, x + s * 0.015, fy + 0.006, fz + 0.024, 'gasket', 'sleeve');
    k.rod(ink, 0.034, x + s * 0.015, fy + 0.006, fz + 0.024, x - s * 0.028, fy + 0.006, fz + 0.013, 'gasket', 'sleeve');
    k.part('sphere', 'gasket', rubber, x - s * 0.028, fy + 0.006, fz + 0.01, 0.038, 0.034, 0.036);
  }
  k.rod(0x373f44, 0.047, x + s * 0.019, y + 0.047, z - 0.062, x - s * 0.044, y + 0.055, z - 0.017, 'gasket', 'sleeve');
  k.rod(ink, 0.045, x - s * 0.044, y + 0.055, z - 0.017, x - s * 0.036, y + 0.018, z + 0.023, 'gasket', 'sleeve');
}
