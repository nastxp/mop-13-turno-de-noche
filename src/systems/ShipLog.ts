import { readCampaign, recordNight, type Priority } from '../core/campaign';
import { STORY } from '../data/missions';
import { PROP_DEFS } from '../data/rooms';
import type { GameScene } from '../scenes/GameScene';
import type { Prop } from '../world/ShipMap';
import type { Report } from './Evaluation';
import { saves } from './SaveManager';

const fragile = new Set(['console','coffee','bench','vending','counter','table','plantBed','locker']);
type Cue = { n: number; t: number; x: number; y: number; title: string; tag: string };
// En la red solo viajan equipos afectados. Cada par es un id y un nivel de 1 a 15.
type Packet = { damage: number[]; cue?: Cue; warm?: number[]; rebuilt?: number[]; surge?: [number, number, boolean?] };
const failure = 5.5;
const critical = .6 * failure;
export class ShipLog {
  readonly before;
  priority: Priority = 'taller';
  private serial = 0;
  cue?: Cue;
  private heat = new Map<number, number>();
  private warned = new Set<number>();
  private cooled = new Set<number>();
  private rebuilt = new Set<number>();
  private tested = new Set<number>();
  private round = 0;
  surge?: { prop: Prop; until: number; circuit?: boolean };
  private faults = new Map<string,Prop>();
  private byId = new Map<number,Prop>();
  private scars = new Set<Prop>();
  private lastCheck = 0;
  constructor(private w: GameScene) {
    this.before = readCampaign(w.cfg.mode === 'historia' && w.netRole !== 'client' ? saves.data.campaign[w.shipStyle] : undefined);
    const count: Record<string,number> = {};
    for (const p of w.map.props) {
      if (!fragile.has(p.kind) || !p.spots.length) continue;
      const key = p.room + ':' + p.kind;
      count[key] = (count[key] ?? 0) + 1;
      this.faults.set(key + ':' + count[key],p);
      this.byId.set(p.id,p);
    }
    for (const key of this.before.faults) {
      const p = this.faults.get(key);
      if (p) this.mark(p);
    }
    w.ship.damage(this.before.wear);
    for (const c of w.crew) {
      const bond = this.before.bonds[c.name];
      if (bond !== undefined && !c.isGuest) c.relation = Math.round(0.7 * bond + 0.3 * c.relation);
    }
  }

  begin() {
    if (this.w.cfg.mode !== 'historia' || this.w.netRole === 'client') return;
    if (this.priority === 'rescate') this.w.favors++;
    for (const p of this.w.players) this.equip(p);
  }
  equip(p: import('../entities/Player').Player) {
    if (this.priority !== 'ciencia' || this.w.cfg.mode !== 'historia') return;
    if (!p.available.includes('trampa')) p.available.push('trampa');
    p.tools.trampa.charge = p.tools.trampa.cap += 2;
  }

