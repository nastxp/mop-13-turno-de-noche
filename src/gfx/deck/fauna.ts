import { Parts, rubber, steel, trim, dark, amber, cyan, red, quarter } from './parts';

const moss = 0x94c951,
  violet = 0xac87cd,
  rose = 0xbc856e;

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

function rodent(k: Parts, t: number) {
  k.part('sphere', 'suit', 0x886f62, 0, 0.16, -0.079, 0.315, 0.271, 0.477);
  k.part('sphere', 'suit', 0xb3947a, 0, 0.207, 0.153, 0.279, 0.225, 0.267);
  k.part('sphere', 'suit', 0xcebaa0, 0, 0.167, 0.27, 0.15, 0.123, 0.155);
  k.part('sphere', 'gasket', dark, 0, 0.179, 0.346, 0.065, 0.044, 0.035);
  for (const s of [-1, 1]) {
    k.part('sphere', 'suit', rose, s * 0.117, 0.294, 0.117, 0.146, 0.146, 0.056, 0.36);
    k.part('sphere', 'glass', dark, s * 0.091, 0.235, 0.234, 0.056, 0.056, 0.056);
    for (const z of [-0.173, 0.124])
      k.part('sphere', 'suit', rose, s * 0.112, 0.047, z + Math.sin(12 * t + s + z * 13) * 0.045, 0.084, 0.08, 0.113);
  }
  const wiggle = Math.sin(t * 3) * 0.07;
  k.rod(rose, 0.032, 0, 0.118, -0.27, 0.09 + wiggle, 0.044, -0.497, 'suit');
  k.rod(rose, 0.02, 0.09 + wiggle, 0.044, -0.497, 0.24 + wiggle, 0.052, -0.62, 'suit');
}

function crawler(k: Parts, intruder: boolean, t: number) {
  const shell = intruder ? violet : 0xa04d2e;
  for (let i = 0; i < 3; i++) {
    const z = 0.245 - i * 0.22,
      y = 0.192 + Math.sin(t * 4 + i) * 0.017;
    k.part('sphere', 'shell', shell, 0, y, z, 0.388, 0.292, 0.369);
    k.part('sphere', 'alloy', dark, 0, y + 0.016, z - 0.086, 0.407, 0.295, 0.185);
    for (const s of [-1, 1]) {
      const arc = t * 8 + s * quarter + Math.PI * i,
        joint = 0.254 + 0.074 * Math.sin(arc);
      k.rod(shell, 0.07, s * 0.115, y, z, s * 0.307, joint, z + 0.041, 'shell');
      k.rod(
        rubber,
        0.047,
        s * 0.307,
        joint,
        z + 0.041,
        s * 0.432,
        0.037 + 0.06 * Math.max(0, Math.sin(arc)),
        z + Math.cos(arc) * 0.103,
        'gasket',
      );
    }
  }
  for (const s of [-1, 1]) {
    k.part('sphere', 'light', intruder ? red : amber, s * 0.092, 0.243, 0.392, 0.073, 0.054, 0.072);
    k.rod(shell, 0.018, s * 0.094, 0.236, 0.319, s * 0.227, 0.481, 0.567, 'shell');
  }
}

function colony(k: Parts, key: string, t: number) {
  const queen = key === 'reina',
    slug = key === 'babosa';
  const pulse = Math.sin(t * 3.6),
    col = queen ? 0x548732 : slug ? 0x6dad89 : moss;
  if (slug)
    for (let j = 0; j < 5; j++) {
      k.part('sphere', 'wet', col, 0, 0.109 + 0.028 * Math.sin(t * 5 + j), -0.125 * j, 0.458 - 0.048 * j, 0.231, 0.341);
    }
  k.part('sphere', 'wet', col, 0, 0.258, 0.049, 0.667 - pulse * 0.04, 0.504 + pulse * 0.055, 0.632);
  for (let i = 0; i < 8; i++) {
    const a = quarter * i * 0.5;
    k.part(
      'sphere',
      'wet',
      i % 2 ? col : moss,
      0.297 * Math.cos(a),
      0.101 + 0.028 * Math.sin(t * 5 + i),
      0.297 * Math.sin(a),
      0.212,
      0.177,
      0.212,
    );
    if (queen) {
      const x = 0.212 * Math.cos(a),
        z = 0.212 * Math.sin(a);
      const h = 0.62 + 0.088 * Math.cos(4 * a + t);
      k.rod(col, 0.048, x * 0.61, 0.314, z * 0.61, x, h, z, 'wet');
      k.part('sphere', 'shell', 0xe8c263, x, h, z, 0.192, 0.105, 0.192);
    }
  }
  for (const s of [-1, 1]) {
    const x = s * (slug ? 0.179 : 0.141),
      y = (slug ? 0.595 : 0.366) + 0.028 * pulse;
    if (slug) k.rod(col, 0.041, s * 0.07, 0.308, 0.21, x, y, 0.245, 'wet');
    k.part('sphere', 'paint', 0xf3ebbb, x, y, 0.254, 0.167, 0.18, 0.15);
    k.part('sphere', 'glass', rubber, x, y, 0.315, 0.091, 0.119, 0.078);
    k.part('sphere', 'light', 0xffffff, x + 0.018, y + 0.025, 0.352, 0.018, 0.018, 0.016);
  }
}

/** Siluetas distintas incluso al perder el color durante un apagón. */
export function drawCreature(k: Parts, key: string) {
  const t = k.animation.time;
  switch (key) {
    case 'rogue':
    case 'cleanbot':
    case 'rey':
      return sweeper(k, key, t);
    case 'rata':
      return rodent(k, t);
    case 'invasor':
    case 'insecto':
      return crawler(k, key === 'invasor', t);
    default:
      return colony(k, key, t);
  }
}
export const creatureSize: Record<string, number> = {
  glorp: 0.86,
  glorp_big: 2,
  invasor: 1.04,
  babosa: 1.13,
  rata: 0.84,
  insecto: 0.48,
  rogue: 1,
  cleanbot: 1,
  reina: 2,
  rey: 2,
};
