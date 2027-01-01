import { MAP_W, TILE } from '../config';
import { ROOM_NAMES } from '../data/rooms';
import type { Crew } from '../entities/Crew';
import type { Player } from '../entities/Player';
import type { GameScene } from '../scenes/GameScene';
import type { RoomId } from '../types';

interface Site {
  room: RoomId;
  tx: number;
  ty: number;
  x: number;
  y: number;
}
interface Crack extends Site {
  id: number;
  left: number;
  elapsed: number;
  scanned: boolean;
  brace: string;
  warned: boolean;
}
interface Marks {
  crack: Crack | null;
  plates: number[];
  burns: number[];
}
const rounds = [12, 71, 130];

/** El anfitrión elige la pared y resuelve el incidente. El invitado solo dibuja sus marcas. */
export class HullStress {
  current: Crack | null = null;
  plates: number[] = [];
  burns: number[] = [];
  private wave = 0;
  private serial = 0;
  private previous?: RoomId;
  private retry = 0;
  constructor(private w: GameScene) {}

  snapshot(): Marks | undefined {
    if (this.current || this.plates.length || this.burns.length)
      return { crack: this.current, plates: this.plates, burns: this.burns };
  }
  sync(data?: Marks) {
    this.current = data?.crack ?? null;
    this.plates = data?.plates?.slice(-8) ?? [];
    this.burns = data?.burns?.slice(-16) ?? [];
  }
  private mark(list: number[], tile: number, limit: number) {
    const index = list.indexOf(tile);
    if (index >= 0) list.splice(index, 1);
    list.push(tile);
    if (list.length > limit) list.shift();
  }
  burn(tile: number) {
    this.mark(this.burns, tile, 16);
  }

  protect(tile: number) {
    this.mark(this.plates,tile,8);
  }

  fracture(site: Site) {
    const {x,y,tx,ty,room}=site;
    if (this.w.netRole==='client' || this.current) return;
    this.current={x,y,tx,ty,room,id:++this.serial,left:32,elapsed:0,scanned:false,brace:'',warned:false};
    this.previous=room;
    this.w.logbook.shot('Impacto del Ariete','Repara la fisura · '+ROOM_NAMES[room],x,y+8,true);
    this.w.ui.message('¡Ha roto el mamparo! Repara la fisura en '+ROOM_NAMES[room],3);
  }

  eligible() {
    const w = this.w;
    return (
      !w.attract &&
      !w.rules.has('zen') &&
      w.cfg.mode !== 'diaria' &&
      !w.rules.has('fatiga') &&
      !w.rules.has('ariete') && !w.ram?.current &&
      !this.current &&
      !w.emerg.pressure &&
      w.ship.integrity > 35 &&
      !w.emerg.breaches.some((b) => !b.sealed) &&
      (w.cfg.duration == null || w.t + 36 < w.cfg.duration)
    );
  }

  private choose(): Site | undefined {
    const w = this.w,
      p = w.players.find((p) => p.active && !p.dead);
    if (!p) return;
    const sx = Math.floor(p.x / TILE),
      sy = Math.floor(p.y / TILE);
    const sites: Site[] = [];
    for (const { id: room } of w.map.rooms) {
      if (room === 'pasillo' || w.emerg.breachIn(room)) continue;
      const tiles = w.map
        .wallFaceTiles(room)
        .filter(
          (t) =>
            !w.emerg.breaches.some((b) => b.tx === t.tx && b.ty === t.ty) &&
            !this.plates.includes(t.ty * MAP_W + t.tx) &&
            !w.emerg.fireAt(t.tx, t.ty + 1),
        );
      if (!tiles.length) continue;
      const { tx, ty } = w.rng.pick(tiles);
      sites.push({ room, tx, ty, x: (tx + 0.5) * TILE, y: (ty + 1) * TILE });
    }
    const distance = (s: Site) => Math.abs(sx - s.tx) + Math.abs(sy - s.ty);
    if (w.rules.has('fatiga') && !this.wave) sites.sort((a, b) => distance(a) - distance(b));
    else {
      w.rng.shuffle(sites);
      sites.sort((a, b) => Number(a.room === this.previous) - Number(b.room === this.previous));
    }
    return sites.find((s) => w.nav.findPath(sx, sy, s.tx, s.ty + 1));
  }

