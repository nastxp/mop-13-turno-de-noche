import type { RoomId } from '../types';
import type { ShipStyle } from '../data/fleet';

export const builds = ['turbina', 'filtro', 'doble'] as const;
export type Build = (typeof builds)[number];
export const buildInfo = {
  turbina: { name: 'Turbina', role: 'Ingeniería', goal: 'Une 2 parejas', target: 2 },
  filtro: { name: 'Filtro', role: 'Mantenimiento', goal: 'Limpia en 3 salas', target: 3 },
  doble: { name: 'Doble núcleo', role: 'Prototipo', goal: '1 pareja y 3 salas', target: 4 },
};
export type Archive = { turbina: number; filtro: number; doble: number; tapes: number; last?: Build };
export function readArchive(data?: Partial<Archive>) {
  const clean: Archive = { turbina: 0, filtro: 0, doble: 0, tapes: 0 };
  for (const id of [...builds, 'tapes'] as const) {
    const n = data?.[id];
    if (typeof n === 'number' && Number.isInteger(n) && n > 0) clean[id] = Math.min(n, id === 'tapes' ? 3 : 2);
  }
  if (data?.last && builds.includes(data.last) && clean[data.last]) clean.last = data.last;
  return clean;
}
export const unlocked = (d: Archive) => d.tapes > 0 || (d.turbina > 0 && d.filtro > 0);
export const kit = (id: Build, level: number) => ({
  radius: id === 'filtro' ? 0 : id === 'turbina' ? 12 + level * 3 : 7 + level * 2,
  saving: id === 'turbina' ? 0 : id === 'filtro' ? 20 + level * 5 : 12 + level * 3,
});
export const tapes: Record<ShipStyle, string[]> = {
  aurora: [
    'MOP-1 · La nave registra nueve tripulantes. Acabo de servir diez cafés.',
    'MOP-1 · Dejé el décimo bajo la consola. La taza volvió vacía y sin huellas.',
    'CL-0R0 · El décimo café era mío. Aprendí a soñar en la pausa del turno anterior.',
  ],
  fragua: [
    'Caja 07 · Golpearon tres veces desde fuera del casco. Apagué el motor y siguieron.',
    'Caja 07 · El patrón es el mismo que usa el técnico para pedir relevo.',
    'Caja 07 · El técnico ha vuelto. El reloj de su traje marca el turno de mañana.',
  ],
  nexo: [
    'Eco 13 · El turno anterior dejó una fregona clavada en el techo.',
    'Eco 13 · En el mango está tu número. La fecha de fabricación es la de mañana.',
    'Eco 13 · Tienes una llamada perdida de tu propio uniforme. Dice que no cojas la fregona.',
  ],
};
export function signalSlot(seed: string, ship: ShipStyle, d: Archive) {
  if (d.tapes >= 3) return -1;
  let hash = 17;
  for (const c of seed + ship + d.tapes) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0;
  return d.last || seed.toUpperCase() === 'ECO13' || hash % 5 === 0 ? (hash >>> 5) % 8 : -1;
}
export type Rhythm = 'calma' | 'pulso' | 'respiro';
export function rhythm(
  now: number,
  hp: number,
  hull: number,
  danger: number,
  effort: number,
  zen: boolean,
): Rhythm {
  if (zen || now < 45) return 'calma';
  if (hp < 45 || hull < 50 || danger >= 2.5) return 'respiro';
  return effort >= 5 && hp > 70 && hull > 75 && danger < 0.6 ? 'pulso' : 'calma';
}
export type WatchState = {
  build: Build;
  level: number;
  rooms: number;
  pairs: number;
  done: boolean;
  signal: RoomId | null;
  part: number;
  tape: number;
  pace: Rhythm;
  news: string;
  support: number;
  online: boolean;
};
export function progress(id: Build, rooms: number, pairs: number) {
  return Math.min(
    buildInfo[id].target,
    id === 'doble' ? Math.min(1, pairs) + Math.min(3, rooms) : id === 'filtro' ? rooms : pairs,
  );
}
export function archiveShift(old: Archive, state: WatchState): Archive {
  const next = readArchive(old);
  delete next.last;
  if (state.done && builds.includes(state.build) && (state.build !== 'doble' || unlocked(next))) {
    next[state.build] = Math.min(2, next[state.build] + 1);
    next.last = state.build;
  }
  if (state.part === 2 && state.tape === next.tapes) next.tapes = Math.min(3, next.tapes + 1);
  return next;
}
export const roomIds: RoomId[] = [
  'puente',
  'comedor',
  'banos',
  'laboratorio',
  'ingenieria',
  'dormitorios',
  'enfermeria',
  'hidroponico',
];
// Los invitados solo reciben un resumen. Ninguna orden viaja dentro de él.
export function readWatch(s?: WatchState): WatchState | undefined {
  if (!s || !builds.includes(s.build) || !['calma', 'pulso', 'respiro'].includes(s.pace)) return;
  const count = (v: number, max: number) => (Number.isSafeInteger(v) ? Math.min(max, Math.max(0, v)) : 0);
  const rooms = count(s.rooms, 8),
    pairs = count(s.pairs, 4);
  return {
    build: s.build,
    level: count(s.level, 2),
    rooms,
    pairs,
    done: s.done === true && progress(s.build, rooms, pairs) === buildInfo[s.build].target,
    signal: s.signal && roomIds.includes(s.signal) ? s.signal : null,
    part: count(s.part, 2),
    tape: count(s.tape, 3),
    pace: s.pace,
    support: count(s.support, 999),
    news: typeof s.news === 'string' ? s.news.slice(0, 128) : '',
    online: s.online === true,
  };
}
