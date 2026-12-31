import { readCampaign, recordNight, type Priority } from '../core/campaign';
import { STORY } from '../data/missions';
import { PROP_DEFS } from '../data/rooms';
import type { GameScene } from '../scenes/GameScene';
import type { Prop } from '../world/ShipMap';
import type { Report } from './Evaluation';
import { saves } from './SaveManager';

const fragile = new Set(['console','coffee','bench','vending','counter','table','plantBed','locker']);
type Cue = { n: number; t: number; x: number; y: number; title: string; tag: string };
type Packet = { damage: number[]; cue?: Cue };
export class ShipLog {
  readonly before;
  priority: Priority = 'taller';
  private serial = 0;
  cue?: Cue;
  private heat = new Map<number, number>();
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
    p.state.burnt = true;
    this.scars.add(p);
  }
  heatAt(p: Prop, amount: number) {
    if (p.state.burnt || !this.byId.has(p.id)) return;
    const value = (this.heat.get(p.id) ?? 0) + amount;
    this.heat.set(p.id,value);
    if (value < 5.5) return;
    this.mark(p);
    const w = this.w, x = (p.tx + p.w/2)*16, y = (p.ty + p.h/2)*16;
    w.ship.damage(1.8);
    w.fx.debris(x,y); w.soundAt('break',x,y);
    w.dirt.add('escombros',p.spots[0].tx*16+8,p.spots[0].ty*16+8,0.6);
    w.stats.story.push('El incendio dañó ' + PROP_DEFS[p.kind].name.toLowerCase() + ' en ' + w.map.room(p.room).name);
    this.shot('Avería térmica', 'Apaga el fuego y suelda el soporte', x, y);
  }
  canWeld(p: Prop) {
    return p.state.burnt && this.scars.has(p) && !this.w.emerg.firesNear((p.tx+p.w/2)*16,(p.ty+p.h/2)*16,26);
  }
  weld(p: Prop) {
    if (this.w.netRole === 'client' || !this.canWeld(p)) return;
    const x=(p.tx+p.w/2)*16, y=(p.ty+p.h/2)*16;
    this.scars.delete(p);
    this.heat.delete(p.id);
    p.state.burnt = false;
    this.w.stats.welds++;
    this.w.ship.integrity = Math.min(100,this.w.ship.integrity + 2);
    this.w.fx.sparks(x,y-8,12); this.w.soundAt('repair',x,y);
    this.w.floatText(x,y-12,'Soldadura completa · +2 casco','good');
  }
  update() {
    if (this.w.t < this.lastCheck + 1) return;
    this.lastCheck = this.w.t;
    for (const [id,n] of this.heat) {
      if (n < 0.11) this.heat.delete(id);
      else this.heat.set(id,n-.1);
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
    if (cue || this.scars.size) return {cue,damage:[...this.scars].map(p=>p.id)};
  }
  sync(msg?:Packet) {
    if (msg?.cue && this.cue?.n !== msg.cue.n) this.cue = msg.cue;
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
