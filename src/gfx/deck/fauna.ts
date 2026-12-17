import { type ShipStyle } from '../../data/fleet';
import { Parts, rubber, steel, trim, dark, amber, cyan, red, quarter } from './parts';
import type { Pose } from './motion';
import { Hunt } from '../../core/posture';
import { blend } from '../../core/motion';

const bone = 0xffe3ac,
  gum = 0x9f3740,
  throat = 0x190f1c,
  pitch = 0x08070b;
const sides = [-1, 1];

function sweeper(k: Parts, key: string, t: number) {
  const friend = key === 'cleanbot',
    king = key === 'rey';
  const color = friend ? 0x36b8bf : king ? 0x962d39 : 0xe75a27;
  const led = friend ? cyan : red;
  k.part('drum', 'gasket', rubber, 0, 0.1, 0, 0.697, 0.103, 0.697);
  k.part('drum', 'shell', color, 0, 0.187, 0, 0.68, 0.122, 0.68);
  k.part('drum', 'alloy', steel, 0, 0.248, 0, 0.557, 0.024, 0.557);
  k.part('drum', 'paint', dark, 0, 0.27, -0.052, 0.246, 0.071, 0.246);
  k.part('bevel', 'glass', rubber, 0, 0.217, 0.271, 0.363, 0.113, 0.156);
  k.part('bevel', 'light', led, Math.sin(t * 4) * 0.068, 0.217, 0.35, 0.102, 0.03, 0.01);
  for (const s of [-1, 1]) {
    k.part('drum', 'gasket', rubber, s * 0.24, 0.08, 0, 0.152, 0.066, 0.152, 0, 0, quarter);
    k.part('drum', 'alloy', trim, s * 0.276, 0.047, 0.212, 0.118, 0.049, 0.118);
    for (let i = 0; i < 3; i++)
      k.part('box', 'suit', steel, s * 0.276, 0.025, 0.212, 0.294, 0.023, 0.043, 0, s * t * 5 + (i * Math.PI) / 3);
  }
  if (king) {
    k.part('drum', 'paint', color, 0, 0.493, -0.045, 0.43, 0.509, 0.43);
    for (let i = 0; i < 5; i++)
      k.part('drum', 'alloy', i === 4 ? amber : dark, 0, 0.455 + i * 0.067, -0.045, 0.457, 0.039, 0.457);
    for (let i = 0; i < 8; i++)
      k.part(
        'bevel',
        'alloy',
        amber,
        0.187 * Math.cos(i * 0.785),
        0.76,
        -0.045 + 0.187 * Math.sin(i * 0.785),
        0.056,
        0.14,
        0.056,
      );
  }
}

/** El paso se calcula por distancia. Respiración, olfateo y temblores usan tiempo local. */
class Instinct {
  t: number;
  coil = 0;
  leap = 0;
  bite = 0;
  slump = 0;
  skid = 0;
  threat = 0;
  walk = 0;
  phase = 0;
  constructor(p: Pose) {
    this.t = (p.x * 4.13 + p.z * 2.7) % 9;
  }
  update(p: Pose, flags: number, dt: number) {
    const immobile = flags & (Hunt.Frozen | Hunt.Dead);
    const follow = (a: number, target: number, rate: number) => a + (target - a) * (dt ? blend(rate, dt) : 1);
    if (!immobile) this.t += dt;
    this.coil = follow(this.coil, flags & Hunt.Windup ? 1 : 0, 20);
    this.leap = follow(this.leap, flags & Hunt.Pounce ? 1 : 0, 27);
    this.bite = follow(
      this.bite,
      flags & Hunt.Bite ? 1 : flags & Hunt.Eating ? 0.38 + 0.31 * Math.sin(22 * this.t) : 0,
      33,
    );
    this.slump = follow(this.slump, flags & Hunt.Dead ? 1 : flags & Hunt.Stunned ? 0.55 : 0, 13);
    this.skid = follow(this.skid, flags & Hunt.Skidding ? 1 : 0, 10);
    this.threat = follow(this.threat, flags & Hunt.Threat ? 1 : 0, 9);
    this.walk = immobile || this.slump > 0.3 ? 0 : p.weight * (1 - this.coil) * (1 - this.leap);
    if (!immobile) this.phase = p.stride;
  }
}
const movement = new WeakMap<Pose, Instinct>();

