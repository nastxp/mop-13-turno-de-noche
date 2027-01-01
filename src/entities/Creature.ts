import { visible } from '../systems/watchActions';
import { setLift } from '../core/gravity';
import Phaser from 'phaser';
import { sortDepth, TILE } from '../config';
import { Actor } from './Actor';
import { audio } from '../systems/AudioManager';
import { bus } from '../core/EventBus';
import { norm } from '../core/util';
import { cues, Hunt, slideAxis, IMPACT } from '../core/posture';
import { blend } from '../core/motion';
import { HD } from '../gfx/sprites';
import { RESIDUES, type ResidueId } from '../data/residues';
import type { Dirt } from '../systems/ContaminationSystem';
import type { Prop, Fixture } from '../world/ShipMap';
import type { GameScene } from '../scenes/GameScene';
import type { Crew } from './Crew';
import type { Player } from './Player';

export type SpeciesId = 'glorp' | 'invasor' | 'babosa' | 'rata' | 'insecto' | 'rogue';

interface SpeciesDef {
  name: string;
  tex: string;
  fw: number;
  hp: number;
  speed: number;
  hostile: boolean;
  eats: boolean;
  trail?: ResidueId;
  trailDist: number;
  flees: boolean;
  /** se puede capturar con la aspiradora sin aturdir */
  smallCapture: boolean;
  trap: boolean;
  deathDirt: ResidueId[];
  label: string;
}

export const SPECIES: Record<SpeciesId, SpeciesDef> = {
  glorp: { name: 'Glorp', tex: 'glorp', fw: 32, hp: 3, speed: 30, hostile: false, eats: true, trail: 'baba', trailDist: 30, flees: true, smallCapture: false, trap: true, deathDirt: ['baba'], label: 'Criatura alienígena' },
  invasor: { name: 'Rasgador', tex: 'invasor', fw: 32, hp: 4, speed: 58, hostile: true, eats: false, trailDist: 0, flees: false, smallCapture: false, trap: false, deathDirt: ['acido', 'restos'], label: 'Rasgador hostil' },
  babosa: { name: 'Babosa gigante', tex: 'babosa', fw: 40, hp: 6, speed: 16, hostile: false, eats: true, trail: 'baba', trailDist: 12, flees: false, smallCapture: false, trap: false, deathDirt: ['baba', 'restos'], label: 'Babosa gigante' },
  rata: { name: 'Roedor de chatarra', tex: 'rata', fw: 24, hp: 2, speed: 62, hostile: false, eats: true, trailDist: 0, flees: true, smallCapture: true, trap: true, deathDirt: ['sangre'], label: 'Roedor de chatarra' },
  insecto: { name: 'Insecto devoracables', tex: 'insecto', fw: 16, hp: 1, speed: 44, hostile: false, eats: false, trailDist: 0, flees: false, smallCapture: true, trap: true, deathDirt: ['restos'], label: 'Enjambre de insectos' },
  rogue: { name: 'Aspiradora rebelde', tex: 'rogue', fw: 24, hp: 3, speed: 40, hostile: true, eats: false, trailDist: 0, flees: false, smallCapture: false, trap: false, deathDirt: ['escombros', 'polvo'], label: 'Aspiradora rebelde' },
};

/** daño al conserje, daño a la tripulación, recarga entre mordiscos, embestida y segundos de rabia al ser atacado */
const ATTACK: Record<SpeciesId, { dmg: number; crew: number; cd: number; lunge: boolean; rage: number; verb: string }> = {
  glorp: { dmg: 6, crew: 12, cd: 1.15, lunge: true, rage: 10, verb: 'placaje de glorp' },
  invasor: { dmg: 8, crew: 16, cd: 0.9, lunge: true, rage: 14, verb: 'zarpazo de rasgador' },
  babosa: { dmg: 7, crew: 14, cd: 1.5, lunge: false, rage: 12, verb: 'babosa furiosa' },
  rata: { dmg: 4, crew: 8, cd: 0.6, lunge: true, rage: 8, verb: 'mordisco de rata' },
  insecto: { dmg: 2, crew: 4, cd: 0.45, lunge: false, rage: 9, verb: 'picadura' },
  rogue: { dmg: 5, crew: 12, cd: 1, lunge: true, rage: 12, verb: 'embestida de aspiradora' },
};

type CState = 'emerge' | 'wander' | 'seek' | 'eat' | 'flee' | 'chase' | 'chew' | 'hiding' | 'escape' | 'captured' | 'dying' | 'gone';

/** Fauna alienígena y robots hostiles: cada especie con su comportamiento y sus debilidades. */
export class Creature extends Actor {
  private thrustX = 0;
  private thrustY = 0;
  sp: SpeciesDef;
  size: number;
  hp: number;
  state: CState = 'emerge';
  stateT = 0;
  path: { tx: number; ty: number }[] = [];
  pathI = 0;
  foamT = 0;
  freezeT = 0;
  noticed = false;
  slimeDist = 0;
  waterT = 0;
  biteCd = 0;
  /** furia tras recibir daño: persigue a su agresor sin huir */
  rageT = 0;
  rageTarget: Player | Crew | null = null;
  lungeT = 0;
  lungeCd = 0;
  windupT = 0;
  private heading = 0;
  private recoilUntil = 0;
  private recoilSide = 0;
  private skidT = 0;
  private readonly rhythm: number;
  spitCd = 0;
  thinkT = 0;
  eatTarget: Dirt | null = null;
  hideProp: Prop | null = null;
  chaseTarget: Player | Crew | null = null;
  chewTarget: Fixture | null = null;
  coat: Phaser.GameObjects.Image;
  bornAt: number;
  origin: string;
  /** dueño para la recompensa (soldado, conserje…) */
  lastHitBy: 'player' | 'crew' | 'other' = 'other';
  foamMul = 1;

  constructor(w: GameScene, public species: SpeciesId, x: number, y: number, size = 1, origin = 'la ventilación') {
    super(w, SPECIES[species].tex, x, y);
    this.sp = SPECIES[species];
    this.rhythm = (x * .27 + y * .181) % 7;
    this.size = size;
    this.hp = Math.ceil(this.sp.hp * (species === 'glorp' ? 1 : size));
    this.origin = origin;
    this.label = this.sp.name;
    this.bornAt = w.t;
    this.coat = w.add.image(x, y, 'fx_foamcoat').setOrigin(0.5, 1).setVisible(false).setScale(HD);
    this.sprite.setScale(0.05);
    this.shadow.setSize(this.sp.fw * 0.4, 4);
    this.foamMul = w.memoryFoamResist ? 0.5 : 1;
    if (species !== 'glorp' && species !== 'babosa') { this.state = 'wander'; this.sprite.setScale(this.displayScale()); }
  }

