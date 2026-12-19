import { fleet, shipIds, type ShipStyle } from '../data/fleet';

/** Cada sello se consigue en una guardia. Los sellos de guardias anteriores se conservan. */
export const stamps = [
  { bit: 1, title: 'Primera pasada', goal: 'Retira 6 residuos en un turno' },
  { bit: 2, title: 'Por contrato', goal: 'Completa una tarea con recompensa' },
  { bit: 4, title: 'Sin pausa', goal: 'Encadena 6 limpiezas con un máximo de 12 s entre ellas fuera de Zen' },
] as const;
export type Passport = Partial<Record<ShipStyle, number>>;
export const totalStamps = stamps.length * shipIds.length;

export function readMask(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 7 ? value : 0;
}
export function earnStamps(cleaned: number, tasks: number, streak: number) {
  return (cleaned >= 6 ? 1 : 0) | (tasks > 0 ? 2 : 0) | (streak >= 6 ? 4 : 0);
}
export function stampCount(book: Passport) {
  return shipIds.reduce((n, ship) => n + stamps.filter(s => readMask(book[ship]) & s.bit).length, 0);
}
export function nextGoal(book: Passport, current: ShipStyle, zen = false) {
  const order = [current, ...shipIds.filter(id => id !== current)];
  for (const id of order) {
    const next = stamps.find(s => !(readMask(book[id]) & s.bit) && !(zen && s.bit === 4));
    if (next) return `${fleet[id].name} · ${next.goal}`;
  }
  if (zen && stampCount(book) < totalStamps) return nextGoal(book, current);
  return 'Flota completa · Uniforme Eclipse disponible en el vestuario';
}