// Cada organismo conserva su volumen de colisión y las señales de ataque del servidor.
// La cresta sigue el tórax, se repliega al caer y se abre al anticipar el salto.
function crest(k: Parts, a: Instinct, id: ShipStyle, height: number, scale: number) {
  const pulse = a.threat + a.coil * 0.65;
  const reach = 1 - 0.6 * a.slump;
  for (const s of sides) {
    for (let i = 0; i < 3; i++) {
      const z = -0.04 - i * 0.169,
        h = height + scale * (0.158 - i * 0.022);
      const flex = Math.sin(a.t * 3 - i * 0.84 + s * 0.4) * 0.03 + pulse * 0.073;
      if (id === 'aurora') {
        const tip = s * (0.334 + flex + i * 0.027) * scale;
        const top = h + (0.456 - i * 0.075 + flex) * scale * reach;
        k.rod(0x7584cc, 0.186 * scale, s * 0.108 * scale, h, z, tip, top, z - 0.181, 'visor', 'fang');
        k.rod(0xb7ecff, 0.034 * scale, s * 0.133 * scale, h + 0.04, z + 0.018, tip, top, z - 0.174, 'light', 'spike');
      } else if (id === 'fragua') {
        const end = s * (0.387 + flex) * scale;
        k.rod(
          0x63332d,
          0.143 * scale,
          s * 0.104 * scale,
          h,
          z,
          end,
          h + 0.247 * scale * reach,
          z - 0.15,
          'chitin',
          'sleeve',
        );
        k.rod(
          0xd7aa76,
          0.095 * scale,
          end,
          h + 0.247 * scale * reach,
          z - 0.15,
          end * 0.84,
          h + 0.356 * scale * reach,
          z + 0.113,
          'shell',
          'fang',
        );
        k.part('sphere', 'light', 0xfb5517, s * 0.216 * scale, h + 0.099 * scale, z, 0.052, 0.065, 0.061);
      } else {
        const elbow = s * (0.332 + i * 0.039 + flex) * scale;
        const top = h + (0.385 + flex - i * 0.074) * scale * reach;
        const claw = s * (0.496 + i * 0.05 + flex) * scale;
        k.rod(0x849e9a, 0.069 * scale, s * 0.095 * scale, h, z, elbow, top, z - 0.072, 'alloy');
        k.part('sphere', 'gasket', 0x101915, elbow, top, z - 0.072, 0.113, 0.113, 0.113);
        k.part('sphere', 'light', 0x44ffb1, elbow, top, z - 0.022, 0.049, 0.049, 0.049);
        k.rod(0x355452, 0.085 * scale, elbow, top, z - 0.072, claw, h + 0.053 * scale, z + 0.095, 'alloy', 'sleeve');
        k.rod(
          0x8cfff3,
          0.051 * scale,
          claw,
          h + 0.053 * scale,
          z + 0.095,
          claw * 0.93,
          h - 0.041 * scale,
          z + 0.267,
          'alloy',
          'fang',
        );
      }
    }
  }
}

