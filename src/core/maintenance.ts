export type RepairKind = 'drain' | 'circuit' | 'pipe' | 'hull' | 'reactor';
export interface RepairBoard {
  kind: RepairKind;
  ticket: number;
  revision: number;
  cells: number[];
  target: number;
  fault: boolean;
}

// Los contactos son máscaras de cuatro bits en sentido horario.
export const N = 1,
  E = 2,
  S = 4,
  W = 8;
const layouts = [
  [W | E, W | S, 0, 0, N | E, W | S, 0, 0, N | E],
  [W | S, E | S, W | S, N | E, W | N, N | S, 0, 0, N | E],
  [W | S, 0, 0, N | S, S | E, W | S, N | E, W | N, N | E],
  [W | E, W | E, W | S, E | S, W | E, W | N, N | E, W | E, W | E],
];
export const rotateContact = (n: number) => ((n << 1) & 15) | (n >> 3);

export function liveContacts(cells: number[]) {
  const live = new Set<number>();
  const pending = cells[0] & W ? [0] : [];
  while (pending.length) {
    const i = pending.pop()!;
    if (live.has(i)) continue;
    live.add(i);
    const pins = cells[i];
    if (i > 2 && pins & N && cells[i - 3] & S) pending.push(i - 3);
    if (i < 6 && pins & S && cells[i + 3] & N) pending.push(i + 3);
    if (i % 3 && pins & W && cells[i - 1] & E) pending.push(i - 1);
    if (i % 3 !== 2 && pins & E && cells[i + 1] & W) pending.push(i + 1);
  }
  return live;
}

export const watts = [1, 2, 4, 8, 16];
export const output = (b: RepairBoard) => b.cells.reduce((s, v, i) => s + v * watts[i], 0);
export const nextBolt = (b: RepairBoard) => (b.target + [0, 3, 1, 4, 2, 5][b.cells.filter(Boolean).length]) % 6;
export const contactCount = (b: RepairBoard) => b.cells.filter(Boolean).length;

export function makeBoard(kind: RepairKind, ticket: number, key: string, multiplier = 1): RepairBoard {
  let n = 2166136261;
  for (const c of key) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0;
  const pick = (count: number) => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return Math.floor((n / 4294967296) * count);
  };
  const b: RepairBoard = { kind, ticket, revision: 0, cells: [], target: 0, fault: false };
  switch (kind) {
    case 'circuit': {
      b.target = pick(layouts.length);
      const route = layouts[b.target];
      b.cells = route.slice();
      const spare = route.flatMap((v, i) => (v ? [i] : []));
      // Solo se desorientan contactos que forman parte de un camino solucionable.
      for (let j = 0; j < Math.ceil(4 * multiplier); j++) {
        const i = spare.splice(pick(spare.length), 1)[0];
        let value = route[i];
        // Una recta necesita un giro, un codo puede necesitar hasta tres.
        const turns = value === 5 || value === 10 ? 1 : 1 + pick(3);
        for (let r = 0; r < turns; r++) value = rotateContact(value);
        b.cells[i] = value;
      }
      break;
    }
    case 'drain':
      b.cells = [1 + pick(3)];
      b.target = b.cells[0] + [4, 5, 7][pick(3)];
      break;
    case 'pipe':
      b.cells = [1 + pick(3), pick(4), pick(4)];
      break;
    case 'hull':
      b.target = pick(6);
      b.cells = [0, 0, 0, 0, 0, 0];
      break;
    case 'reactor':
      b.cells = [0, 0, 0, 0, 0];
      b.target = [7, 11, 13, 14, 19, 21, 22, 25, 26, 28][pick(10)];
      break;
  }
  // Las mejoras conservan su ventaja al anticipar parte del trabajo manual.
  if (kind !== 'circuit' && multiplier < 1) {
    for (let i = 0; i < (multiplier < 0.55 ? 2 : 1); i++) {
      const move = hint(b);
      if (move === null) break;
      const copy = { ...b, cells: b.cells.slice() };
      if (stepBoard(copy, move) === 'done') break;
      b.cells = copy.cells;
    }
  }
  return b;
}

export type StepResult = 'invalid' | 'retry' | 'advance' | 'done';
/** El anfitrión valida cada paso. Ningún mensaje del cliente puede declarar una avería resuelta. */
export function stepBoard(b: RepairBoard, index: number): StepResult {
  const c = b.cells;
  if (!Number.isInteger(index) || index < 0 || index >= (b.kind === 'drain' ? 3 : c.length)) return 'invalid';
  let solved = false;
  b.fault = false;
  switch (b.kind) {
    case 'drain':
      if (index === 2) {
        solved = c[0] === b.target;
        b.fault = !solved;
      } else {
        const pressure = c[0] + (index === 0 ? 3 : -2);
        if (pressure < 0 || pressure > 12) b.fault = true;
        else c[0] = pressure;
      }
      break;
    case 'circuit': {
      if (!c[index]) return 'invalid';
      c[index] = rotateContact(c[index]);
      const live = liveContacts(c);
      solved = live.has(8) && !!(c[8] & E) && live.size === contactCount(b);
      break;
    }
    case 'pipe':
      c[index] = (c[index] + 1) % 4;
      if (index < 2) c[index + 1] = (c[index + 1] + 1) % 4;
      solved = c.every((v) => v === 0);
      break;
    case 'hull':
      if (c[index]) return 'invalid';
      if (index !== nextBolt(b)) b.fault = true;
      else c[index] = 1;
      solved = c.every(Boolean);
      break;
    case 'reactor':
      c[index] = 1 - c[index];
      solved = output(b) === b.target;
      b.fault = output(b) > b.target;
      break;
  }
  b.revision++;
  return solved ? 'done' : b.fault ? 'retry' : 'advance';
}

/** Una sola pista por vez. La presión siempre se resuelve dentro del intervalo del manómetro. */
export function hint(b: RepairBoard): number | null {
  const c = b.cells;
  switch (b.kind) {
    case 'circuit':
      return c.findIndex((v, i) => v !== layouts[b.target][i]);
    case 'pipe':
      return c.findIndex(Boolean);
    case 'reactor':
      return c.findIndex((v, i) => v !== Number(!!(b.target & watts[i])));
    case 'hull':
      return nextBolt(b);
    case 'drain': {
      if (c[0] === b.target) return 2;
      const visited = new Set([c[0]]);
      const queue = [{ n: c[0], first: -1 }];
      while (queue.length) {
        const { n, first } = queue.shift()!;
        for (const [index, delta] of [3, -2].entries()) {
          const next = n + delta;
          if (next < 0 || next > 12 || visited.has(next)) continue;
          visited.add(next);
          const action = first === -1 ? index : first;
          if (next === b.target) return action;
          queue.push({ n: next, first: action });
        }
      }
      return null;
    }
  }
}

/** Los mensajes de una sala solo pueden aportar valores del tablero, nunca texto ni HTML. */
export function validBoard(b: RepairBoard): boolean {
  const counts = { drain: 1, circuit: 9, pipe: 3, hull: 6, reactor: 5 };
  return (
    !!b &&
    typeof b.kind === 'string' &&
    Object.prototype.hasOwnProperty.call(counts, b.kind) &&
    Number.isSafeInteger(b.ticket) &&
    Number.isSafeInteger(b.revision) &&
    Number.isInteger(b.target) &&
    b.target >= 0 &&
    b.target <= (b.kind === 'circuit' ? 3 : 31) &&
    Array.isArray(b.cells) &&
    b.cells.length === counts[b.kind] &&
    b.cells.every((v) => Number.isInteger(v) && v >= 0 && v < 16)
  );
}
