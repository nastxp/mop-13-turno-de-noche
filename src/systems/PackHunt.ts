import { TILE } from '../config';
import type { Creature } from '../entities/Creature';
import type { Crew } from '../entities/Crew';
import type { Player } from '../entities/Player';
import type { GameScene } from '../scenes/GameScene';
import { visible } from './watchActions';

type Point = { x: number; y: number };
type Shell = { armored: boolean; openUntil: number };
type Pair = Shell & { lead: Creature; wing: Creature; target: Player | Crew; until: number; side: number; beacon: boolean };
type Echo = Shell & { a: Point; b: Point; until: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const coords = (p: Point) => ({ x: Math.round(p.x), y: Math.round(p.y) });

/** Una sola pareja a la vez. Solo el anfitrión elige rutas y resuelve las intervenciones. */
export class PackHunt {
  active?: Pair;
  remote?: Echo;
  private next = 0;
  private planAt = 0;
  private round = 0;
  private waveAt = 6;
  private responseAt = 0;
  private grace = 0;
  private blockAt = 0;
  private reachable = true;
  private warning = false;
  constructor(private w: GameScene) {}

  get echo(): Echo | undefined {
    const a = this.active;
    return a ? { a: a.lead, b: a.wing, until: a.until, armored: a.armored, openUntil: a.openUntil } : this.remote;
  }

  packet() {
    const a = this.active;
    if (a) return { a: coords(a.lead), b: coords(a.wing), until: a.until, armored: a.armored, openUntil: a.openUntil };
  }

  inRange(p: Player) {
    const e = this.echo;
    if (!e || this.w.ship.zeroG || this.w.over || this.w.t >= e.until || !p.active || p.dead || p.hidden) return false;
    const near = (c: Point) => distance(p, c) <= 4 * TILE && visible(this.w, p, c);
    return near(e.a) || near(e.b);
  }

  scan(p: Player) {
    if (this.w.netRole === 'client' || !this.active || !this.inRange(p) || this.w.ship.zeroG || this.w.over) return false;
    const a = this.active, w = this.w;
    if (a.armored) {
      // Un segundo jugador no acumula pulsos. Un pulso al límite aún permite cambiar de herramienta.
      if (w.t < a.openUntil) return false;
      a.until = Math.max(a.until, w.t + 4);
      a.openUntil = Math.min(a.until, w.t + 7);
      a.side = -a.side;
      this.planAt = w.t;
      this.warning = false;
      w.soundAt('break', a.lead.x, a.lead.y, 0.8, 1.3);
      w.logbook.shot('Placas abiertas', 'Rocía a uno con espuma · ' + Math.ceil(a.openUntil - w.t) + ' s', a.lead.x, a.lead.y, true);
      return true;
    }
    this.end('radar');
    return true;
  }

  stop(c: Creature, tool: 'espuma' | 'hielo') {
    const a = this.active;
    if (
      this.w.netRole !== 'client' &&
      !this.w.over &&
      !this.w.ship.zeroG &&
      a &&
      this.w.t < a.until &&
      (a.lead === c || a.wing === c)
    ) {
      if (a.armored && this.w.t >= a.openUntil) {
        if (this.w.t >= this.blockAt) {
          this.blockAt = this.w.t + 2.5;
          this.w.soundAt('stalk', c.x, c.y, 0.62, 1.32);
          this.w.logbook.shot('Coraza cerrada', 'Usa el pulso del reloj a corta distancia', c.x, c.y, true);
        }
        return true;
      }
      this.end(tool);
    }
    return false; // El líquido solo rebota si las placas están cerradas.
  }

  private end(reason: 'radar' | 'espuma' | 'hielo' | 'timeout' | 'lost') {
    const w = this.w,
      a = this.active!;
    this.active = undefined;
    const won = reason !== 'timeout' && reason !== 'lost';
    this.next = w.t + (a.beacon ? 3 : 24);
    for (const c of [a.lead, a.wing]) {
      c.packRole = 0;
      if (!c.alive) continue;
      c.thinkT = 0;
      if (won || (a.beacon && reason === 'lost')) c.retreat(!won);
      else if (a.beacon) c.provoke('player', a.target);
    }
    if (won) {
      if ('health' in a.target && a.target.available && !a.target.hidden) a.target.savedFromPack();
      w.stats.packsBroken++;
      if (a.armored) this.grace = Math.max(-2, this.grace - 1);
      if (w.stats.story.length < 80) w.stats.story.push('Cerco roto con ' + reason + '. Los Rasgadores se retiraron.');
      w.logbook.shot('Cerco roto', 'La pareja se retira · ' + reason, a.target.x, a.target.y, true);
      w.soundAt('doorReady', a.lead.x, a.lead.y, 0.6);
    } else if (a.beacon && reason === 'lost') {
      // Una intervención de seguridad o un cambio de gravedad no consume una oportunidad.
      this.round--;
      this.waveAt = w.t + 10;
    } else if (reason === 'timeout') {
      if (a.armored) this.grace = Math.min(4, this.grace + 2);
      w.logbook.shot('¡Al ataque!', 'Esquiva el salto o usa espuma', a.target.x, a.target.y, a.beacon);
    }
  }

  private start(lead: Creature, wing: Creature, target: Player | Crew, beacon: boolean) {
    const w = this.w;
    const cross = (lead.x - target.x) * (wing.y - target.y) - (lead.y - target.y) * (wing.x - target.x);
    const armored = beacon ? w.rules.has('coraza') :
      (lead.carapace || wing.carapace || (w.rules.has('invasion') && w.t > 75 &&
        w.player.available.includes('espuma') && w.stats.packsBroken > 0));
    const duration = armored ? 16 + this.grace : beacon ? 12 : 4.5;
    this.active = { lead, wing, target, armored, openUntil: 0, until: w.t + duration, side: cross < 0 ? -1 : 1, beacon };
    this.blockAt = 0;
    lead.packRole = 1;
    wing.packRole = 2;
    for (const c of [lead, wing]) {
      c.carapace = armored;
      c.state = 'chase';
      c.chaseTarget = target;
      c.setEmote('alert', 1.25);
    }
    this.plan();
    this.responseAt = w.t + 0.58;
    this.warning = false;
    w.soundAt('stalk', lead.x, lead.y, 0.95, 0.8);
    w.logbook.shot(
      beacon ? 'Cerco ' + this.round + ' de 3' : 'Caza en pareja',
      armored ? 'Centinelas · Primero radar, luego espuma' : 'Acércate y usa el radar o la espuma',
      lead.x,
      lead.y,
      beacon,
    );
  }

  /** El segundo persigue la salida lateral de la presa. Elige el otro lado si hay pared. */
  private plan() {
    const w = this.w,
      a = this.active!;
    const { lead, wing, target: t } = a;
    this.planAt = w.t + 0.42;
    const dx = lead.x - t.x,
      dy = lead.y - t.y,
      d = Math.max(1, Math.hypot(dx, dy));
    const look = Math.min(0.38, 24 / Math.max(1, Math.hypot(t.vx, t.vy)));

    const path = (c: Creature, x: number, y: number, flank = false) => {
      const tx = Math.floor(x / TILE),
        ty = Math.floor(y / TILE),
        origin = c.tile();
      if (!w.map.isWalkable(tx, ty) || w.emerg.fireAt(tx, ty)) return false;
      if (flank && !visible(w, t, w.map.tileCenter(tx, ty))) return false;
      const steps = w.nav.findPath(origin.tx, origin.ty, tx, ty, {
        maxNodes: 550,
        cost: (x, y) =>
          w.emerg.fireAt(x, y) ? 18 : flank && Math.hypot(x * 16 + 8 - t.x, y * 16 + 8 - t.y) < 22 ? 6 : 0,
      });
      if (!steps || (flank && steps.length > 15)) return false;
      c.path = steps;
      c.pathI = 0;
      return true;
    };
    this.reachable = path(lead, t.x, t.y);
    if (!this.reachable) lead.path = [];
    for (const sign of [a.side, -a.side]) {
      if (path(wing, t.x + look * t.vx - ((sign * dy) / d) * 36, t.y + look * t.vy + ((sign * dx) / d) * 36, true)) {
        a.side = sign;
        return;
      }
    }
    if (!path(wing, t.x, t.y)) {
      wing.path = [];
      this.reachable = false;
    }
  }

  private wave(p: Player) {
    const w = this.w;
    if (this.round >= 3 || w.t < this.waveAt || p.dead || !p.active || p.hidden) return;
    const from = p.tile(),
      choices: Point[] = [];
    for (const room of w.map.rooms)
      for (const t of room.floorTiles) {
        const q = w.map.tileCenter(t.tx, t.ty),
          d = distance(q, p);
        if (d < 84 || d > 148 || !w.map.isWalkable(t.tx, t.ty) || w.emerg.fireAt(t.tx, t.ty)) continue;
        if (
          w.players.some((o) => o.active && !o.dead && distance(q, o) < 64) ||
          w.crew.some((c) => c.available && !c.hidden && distance(q, c) < 22)
        )
          continue;
        choices.push(q);
      }
    const reachable = (q: Point) => {
      const path = w.nav.findPath(from.tx, from.ty, Math.floor(q.x / TILE), Math.floor(q.y / TILE), { maxNodes: 320 });
      return path && path.length <= 13;
    };
    w.rng.shuffle(choices);
    const first = choices.find(reachable);
    if (!first) return;
    const second =
      choices.find((q) => distance(first, q) > 120 && reachable(q)) ??
      choices.find((q) => distance(first, q) > 33 && reachable(q));
    if (!second) return;
    const spawn = (q: Point) => w.spawnCreature('invasor', q.x, q.y, 1, 'la baliza', true);
    this.round++;
    this.waveAt = w.t + w.rng.range(36, 47);
    this.start(spawn(first), spawn(second), p, true);
  }

  update() {
    const w = this.w;
    if (w.netRole === 'client' || !w.started || w.over || !w.watch.enabled || w.rules.has('zen')) return;
    const a = this.active;
    if (a) {
      const gone = (c: Creature) => !c.alive || c.hidden || c.chaseTarget !== a.target || c.state !== 'chase';
      const absent = 'active' in a.target ? a.target.dead || !a.target.active : !a.target.available;
      if (
        w.ship.zeroG ||
        absent ||
        a.target.hidden ||
        gone(a.lead) ||
        gone(a.wing) ||
        (!a.beacon && (a.lead.stunned || a.wing.stunned || !visible(w, a.lead, a.target)))
      )
        this.end('lost');
      else if (w.t >= a.until) this.end('timeout');
      else {
        if (a.openUntil && w.t >= a.openUntil) {
          a.openUntil = 0;
          w.soundAt('stalk', a.lead.x, a.lead.y, 0.8, 0.6);
          w.logbook.shot('Placas cerradas', 'Espera a que el radar vuelva a estar listo', a.lead.x, a.lead.y, a.beacon);
        }
        // El segundo chasquido llega desde el flanco real, también para cada invitado.
        if (w.t >= this.responseAt) {
          this.responseAt = Infinity;
          w.soundAt('stalk', a.wing.x, a.wing.y, 0.78, 0.42);
        }
        if (!this.warning && a.until - w.t < 2.5) {
          this.warning = true;
          w.soundAt('alien', a.lead.x, a.lead.y, 0.69, 1.12);
        }
        if (w.t >= this.planAt) {
          this.plan();
          if (!this.reachable) this.end('lost');
        }
      }
      return;
    }
    if (w.t < this.next || w.ship.zeroG) return;
    this.next = w.t + 0.5;
    if (w.rules.has('cerco') || w.rules.has('coraza')) return this.wave(w.player);
    if (w.watch.data.pace === 'respiro') return;
    // En un abordaje normal solo coordinan cazadores que ya han visto a la misma presa.
    const ready = (c: Creature) =>
      c.species === 'invasor' &&
      c.state === 'chase' &&
      !c.hidden &&
      !c.stunned &&
      c.rageT <= 0 &&
      c.windupT <= 0 &&
      c.lungeT <= 0 &&
      c.biteCd <= 0 &&
      c.canJoinPack;
    for (const lead of w.creatures) {
      const t = lead.chaseTarget;
      if (!t || !ready(lead) || distance(lead, t) < 42 || distance(lead, t) > 112 || !visible(w, lead, t)) continue;
      const wing = w.creatures.find(
        (c) =>
          c !== lead &&
          c.chaseTarget === t &&
          ready(c) &&
          distance(c, t) > 42 &&
          distance(c, t) < 130 &&
          distance(lead, c) < 112 &&
          visible(w, lead, c) &&
          visible(w, c, t),
      );
      if (wing) return this.start(lead, wing, t, false);
    }
  }
}