/** Columna arqueada, pelaje erizado y cola que arrastra, con retardo hacia la punta. */
function rodent(k: Parts, a: Instinct, id: ShipStyle) {
  const hide = id === 'aurora' ? 0x8b92ab : id === 'nexo' ? 0x435e60 : 0x564239,
    pelt = id === 'aurora' ? 0x394263 : id === 'nexo' ? 0x1d3439 : 0x312529,
    raw = 0x884243;
  const { t, walk, coil, leap, bite, slump, threat } = a,
    step = a.phase * 1.35;
  const arch = Math.sin(2 * step) * walk * 0.043 - 0.084 * coil - 0.066 * slump;
  crest(k, a, id, 0.39 + arch, 0.535);
  const sniff = Math.sin(17 * t) * (0.5 + 0.5 * Math.sin(3 * t));
  const chin = 0.294 + arch * 0.48 + 0.027 * sniff + 0.077 * threat + 0.039 * bite;
  const z = 0.331 + 0.116 * leap - 0.071 * coil + 0.027 * sniff;
  k.part('carapace', 'suit', hide, 0, 0.329 + arch, -0.083, 0.447, 0.484, 0.791, 0.24);
  k.part('carapace', 'suit', pelt, 0, 0.425 + arch, -0.082, 0.398, 0.344, 0.713, 0.22);
  for (let i = 0; i < 8; i++) {
    const u = i / 7,
      y = 0.457 + arch + 0.107 * Math.sin(Math.PI * u),
      v = -0.368 + u * 0.557;
    k.rod(
      i % 3 ? pelt : hide,
      0.067,
      0,
      y,
      v,
      ((i % 3) - 1) * 0.056,
      y + 0.099 + (i % 2) * 0.036,
      v - 0.119,
      'suit',
      'spike',
    );
  }
  k.part('carapace', 'suit', hide, 0, chin + 0.082, z, 0.331, 0.309, 0.522, 0.255);
  k.part('carapace', 'suit', 0x765445, 0, chin + 0.016, z + 0.181, 0.194, 0.151, 0.323, 0.127);
  k.part('sphere', 'wet', pitch, 0, chin + 0.013, z + 0.334, 0.101, 0.082, 0.084);
  k.part('sphere', 'wet', throat, 0, chin - 0.066, z + 0.171, 0.192, 0.117 + 0.054 * bite, 0.23, 0.15);
  k.part('carapace', 'suit', pelt, 0, chin - 0.115 - 0.05 * bite, z + 0.141, 0.162, 0.076, 0.279, 0.205 + 0.18 * bite);
  for (const s of sides) {
    // Orejas desgarradas, huecos oculares estrechos y pequeños puntos de luz.
    const tip = chin + (s > 0 ? 0.296 : 0.367) + 0.033 * Math.sin(t * 7 + s);
    k.rod(pelt, 0.19, s * 0.095, chin + 0.143, z - 0.088, s * 0.239, tip, z - 0.196, 'suit', 'fang');
    k.rod(raw, 0.121, s * 0.113, chin + 0.153, z - 0.044, s * 0.224, tip - 0.033, z - 0.135, 'suit', 'spike');
    k.part('sphere', 'gasket', pitch, s * 0.118, chin + 0.116, z + 0.135, 0.118, 0.098, 0.173, 0.2, s * 0.61);
    k.part(
      'sphere',
      'light',
      0xff220e,
      s * 0.138,
      chin + 0.13,
      z + 0.183,
      0.067,
      0.028,
      0.044,
      0.28,
      s * 0.61,
      s * 0.52,
    );
    k.part('sphere', 'light', 0xffce81, s * 0.144, chin + 0.136, z + 0.2, 0.011, 0.014, 0.009);
    k.part(
      'carapace',
      'suit',
      pelt,
      s * 0.106,
      chin + 0.179,
      z + 0.083,
      0.093,
      0.069,
      0.214,
      0.275,
      -s * 0.2,
      s * 0.48,
    );
    k.rod(bone, 0.056, s * 0.033, chin - 0.023, z + 0.287, s * 0.019, chin - 0.177, z + 0.316, 'shell', 'fang');
    k.rod(
      bone,
      0.026,
      s * 0.073,
      chin - 0.125 - 0.05 * bite,
      z + 0.208,
      s * 0.085,
      chin - 0.062 - bite * 0.037,
      z + 0.214,
      'shell',
      'fang',
    );
    for (let i = 0; i < 3; i++) {
      k.rod(
        0xc0ad9d,
        0.008,
        s * 0.066,
        chin - 0.014,
        z + 0.21,
        s * (0.314 + 0.025 * i),
        chin - 0.04 + i * 0.024,
        z + 0.34 - 0.118 * i,
        'suit',
        'spike',
      );
      k.rod(
        i === 1 && s < 0 ? raw : hide,
        0.043,
        s * 0.145,
        0.44 + arch,
        0.09 - 0.073 * i,
        s * 0.237,
        0.303 + arch,
        -0.035 - 0.084 * i,
        'suit',
        'fang',
      );
    }
    for (let i = 0; i < 6; i++) {
      const v = 0.176 - i * 0.073,
        h = 0.399 + arch + 0.095 * Math.sin((i + 1) * 0.52);
      k.rod(
        i % 3 ? hide : 0x83624c,
        0.054,
        s * 0.109,
        h,
        v,
        s * (0.22 + 0.023 * (i % 2)),
        h + 0.057 - 0.045 * (i % 3),
        v - 0.155,
        'suit',
        'spike',
      );
      k.rod(
        i % 3 ? pelt : hide,
        0.042,
        s * 0.128,
        chin + 0.102,
        z + 0.06 - i * 0.012,
        s * 0.235,
        chin + 0.086 - i * 0.015,
        z - 0.074 - 0.021 * i,
        'suit',
        'spike',
      );
    }
    for (const front of [false, true]) {
      const phase = step + (s < 0 ? Math.PI : 0) + (front ? 2.36 : 0);
      const swing = walk * Math.sin(phase),
        lift = walk * Math.max(0, Math.cos(phase));
      const limb = front ? 0.166 : -0.228;
      const toe = limb + 0.085 + 0.177 * swing + leap * (front ? 0.2 : -0.235);
      const knee = limb + (front ? -0.103 : 0.113) + swing * 0.08;
      const y = 0.161 + 0.074 * lift + arch * 0.41,
        paw = 0.044 + 0.11 * lift + 0.06 * leap;
      k.part(
        'sphere',
        'suit',
        front ? hide : pelt,
        s * 0.156,
        0.263 + arch * 0.5,
        limb,
        0.183,
        0.296,
        front ? 0.193 : 0.312,
        0.29,
      );
      k.rod(hide, front ? 0.109 : 0.146, s * 0.151, 0.275 + arch * 0.48, limb, s * 0.234, y, knee, 'suit', 'sleeve');
      k.rod(raw, 0.069, s * 0.234, y, knee, s * 0.223, paw, toe, 'suit');
      k.part('sphere', 'suit', raw, s * 0.223, paw, toe + 0.025, 0.112, 0.059, 0.148);
      for (let j = -1; j < 2; j++)
        k.rod(
          bone,
          0.023,
          s * 0.223 + j * 0.029,
          paw,
          toe + 0.065,
          s * 0.228 + j * 0.046,
          paw - 0.031,
          toe + 0.148,
          'shell',
          'fang',
        );
    }
  }
  let x = 0,
    y = 0.267 + arch,
    v = -0.36;
  for (let j = 1; j <= 14; j++) {
    const u = j / 14,
      nx = (0.31 * Math.sin(5.4 * u - 0.33) + 0.146 * Math.sin(6 * t - 6 * u)) * u,
      ny = 0.031 + 0.236 * (1 - u) ** 5 + (0.039 + 0.04 * walk) * u * (1 + Math.sin(7 * u - t * 5)),
      nz = -0.36 - 1.026 * u + 0.107 * Math.sin(u * 6);
    k.rod(j % 2 ? 0x914e4a : 0x71393c, 0.094 - 0.076 * u, x, y, v, nx, ny, nz, 'suit', 'sleeve');
    x = nx;
    y = ny;
    v = nz;
  }
}
/** El Rasgador se sostiene sobre dos trípodes alternos. Los brazos se pliegan al acechar. */
function crawler(k: Parts, a: Instinct, large: boolean, id: ShipStyle) {
  const shell = id === 'aurora' ? 0x384777 : id === 'nexo' ? 0x102326 : large ? 0x271c1d : 0x552c36,
    edge = id === 'aurora' ? 0x9caadd : id === 'nexo' ? 0x5d9483 : 0x8c4937,
    tendon = 0x79283a;
  const { t, walk, coil, leap, bite, slump, threat } = a,
    step = a.phase * (large ? 1 : 1.55);
  const height = 0.494 - 0.146 * coil + 0.032 * Math.sin(2 * step) * walk - 0.216 * slump;
  crest(k, a, id, height + 0.026, large ? 1 : 0.79);
  const neck =
    height +
    (large ? 0.433 : 0.149) +
    0.088 * threat -
    0.132 * coil +
    0.021 * Math.sin(t * 5) -
    0.093 * leap -
    0.152 * slump;
  const z = 0.209 + leap * 0.25 - coil * 0.123 + bite * 0.076;
  const jaw = 0.041 + 0.092 * threat + 0.03 * Math.abs(Math.sin(t * 4)) + 0.102 * (leap + bite);
  k.part('carapace', 'chitin', shell, 0, height, -0.242, 0.515, 0.5, 0.807, -0.21);
  k.part('carapace', 'chitin', throat, 0, height + 0.042, -0.067, 0.451, 0.408, 0.658, -0.33);
  for (let i = 0; i < 5; i++) {
    const u = i / 4,
      y = height + 0.12 + u * (neck - height - 0.097),
      v = -0.309 + u * (z + 0.244);
    k.part('carapace', 'chitin', i % 2 ? shell : edge, 0, y, v, 0.51 - 0.193 * u, 0.31, 0.334, -0.32);
    k.rod(shell, 0.121, 0, y + 0.034, v, 0, y + 0.346 - 0.073 * u, v - 0.285, 'chitin', 'fang');
  }
  k.part('carapace', 'chitin', shell, 0, neck, z, 0.497, 0.381, 0.568, 0.071);
  // El perfil se reconoce también de frente y a distancia. Las piezas siguen el cuello.
  if (id === 'nexo') {
    k.part('bevel', 'alloy', 0x37534f, 0, neck + 0.059, z + 0.15, 0.529, 0.245, 0.385, -0.11);
    k.part('bevel', 'glass', 0x041611, 0, neck + 0.037, z + 0.323, 0.483, 0.132, 0.087);
    const scan = 0.115 * Math.sin(t * 5);
    k.part('box', 'light', 0x69ffbd, scan, neck + 0.034, z + 0.37, 0.178, 0.018, 0.009);
    for (const s of sides) {
      const sway = Math.sin(t * 4 + s) * 0.06;
      k.rod(0x739595, 0.068, s * 0.17, neck + 0.11, z, s * 0.34, neck + 0.32 + sway, z - 0.087);
      k.rod(0x213e40, 0.064, s * 0.34, neck + 0.32 + sway, z - 0.087, s * 0.56, neck + 0.198, z + 0.208);
      k.part('sphere', 'light', 0x59ffca, s * 0.56, neck + 0.198, z + 0.208, 0.063, 0.071, 0.061);
      k.rod(0x232e32, 0.085, s * 0.22, neck, z + 0.227, s * 0.305, neck - 0.234 - jaw, z + 0.328, 'alloy', 'sleeve');
    }
  } else if (id === 'aurora') {
    for (const s of sides) {
      for (let i = 0; i < 3; i++) {
        const u = (i + 1) / 3,
          flare = 0.09 * threat + 0.03 * Math.sin(3 * t + i);
        const tip = s * (0.285 + u * 0.247 + flare),
          top = neck + 0.39 - 0.245 * u;
        k.rod(0x9388bc, 0.186, s * 0.13, neck + 0.069, z + 0.04, tip, top, z - 0.204 + u * 0.14, 'visor', 'fang');
        k.rod(0x7af6ff, 0.022, s * 0.18, neck + 0.081, z + 0.079, tip, top, z - 0.17 + u * 0.14, 'light', 'spike');
      }
    }
  } else {
    k.part('carapace', 'chitin', 0x322022, 0, neck + 0.109, z - 0.103, 0.537, 0.348, 0.646, 0.06);
    for (const s of sides) {
      k.rod(0x7d4230, 0.13, s * 0.168, neck + 0.039, z + 0.08, s * 0.347, neck + 0.232, z - 0.081, 'chitin', 'sleeve');
      k.rod(0xd0a174, 0.105, s * 0.347, neck + 0.232, z - 0.081, s * 0.211, neck + 0.39, z + 0.008, 'shell', 'fang');
      k.rod(
        0xe4c194,
        0.089,
        s * 0.223,
        neck - 0.079,
        z + 0.147,
        s * (0.156 + jaw * 0.28),
        neck - 0.361,
        z + 0.391,
        'shell',
        'fang',
      );
    }
    for (let i = 0; i < 3; i++)
      k.part(
        'box',
        'light',
        0xfe5518,
        0,
        neck + 0.113 + i * 0.032,
        z + 0.207 - 0.01 * i,
        0.107 - i * 0.019,
        0.009,
        0.012,
      );
  }
  k.part('sphere', 'wet', throat, 0, neck - 0.107, z + 0.175, 0.342, 0.185 + jaw, 0.239);
  k.part('carapace', 'chitin', shell, 0, neck - 0.157 - jaw * 0.54, z + 0.117, 0.305, 0.123, 0.365, 0.071 + jaw);
  for (const s of sides) {
    for (let i = 0; i < 3; i++) {
      const phase = step + i * Math.PI + (s < 0 ? Math.PI : 0);
      const lift = Math.max(0, Math.sin(phase)) * walk,
        swing = Math.cos(phase) * walk;
      const dz = (1 - i) * 0.343 - 0.138;
      const joint = 0.395 + 0.113 * coil + 0.044 * swing;
      const y = height + 0.14 + 0.081 * lift + 0.046 * coil;
      const toe = (1 - i) * 0.536 - 0.09 + 0.257 * swing - 0.137 * leap;
      const tx = s * (0.597 + 0.145 * coil + 0.081 * lift - 0.063 * leap),
        ty = 0.026 + 0.199 * lift + 0.129 * leap;
      k.rod(tendon, 0.102, s * 0.131, height - 0.073, dz * 0.59, s * joint, y, dz + 0.033 * swing, 'wet', 'sleeve');
      k.rod(shell, 0.128, s * joint, y, dz + 0.033 * swing, tx, ty, toe, 'chitin', 'fang');
      k.rod(edge, 0.077, s * joint, y - 0.069, dz, s * (joint + 0.094), y + 0.136, dz - 0.062, 'chitin', 'spike');
      k.rod(
        bone,
        0.045,
        tx * 0.956 + s * joint * 0.044,
        ty * 0.956 + y * 0.044,
        toe * 0.956 + dz * 0.044,
        tx - s * 0.043,
        ty - 0.023,
        toe + 0.072,
        'shell',
        'fang',
      );
    }
    // Aberturas incandescentes bajo la visera y dos hileras de dientes.
    k.part(
      'carapace',
      'chitin',
      edge,
      s * 0.13,
      neck + 0.085,
      z + 0.043,
      0.226,
      0.159,
      0.581,
      0.343,
      -s * 0.262,
      s * 0.28,
    );
    k.part('sphere', 'gasket', pitch, s * 0.139, neck + 0.014, z + 0.193, 0.189, 0.089, 0.142, 0, -s * 0.26, 0.37 * s);
    for (let j = 0; j < 3; j++) {
      k.part(
        'sphere',
        'light',
        j ? 0xff4719 : 0xffc549,
        s * (0.092 + 0.048 * j),
        neck + 0.001 + 0.023 * j,
        z + 0.269 - 0.014 * j,
        0.066 - 0.009 * j,
        0.026,
        0.032,
        0,
        0,
        s * 0.412,
      );
      const x = s * (0.032 + j * 0.046),
        v = z + 0.289 - j * 0.017;
      k.rod(bone, 0.046, x, neck - 0.048, v, x * 0.89, neck - 0.162 + 0.016 * (j % 2), v + 0.032, 'shell', 'fang');
      k.rod(
        bone,
        0.037,
        x * 0.81,
        neck - 0.157 - jaw * 0.51,
        v - 0.017,
        x,
        neck - 0.106 - jaw * 0.45,
        v + 0.017,
        'shell',
        'fang',
      );
    }
    k.rod(
      gum,
      0.086,
      s * 0.151,
      neck - 0.044,
      z + 0.117,
      s * (0.217 + jaw * 0.27),
      neck - 0.178,
      z + 0.277,
      'wet',
      'sleeve',
    );
    k.rod(
      bone,
      0.082,
      s * (0.217 + jaw * 0.27),
      neck - 0.178,
      z + 0.277,
      s * (0.088 + jaw * 0.29),
      neck - 0.146 - jaw * 0.36,
      z + 0.426,
      'shell',
      'fang',
    );
    k.rod(shell, 0.133, s * 0.171, neck + 0.026, z + 0.051, s * 0.317, neck + 0.288, z - 0.251, 'chitin', 'fang');
    k.rod(edge, 0.07, s * 0.137, neck + 0.119, z + 0.032, s * 0.194, neck + 0.259, z - 0.3, 'chitin', 'spike');
    if (!large) {
      k.rod(
        edge,
        0.034,
        s * 0.11,
        neck + 0.089,
        z + 0.159,
        s * 0.408,
        neck + 0.316 + 0.076 * Math.sin(8 * t + s),
        z + 0.447,
        'chitin',
        'spike',
      );
      continue;
    }
    // Garras falciformes. El codo se abre al cargar y la punta barre hacia dentro.
    const sx = s * 0.238,
      sy = neck - 0.192,
      sz = z - 0.176;
    const ex = s * (0.576 + 0.121 * coil - 0.155 * bite),
      ey = sy + 0.291 + 0.148 * coil + 0.053 * Math.sin(5.4 * t + s) - 0.273 * bite;
    const ez = sz - 0.101 + 0.308 * leap + 0.215 * bite;
    const wx = s * (0.589 - 0.199 * leap - 0.201 * bite),
      wy = ey - 0.368 - 0.088 * threat + 0.143 * leap;
    const wz = ez + 0.48 + 0.211 * leap + 0.102 * bite;
    k.part('carapace', 'chitin', edge, sx, sy + 0.051, sz, 0.281, 0.335, 0.481, 0.597, -s * 0.553);
    k.rod(tendon, 0.145, sx, sy, sz, ex, ey, ez, 'wet', 'sleeve');
    k.rod(shell, 0.169, ex, ey, ez, wx, wy, wz, 'chitin', 'fang');
    k.rod(edge, 0.132, ex, ey, ez, s * 0.748, ey + 0.304, ez - 0.213, 'chitin', 'fang');
    const endY = Math.max(0.086, wy - 0.317 + 0.19 * leap);
    k.rod(0xd5b490, 0.124, wx, wy, wz, wx - s * 0.071, endY, wz + 0.133, 'shell', 'fang');
    k.rod(
      bone,
      0.065,
      wx - s * 0.046,
      wy * 0.25 + endY * 0.75,
      wz + 0.096,
      wx - s * 0.244,
      endY - 0.044,
      wz + 0.187,
      'shell',
      'spike',
    );
  }
}
/** Faringe inclinada, con dos anillos de dientes que se contraen en contrafase. */
function colony(k: Parts, a: Instinct, key: string, id: ShipStyle) {
  const queen = key === 'reina',
    slug = key === 'babosa',
    angry = queen || key === 'glorp_big';
  const skin =
    id === 'aurora'
      ? 0x69659b
      : id === 'nexo'
        ? 0x245750
        : queen
          ? 0x64304d
          : slug
            ? 0x856242
            : angry
              ? 0x6a6127
              : 0x567138;
  const spine = queen ? 0xb35563 : slug ? 0x423e41 : 0x374632;
  const { t, walk, coil, leap, bite, slump, threat } = a,
    step = a.phase * 1.16;
  const pulse = Math.sin(t * 4.3 + step * 0.25);
  const height = (slug ? 0.282 : 0.413) + 0.028 * pulse + 0.066 * Math.sin(step) * walk - 0.095 * (slump + coil);
  crest(k, a, id, height + 0.085, slug ? 0.75 : 1);
  const cy = height + 0.049 + 0.068 * threat,
    cz = 0.285 + 0.132 * leap - 0.083 * coil + 0.061 * bite;
  const aperture = (slug ? 0.169 : 0.224) + 0.014 * pulse + 0.036 * threat + 0.047 * bite - 0.033 * coil;
  const w = 0.858 - 0.16 * leap + 0.13 * coil;
  k.part(
    'carapace',
    'chitin',
    skin,
    0,
    height,
    cz - 0.371,
    w,
    slug ? 0.536 : height * 1.92,
    slug ? 1.09 : 0.878,
    -0.11,
  );
  for (let i = 0; i < 5; i++) {
    const u = i / 4,
      v = cz - 0.373 - u * (slug ? 0.75 : 0.304),
      h = height * (1.147 - 0.49 * u) + 0.051 * Math.sin(t * 4.6 + step - i);
    k.part(
      'carapace',
      'chitin',
      i % 2 ? spine : skin,
      0,
      h,
      v,
      w * (0.996 - u * 0.46),
      0.714 * (1 - u * 0.58),
      0.423,
      -0.58,
    );
    k.rod(spine, 0.115, 0, h + 0.153, v, 0, h + 0.573 - 0.22 * u, v - 0.233, 'chitin', 'fang');
  }
  for (const s of sides) {
    for (let i = 0; i < 4; i++) {
      const v = 0.217 - 0.181 * i,
        u = step + t * 3.1 + s + i * 1.62,
        ox = s * (0.373 + 0.058 * Math.sin(u));
      k.part('carapace', 'wet', skin, ox * 0.62, 0.125 + 0.033 * Math.sin(u), v, 0.462, 0.218, 0.391, 0.11, s * 0.67);
      k.rod(skin, 0.139, ox * 0.68, 0.161, v, ox, 0.108 + 0.081 * Math.sin(u), v + 0.136, 'chitin', 'sleeve');
      k.rod(
        spine,
        0.095,
        ox,
        0.108 + 0.081 * Math.sin(u),
        v + 0.136,
        ox + s * 0.103,
        0.022,
        v + 0.272 + 0.132 * Math.cos(u),
        'wet',
        'fang',
      );
      k.rod(
        spine,
        0.093,
        s * 0.228,
        height + 0.156,
        v - 0.073,
        s * (0.511 + 0.04 * (i % 2)),
        height + 0.407 - 0.069 * i,
        v - 0.28,
        'chitin',
        'fang',
      );
      k.part(
        'sphere',
        'light',
        angry ? 0xff5322 : 0xb5e740,
        s * (0.337 - 0.011 * i),
        height + 0.134 + 0.03 * (i % 2),
        0.129 - 0.143 * i,
        0.043,
        0.071,
        0.104,
        0.38,
        0,
        s * 0.13,
      );
    }
    const ax = s * (0.431 + 0.066 * Math.cos(t * 4 + s)),
      ay = cy + 0.224 + 0.071 * Math.sin(t * 5 + s);
    k.rod(spine, 0.098, s * 0.23, cy + 0.077, cz - 0.1, ax, ay, cz + 0.067, 'chitin', 'sleeve');
    k.rod(
      slug ? bone : skin,
      0.073,
      ax,
      ay,
      cz + 0.067,
      ax - s * 0.206,
      ay + 0.237 + 0.072 * Math.cos(4 * t),
      cz + (slug ? 0.401 : 0.186),
      'chitin',
      'fang',
    );
  }
  // El disco está orientado hacia arriba para poder leer la boca también desde cubierta.
  k.part('sphere', 'chitin', skin, 0, cy - 0.021, cz - 0.083, aperture * 2.88, aperture * 2.66, 0.47, -0.5);
  k.part('sphere', 'wet', gum, 0, cy + 0.044, cz + 0.082, aperture * 2.22, aperture * 2.19, 0.243, -0.5);
  k.part('sphere', 'gasket', pitch, 0, cy + 0.091, cz + 0.159, aperture * 1.96, aperture * 1.94, 0.131, -0.5);
  k.part('seal', 'wet', 0x771b2a, 0, cy + 0.107, cz + 0.196, aperture * 1.308, aperture * 1.308, 0.337, -0.5);
  const count = queen ? 22 : 14;
  for (let i = 0; i < count; i++) {
    const u = (2 * Math.PI * i) / count,
      x = Math.sin(u),
      y = Math.cos(u);
    const inner = aperture * (0.599 - 0.154 * (i % 2) + 0.087 * Math.sin(5 * t + i));
    k.rod(
      bone,
      0.05,
      x * aperture * 0.935,
      cy + 0.087 + y * aperture * 0.82,
      cz + 0.161 - y * aperture * 0.448,
      x * inner,
      cy + 0.138 + y * inner * 0.877,
      cz + 0.271 - y * inner * 0.48,
      'shell',
      'fang',
    );
    if (i % 2)
      k.rod(
        0xe4c792,
        0.034,
        x * aperture * 0.55,
        cy + 0.11 + y * aperture * 0.48,
        cz + 0.206 - y * aperture * 0.26,
        x * 0.053,
        cy + 0.126 + y * 0.045,
        cz + 0.227 - y * 0.025,
        'shell',
        'spike',
      );
    if (queen && y > -0.25)
      k.rod(
        spine,
        0.116,
        x * 0.249,
        cy + y * 0.204,
        cz - 0.15,
        x * 0.651,
        cy + y * 0.683,
        cz - 0.491,
        'chitin',
        'fang',
      );
  }
}

