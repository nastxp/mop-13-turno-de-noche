import { TILE } from '../config';
import type { Creature } from '../entities/Creature';
import type { Player } from '../entities/Player';
import type { GameScene, Trap } from '../scenes/GameScene';
import { visible } from './watchActions';

type Point = { x: number; y: number };
type Pulse = Point & { until: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x-b.x,a.y-b.y);

/** Solo el anfitrión elige un roedor y una ruta. El eco procede de la trampa, no sigue al jugador. */
export class EchoTraps {
  private lure?: { trap: Trap; rat: Creature; until: number };
  private next = 0;
  private beat = 0;
  remote?: Pulse;
  constructor(private w: GameScene) {}

  get pulse(): Pulse | undefined {
    const a = this.lure;
    return a ? {x:a.trap.x, y:a.trap.y, until:a.until} : this.remote;
  }

  private route(from: Point, to: Trap) {
    const w = this.w;
    const steps = w.nav.findPath(Math.floor(from.x/TILE), Math.floor(from.y/TILE),
      Math.floor(to.x/TILE), Math.floor(to.y/TILE), { maxNodes: 260 });
    if (!steps || steps.length>11 || steps.some(s=>w.emerg.fireAt(s.tx,s.ty))) return;
    return steps;
  }

  private findRat(t: Trap) {
    const w = this.w;
    const rats = w.creatures.filter(c=>c.species==='rata' && c.alive);
    for (const c of rats.filter(c=>!c.hidden && c.size<=1.3 && !c.stunned && !c.listening &&
      c.rageT<=0 && ['wander','seek','eat','flee'].includes(c.state) &&
      distance(c,t)>10 && distance(c,t)<9*TILE).sort((a,b)=>distance(a,t)-distance(b,t))) {
      const path = this.route(c,t);
      if (path) return { rat:c, path };
    }
    // El desafío reserva entradas accesibles. En los demás modos solo responden ratas ya presentes.
    if (!w.rules.has('ecos') || w.stats.echoCaught>=2 || rats.length>=6) return;
    const spots: Point[] = [];
    for (const room of w.map.rooms) for (const tile of room.floorTiles) {
      const q = w.map.tileCenter(tile.tx,tile.ty);
      const d = distance(t,q);
      if (d<4*TILE || d>7*TILE || !w.map.isWalkable(tile.tx,tile.ty) || w.emerg.fireAt(tile.tx,tile.ty)) continue;
      if (w.players.some(p=>p.active && distance(p,q)<3*TILE) || w.traps.some(other=>distance(q,other)<18)) continue;
      spots.push(q);
    }
    w.rng.shuffle(spots);
    for (const q of spots) {
      const path = this.route(q,t);
      if (path) return { rat:w.spawnCreature('rata', q.x,q.y,1,'la rejilla',true), path };
    }
  }

  strike(p: Player) {
    const w = this.w;
    if (w.netRole==='client' || !w.started || w.over || w.ship.zeroG || w.rules.has('zen') ||
      w.cfg.mode==='diaria' || !p.active || p.dead || p.hidden || p.isDown || this.lure || w.t<this.next) return false;
    const t = w.traps.filter(t=>!t.caught && distance(t,p)<=2*TILE && visible(w,p,t))
      .sort((a,b)=>distance(a,p)-distance(b,p))[0];
    if (!t) return false;
    this.next = w.t + 2;
    const match = this.findRat(t);
    if (!match) {
      if (w.rules.has('ecos') && w.stats.echoCaught<2)
        w.floatText(t.x,t.y-14,'Sin respuesta · prueba otra sala','info');
      return false;
    }
    const {rat,path} = match;
    const until = w.t+7;
    rat.lure(t,path,until);
    this.lure = { trap:t, rat, until };
    this.beat = w.t+.57;
    w.soundAt('trap',t.x,t.y,.88,.09);
    w.soundAt('skitter',rat.x,rat.y,.91,.16);
    w.floatText(t.x,t.y-12,'¡Eco! Aléjate','info');
    return true;
  }

  cancel(t: Trap) {
    if (this.lure?.trap !== t) return;
    this.lure.rat.releaseLure();
    this.lure = undefined;
  }

  caught(t: Trap, c: Creature) {
    const a = this.lure, w = this.w;
    if (!a || (a.trap!==t && a.rat!==c)) return;
    if (t===a.trap && a.rat===c && w.t<a.until && !w.ship.zeroG && c.listening) {
      w.stats.echoCaught++;
      w.stats.story.push('Una rata siguió la vibración de tus botas hasta la trampa.');
      w.logbook.shot('Captura por eco','Recupera la trampa con E',t.x,t.y,false);
    }
    this.cancel(a.trap);
  }

  update() {
    const a = this.lure, w = this.w;
    if (!a) return;
    const {trap,rat,until} = a;
    if (w.ship.zeroG || w.t>=until || trap.caught || !rat.alive || !rat.listening ||
        rat.path.some((q,i)=>i>=rat.pathI && (!w.map.isWalkable(q.tx,q.ty) || w.emerg.fireAt(q.tx,q.ty)))) {
      this.cancel(trap);
      return;
    }
    if (w.t>=this.beat) {
      this.beat=w.t+.57;
      w.soundAt('step',trap.x,trap.y,.65,.08);
    }
  }
}