  private mark(p:Prop) {
    this.setHeat(p, 0);
    this.warned.delete(p.id);
    this.rebuilt.delete(p.id);
    delete p.state.weldedAt;
    if (this.surge?.prop === p) this.surge = undefined;
    p.state.burnt = true;
    this.scars.add(p);
  }
  private setHeat(p: Prop, value: number) {
    if (value <= 0) {
      this.heat.delete(p.id);
      delete p.state.heat;
      this.warned.delete(p.id);
    } else {
      this.heat.set(p.id, value);
      p.state.heat = value / failure;
    }
  }
  heatAt(p: Prop, amount: number) {
    if (this.w.netRole === 'client' || p.state.burnt || !this.byId.has(p.id) || amount <= 0) return;
    const value = (this.heat.get(p.id) ?? 0) + amount;
    if (value < failure) {
      this.setHeat(p, value);
      if (value >= critical && !this.warned.has(p.id)) {
        this.warned.add(p.id);
        this.w.floatText((p.tx + p.w/2)*16, p.ty*16 - 4, '¡Sobrecalentamiento! Usa espuma', 'warn');
      }
      return;
    }
    const overload = this.surge?.prop === p;
    this.mark(p);
    const w = this.w, x = (p.tx + p.w/2)*16, y = (p.ty + p.h/2)*16;
    w.ship.damage(1.8);
    w.fx.debris(x,y); w.soundAt('break',x,y);
    w.dirt.add('escombros',p.spots[0].tx*16+8,p.spots[0].ty*16+8,0.6);
    w.stats.story.push((overload ? 'La sobrecarga' : 'El incendio') + ' dañó ' +
      PROP_DEFS[p.kind].name.toLowerCase() + ' en ' + w.map.room(p.room).name);
    this.shot('Avería térmica', this.canWeld(p) ? 'Mantén E junto al equipo para soldar' :
      'Apaga el fuego y suelda el soporte', x, y);
  }
  /** La espuma extrae calor antes de que ceda el soporte. Después hace falta soldar. */
  cool(p: Prop, amount: number, byPlayer: boolean) {
    if (this.surge?.prop===p && this.w.t>=this.surge.until) return false;
    const current = this.heat.get(p.id);
    if (!current || p.state.burnt || amount <= 0 || (!byPlayer && this.surge?.prop === p) || this.w.netRole === 'client') return false;
    const remaining = Math.max(0, current - amount);
    const danger = this.warned.has(p.id);
    this.setHeat(p, remaining);
    if (remaining <= failure * .15 && danger) {
      if (this.surge?.prop === p) {
        if (this.surge.circuit) {
          this.w.stats.story.push('La espuma salvó el equipo antes de que cediera el soporte.');
          this.shot('Equipo a salvo','Queda reparar el panel de la sala',p.tx*16,p.ty*16,true);
        }
        this.surge = undefined;
      }
      this.warned.delete(p.id);
      if (byPlayer && !this.cooled.has(p.id)) {
        this.cooled.add(p.id);
        this.w.stats.equipmentCooled++;
        this.w.floatText((p.tx + p.w/2)*16, p.ty*16 - 4, 'Equipo enfriado', 'good');
      }
    }
    return true;
  }
  canWeld(p: Prop) {
    return p.state.burnt && this.scars.has(p) && !this.w.emerg.firesNear((p.tx+p.w/2)*16,(p.ty+p.h/2)*16,26);
  }
  weld(p: Prop) {
    if (this.w.netRole === 'client' || !this.canWeld(p)) return;
    const x=(p.tx+p.w/2)*16, y=(p.ty+p.h/2)*16;
    this.scars.delete(p);
    this.setHeat(p, 0);
    this.rebuilt.add(p.id);
    p.state.weldedAt = this.w.t;
    p.state.burnt = false;
    this.w.stats.welds++;
    this.w.ship.integrity = Math.min(100,this.w.ship.integrity + 2);
    this.w.fx.sparks(x,y-8,12); this.w.soundAt('repair',x,y);
    this.w.floatText(x,y-12,'Soldadura completa · +2 casco','good');
  }
  get canChain() {
    const w=this.w;
    return ['historia','infinito','caos'].includes(w.cfg.mode) && w.netRole!=='client' &&
      w.started && !w.over && w.ship.gravity && w.ship.integrity>40 && w.emerg.blackoutT<=0 &&
      !this.surge && !w.emerg.pressure && !w.emerg.hull.current && !w.emerg.overheating &&
      !w.pack.active && !w.bosses.active && w.player.available.includes('espuma') &&
      (!w.cfg.duration || w.cfg.duration-w.t>36);
  }

  chain() {
    if (!this.canChain) return false;
    return this.ignite(true);
  }

  /** Restablecer el circuito corta la entrada de calor, también si lo hace ingeniería. */
  resetPanel(id:number) {
    const surge=this.surge,w=this.w;
    if (!surge?.circuit || w.map.room(surge.prop.room).panel?.id!==id || w.netRole==='client') return;
    if (w.t>=surge.until) { this.heatAt(surge.prop,failure); return; }
    this.surge=undefined;
    this.setHeat(surge.prop,0);
    w.stats.story.push('La reparación del panel detuvo una sobrecarga en '+w.map.room(surge.prop.room).name+'.');
    this.shot('Circuito estable','El equipo se ha enfriado',surge.prop.tx*16,surge.prop.ty*16,true);
  }

  /** Tres sobrecargas espaciadas. Cada turno usa equipos distintos con acceso a pie. */
  private overload() {
    const w = this.w;
    const active = this.surge;
    if (active) {
      if (w.t >= active.until) this.heatAt(active.prop, failure);
      else {
        const heat = this.heat.get(active.prop.id) ?? 0;
        this.setHeat(active.prop, Math.min(failure - .01, heat + .043));
      }
      return;
    }
    if (!w.rules.has('fusion') || this.round >= 3 || w.t < 5 + this.round*50) return;
    this.ignite(false);
  }

