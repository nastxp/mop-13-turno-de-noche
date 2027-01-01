import { MAP_W, TILE } from '../config';
import { ROOM_NAMES } from '../data/rooms';
import type { Creature } from '../entities/Creature';
import type { Player } from '../entities/Player';
import type { Crew } from '../entities/Crew';
import type { GameScene } from '../scenes/GameScene';
import type { RoomId } from '../types';
import { visible } from './watchActions';

export interface Lane {
  tx: number; ty: number; x: number; y: number; room: RoomId; length: number;
}
export interface Run extends Lane {
  id: number;
  until: number;
  braced: boolean;
  slowed: boolean;
  hitAt: number;
  helper: string;
}

const rounds = [7, 54, 101];
export const RUSH = .74;
const bounce = .57;
const stand = (q: Lane) => q.y + (q.length - .5) * TILE;
const wall = (q: Lane) => q.y + .98 * TILE;
const cell = (q: Lane) => q.ty * MAP_W + q.tx;
export const inLane = (q: Lane, p: {x:number; y:number}) =>
  Math.abs(p.x-q.x) < 13 && p.y >= q.y && p.y <= stand(q)+8;

// Carrera acelerada y rebote amortiguado. Se calcula en tiempo de simulación para poder
// barrer todo el intervalo entre posiciones aunque se pierda un fotograma.
export function ramY(q: Run, now: number) {
  if (q.hitAt) {
    const u = Math.max(0, Math.min(1, (now-q.hitAt)/bounce));
    return wall(q) + (q.braced ? 21 : 8) * (1-(1-u)**3);
  }
  const u = Math.max(0, Math.min(1, (now-q.until)/RUSH));
  return stand(q) - (stand(q)-wall(q)) * u * (.21 + .79*u);
}

// La misma prueba sirve para elegir una pared y para dibujar las salidas. El
// fuego puede propagarse a una casilla después de seleccionar la trayectoria.
export function ramTileFree(w: GameScene, room: RoomId, tx: number, ty: number) {
  return w.map.isWalkable(tx,ty) && !w.emerg.fireAt(tx,ty) &&
    w.map.roomAtPx((tx+.5)*TILE,(ty+.5)*TILE)===room;
}

/** Una recta transitable, sin cruzar puertas y con salida lateral junto al anclaje. */
export function chooseLane(w: GameScene, p: Player, visited: ReadonlySet<RoomId> = new Set()) {
  const {map, emerg} = w;
  const options: Lane[] = [];
  for (const {id:room} of map.rooms) {
    if (room==='pasillo' || emerg.breachIn(room)) continue;
    for (const {tx,ty} of map.wallFaceTiles(room)) {
      if (emerg.hull.plates.includes(ty*MAP_W+tx) || emerg.breaches.some(b=>b.tx===tx && b.ty===ty)) continue;
      const free = (a:number,b:number) => ramTileFree(w,room,a,b);
      if (!free(tx-1,ty+1) && !free(tx+1,ty+1)) continue;
      let length=0;
      while (length<6 && free(tx,ty+length+1)) length++;
      if (length<4) continue;
      const q = {tx,ty,x:(tx+.5)*TILE,y:(ty+1)*TILE,room,length};
      if (w.players.some(a=>a.active && Math.hypot(a.x-q.x,a.y-stand(q))<36) ||
          w.crew.some(c=>c.available && Math.hypot(c.x-q.x,c.y-stand(q))<16)) continue;
      options.push(q);
    }
  }
  // Solo se busca ruta al crear la oleada, nunca al dibujar o en cada paso.
  const sx=Math.floor(p.x/TILE), sy=Math.floor(p.y/TILE);
  const lower=(q:Lane)=>Math.abs(q.tx-sx)+Math.abs(q.ty+1-sy);
  options.sort((a,b)=>lower(a)-lower(b));
  // Una habitación ya atacada solo sirve de alternativa si el resto queda incomunicado.
  for (const repeat of [false,true]) {
    let best: Lane | undefined, cost=Infinity;
    for (const q of options) {
      if (lower(q)>=cost) break;
      if (visited.has(q.room)!==repeat) continue;
      const path=w.nav.findPath(sx,sy,q.tx,q.ty+1,{cost:(x,y)=>emerg.fireAt(x,y)?50:0});
      if (!path || path.some(s=>emerg.fireAt(s.tx,s.ty))) continue;
      if (path.length<cost) { best=q;cost=path.length; }
    }
    if (best) return {...best,steps:cost};
  }
}

