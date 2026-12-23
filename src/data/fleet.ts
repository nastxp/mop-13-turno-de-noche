export const fleet = {
  aurora: {
    name: 'Aurora',
    number: '01',
    type: 'Exploración',
    species: 'Agujas de prisma',
    log: 'Un observatorio de casco blanco y pasarelas de vidrio. Las criaturas de los colectores despliegan aletas de cristal antes de saltar.',
    wall: 0xd3d8d0,
    edge: 0xbfcfdd,
    stripe: 0x375c86,
    deck: 0xa9b7be,
    lamp: 0x85eaff,
    glow: 0x24649b,
    air: 0x183754,
    sun: 0xfff6e8,
    fill: 0xc3ebff,
    rim: 0x71cbff,
    spill: 0xffc392,
    brightness: 1.04,
    fog: 0.9,
  },
  fragua: {
    name: 'Fragua',
    number: '02',
    type: 'Refinería',
    species: 'Desolladores de escoria',
    log: 'Un carguero de fundición con tuberías de cobre, cierres de presión y luces de sodio. Algo respira entre las costillas oxidadas del casco.',
    wall: 0xa18467,
    edge: 0x865036,
    stripe: 0xe18332,
    deck: 0x9e8676,
    lamp: 0xffb358,
    glow: 0x993907,
    air: 0x271612,
    sun: 0xffcb96,
    fill: 0xaeccda,
    rim: 0xff762e,
    spill: 0xff7339,
    brightness: 0.91,
    fog: 1.12,
  },
  nexo: {
    name: 'Nexo',
    number: '03',
    type: 'Enlace profundo',
    species: 'Parásitos de inducción',
    log: 'Un remolcador de rescate bajo la corteza de una luna. Sus bobinas alimentan una red de cables y parásitos con extremidades mecánicas.',
    wall: 0x486766,
    edge: 0x6a9690,
    stripe: 0x368471,
    deck: 0x618885,
    lamp: 0x78ffc2,
    glow: 0x106347,
    air: 0x04231d,
    sun: 0xacebd6,
    fill: 0x9cdad6,
    rim: 0x28ffab,
    spill: 0x5684ff,
    brightness: 1.02,
    fog: 1.14,
  },
} as const;

export type ShipStyle = keyof typeof fleet;
export const shipIds = Object.keys(fleet) as ShipStyle[];
export function shipStyle(id: unknown): ShipStyle {
  return typeof id === 'string' && Object.hasOwnProperty.call(fleet, id) ? (id as ShipStyle) : 'aurora';
}
export function cameraView(id: unknown) {
  return id === 'pov' ? ('pov' as const) : ('deck' as const);
}