  private ignite(circuit:boolean) {
    const w=this.w;
    const distance = (p: Prop) => Math.hypot((p.tx+p.w/2)*16-w.player.x, (p.ty+p.h/2)*16-w.player.y);
    const from = w.player.tile();
    const candidates = [...this.byId.values()].filter(p => !p.state.burnt && !this.tested.has(p.id) &&
      !this.cooled.has(p.id) && !w.emerg.roomFireCount(p.room));
    candidates.sort((a,b) => distance(a)-distance(b));
    // Evita señalar un equipo al otro lado de todas las compuertas bloqueadas.
    const reachable = (s:{tx:number;ty:number}) => !!w.nav.findPath(from.tx,from.ty,s.tx,s.ty,{maxNodes:1800});
    const options=candidates.filter(p=>{
      if (!p.blocks || !p.spots.length) return false;
      if (!circuit) return true;
      const panel=w.map.room(p.room).panel;
      return panel && !panel.broken && !panel.isGravity && panel.graceT<=0 && !w.emerg.breachIn(p.room);
    });
    const accessible=(p:Prop)=>p.spots.some(reachable) && (!circuit || reachable(w.map.room(p.room).panel!.spot));
    const prop=circuit ? w.rng.shuffle(options.slice(0,8)).find(accessible) ?? options.slice(8).find(accessible)
      : options.find(accessible);
    if (!prop) return false;
    if (circuit) {
      const panel=w.map.room(prop.room).panel!;
      w.emerg.breakPanel(panel,'derivación eléctrica',false);
      if (!panel.broken) return false;
    }
    this.tested.add(prop.id);
    if (!circuit) this.round++;
    this.surge = {prop, until:w.t+32,circuit};
    this.heatAt(prop, Math.max(0, 3.95 - (this.heat.get(prop.id) ?? 0)));
    this.shot(circuit ? 'Sobrecarga en cadena' : 'Sobrecarga ' + this.round + ' de 3',
      w.map.room(prop.room).name + (circuit ? ' · Repara el panel o usa espuma' : ' · Usa espuma'),
      (prop.tx+prop.w/2)*16, (prop.ty+prop.h/2)*16, true);
    return true;
  }
  update() {
    if (this.w.netRole === 'client' || this.w.t < this.lastCheck + 1) return;
    this.lastCheck = this.w.t;
    if ((this.surge || this.w.rules.has('fusion')) && this.w.started && !this.w.over) this.overload();
    for (const [id,n] of this.heat) {
      if (this.surge?.prop.id === id) continue;
      const p = this.byId.get(id);
      if (p) this.setHeat(p, n < .11 ? 0 : n - .1);
      if (n < failure * .15) this.warned.delete(id);
    }
  }
  // Los equipos dañados restan potencia hasta que se suelda su soporte.
  get drain() { return Math.min(15, this.scars.size * 3); }
  get damaged() { return this.scars; }
  shot(title:string, tag:string, x:number, y:number, force=false) {
    const w = this.w;
    if (!w.started || w.attract || w.over || w.netRole === 'client' || (!force && this.cue && w.t-this.cue.t < 6)) return;
    this.cue = {n: ++this.serial,t:w.t,x,y,title,tag};
  }
  packet(): Packet | undefined {
    const cue = this.cue && this.w.t - this.cue.t < 2.8 ? this.cue : undefined;
    if (!cue && !this.scars.size && !this.heat.size && !this.rebuilt.size) return;
    const msg: Packet = {cue,damage:[...this.scars].map(p=>p.id)};
    if (this.heat.size) {
      msg.warm = [];
      for (const [id, n] of this.heat) msg.warm.push(id, Math.min(15, Math.ceil(15 * n / failure)));
    }
    if (this.surge) msg.surge = [this.surge.prop.id, this.surge.until, this.surge.circuit];
    if (this.rebuilt.size) msg.rebuilt = [...this.rebuilt];
    return msg;
  }
  sync(msg?:Packet) {
    if (msg?.cue && this.cue?.n !== msg.cue.n) this.cue = msg.cue;
    const prop = msg?.surge && this.byId.get(msg.surge[0]);
    this.surge = prop && msg?.surge ? {prop, until: msg.surge[1], circuit:msg.surge[2]} : undefined;
    for (const id of this.heat.keys()) delete this.byId.get(id)!.state.heat;
    this.heat.clear();
    const warm = msg?.warm;
    if (warm) for (let i = 0; i + 1 < warm.length; i += 2) {
      const p = this.byId.get(warm[i]);
      if (p && warm[i+1] > 0) this.setHeat(p, Math.min(15, warm[i+1]) * failure / 15);
    }
    for (const id of this.rebuilt) if (!msg?.rebuilt?.includes(id)) {
      delete this.byId.get(id)!.state.weldedAt;
      this.rebuilt.delete(id);
    }
    for (const id of msg?.rebuilt ?? []) {
      const p = this.byId.get(id);
      if (!p || this.rebuilt.has(id)) continue;
      this.rebuilt.add(id);
      p.state.weldedAt = p.state.burnt ? this.w.t : this.w.t - 5;
    }
    for (const p of this.scars) if (!msg?.damage.includes(p.id)) { p.state.burnt=false; this.scars.delete(p); }
    for (const id of msg?.damage ?? []) { const p = this.byId.get(id); if (p) this.mark(p); }
  }

  finish(report:Report) {
    const w = this.w;
    if (report.empty || w.cfg.mode !== 'historia' || report.reason !== 'time' || w.netRole === 'client') return;
    const faults = [...this.faults].filter(([,p])=>this.scars.has(p)).map(([key])=>key);
    const bonds = Object.fromEntries(w.crew.filter(c=>!c.isGuest && c.alive && c.prof!=='inspector').map(c=>[c.name,c.relation]));
    const {c,ending} = recordNight(this.before, w.ship.integrity, w.stats, faults, bonds, this.priority, w.cfg.night >= STORY.length && (w.cfg.night - STORY.length) % (STORY.length - 1) === 0);
    saves.data.campaign[w.shipStyle] = c;
    report.voyage = {wear:c.wear, faults:c.faults.length, ending};
  }
}