export function drawCreature(k: Parts, key: string, p: Pose, size: number, flags: number, id: ShipStyle) {
  const liftOff = p.float;
  const scale = size * (1 - Math.min(0.38, liftOff * 0.52));
  const tilt = liftOff * Math.sin(k.animation.time * 1.81 + p.x + 0.62 * p.z);
  k.shade(p.x, p.z, 1.3 * scale, 1.16 * scale);
  if (key === 'rogue' || key === 'cleanbot' || key === 'rey') {
    k.origin(p.x, liftOff, p.z, p.yaw, size, tilt * 0.56, -liftOff * 0.32);
    return sweeper(k, key, k.animation.time);
  }
  let a = movement.get(p);
  if (!a) {
    a = new Instinct(p);
    movement.set(p, a);
  }
  a.update(p, flags, k.animation.dt * (id === 'nexo' ? 1.21 : id === 'aurora' ? 0.9 : 1));
  const spin = a.skid * 0.62 + a.slump * 0.27;
  const lift = 0.118 * a.leap + 0.121 * spin;
  k.origin(
    p.x,
    lift * size + liftOff,
    p.z,
    p.yaw + 0.079 * Math.sin(a.phase) * a.walk + 0.33 * a.skid,
    size,
    spin + tilt * 0.68,
    -0.107 * a.leap + liftOff * 0.38,
  );
  if (key === 'rata') rodent(k, a, id);
  else if (key === 'invasor' || key === 'insecto') crawler(k, a, key === 'invasor', id);
  else colony(k, a, key, id);
}
export const creatureSize: Record<string, number> = {
  glorp: 0.884,
  glorp_big: 0.969,
  invasor: 1.04,
  babosa: 1.13,
  rata: 0.918,
  insecto: 0.48,
  rogue: 1,
  cleanbot: 1,
  reina: 2,
  rey: 2,
};
