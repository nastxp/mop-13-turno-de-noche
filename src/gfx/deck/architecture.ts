import { fleet, type ShipStyle } from '../../data/fleet';
import { Parts, quarter, dark, rubber, steel, trim } from './parts';

// Elementos empotrados en el mamparo. Se repiten en el hangar y en las dos cámaras.
export function facade(
  k: Parts,
  ship: ShipStyle,
  x: number,
  y: number,
  z: number,
  side: number,
  n: number,
  power: boolean,
) {
  const hull = fleet[ship];
  const led = power ? hull.lamp : 0x7d210f;
  const depth = (d: number) => z + side * (0.568 + d);
  const mid = y * 0.5 + 0.31;
  const turn = side > 0 ? 0 : Math.PI;
  if (ship === 'aurora') {
    // Módulos de cerámica solapados, canales de luz y bandas de navegación.
    k.part('bevel', 'shell', hull.wall, x, mid, depth(0.014), 0.903, y - 0.056, 0.079);
    k.part('bevel', 'glass', 0x16385b, x, mid + 0.019, depth(0.056), 0.913, y * 0.34, 0.068);
    k.part('box', 'light', led, x, mid - y * 0.17, depth(0.084), 0.9, 0.016, 0.018);
    k.part('box', 'paint', hull.stripe, x, mid - y * 0.32, depth(0.056), 0.932, 0.057, 0.024);
    if (n % 3 === 0) {
      k.part('plane', 'screen', 0xffffff, x, mid + 0.02, depth(0.094), 0.616, y * 0.253, 1, 0, turn);
    } else {
      for (let j = 0; j < 3; j++)
        k.part(
          'box',
          'light',
          j === 1 ? 0xffba70 : led,
          x - 0.346 + j * 0.053,
          mid + 0.066,
          depth(0.092),
          0.03,
          0.026,
          0.008,
        );
    }
    for (const s of [-1, 1]) {
      k.part(
        'bevel',
        'shell',
        hull.edge,
        x + s * 0.403,
        mid + y * 0.312,
        depth(0.075),
        0.105,
        y * 0.312,
        0.142,
        0,
        0,
        s * 0.17,
      );
    }
  } else if (ship === 'fragua') {
    // Conducciones de vapor y abrazaderas. Cada cuarta sección lleva una válvula.
    for (let i = 0; i < 3; i++) {
      const h = mid + (i - 1) * 0.172;
      k.rod(i === 1 ? 0xb66031 : 0x644d43, i === 1 ? 0.183 : 0.116, x - 0.5, h, depth(0.087), x + 0.5, h, depth(0.087));
      k.rod(steel, i === 1 ? 0.218 : 0.14, x - 0.31, h, depth(0.087), x - 0.25, h, depth(0.087));
    }
    k.part('bevel', 'alloy', 0x4c3b38, x + 0.405, mid, depth(0.13), 0.128, y + 0.12, 0.184);
    k.part('plane', 'stripe', 0xe8c78b, x + 0.405, mid + 0.12, depth(0.226), 0.112, 0.32, 1, 0, turn);
    if (n % 4 === 0) {
      k.part('drum', 'alloy', dark, x, mid, depth(0.22), 0.24, 0.202, 0.24, quarter);
      k.part('seal', 'paint', 0xbf3119, x, mid, depth(0.333), 0.355, 0.355, 0.355);
      for (let j = 0; j < 3; j++)
        k.part('box', 'paint', 0xc54024, x, mid, depth(0.333), 0.31, 0.026, 0.028, 0, 0, (j * Math.PI) / 3);
    } else if (n % 2) {
      k.part('box', 'light', led, x + 0.401, mid - 0.225, depth(0.23), 0.065, 0.124, 0.017);
    }
  } else {
    // Nichos de inducción con cableado suspendido y núcleos concéntricos.
    k.part('bevel', 'gasket', 0x101d24, x, mid, depth(0.045), 0.808, y - 0.032, 0.14);
    for (const s of [-1, 1]) {
      const line = x + s * 0.262;
      k.rod(0x26373e, 0.112, line, mid + y * 0.47, depth(0.17), line + s * 0.059, mid - 0.08, depth(0.193), 'gasket');
      k.rod(0x415159, 0.078, line + s * 0.059, mid - 0.08, depth(0.193), x + s * 0.15, mid - y * 0.45, depth(0.13));
      k.rod(0x49676d, 0.04, line + s * 0.115, mid + y * 0.44, depth(0.15), x + s * 0.06, mid, depth(0.213));
    }
    if (n % 3 === 0) {
      for (let i = 0; i < 3; i++) {
        const d = 0.477 - i * 0.132;
        k.part('seal', i === 1 ? 'light' : 'alloy', i === 1 ? led : trim, x, mid, depth(0.148 + i * 0.016), d, d, d);
      }
      k.part('sphere', 'glass', 0x224f4c, x, mid, depth(0.19), 0.19, 0.19, 0.09);
    } else {
      for (let j = 0; j < 5; j++)
        k.part(
          'box',
          j === n % 5 ? 'light' : 'alloy',
          j === n % 5 ? led : hull.edge,
          x,
          mid + (j - 2) * 0.108,
          depth(0.123),
          0.26,
          0.041,
          0.09,
        );
    }
  }
}

export function aisle(k: Parts, id: ShipStyle, x: number, z: number, sign: number, power: boolean) {
  const hull = fleet[id],
    led = power ? hull.lamp : 0x91260e;
  if (id === 'aurora') {
    k.part('bevel', 'shell', hull.wall, x, 0.012, z, 0.989, 0.025, 0.87);
    k.part('box', 'paint', hull.stripe, x, 0.027, z + sign * 0.25, 1, 0.005, 0.107);
    k.part('box', 'light', led, x, 0.03, z + sign * 0.37, 0.91, 0.008, 0.036);
    k.part('box', 'paint', 0xb68943, x, 0.031, z + sign * 0.16, 1, 0.004, 0.014);
  } else if (id === 'fragua') {
    k.part('box', 'gasket', rubber, x, 0.018, z + sign * 0.28, 1, 0.026, 0.368);
    for (let j = 0; j < 7; j++)
      k.part('box', 'alloy', 0x9a8175, x - 0.428 + j / 7, 0.038, z + sign * 0.28, 0.077, 0.022, 0.323);
    k.part('plane', 'stripe', 0xe29d4b, x, 0.012, z + sign * 0.02, 0.94, 0.102, 1, -quarter);
    k.part('box', 'light', led, x, 0.032, z + sign * 0.086, 0.18, 0.015, 0.017);
  } else {
    k.part('box', 'gasket', rubber, x, 0.018, z + sign * 0.32, 1, 0.03, 0.297);
    for (const side of [-1, 1])
      k.rod(
        0x405e60,
        0.063,
        x - 0.5,
        0.037,
        z + sign * 0.32 + side * 0.081,
        x + 0.5,
        0.037,
        z + sign * 0.32 + side * 0.081,
      );
    for (let i = 0; i < 3; i++)
      k.part('box', 'light', led, x - 0.315 + i * 0.32, 0.041, z + sign * 0.32, 0.21, 0.012, 0.024);
    k.part('box', 'alloy', trim, x - 0.44, 0.071, z + sign * 0.32, 0.045, 0.02, 0.28);
  }
}