  get alive() { return this.state !== 'captured' && this.state !== 'gone' && this.state !== 'dying'; }
  get aggressive() { return this.sp.hostile || (this.species === 'glorp' && this.size >= 1.45) || this.rageT > 0; }
  get stunned() { return this.foamT > 0 || this.stunT > 0 || this.freezeT > 0; }
  tile() { return { tx: Math.floor(this.x / TILE), ty: Math.floor(this.y / TILE) }; }

  displayScale() {
    if (this.species === 'glorp') return (this.size < 0.85 ? 0.75 : this.size < 1.45 ? 1 : this.size < 2.1 ? 1.5 : 2) * HD;
    return HD * Math.max(0.75, Math.min(1.6, this.size));
  }

  private listeningUntil = 0;
  private waryUntil = 0;
  private home?: { x: number; y: number; until: number };
  private fed = 0;
  private broodAfter = 0;
  private coverTarget: Crew | null = null;
  packRole:0|1|2 = 0;
  carapace = false;
  rammer = false;
  get ramming() { return this.rammer && this.w.ram?.actor===this; }
  get canJoinPack() { return this.w.t >= this.distractedUntil; }
  private distractedUntil = 0;
  private nextDistraction = 0;

  // Un foco de comida se convierte en territorio. Cortar el suministro evita la siguiente camada.
  private feed(nutrients: number) {
    const w = this.w;
    if (this === w.bosses.glorp || w.rules.has('zen') || w.netRole === 'client') return;
    if (!this.home || w.t > this.home.until || Math.hypot(this.x-this.home.x,this.y-this.home.y) > 85)
      this.fed = 0;
    this.home = { x:this.x, y:this.y, until: w.t + 55 };
    this.fed += Math.max(.65,nutrients);
    if (this.fed < 1.8 || this.broodAfter > w.t || w.ship.zeroG || w.ship.oxygen < 32 ||
        w.stats.births >= 5 || !w.director.canSpawnCreature()) return;
    const room = w.map.roomAtPx(this.x,this.y);
    if (!room || w.creatures.filter(c=>c.alive && c.species===this.species && w.map.roomAtPx(c.x,c.y)===room).length >= 3) return;
    const safe = w.map.room(room).floorTiles.map(t=>w.map.tileCenter(t.tx,t.ty)).filter(p=>{
      const d=Math.hypot(p.x-this.x,p.y-this.y);
      return d>=12 && d<40 && !w.emerg.fireAtPx(p.x,p.y) && !w.map.isSolidPx(p.x,p.y) && visible(w,this,p) &&
        w.players.every(q=>Math.hypot(q.x-p.x,q.y-p.y)>32);
    });
    if (!safe.length) return;
    const spot=w.rng.pick(safe);
    const child=w.spawnCreature(this.species,spot.x,spot.y,.68,'un nido',true);
    this.fed=0;
    child.broodAfter=this.broodAfter=w.t+55;
    child.home={...this.home};
    w.stats.births++;
    w.stats.story.push('Una cría de ' + this.sp.name + ' encontró alimento en ' + w.map.room(room).name);
    w.soundAt(this.species==='rata'?'skitter':'alien',spot.x,spot.y,.7,.25);
    w.ui.message('Nido en ' + w.map.room(room).name + ' · Retira los restos para frenar la cría.',1);
  }
  private bait?: { x: number; y: number };

  lure(trap: { x:number; y:number }, path: {tx:number;ty:number}[], until: number) {
    this.bait = trap;
    this.listeningUntil = until;
    this.eatTarget = this.chewTarget = this.hideProp = null;
    this.state = 'wander';
    this.thinkT = until - this.w.t;
    this.path = path;
    this.pathI = 0;
    this.setEmote('alert',.75);
  }

  releaseLure() {
    this.bait = undefined;
    if (this.state !== 'wander') return;
    this.listeningUntil = this.thinkT = 0;
    this.path = [];
    this.pathI = 0;
  }

  get listening() { return this.listeningUntil > this.w.t && this.state === 'wander' && !this.stunned; }