/** El anfitrión gobierna la trayectoria, las colisiones y los daños del mamparo. */
export class RamAttack {
  current?: Run;
  actor?: Creature;
  private witness?: Crew;
  private visited=new Set<RoomId>();
  private wave=0;
  private serial=0;
  private retry=0;
  private warning=false;
  private struck=new Set<Player | Crew>();
  private noticeAt=0;

  constructor(private w: GameScene) {}

  start(p: Player) {
    const w=this.w;
    if (this.current || w.netRole==='client' || !w.started || w.over || w.ship.zeroG ||
        w.emerg.hull.current || !p.active || p.dead || p.hidden) return false;
    const lane=chooseLane(w,p,this.visited);
    if (!lane) return false;
    const {steps,...site}=lane;
    // Tres baldosas por segundo y siete segundos para orientarse, fijar la placa y reaccionar.
    const window=Math.max(18-Math.min(this.wave,2)*2, 7+Math.ceil(steps/3));
    const q:Run={...site,id:++this.serial,until:w.t+window,
      braced:false,slowed:false,hitAt:0,helper:''};
    this.current=q;
    this.warning=false;
    this.struck.clear();
    this.noticeAt=w.t;
    const c=w.spawnCreature('invasor',q.x,stand(q),1.18,'el mamparo',true);
    this.actor=c;
    c.rammer=true;
    c.label='Ariete';
    this.witness=w.crew.filter(a=>a.canWarnRam(q)).sort((a,b)=>b.ramSkill()-a.ramSkill())[0];
    if (this.witness?.warnRam(q)) {
      q.helper=this.witness.name;
      q.until+=3;
      w.floatText(q.x,q.y+4,'Apoyo de '+q.helper+' · +3 s','good');
    }
    w.soundAt('stalk',c.x,c.y,1.12,.8);
    w.logbook.shot('Ariete en '+ROOM_NAMES[q.room],'Mantén E en la pared marcada',q.x,q.y+8,true);
    return true;
  }

  arm(q: Run,p: Player) {
    const w=this.w;
    if (w.netRole==='client' || w.over || !w.started || q!==this.current || q.braced || w.t>=q.until || w.ship.zeroG ||
        !p.active || p.dead || p.hidden || p.isDown || p.carrying || Math.hypot(p.x-q.x,p.y-q.y-8)>24 ||
        w.map.roomAtPx(p.x,p.y)!==q.room || !visible(w,p,{x:q.x,y:q.y+8})) return false;
    q.braced=true;
    // El ruido de los anclajes provoca la embestida. Aun en el último instante se puede esquivar.
    q.until=w.t+3;
    w.soundAt('repair',q.x,q.y+6,1,.85);
    return true;
  }

  slow() {
    const w=this.w, q=this.current;
    if (!q || w.netRole==='client' || q.slowed || q.braced || w.t>=q.until) return;
    q.slowed=true;
    q.until+=4;
    this.warning=false;
    w.soundAt('freeze',q.x,stand(q),.86,.52);
    w.floatText(q.x,stand(q)-10,'Ariete frenado · +4 s','info');
  }

  private clear(interrupted:boolean) {
    const q=this.current,c=this.actor,w=this.w;
    if (!q || !c) return;
    this.current=this.actor=this.witness=undefined;
    this.struck.clear();
    if (c.alive) {
      c.vx=c.vy=0;
      c.retreat();
    }
    if (interrupted) {
      this.retry=w.t+4;
      w.ui.message('Embestida interrumpida · El Ariete buscará otra pared',1);
    }
  }