  start(scheduled = false) {
    const w = this.w;
    if (w.netRole === 'client' || this.current || (!scheduled && !this.eligible())) return false;
    const site = this.choose();
    if (!site) return false;
    this.previous = site.room;
    // Los dos últimos temblores pueden sacar una criatura de su escondite. Se respeta el cupo del director.
    if (
      scheduled &&
      this.wave &&
      w.director.canSpawnCreature() &&
      w.minPlayerHp() >= 45 &&
      !w.emerg.breaches.some((b) => !b.sealed) &&
      !w.creatures.some((c) => c.alive && w.map.roomAtPx(c.x, c.y) === site.room)
    ) {
      const corners = w.map.room(site.room).floorTiles.filter(({ tx, ty }) => {
        const x = (tx + 0.5) * TILE,
          y = (ty + 0.5) * TILE;
        const d = Math.hypot(x - site.x, y - site.y);
        return (
          d > 49 &&
          d < 99 &&
          w.map.isWalkable(tx, ty) &&
          !w.emerg.fireAt(tx, ty) &&
          w.players.every((p) => Math.hypot(p.x - x, p.y - y) > 68) &&
          w.crew.every((c) => Math.hypot(c.x - x, c.y - y) > 32)
        );
      });
      if (corners.length) {
        const at = w.rng.pick(corners);
        const kind = this.wave === 1 || w.ship.integrity < 60 ? 'rata' : 'invasor';
        const c = w.spawnCreature(kind, (at.tx + 0.5) * TILE, (at.ty + 0.5) * TILE, 1, 'el mamparo', true);
        w.soundAt(kind === 'rata' ? 'skitter' : 'stalk', c.x, c.y, 0.9, 0.45);
      }
    }
    this.current = { ...site, id: ++this.serial, left: 32, elapsed: 0, scanned: false, warned: false, brace: '' };
    w.stats.emergencies++;
    w.ui.message('Fisura en ' + ROOM_NAMES[site.room] + ' · Refuerza la pared. El radar en la sala suma 10 s.', 2);
    w.logbook?.shot('Fisura del casco', ROOM_NAMES[site.room] + ' · Refuerza la pared', site.x,site.y);
    w.soundAt('strain', site.x, site.y + 4, 0.94, 1.22);
    return true;
  }

  scan(p: Player) {
    const q = this.current,
      w = this.w;
    if (w.netRole === 'client' || !q || q.scanned || w.map.roomAtPx(p.x, p.y) !== q.room) return false;
    q.scanned = true;
    q.left += 10;
    let attracted = 0;
    for (const c of w.creatures) if (attracted < 2 && c.investigate(p)) attracted++;
    w.soundAt('scan', q.x, q.y + 5, 0.45, 1.3);
    w.ui.message('Fisura estabilizada · +10 s' + (attracted ? ' · Algo sigue el eco. Muévete.' : ''), 2);
    return true;
  }

  brace(c: Crew) {
    const q = this.current;
    if (
      !q ||
      this.w.netRole === 'client' ||
      q.brace ||
      !c.available ||
      c.hidden ||
      this.w.map.roomAtPx(c.x, c.y) !== q.room ||
      Math.hypot(c.x - q.x, c.y - q.y) > 24
    )
      return false;
    q.brace = c.name;
    q.left += 6;
    this.w.ui.message(c.name + ' ha apuntalado la fisura · +6 s', 1);
    this.w.soundAt('repair', q.x, q.y + 4, 0.6, 1);
    return true;
  }

  reinforce(q: Crack) {
    if (this.current !== q || this.w.netRole === 'client') return;
    const w = this.w;
    this.current = null;
    this.mark(this.plates, q.ty * MAP_W + q.tx, 8);
    w.ship.integrity = Math.min(100, w.ship.integrity + 4);
    w.stats.cracksRepaired++;
    w.stats.emergenciesResolved++;
    w.soundAt('repair', q.x, q.y + 4, 0.85, 1);
    w.ui.message(
      'Casco reforzado en ' +
        ROOM_NAMES[q.room] +
        (w.rules.has('fatiga') ? ' · ' + w.stats.cracksRepaired + ' de 3' : ''),
      1,
    );
  }

  update(dt: number) {
    const w = this.w;
    if (w.netRole === 'client') return;
    const q = this.current;
    if (!q) {
      if (w.rules.has('fatiga') && this.wave < rounds.length && w.t >= rounds[this.wave] && w.t >= this.retry) {
        if (this.start(true)) this.wave++;
        else this.retry = w.t + 1;
      }
      return;
    }
    const before = q.left;
    q.left -= dt;
    q.elapsed = Math.min(32, q.elapsed + dt);
    if (q.left <= 0) {
      this.current = null;
      if (
        w.ship.integrity > 35 &&
        w.minPlayerHp() >= 35 &&
        w.ship.oxygen > 35 &&
        !w.emerg.breaches.some((b) => !b.sealed) &&
        w.emerg.startBreach(q.room, q)
      )
        return;
      this.mark(this.plates, q.ty * MAP_W + q.tx, 8);
      w.ui.message('Contención automática en ' + ROOM_NAMES[q.room] + ' · Sin crédito de reparación', 2);
    } else if (!q.warned && q.left <= 8) {
      q.warned = true;
      w.ui.message(ROOM_NAMES[q.room] + ' · ¡El casco está cediendo!', 3);
      w.soundAt('strain', q.x, q.y + 4, 1, 1.22);
    } else if (before > 19 && q.left <= 19) w.soundAt('strain', q.x, q.y + 4, 0.7, 0.85);
  }
}