  /** Guarda el eco, no la posición del jugador. La rata va directa y el Rasgador rodea el origen. */
  investigate(p: Player) {
    const w = this.w, rat = this.species === 'rata';
    if (this.ramming || this.bait || (!rat && this.species !== 'invasor') || !this.alive || this.hidden || this.stunned || this.waryUntil > w.t ||
      this.windupT > 0 || this.lungeT > 0 || this.rageT > 0 || w.ship.zeroG || w.rules.has('zen') ||
      !['wander', 'seek', 'eat', 'chew'].includes(this.state)) return false;
    const dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy);
    const room = w.map.roomAtPx(p.x, p.y);
    if (d < 26 || d > 118 || w.map.roomAtPx(this.x, this.y) !== room || !visible(w,this,p)) return false;
    const tx = Math.floor(p.x / TILE), ty = Math.floor(p.y / TILE);
    const side = Math.sin(this.rhythm) < 0 ? 1 : -1;
    const fx = tx - Math.round(side * 2 * dy / d), fy = ty + Math.round(side * 2 * dx / d);
    const flank = !rat && w.map.roomAtPx(fx * TILE + 8, fy * TILE + 8) === room &&
      w.map.isWalkable(fx, fy) && this.goTo(fx, fy);
    if (!flank && !this.goTo(tx, ty)) return false;
    this.eatTarget = null;
    this.chewTarget = null;
    this.state = 'wander';
    this.thinkT = Math.min(3.8, .85 + d / (rat ? 45 : 35));
    this.listeningUntil = w.t + this.thinkT;
    this.waryUntil = w.t + 15;
    this.setEmote('alert', .48);
    w.soundAt(rat ? 'skitter' : 'stalk', this.x, this.y, .9, rat ? .23 : .87);
    return true;
  }

  sidestepping(tx:number,ty:number) {
    if (this.stunned || this.windupT>0 || this.lungeT>0 || this.w.ship.zeroG || this.listening || !this.goTo(tx,ty)) return false;
    this.eatTarget = null;
    this.hideProp = null;
    this.state = 'wander';
    this.thinkT = 0.85;
    this.setEmote('alert',0.65);
    return true;
  }

  private goTo(tx: number, ty: number): boolean {
    const s = this.tile();
    const p = this.w.nav.findPath(s.tx, s.ty, tx, ty, { maxNodes: 1800 });
    if (!p) return false;
    this.path = p;
    this.pathI = 0;
    return true;
  }

  // Los pasos se alternan sobre la ruta real. Sin azar por fotograma ni cambios de daño.
  private steer(x: number, y: number, speed: number, dt: number) {
    if (this.w.ship.zeroG) {
      this.thrustX = x * speed * 0.62;
      this.thrustY = y * speed * 0.62;
      return;
    }
    const t = this.animT + this.rhythm;
    let pace = 1, grip = 10;
    switch (this.species) {
      case 'rata': pace += .48 * Math.sin(t * 11) + .21 * Math.sin(t * 21); grip = 23; break;
      case 'invasor': pace += .286 * Math.sin(t * 7.3) - .146 * Math.cos(t * 14.6); grip = 14; break;
      case 'insecto': pace += .226 * Math.sin(t * 22); grip = 24; break;
      case 'glorp': pace += .36 * Math.sin(t * 6.7); break;
      case 'babosa': pace += .43 * Math.sin(t * 4.6); break;
    }
    const k = this.species === 'rogue' ? Math.min(1, 10 * dt) : blend(grip,dt);
    this.vx += (x * speed * pace - this.vx) * k;
    this.vy += (y * speed * pace - this.vy) * k;
  }

  override updateSprite(dt: number) {
    super.updateSprite(dt);
    if (this.coat?.visible) setLift(this.coat, this.floatOff);
    if (this.species === 'rogue') return;
    // Evitar la oscilación de un píxel del dibujo clásico cuando el paso ya está articulado.
    if (this.w.deck) this.sprite.setPosition(this.x, this.y + 1);
    const target = this.state === 'chase' ? this.chaseTarget : null;
    const bite = this.biteCd > ATTACK[this.species].cd - .163;
    if (!this.stunned && this.alive) {
      if (target && (bite || this.windupT > 0 || (this.packRole && !this.moving))) this.heading = Math.atan2(target.x-this.x, target.y-this.y);
      else if (this.moving && Math.hypot(this.vx,this.vy)>3) this.heading = Math.atan2(this.vx,this.vy);
    }
    const flags = !this.alive ? Hunt.Dead : this.freezeT > 0 ? Hunt.Frozen :
      this.stunned ? Hunt.Stunned | (this.skidT > 0 ? Hunt.Skidding : 0) :
      (target ? Hunt.Threat : 0) | (this.windupT > 0 ? Hunt.Windup : 0) | (this.lungeT > 0 ? Hunt.Pounce : 0)
      | (this.listening ? Hunt.Listening : 0) | (bite ? Hunt.Bite : 0) | (this.state === 'eat' || this.state === 'chew' ? Hunt.Eating : 0);
    const hit = this.w.t < this.recoilUntil && this.alive && this.freezeT <= 0 ? Hunt.Impact | this.recoilSide : 0;
    const plating = this.carapace ? Hunt.Armored |
      (!this.packRole || (this.w.pack.active?.openUntil ?? 0) > this.w.t ? Hunt.Exposed : 0) : 0;
    cues.set(this.sprite, ['hunt', Math.round(this.heading*1000), flags | hit | plating | (this.rammer ? Hunt.Ram : 0) | (this.packRole && !this.stunned ? Hunt.Stalking : 0)]);
  }

  private follow(dt: number, speed: number): boolean {
    if (this.pathI >= this.path.length) { this.moving = false; return true; }
    const n = this.path[this.pathI];
    if (!this.w.map.isWalkable(n.tx, n.ty)) { this.path = []; return true; }
    // Llegar al punto donde se colocó la trampa, incluso si está en una esquina de la casilla.
    const c = this.bait && this.listening && this.pathI === this.path.length - 1
      ? this.bait : this.w.map.tileCenter(n.tx,n.ty);
    const d = norm(c.x - this.x, c.y - this.y);
    if (d.len < 2.5) { this.pathI++; return this.pathI >= this.path.length; }
    this.steer(d.x,d.y,speed,dt);
    if (this.w.ship.zeroG) return false;
    const pull = this.w.emerg.pullAt(this.x, this.y, this);
    this.move((this.vx + pull.x) * dt, (this.vy + pull.y) * dt);
    this.moving = true;
    const surf = this.w.dirt.surfaceAt(this.x, this.y);
    const wet = this.w.cleaning.wetAt(this.x, this.y);
    const slip = Math.max(surf.slippery, wet * 0.6);
    if (speed > 40 && slip > 0.3 && this.species !== 'insecto' && Math.random() < slip * 1.6 * dt) {
      this.skidT = .82;
      this.stunT = 1.8;
      this.setEmote('dizzy', 1.8);
      audio.sfx('slip');
      this.w.floatText(this.x, this.y - 20, '¡Resbalón!', 'good');
      this.w.stats.creatureSlips++;
      bus.emit('creature:slip', this, wet > surf.slippery);
    }
    return false;
  }

  private nearestProp(kinds: string[], maxD: number): Prop | null {
    let best: Prop | null = null, bd = maxD;
    for (const p of this.w.map.props) {
      if (!kinds.includes(p.kind) || !p.spots.length) continue;
      if (p.kind === 'toilet' && p.state.sealedT > this.w.t) continue;
      const c = this.w.map.tileCenter(p.tx, p.ty);
      const d = Math.hypot(c.x - this.x, c.y - this.y);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  /** daño genérico (fregona, disparos, ácido…) */
  damage(n: number, from: 'player' | 'crew' | 'other', kx = 0, ky = 0, by: Player | Crew | null = null) {
    if (this.ramming || !this.alive || this.state === 'hiding' || this.state === 'emerge') return;
    this.hp -= n;
    this.lastHitBy = from;
    const dx = kx || ky ? kx : by ? this.x - by.x : 0;
    const dy = kx || ky ? ky : by ? this.y - by.y : 0;
    this.recoilSide = dx*Math.cos(this.heading) - dy*Math.sin(this.heading) > 0 ? Hunt.FromLeft : 0;
    this.recoilUntil = this.w.t + .145;
    // reacción breve: un respingo, no un empujón que la aleje de la pelea
    this.stunT = Math.max(this.stunT, this.species === 'babosa' ? 0.1 : 0.2);
    if (kx || ky) { this.vx = kx * 50; this.vy = ky * 50; this.move(kx * 1.5, ky * 1.5); }
    this.sprite.setTintFill(0xffffff);
    this.w.time.delayedCall(70, () => this.sprite.clearTint());
    audio.sfx('squish');
    if (this.species === 'invasor' || this.species === 'glorp') this.w.dirt.add(this.species === 'invasor' ? 'acido' : 'baba', this.x + (Math.random() - 0.5) * 8, this.y + 2, 0.35);
    bus.emit('creature:hit', this, from);
    if (this.hp <= 0) {
      if (this.species === 'glorp' && from === 'player') {
        this.state = 'escape';
        const v = this.nearestProp(['vent', 'toilet'], 9999);
        if (v) this.goTo(v.spots[0].tx, v.spots[0].ty);
      } else this.die();
    } else if (from !== 'other') this.provoke(from, by);
  }

  /** La retirada sigue un camino existente hasta una rejilla abierta. */
  private regroup = false;
  retreat(regroup = false) {
    this.regroup = regroup;
    this.rageT = this.lungeT = this.windupT = 0;
    this.rageTarget = this.chaseTarget = this.coverTarget = null;
    this.stunT = Math.max(this.stunT,.65);
    this.setEmote('dizzy',1.25);
    const vents = this.w.map.props.filter(p=>p.kind==='vent' && !(p.state.sealedT>this.w.t));
    const d = (p:Prop)=>Math.hypot(p.tx*TILE-this.x,p.ty*TILE-this.y);
    for (const v of vents.sort((a,b)=>d(a)-d(b))) {
      if (v.spots.some(s=>this.goTo(s.tx,s.ty))) { this.state='escape'; return; }
    }
    // Si han sellado todas las salidas, queda desorientado en su sala.
    this.state='wander';
    this.thinkT=4;
    this.path=[];
    this.pathI=0;
  }

  /** ¿sigue siendo una presa alcanzable? */
  private validTarget(t: Player | Crew | null): t is Player | Crew {
    if (!t) return false;
    if (this.w.players.includes(t as Player)) { const p = t as Player; return p.active && !p.dead; }
    const c = t as Crew;
    return c.available && !c.hidden;
  }

  /** contraataque: quien le hace daño (o le rocía) pasa a ser su presa durante un rato */
  provoke(from: 'player' | 'crew', by: Player | Crew | null = null) {
    if (this.ramming) return;
    if (!this.alive || this.state === 'escape') return;
    const w = this.w;
    let t: Player | Crew | null = by;
    if (!t && from === 'player') t = w.nearestPlayer(this.x, this.y).p;
    if (!t && from === 'crew') {
      let bd = 260;
      for (const c of w.crew) {
        if (!c.available || c.hidden) continue;
        const d = Math.hypot(c.x - this.x, c.y - this.y) * (c.arch.role === 'combate' ? 0.5 : 1);
        if (d < bd) { bd = d; t = c; }
      }
    }
    if (!this.validTarget(t)) return;
    this.coverTarget = null;
    const calm = this.rageT <= 0;
    const atk = ATTACK[this.species];
    this.rageT = Math.max(this.rageT, atk.rage + Math.max(this.freezeT, this.foamT));
    this.rageTarget = t;
    this.listeningUntil = 0;
    this.chaseTarget = t;
    this.noticed = true;
    this.thinkT = Math.min(this.thinkT, 0.05);
    if (this.state === 'flee' || this.state === 'eat' || this.state === 'seek' || this.state === 'chew') { this.state = 'wander'; this.path = []; this.pathI = 0; }
    if (calm) {
      this.setEmote('anger', 1.5);
      audio.sfx(this.species === 'rata' ? 'skitter' : 'alien');
      // los insectos atacan en enjambre
      if (this.species === 'insecto') for (const o of w.creatures) {
        if (o !== this && o.species === 'insecto' && o.alive && o.rageT <= 0 && Math.hypot(o.x - this.x, o.y - this.y) < 90) { o.rageT = atk.rage; o.rageTarget = t; o.chaseTarget = t; o.thinkT = 0; }
      }
    }
  }

  whack(fromX: number, fromY: number) {
    const d = norm(this.x - fromX, this.y - fromY);
    const mopDmg = this.species === 'babosa' ? 0.5 : 1;
    this.damage(mopDmg, 'player', this.species === 'babosa' ? 0 : d.x, this.species === 'babosa' ? 0 : d.y, this.w.nearestPlayer(fromX, fromY).p);
    if (this.alive) this.setEmote('anger', 1.2);
    if (this.alive && this.w.spec === 'plagas') this.stunT = Math.max(this.stunT, 1.4);
  }

  foam(amount: number, byPlayer = false) {
    if (!this.alive || this.state === 'hiding') return;
    if (this.ramming) { if(byPlayer) this.w.ram.slow(); return; }
    if (byPlayer && this.packRole && this.w.pack.stop(this,'espuma')) return;
    this.foamT = Math.min(6 * this.foamMul, this.foamT + amount * this.foamMul);
    if (this.species === 'insecto') { this.die(); return; }
    if (byPlayer) this.provoke('player');
  }

  freeze(amount: number, byPlayer = false) {
    if (!this.alive || this.state === 'hiding') return;
    if (this.ramming) { if(byPlayer) this.w.ram.slow(); return; }
    if (byPlayer && this.packRole && this.w.pack.stop(this,'hielo')) return;
    this.freezeT = Math.min(7, this.freezeT + amount);
    if (byPlayer) this.provoke('player');
  }

  disinfect(amount: number) {
    if (!this.alive) return;
    if (this.species === 'insecto') { this.die(); return; }
    if (this.species === 'babosa') { this.damage(amount * 1.5, 'player'); return; }
    this.provoke('player');
    if (this.species === 'glorp') this.setEmote('disgust', 1);
  }

  capture(nx: number, ny: number) {
    if (!this.alive) return;
    this.state = 'captured';
    this.emote.setVisible(false);
    this.coat.setVisible(false);
    audio.sfx('capture');
    this.w.tweens.add({ targets: this.sprite, x: nx, y: ny, scale: 0, duration: 350, ease: 'Quad.easeIn', onComplete: () => this.sprite.setVisible(false) });
    this.shadow.setVisible(false);
    bus.emit('creature:captured', this);
  }

  /** muerte con restos en el suelo (para el conserje) */
  die() {
    if (this.state === 'dying' || this.state === 'gone' || this.state === 'captured') return;
    const w = this.w;
    this.state = 'dying';
    this.stateT = 0;
    this.moving = false;
    this.coat.setVisible(false);
    this.emote.setVisible(false);
    if (this.species === 'invasor') this.sprite.setFrame(5);
    audio.sfx(this.species === 'rogue' ? 'break' : 'squish');
    w.fx.splash(this.x, this.y - 4, this.species === 'invasor' ? 0xc8f03a : this.species === 'rogue' ? 0xc8d0e0 : 0x5df2a6);
    for (const r of this.sp.deathDirt) w.dirt.add(r, this.x + (Math.random() - 0.5) * 10, this.y + (Math.random() - 0.5) * 6, 0.8 * Math.max(0.6, this.size));
    if (this.species === 'invasor') w.dirt.add('acido', this.x + 8, this.y + 4, 0.6);
    bus.emit('creature:killed', this);
  }

  private split() {
    const w = this.w;
    if (w.creatures.filter((c) => c.alive && c.species === 'glorp').length >= 4) return;
    this.size *= 0.72;
    this.waterT = 0;
    const c = w.spawnCreature('glorp', this.x + 10, this.y, this.size, 'una gota de agua', true);
    c.state = 'wander';
    c.sprite.setScale(c.displayScale());
    audio.sfx('alien');
    bus.emit('creature:split', this);
  }

  /** El aviso desvía una persecución, nunca un salto en curso ni un jefe. */
  distract(ally: Crew) {
    const w = this.w;
    if (this.state !== 'chase' || !this.aggressive || this.hidden || this.stunned ||
        this.windupT > 0 || this.lungeT > 0 || this === w.bosses.glorp || w.t < this.nextDistraction ||
        !this.validTarget(ally) || !visible(w, this, ally)) return false;
    const { tx, ty } = ally.tile();
    if (!this.goTo(tx, ty)) return false;
    this.chaseTarget = this.coverTarget = ally;
    this.distractedUntil = w.t + 2.8;
    this.nextDistraction = w.t + 12;
    this.thinkT = .25;
    this.setEmote('alert', 1);
    return true;
  }

  private pickTarget(range: number): Player | Crew | null {
    const w = this.w;
    if (this.coverTarget) {
      if (w.t < this.distractedUntil && this.validTarget(this.coverTarget) &&
          visible(w, this, this.coverTarget)) return this.coverTarget;
      this.coverTarget = null;
    }
    if (this.rageT > 0 && this.validTarget(this.rageTarget)) return this.rageTarget;
    let best: Player | Crew | null = null, bd = range;
    // los Rasgadores no consideran al conserje una amenaza… salvo que les dé con la fregona
    const provoked = this.species !== 'invasor' || this.lastHitBy === 'player';
    if (provoked) {
      for (const p of w.players) {
        if (!p.active || p.dead) continue;
        const d = Math.hypot(p.x - this.x, p.y - this.y);
        if (d < (this.species === 'invasor' ? Math.min(60, bd) : bd) && visible(w,this,p)) { bd = d; best = p; }
      }
    }
    for (const c of w.crew) {
      if (!c.available || c.hidden || c.prof === 'robot') continue;
      let d = Math.hypot(c.x - this.x, c.y - this.y);
      if (this.species === 'invasor' && c.arch.role === 'combate') d *= 0.6;
      if (d < bd && visible(w,this,c)) { bd = d; best = c; }
    }
    return best;
  }

  update(dt: number) {
    const w = this.w;
    if (this.state === 'gone' || this.state === 'captured') { this.coat.setVisible(false); return; }
    if (this.ramming) {
      const q=w.ram.current!;
      const charging=w.t>=q.until && !q.hitAt;
      this.moving=charging;
      this.heading=Math.PI;
      this.updateSprite(dt);
      const flag=q.hitAt ? Hunt.Impact | Hunt.Stunned : charging ? Hunt.Pounce :
        q.until-w.t<2.1 ? Hunt.Windup | Hunt.Threat : Hunt.Stalking | Hunt.Threat;
      cues.set(this.sprite,['hunt',3142,Hunt.Ram | flag]);
      return;
    }
    this.thrustX = this.thrustY = 0;
    if (w.ship.zeroG) this.skidT = 0;
    this.stateT += dt;
    this.biteCd -= dt;
    this.thinkT -= dt;
    this.lungeCd -= dt;
    this.spitCd -= dt;
    if (this.listeningUntil > w.t && (this.stunned || w.ship.zeroG)) {
      this.listeningUntil = this.thinkT = 0;
      this.path = []; this.pathI = 0;
    }
    if (this.stunned) this.windupT = this.lungeT = 0;
    if (this.freezeT > 0 || this.foamT > 0) this.skidT = 0;
    if (this.rageT > 0) {
      this.rageT -= dt;
      if (this.rageT <= 0 || !this.validTarget(this.rageTarget)) { this.rageT = 0; this.rageTarget = null; }
    }

    if (this.state === 'dying') {
      if (w.ship.zeroG) this.drift(dt);
      this.sprite.setAlpha(Math.max(0, 1 - Math.max(0, this.stateT - 1.5) / 1.2));
      if (this.stateT > 2.8) { this.state = 'gone'; this.sprite.setVisible(false); this.shadow.setVisible(false); }
      this.updateSprite(dt);
      if (this.species === 'invasor') this.sprite.setFrame(5);
      return;
    }

    if (this.state === 'hiding') {
      this.hidden = true;
      this.coat.setVisible(false);
      if (this.stateT > 7) {
        const candidates = w.map.props.filter((p) => (p.kind === 'vent' || p.kind === 'toilet') && p !== this.hideProp && p.spots.length && !(p.state.sealedT > w.t));
        if (!candidates.length) { this.stateT = 4; this.updateSprite(dt); return; }
        const p = w.rng.pick(candidates);
        const s = p.spots[0];
        const c = w.map.tileCenter(s.tx, s.ty);
        this.x = c.x; this.y = c.y;
        this.hidden = false;
        this.state = 'emerge';
        this.stateT = 0;
        this.sprite.setScale(0.05);
        if (p.kind === 'toilet') audio.sfx('flush');
        w.fx.splash(this.x, this.y, 0x5df2a6);
        bus.emit('creature:reappear', this, p);
      }
      this.updateSprite(dt);
      return;
    }

    const scaleTarget = this.displayScale();
    if (this.state === 'emerge') {
      if (w.ship.zeroG) this.drift(dt);
      this.sprite.setScale(Math.min(scaleTarget, 0.05 + this.stateT * 1.4 * HD));
      if (this.stateT > 0.8) { this.state = 'wander'; this.stateT = 0; }
      this.updateSprite(dt);
      this.setFrame();
      return;
    }
    this.sprite.setScale(scaleTarget);
    if (this.species === 'glorp') {
      const key = this.aggressive ? 'glorp_big' : 'glorp';
      if (this.sprite.texture.key !== key) this.sprite.setTexture(key, 0);
    }

    // inmovilizado (espuma o hielo)
    if (this.foamT > 0 || this.freezeT > 0) {
      const frozen = this.freezeT > 0;
      if (frozen) this.freezeT -= dt; else this.foamT -= dt;
      this.moving = false;
      if (w.ship.zeroG) this.drift(dt);
      else this.vx = this.vy = 0;
      if (this.coat.texture.key !== (frozen ? 'fx_icecoat' : 'fx_foamcoat')) this.coat.setTexture(frozen ? 'fx_icecoat' : 'fx_foamcoat');
      this.coat.setVisible(true).setPosition(Math.round(this.x), Math.round(this.y + 1)).setDepth(sortDepth(this.y) + 0.002).setScale(scaleTarget * (this.sp.fw / 32));
      this.updateSprite(dt);
      this.setFrame();
      return;
    }
    this.coat.setVisible(false);
    if (this.stunT > 0) {
      this.stunT -= dt;
      if (w.ship.zeroG) this.drift(dt);
      else if (this.skidT > 0) {
        const elapsed = .82 - this.skidT, step = Math.min(dt,this.skidT);
        const x = slideAxis(this.vx,elapsed,.82,step), y = slideAxis(this.vy,elapsed,.82,step);
        const {hitX,hitY} = this.move(x.distance,y.distance);
        this.vx = hitX ? 0 : x.speed;
        this.vy = hitY ? 0 : y.speed;
        this.skidT -= step;
        if (elapsed < .82*IMPACT && elapsed+step >= .82*IMPACT) audio.sfx('landing',0,.35);
      } else {
        const damp = Math.max(0, 1 - dt * 6);
        this.vx *= damp; this.vy *= damp;
        this.move(this.vx * dt, this.vy * dt);
      }
      this.updateSprite(dt);
      this.setFrame();
      return;
    }

    const dp = w.nearestPlayer(this.x, this.y).d;
    if (!this.noticed && dp < 75) {
      this.noticed = true;
      this.setEmote('alert', 1.2);
      audio.sfx(this.species === 'rata' ? 'skitter' : 'alien');
      bus.emit('creature:noticed', this);
    }

    if (!this.packRole && this.thinkT <= 0 && this.state !== 'escape') {
      this.thinkT = this.rageT > 0 ? 0.3 : 0.5;
      this.think(dp);
    }

    if (this.state !== 'chase') this.windupT = this.lungeT = 0;
    const speed = this.sp.speed / Math.pow(Math.max(0.6, this.size), 0.3) * (!w.ship.zeroG && w.dirt.surfaceAt(this.x, this.y).slow > 0.3 && this.species !== 'glorp' && this.species !== 'babosa' ? 0.5 : 1);
    switch (this.state) {
      case 'wander': this.follow(dt, speed * 0.75); break;
      case 'seek': {
        const arrived = this.follow(dt, speed);
        const t = this.eatTarget;
        if (!t || t.amount <= 0 || !w.dirt.list.includes(t)) { this.state = 'wander'; this.eatTarget = null; break; }
        if (arrived || Math.hypot(t.x - this.x, t.y - this.y) < 9) { this.state = 'eat'; this.stateT = 0; }
        break;
      }
      case 'eat': {
        const t = this.eatTarget;
        this.moving = false;
        this.acting = true;
        if (!t || !w.dirt.list.includes(t)) { this.state = 'wander'; break; }
        t.amount -= (this.species === 'rata' ? 0.9 : 0.5) * dt;
        w.dirt.refresh(t);
        if (Math.random() < dt * 3) w.fx.crumbs(t.x, t.y);
        if (t.amount <= 0.03) {
          const food = Math.max(0.3, RESIDUES[t.type].food);
          w.dirt.remove(t, 'creature');
          this.feed(food);
          if (this.species === 'glorp') this.size = Math.min(2, this.size + 0.09 * food);
          this.eatTarget = null;
          this.state = 'wander';
          audio.sfx('gulp');
          bus.emit('creature:ate', this);
        }
        break;
      }
      case 'chew': {
        const f = this.chewTarget;
        this.moving = false;
        if (!f || f.broken) { this.state = 'wander'; this.chewTarget = null; break; }
        if (Math.random() < dt * 4) w.fx.sparks(this.x, this.y - 6, 2);
        if (this.stateT > 6) {
          w.emerg.breakPanel(f, 'insectos devorando el cableado', false);
          w.dirt.add('cables', this.x, this.y + 3, 0.8);
          this.state = 'wander';
          this.chewTarget = null;
        }
        break;
      }
      case 'flee': {
        const arrived = this.follow(dt, speed * 1.6);
        if (arrived && this.hideProp && (this.species === 'glorp' || this.species === 'rata')) {
          const c = w.map.tileCenter(this.hideProp.tx, this.hideProp.ty);
          if (Math.hypot(c.x - this.x, c.y - this.y) < 26) {
            this.state = 'hiding';
            this.stateT = 0;
            this.hidden = true;
            if (this.hideProp.kind === 'toilet') audio.sfx('flush');
            bus.emit('creature:hide', this, this.hideProp);
          } else this.state = 'wander';
        } else if (arrived) this.state = 'wander';
        break;
      }
      case 'chase': {
        const tgt = this.chaseTarget;
        if (!this.validTarget(tgt)) { this.windupT = this.lungeT = 0; this.state = 'wander'; break; }
        // Durante el cerco se ve el acecho antes del salto. El guía mantiene la
        // distancia y el segundo ocupa un lateral, sin infligir daño en esta fase.
        if (this.packRole) {
          const close = Math.hypot(tgt.x-this.x,tgt.y-this.y) < (this.packRole===1 ? 34 : 24);
          if ((close && visible(w,this,tgt)) || this.follow(dt,speed*(this.packRole===1 ? .63 : .79))) {
            this.moving=false;
            this.vx=this.vy=0;
          }
          break;
        }
        const atk = ATTACK[this.species];
        const enraged = this.rageT > 0;
        const dx = tgt.x - this.x, dy = tgt.y - this.y, dist = Math.hypot(dx, dy);
        const n = norm(dx, dy);
        const sp = speed * (enraged ? (this.species === 'babosa' ? 2.4 : 1.35) : 1.1);
        // Una compuerta recién cerrada interrumpe también un salto ya preparado.
        if (dist < 96 && !visible(w, this, tgt)) {
          this.windupT = this.lungeT = 0;
          this.follow(dt, sp);
          break;
        }
        // Un segundo Rasgador rodea por el flanco durante la preparación del salto del primero.
        const partner = this.species === 'invasor' && !w.ship.zeroG && dist > 17 && dist < 54 &&
          this.windupT<=0 && this.lungeT<=0 && w.creatures.find(c=>c!==this && c.alive && !c.stunned &&
            c.species==='invasor' && c.chaseTarget===tgt && (c.lungeT>0 || c.windupT>0) && visible(w,c,tgt));
        if (partner) {
          const side = (partner.x - tgt.x)*n.y - (partner.y-tgt.y)*n.x > 0 ? 1 : -1;
          this.steer(.26*n.x - side*.92*n.y, .26*n.y + side*.92*n.x, sp, dt);
          this.move(this.vx*dt,this.vy*dt);
          this.lungeCd=Math.max(.22,this.lungeCd);
          this.moving=true;
          break;
        }
        if (this.lungeT > 0) {
          // embestida: carrera recta hacia la presa
          const step = Math.min(dt,this.lungeT);
          this.lungeT -= step;
          if (!w.ship.zeroG) {
            const {hitX,hitY} = this.move(this.vx * step, this.vy * step);
            if (hitX || hitY) this.lungeT = 0;
          }
          this.moving = true;
          this.acting = true;
        } else if (this.windupT > 0) {
          // Se agazapa y apunta antes de saltar. Una vez en el aire no puede corregir.
          this.windupT = Math.max(0,this.windupT-dt);
          this.moving = false;
          if (dist >= 42) this.windupT = 0;
          else if (!this.windupT) this.leap(n.x,n.y,sp);
        } else if (atk.lunge && this.lungeCd <= 0 && dist > 15 && dist < 36) {
          this.lungeCd = 1.3 + w.rng.range(0,.9);
          if (this.species === 'rogue') this.leap(n.x,n.y,sp);
          else {
            if (!w.ship.zeroG) this.vx = this.vy = 0;
            this.windupT = this.species === 'rata' ? .117 : .205;
            this.moving = false;
            w.soundAt(this.species === 'rata' ? 'skitter' : 'stalk', this.x, this.y, .84, this.species === 'rata' ? .22 : .91);
          }
        } else if (dist < 42) {
          this.steer(n.x,n.y,sp,dt);
          if (!w.ship.zeroG) this.move(this.vx * dt, this.vy * dt);
          this.moving = true;
        } else this.follow(dt, sp);
        const reach = (this.species === 'invasor' ? 15 : this.species === 'insecto' ? 9 : 13) * Math.max(1, this.size * 0.8);
        if (this.biteCd <= 0 && dist < reach) {
          const big = this.species === 'glorp' && this.size >= 1.45 ? 1.4 : 1;
          this.biteCd = atk.cd;
          this.windupT = 0;
          this.lungeT = 0;
          this.acting = true;
          w.soundAt('bite', this.x, this.y);
          w.fx.splash(tgt.x, tgt.y - 6, 0xff4d5a);
          if (w.players.includes(tgt as Player)) (tgt as Player).hurt(Math.round(atk.dmg * big), atk.verb);
          else (tgt as Crew).damage(atk.crew * big, this.species === 'invasor' ? 'combate' : 'mordisco');
          // la presa sale despedida un poco y la criatura rebota para volver a la carga
          tgt.vx += n.x * 70; tgt.vy += n.y * 70;
          this.vx = -n.x * 45; this.vy = -n.y * 45;
          if (this.species === 'babosa') w.dirt.add('baba', tgt.x, tgt.y + 2, 0.3);
          if (this.species === 'invasor' && Math.random() < 0.4) w.dirt.add('acido', tgt.x + (Math.random() - 0.5) * 8, tgt.y + 3, 0.25);
        }
        // la babosa enfadada escupe baba a distancia
        if (this.species === 'babosa' && enraged && this.spitCd <= 0 && dist > 24 && dist < 95) {
          this.spitCd = 2.4 + Math.random();
          this.acting = true;
          const tx = tgt.x, ty = tgt.y, from = { x: this.x, y: this.y };
          w.fx.splash(this.x + n.x * 8, this.y - 4 + n.y * 8, 0xc8d84a);
          audio.sfx('squish');
          w.time.delayedCall(280, () => {
            if (!this.alive || !visible(w, from, {x: tx, y: ty})) return;
            w.dirt.add('baba', tx, ty + 2, 0.45);
            w.fx.splash(tx, ty - 4, 0xc8d84a);
            if (this.validTarget(tgt) && Math.hypot(tgt.x - tx, tgt.y - ty) < 14 && visible(w, from, tgt)) {
              if (w.players.includes(tgt as Player)) (tgt as Player).hurt(4, 'escupitajo de babosa');
              else (tgt as Crew).damage(6, 'mordisco');
            }
          });
        }
        if (!enraged && dist >= 42 && this.pathI >= this.path.length) this.state = 'wander';
        break;
      }
      case 'escape': {
        if (this.follow(dt, 70)) {
          // Una puerta bloqueada puede invalidar la ruta durante la retirada.
          if (this.species==='invasor' && !this.path.length) { this.retreat(this.regroup); break; }
          this.state = 'gone';
          this.sprite.setVisible(false);
          this.shadow.setVisible(false);
          this.emote.setVisible(false);
          audio.sfx('flush');
          if (!this.regroup) bus.emit('creature:fled', this);
          return;
        }
        break;
      }
    }

    // Una sola integración por fotograma, también cuando no hay blanco o está comiendo.
    if (w.ship.zeroG && !this.hidden && this.alive) {
      const steering = this.thrustX || this.thrustY ? (this.species === 'rogue' ? 1.65 : 0.94) : 0;
      const hit = this.drift(dt, this.thrustX, this.thrustY, steering, this.lungeT > 0 ? 116 : 68);
      if (hit.hitX || hit.hitY) this.lungeT = 0;
      this.moving = Math.hypot(this.vx, this.vy) > 2;
    }
    // rastro viscoso
    if (!w.ship.zeroG && this.moving && this.sp.trail) {
      this.slimeDist += Math.hypot(this.vx, this.vy) * dt;
      if (this.slimeDist > this.sp.trailDist) {
        this.slimeDist = 0;
        w.dirt.add(this.sp.trail, this.x, this.y + 1, (this.species === 'babosa' ? 0.4 : 0.16) * this.size, { merge: true });
      }
    }
    // agua: los Glorps se dividen; las aspiradoras rebeldes hacen cortocircuito
    const s = w.dirt.surfaceAt(this.x, this.y);
    if (this.species === 'glorp' && s.water > 0.25 && this.size >= 0.75) {
      this.waterT += dt;
      if (this.waterT > 2.2) this.split();
    } else if (this.species === 'rogue' && s.conductive) {
      w.fx.zap(this.x, this.y - 6);
      audio.sfx('zap');
      this.damage(3, 'other');
    } else this.waterT = Math.max(0, this.waterT - dt);
    // ácido: los cadáveres de Rasgador corroen
    this.updateSprite(dt);
    this.setFrame();
  }

  private leap(dx:number,dy:number,speed:number) {
    this.lungeT = .2;
    this.vx = dx * (speed * 2.6 + 70);
    this.vy = dy * (speed * 2.6 + 70);
    this.setEmote('anger', .6);
  }

  private think(dp: number) {
    const w = this.w;
    const p = w.nearestPlayer(this.x, this.y).p ?? w.player;
    if (this.home && this.home.until > w.t && this.species === 'glorp' && this.size >= .9 && !this.aggressive &&
        Math.hypot(p.x-this.home.x,p.y-this.home.y)<33 && !p.dead && visible(w,this,p)) {
      this.rageT=3.2;
      this.rageTarget=p;
      this.setEmote('anger',.75);
    }
    // hostiles: cazan a la tripulación (y al conserje si se acerca)
    if (this.aggressive) {
      const tgt = this.pickTarget(this.species === 'invasor' ? 170 : 110) ?? (this.species === 'invasor' ? this.pickTarget(520) : null);
      if (tgt) {
        this.chaseTarget = tgt;
        if (this.state !== 'chase' || this.pathI >= this.path.length || w.rng.chance(0.5)) {
          if (this.goTo(Math.floor(tgt.x / TILE), Math.floor(tgt.y / TILE))) this.state = 'chase';
        }
        return;
      }
    }
    // insectos: buscan cables
    if (this.species === 'insecto' && this.state !== 'chew') {
      let best: Fixture | null = null, bd = 400;
      for (const f of w.map.fixtures) {
        if (f.kind !== 'panel' || f.broken) continue;
        const c = w.map.tileCenter(f.spot.tx, f.spot.ty);
        const d = Math.hypot(c.x - this.x, c.y - this.y);
        if (d < bd) { bd = d; best = f; }
      }
      if (best) {
        const c = w.map.tileCenter(best.spot.tx, best.spot.ty);
        if (Math.hypot(c.x - this.x, c.y - this.y) < 12) { this.state = 'chew'; this.chewTarget = best; this.stateT = 0; return; }
        if (this.pathI >= this.path.length || this.state !== 'seek') { this.goTo(best.spot.tx, best.spot.ty); this.state = 'wander'; }
        return;
      }
    }
    // huir del conserje
    if (this.sp.flees && this.rageT <= 0 && dp < (this.species === 'rata' ? 60 : 52) && this.state !== 'flee') {
      const hide = this.nearestProp(['vent', 'toilet'], 90);
      if (hide && w.rng.chance(0.6)) {
        this.hideProp = hide;
        const s = hide.spots[0];
        if (this.goTo(s.tx, s.ty)) { this.state = 'flee'; this.stateT = 0; }
      } else {
        const away = norm(this.x - p.x, this.y - p.y);
        const tx = Math.floor((this.x + away.x * 70) / TILE), ty = Math.floor((this.y + away.y * 70) / TILE);
        const room = w.map.roomAtPx(this.x, this.y) ?? 'pasillo';
        const tiles = w.map.room(room).floorTiles;
        let best = tiles[0], bd = 1e9;
        for (const t of tiles) { const d = (t.tx - tx) ** 2 + (t.ty - ty) ** 2; if (d < bd) { bd = d; best = t; } }
        this.hideProp = null;
        if (best && this.goTo(best.tx, best.ty)) { this.state = 'flee'; this.stateT = 0; }
      }
      this.setEmote('fear', 1);
      return;
    }
    if (this.state === 'wander' || (this.state === 'flee' && this.pathI >= this.path.length)) {
      if (this.sp.eats) {
        let best: Dirt | null = null, bd = 150;
        for (const d of w.dirt.near(this.x, this.y, 150)) {
          const def = RESIDUES[d.type];
          const f = this.species === 'babosa' ? 1 : this.species === 'rata' ? (d.type === 'basura' || d.type === 'comida' || d.type === 'restos' ? 1.5 : 0) : def.food;
          if (f <= 0) continue;
          const dd = Math.hypot(d.x - this.x, d.y - this.y) / f;
          if (dd < bd) { bd = dd; best = d; }
        }
        if (best) {
          this.eatTarget = best;
          if (this.goTo(Math.floor(best.x / TILE), Math.floor(best.y / TILE))) { this.state = 'seek'; return; }
        }
        // ratas: tumban papeleras llenas
        if (this.species === 'rata') {
          const bin = w.map.props.find((b) => b.kind === 'bin' && (b.state.fill ?? 0) > 30 && Math.hypot(b.tx * 16 - this.x, b.ty * 16 - this.y) < 120);
          if (bin && w.rng.chance(0.3)) {
            bin.state.fill = 0;
            bin.sprite?.setFrame(0);
            for (let i = 0; i < 3; i++) w.dirt.add('basura', bin.tx * 16 + 8 + w.rng.range(-14, 14), bin.ty * 16 + 20 + w.rng.range(-4, 10), 0.6);
            audio.sfx('break');
          }
        }
      }
      if (this.pathI >= this.path.length) {
        const room = w.map.roomAtPx(this.x, this.y) ?? 'pasillo';
        if (this.home && this.home.until > w.t && w.rng.chance(.72) &&
            this.goTo(Math.floor(this.home.x/TILE),Math.floor(this.home.y/TILE))) {
          this.state='wander';
          return;
        }
        const rr = w.rng.chance(this.species === 'rogue' || this.species === 'rata' ? 0.4 : 0.15) ? w.rng.pick(w.map.rooms).id : room;
        const t = w.rng.pick(w.map.room(rr).floorTiles);
        this.goTo(t.tx, t.ty);
        this.state = 'wander';
      }
    }
  }

  private setFrame() {
    let f = 0;
    const sp = this.species;
    if (sp === 'glorp') {
      if (this.stunned) f = 5; else if (this.state === 'chase') f = 4; else if (this.moving) f = 2 + (Math.floor(this.animT * 6) % 2); else f = Math.floor(this.animT * 2.5) % 2;
    } else if (sp === 'invasor') {
      if (this.stunned) f = 4; else if (this.windupT > 0) f = 2; else if (this.lungeT > 0 || this.biteCd > .7) f = 3; else f = Math.floor(this.animT * (this.moving ? 8 : 2)) % 2;
    } else if (sp === 'babosa') f = Math.floor(this.animT * 4) % 4;
    else if (sp === 'rata') f = this.stunned ? 3 : this.state === 'eat' || this.windupT > 0 || this.biteCd > .45 ? 2 : Math.floor(this.animT * (this.moving ? 15 : 2)) % 2;
    else f = Math.floor(this.animT * 12) % 2;
    this.acting = false;
    this.sprite.setFrame(f);
    if (Math.abs(this.vx) > 3 || this.windupT > 0) this.sprite.setFlipX(sp === 'rogue' ? this.vx < 0 : Math.sin(this.heading) < 0);
    this.sprite.setAngle(0);
  }

  destroy() {
    super.destroy();
    this.coat.destroy();
  }
}