  private impact(q:Run) {
    const w=this.w;
    q.hitAt=w.t;
    this.wave++;
    this.visited.add(q.room);
    w.soundAt(q.braced?'ramBlock':'ramTear',q.x,q.y+5,1,.96);
    w.shake(q.braced?.003:.006,160);
    w.fx.sparks(q.x,q.y-6,q.braced?7:13);
    if (q.braced) {
      w.emerg.hull.protect(cell(q));
      w.stats.ramsBlocked++;
      w.stats.emergenciesResolved++;
      w.logbook.shot('Embestida bloqueada','El amortiguador ha resistido',q.x,q.y+8,true);
      w.ui.message('Impacto detenido · '+w.stats.ramsBlocked+(w.rules.has('ariete')?' de 3':''),1);
      this.witness?.survivedRam(q);
    } else {
      w.ship.damage(4);
      w.emerg.hull.fracture(q);
      w.fx.debris(q.x,q.y-5);
      w.fx.smoke(q.x,q.y-3);
    }
    w.stats.story.push((q.braced?'Detuviste al Ariete en ':'El Ariete abrió una fisura en ')+ROOM_NAMES[q.room]+'.');
  }

  update() {
    const w=this.w;
    if (w.netRole==='client' || w.over || !w.started || w.attract) return;
    const q=this.current,c=this.actor;
    if (!q || !c) {
      const challenge=w.rules.has('ariete');
      if (this.wave>=(challenge ? 3 : 1) || w.t<this.retry || w.ship.zeroG) return;
      if (challenge) {
        if (w.t<rounds[this.wave]) return;
      } else {
        if (w.t<110 || !(w.cfg.mode==='caos'||w.cfg.mode==='infinito'||(w.cfg.mode==='historia' && w.cfg.night>=3)) ||
            w.rules.has('zen') || w.rules.has('fatiga') || w.rules.has('gravedad_cero') ||
            (w.cfg.duration && w.t>w.cfg.duration-60)) return;
        this.retry=w.t+5;
        if (w.pack.echo || w.logbook.surge || w.emerg.overheating || w.emerg.pressure || w.bosses.active ||
          w.ship.integrity<55 || w.minPlayerHp()<55 || w.emerg.breaches.some(b=>!b.sealed) ||
          w.emerg.fires.size || !w.director.canSpawnCreature()) return;
      }
      this.retry=w.t+1;
      const p=w.players.find(a=>a.active && !a.dead && !a.hidden);
      if (p) this.start(p);
      return;
    }
    if (!c.alive || w.ship.zeroG || c.hidden) return this.clear(!q.hitAt);
    const t=w.t;
    if (q.hitAt && t>=q.hitAt+bounce) return this.clear(false);
    if (t<this.noticeAt && t<q.until) return;
    if (t<q.until) {
      this.noticeAt=t+.18;
      for(const a of w.crew) if(a.available && inLane(q,a)) a.dodgeRam(q);
      if(!this.warning && q.until-t<=2.1) {
        this.warning=true;
        w.soundAt('stalk',c.x,c.y,1.15,.85);
      }
      return;
    }
    const before=c.y;
    c.y=ramY(q,t);
    if(q.hitAt) return;
    // Un golpe por apoyo, incluso si un fotograma contiene varias zancadas.
    if (Math.floor((stand(q)-before)/15)!==Math.floor((stand(q)-c.y)/15))
      w.soundAt('ramStep',c.x,c.y,.77,.1);
    for(const a of [...w.players,...w.crew]) {
      if (this.struck.has(a) || a.hidden || !inLane(q,a) || a.y>before+8 || a.y<c.y-13) continue;
      this.struck.add(a);
      if ('hp' in a) {
        if (a.active && !a.dead) a.hurt(14,'embestida del Ariete');
      } else if (a.available) a.damage(10,'embestida del Ariete');
    }
    if (t>=q.until+RUSH) this.impact(q);
  }
}
