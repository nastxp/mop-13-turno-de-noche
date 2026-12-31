import { Adviser, type Move, type Frame } from '../core/adviser';
import {
  type Archive,
  type Build,
  type WatchState,
  buildInfo,
  kit,
  progress,
  readArchive,
  readWatch,
  rhythm,
  signalSlot,
  tapes,
  unlocked,
} from '../core/watch';
import { twin } from '../core/twinDoors';
import { ROOM_NAMES } from '../data/rooms';
import type { RoomId } from '../types';
import type { Player } from '../entities/Player';
import type { Crew } from '../entities/Crew';
import type { Creature } from '../entities/Creature';
import type { GameScene } from '../scenes/GameScene';
import { saves } from './SaveManager';
import { audio } from './AudioManager';
import { opportunities, visible, type Option } from './watchActions';

export class Watch {
  readonly adviser = new Adviser();
  readonly enabled: boolean;
  readonly archive: Archive;
  readonly friends = new Set<string>();
  private radar = new WeakMap<Player, number>();
  private rooms = new Set<RoomId>();
  private state: WatchState;
  private nextPulse = 0;
  private nextMove = 5;
  private nextLine = 10;
  private lastSlips = 0;
  private lastWork = 0;
  private recent: number[] = [];
  private pending = false;
  private decision?: { options: Option[]; choice: number; warm: boolean; at: number };
  private contact?: { ally: Crew; target: Player; move: Move; expires: number; warm: boolean };
  private cooldown = new WeakMap<Crew | Creature, number>();
  private vacuum = 0;
  private spray = 0;
  private closed = false;
  private applied = 0;
  constructor(readonly w: GameScene) {
    this.enabled = !w.attract && w.cfg.mode !== 'diaria';
    this.archive = readArchive(saves.data.workbench[w.shipStyle]);
    const slot = signalSlot(w.cfg.seed, w.shipStyle, this.archive);
    this.state = {
      build: 'turbina',
      level: 0,
      rooms: 0,
      pairs: 0,
      done: false,
      part: 0,
      tape: this.archive.tapes,
      signal: w.map.rooms.find((r) => slot >= 0 && r.slot === slot)?.id ?? null,
      pace: 'calma',
      news: '',
      support: 0,
      online: false,
    };
    if (this.enabled && w.netRole !== 'client') {
      this.select(this.archive.last === 'turbina' ? 'filtro' : 'turbina');
      const assigned = new Set<string>();
      for (const c of w.crew) {
        const name = c.arch.names.find((n) => saves.data.contacts.includes(n) && !assigned.has(n));
        if (!name || c.isGuest || c.prof === 'inspector') continue;
        assigned.add(name);
        c.name = c.label = name;
        c.relation = Math.min(100, c.relation + 15);
      }
    }
  }
  get data(): Readonly<WatchState> {
    return this.state;
  }
  extend(reach: number) {
    return this.enabled ? reach * (1 + kit(this.state.build, this.state.level).radius / 100) : reach;
  }
  fill(amount: number) {
    return this.enabled ? amount * (1 - kit(this.state.build, this.state.level).saving / 100) : amount;
  }
  select(id: Build) {
    if (
      !this.enabled ||
      this.w.started ||
      this.w.netRole === 'client' ||
      !Object.prototype.hasOwnProperty.call(buildInfo, id) ||
      (id === 'doble' && !unlocked(this.archive))
    )
      return;
    this.state.build = id;
    this.state.level = this.archive[id];
  }
  begin(pass: string) {
    if (!this.enabled || this.w.netRole === 'client') return;
    if (!this.w.rules.has('zen')) this.adviser.optIn(pass);
    const contact = this.w.crew.find((c) => this.knows(c));
    if (contact) this.news(contact.name + ' recuerda vuestra última guardia.');
  }
  knows(c: Crew) {
    return (
      !c.isGuest &&
      c.prof !== 'inspector' &&
      (this.friends.has(c.name) || saves.data.contacts.includes(c.name))
    );
  }
  meet(c: Crew) {
    if (this.enabled && !c.isGuest && c.prof !== 'inspector' && c.arch.names.includes(c.name))
      this.friends.add(c.name);
  }
  snapshot(): WatchState | undefined {
    if (!this.enabled) return;
    return { ...this.state, online: this.w.netRole === 'client' ? this.state.online : this.applied > 0 };
  }
  pilotStatus() {
    if (this.w.netRole === 'client') return this.state.online ? 'IA asistida por el anfitrión' : 'IA del anfitrión';
    if (this.decision) return 'Piloto conectado · Revisando la propuesta';
    return this.adviser.status(this.w.t, this.applied);
  }
  sync(raw?: WatchState) {
    const s = readWatch(raw);
    if (this.enabled && this.w.netRole === 'client' && s) this.state = s;
  }
  private news(text: string, toast = false) {
    this.state.news = text;
    if (this.w.stats.story.length < 80) this.w.stats.story.push(text);
    if (toast) this.w.ui.toast(text, 'task');
  }
  clean(room: RoomId) {
    const s = this.state,
      w = this.w;
    if (!this.enabled || w.netRole === 'client' || room === 'pasillo') return;
    this.rooms.add(room);
    s.rooms = this.rooms.size;
    s.pairs = w.pairs.completed;
    if (!s.done && progress(s.build, s.rooms, s.pairs) === buildInfo[s.build].target) {
      s.done = true;
      w.favors++;
      this.news('Pacto cumplido · +1 favor para el equipo', true);
      audio.sfx('coin');
    }
  }
  scan(p: Player) {
    const w = this.w,
      s = this.state;
    if (
      !this.enabled ||
      w.netRole === 'client' ||
      !w.started ||
      w.over ||
      !p.active ||
      p.dead ||
      (this.radar.get(p) ?? 0) > w.t
    )
      return;
    this.radar.set(p, w.t + 8.9);
    const dispersed = w.pack.scan(p);
    const braced = w.emerg.hull.scan(p);
    if (!s.signal) return;
    const room = w.map.roomAtPx(p.x, p.y);
    if (room !== s.signal) {
      if (!braced && !dispersed && p.isLocal) w.ui.toast('Señal débil · Busca en ' + ROOM_NAMES[s.signal], 'task');
      return;
    }
    if (!s.part) {
      s.part = 1;
      const slot = twin(w.map.room(room).slot);
      const next = w.map.rooms.find((r) => r.slot === slot)!;
      s.signal = next.id;
      this.news('Primer eco · Vuelve a rastrear en ' + next.def!.short, true);
      audio.sfx('doorReady');
    } else {
      s.part = 2;
      s.signal = null;
      this.news('Caja negra recuperada · Abre el mapa para leerla', true);
      w.ui.message(tapes[w.shipStyle][s.tape]);
      audio.sfx('pickup');
    }
  }
  private pulse() {
    const w = this.w;
    const tally = w.stats.residuesRemoved + 2 * w.stats.emergenciesResolved;
    if (tally !== this.lastWork) {
      for (let i = 0; i < Math.min(6, tally - this.lastWork); i++) this.recent.push(w.t);
      this.lastWork = tally;
    }
    this.recent = this.recent.filter((t) => w.t - t <= 35);
    this.state.pace = rhythm(
      w.t,
      w.minPlayerHp(),
      w.ship.integrity,
      w.emerg.threatLoad(),
      this.recent.length,
      w.rules.has('zen'),
    );
    // Una muestra por segundo, con olvido. Los hábitos se reinician al cambiar de turno.
    this.vacuum = Math.min(
      12,
      Math.max(
        0,
        this.vacuum +
          (w.players.some((p) => p.active && !p.dead && p.using && p.tool === 'aspiradora') ? 2 : -1),
      ),
    );
    this.spray = Math.min(
      12,
      Math.max(
        0,
        this.spray +
          (w.players.some(
            (p) => p.active && !p.dead && p.using && ['crio', 'espuma', 'desinfectante'].includes(p.tool),
          )
            ? 2
            : -1),
      ),
    );
    this.arrival();
    if (w.stats.playerSlips > this.lastSlips) {
      this.lastSlips = w.stats.playerSlips;
      if (w.t < this.nextLine) return;
      const witness = w.crew.find(
        (c) =>
          c.available &&
          !c.busy &&
          !c.hidden &&
          c.sayCd <= 0 &&
          c.room() === w.map.roomAtPx(w.player.x, w.player.y) &&
          Math.hypot(c.x - w.player.x, c.y - w.player.y) < 72 &&
          visible(w, c, w.player),
      );
      if (witness) {
        const line =
          witness.prof === 'robot'
            ? 'Suelo probado. Frenos pendientes.'
            : this.knows(witness)
              ? 'Tú me levantaste. Ahora me toca.'
              : this.lastSlips > 1
                ? '¿Otra vez el mismo paso de baile?'
                : '¿Apunto eso como aterrizaje?';
        witness.say(line, true);
        this.news(witness.name + ' · ' + line);
        this.nextLine = w.t + 32;
      }
    }
  }
  private arrival() {
    const q = this.contact;
    if (!q) return;
    const { ally: c, target: p, move } = q,
      w = this.w;
    if (
      w.t > q.expires ||
      !c.available ||
      c.hidden ||
      c.busy ||
      c.state === 'flee' ||
      c.disease ||
      c.foamedT > 0 ||
      c.frozenT > 0 ||
      !p.active ||
      p.dead ||
      !w.players.includes(p) ||
      w.ship.zeroG ||
      c.room() !== w.map.roomAtPx(p.x, p.y)
    ) {
      this.contact = undefined;
      return;
    }
    if (Math.hypot(c.x - p.x, c.y - p.y) > 23 || !visible(w, c, p)) return;
    this.contact = undefined;
    const known = this.knows(c);
    let line = '';
    if (move === 'curar' && p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + (known ? 20 : 12));
      line = q.warm ? 'Respira. Estoy contigo.' : 'Respira. Las piezas de repuesto son carísimas.';
    } else if (move === 'descargar' && (p.tools.fregona.charge > 0 || p.tools.aspiradora.charge > 0)) {
      for (const tool of ['fregona', 'aspiradora'] as const) p.tools[tool].charge *= known ? 0.35 : 0.55;
      line = q.warm ? 'Te cubro. Sigue limpiando.' : 'Tu aspiradora acaba de pedir vacaciones.';
    } else if (move === 'relevar' && p.stamina < 86 && p.isLocal) {
      p.stamina = Math.min(100, p.stamina + (known ? 45 : 28));
      line = q.warm ? 'No vas a hacer esto a solas.' : 'Café de emergencia. Evita leer la etiqueta.';
    }
    if (line) {
      c.say(line, true);
      c.setEmote('heart', 1.8);
      this.state.support++;
      this.news(c.name + ' · ' + line);
      audio.sfx('pickup');
    }
  }
  private choices() {
    return opportunities(this.w, this.vacuum, this.spray, !!this.contact)
      .filter((o) => (this.cooldown.get(o.actor) ?? 0) <= this.w.t)
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 6);
  }
  private perform(o: Option, warm: boolean) {
    const w = this.w;
    if (!o.run()) return false;
    this.cooldown.set(
      o.actor,
      w.t + (o.offer.action === 'esquivar' || o.offer.action === 'flanquear' ? 12 : 42),
    );
    if (o.delivery) this.contact = { ...o.delivery, move: o.offer.action, warm, expires: w.t + 7 };
    if (o.caption) this.news(o.caption);
    this.nextMove = w.t + 5;
    return true;
  }
  update() {
    const w = this.w;
    if (
      !this.enabled ||
      this.closed ||
      w.netRole === 'client' ||
      !w.started ||
      w.over ||
      w.t < this.nextPulse
    )
      return;
    this.nextPulse = w.t + 1;
    this.pulse();
    if (w.t < this.nextMove) return;
    const list = this.choices(),
      d = this.decision;
    if (this.pending && (!list.length || list[0].priority < 100)) return;
    this.decision = undefined;
    if (!list.length) return;
    // Volver a calcular las opciones. Nunca ejecutar una acción por su índice en una lista anterior.
    if (d && w.t - d.at <= 4 && list[0].priority < 100) {
      const prev = d.options[d.choice];
      const current = list.find(
        (o) =>
          o.actor === prev?.actor &&
          o.target === prev.target &&
          o.offer.room === prev.offer.room &&
          o.offer.action === prev.offer.action,
      );
      if (current && this.perform(current, d.warm)) {
        this.applied++;
        return;
      }
    }
    if (list.length < 2 || list[0].priority >= 100 || !this.adviser.ready(w.t)) {
      this.perform(list[0], list[0].offer.bond >= 60 || this.state.pace === 'respiro');
      return;
    }
    const bounded = (n: number) => Math.min(100, Math.max(0, Math.round(n)));
    const at = w.t;
    const frame: Frame = {
      pressure: this.state.pace,
      health: bounded(w.minPlayerHp()),
      hull: bounded(w.ship.integrity),
      threat: bounded(20 * w.emerg.threatLoad()),
      pests: bounded(w.creatures.filter((c) => c.alive && !c.hidden).length),
      gravity: !w.ship.zeroG,
      vacuum: this.vacuum,
      spray: this.spray,
      pairs: w.pairs.completed,
      actions: list.map((o) => o.offer),
    };
    this.pending = true;
    void this.adviser.choose(at, frame).then((result) => {
      this.pending = false;
      if (!this.closed && result && !w.over && w.sys.isActive())
        this.decision = { options: list, at, choice: result.choice, warm: result.tone === 'amable' };
    });
  }
  close() {
    this.closed = true;
    this.adviser.close();
    this.decision = undefined;
    this.contact = undefined;
  }
}
