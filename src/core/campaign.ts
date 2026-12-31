import type { RoomId } from '../types';
import type { ShiftStats } from '../systems/ShiftStats';

export type Priority = 'taller' | 'rescate' | 'ciencia';
export interface Campaign {
  wear: number;
  faults: string[];
  bonds: Record<string, number>;
  rescues: number;
  repairs: number;
  specimens: number;
  losses: number;
  endings: string[];
}
export const endings = {
  puerto: ['A remolque', 'Con el casco al límite, la tripulación solicita un remolcador. El último parte pide que devuelvas el cubo.'],
  familia: ['Nadie se queda atrás', 'La tripulación firma tu ascenso a jefe de rescate. Tu primera orden es instalar pasamanos.'],
  reserva: ['La primera reserva orbital', 'Los ejemplares que entregaste vivos fundan un santuario. Un Glorp es el primero en fichar.'],
  taller: ['La nave que no se jubiló', 'Los refuerzos pasan la inspección. La nave seguirá en servicio y tu nombre queda grabado en el casco.'],
  relevo: ['El relevo', 'Se encienden las luces del puerto. La siguiente cuadrilla te entrega un café y encuentra la primera mancha.'],
} as const;
export type Ending = keyof typeof endings;
const safe = (value: unknown, max = 9999) => typeof value === 'number' && Number.isFinite(value)
  ? Math.max(0, Math.min(max, Math.round(value))) : 0;
const unique = (values: unknown, test: (s: string) => boolean, max: number) =>
  Array.isArray(values) ? [...new Set<string>(values.filter(s => typeof s === 'string' && test(s)))].slice(-max) : [];

export function readCampaign(data?: Partial<Campaign>): Campaign {
  const bonds = Object.entries(data?.bonds ?? {}).filter(([name, v]) =>
    name.length <= 45 && name.length > 0 && !Object.hasOwnProperty.call(Object.prototype, name) && Number.isFinite(v));
  return {
    wear: safe(data?.wear, 18),
    faults: unique(data?.faults, id => /^[a-z]+:[A-Za-z]+:[0-9]{1,2}$/.test(id), 5),
    bonds: Object.fromEntries(bonds.slice(-32).map(([name,v]) => [name, safe(v, 100)])),
    rescues: safe(data?.rescues), repairs: safe(data?.repairs),
    specimens: safe(data?.specimens), losses: safe(data?.losses),
    endings: unique(data?.endings, k => Object.prototype.hasOwnProperty.call(endings,k), 5),
  };
}
export function outcome(c: Campaign, priority: Priority): Ending {
  if (c.wear >= 14 || c.losses >= 5) return 'puerto';
  if (priority === 'ciencia' && c.specimens >= 3) return 'reserva';
  if (priority === 'rescate' && c.rescues > 0 && c.losses === 0) return 'familia';
  if (priority === 'taller' && c.repairs >= 3 && c.wear <= 6) return 'taller';
  if (c.rescues >= 3 && c.losses === 0) return 'familia';
  if (c.specimens >= 6) return 'reserva';
  if (c.repairs >= 6 && c.wear < 5) return 'taller';
  return 'relevo';
}

export function recordNight(before: Campaign, integrity: number, stats: ShiftStats, faults: string[],
  bonds: Record<string,number>, priority: Priority, finale: boolean) {
  const repairs = stats.cracksRepaired + stats.breachesSealed + stats.welds + stats.panelsRepaired;
  // El astillero corrige la mayor parte del daño nuevo durante el día. Escogerlo
  // como prioridad acelera además la recuperación del desgaste anterior.
  const newDamage = Math.max(0, 100 - before.wear - integrity);
  const c = readCampaign({ ...before, faults, bonds: {...before.bonds, ...bonds},
    wear: before.wear + newDamage * 0.26 + faults.length - repairs - (priority === 'taller' ? 3 : 1),
    repairs: before.repairs + repairs, rescues: before.rescues + stats.crewRescued,
    specimens: before.specimens + stats.creaturesCaptured, losses: before.losses + stats.deaths });
  const ending = finale ? outcome(c, priority) : undefined;
  if (ending) {
    if (!c.endings.includes(ending)) c.endings.push(ending);
    c.rescues = c.specimens = c.repairs = c.losses = 0;
  }
  return { c, ending };
}

export const atmosphericFlow = (oxygen: number, sealed: number, age: number, isolated: boolean) =>
  Math.sqrt(Math.min(1, Math.max(0, oxygen / 100))) * Math.max(0, 1 - sealed) *
  (isolated ? 0.32 + 0.68 * Math.exp(-age / 5) : 1) * (1 + 0.7 * Math.exp(-age / 2.4));

export function spread(room: RoomId | null, oxygen: number, fuel: boolean, wet: boolean, intensity: number) {
  if (oxygen <= 14) return 0;
  const air = Math.min(1, (oxygen - 14) / 55);
  const material = room === 'dormitorios' ? 1.65 : room === 'hidroponico' ? 1.28 :
    room === 'ingenieria' || room === 'banos' ? 0.48 : 1;
  return air * (wet ? 0.18 : 1) * (0.016 * material * intensity + (fuel ? 0.30 : 0));
}
