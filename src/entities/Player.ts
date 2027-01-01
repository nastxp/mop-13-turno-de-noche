import Phaser from 'phaser';
import { DEPTH, sortDepth, TILE } from '../config';
import { Actor } from './Actor';
import { audio } from '../systems/AudioManager';
import { bus } from '../core/EventBus';
import { clamp, facingFromVec, facingVec, norm } from '../core/util';
import { HD } from '../gfx/sprites';
import { PLAYER_LINES } from '../data/lines';
import { BootTrail, SuitMotion } from '../core/suitMotion';
import { blend, integrateAxis, stepLength, stickStrength } from '../core/motion';
import { TOOLS, TOOL_ORDER } from '../data/tools';
import type { ToolId } from '../types';
import type { GameScene } from '../scenes/GameScene';
import type { Corpse } from '../systems/CombatSystem';
import type { SpecId, UpgradeId } from '../data/upgrades';

export interface ToolState { charge: number; cap: number; dur: number; broken: boolean }

export const FACINGS = ['down', 'up', 'left', 'right'] as const;

/** Estado compacto de un conserje que viaja por la red (entrada del invitado o réplica en el invitado). */
export interface NetPlayerState {
  x: number; y: number; vx: number; vy: number;
  /** índice en FACINGS */
  f: number;
  ax: number; ay: number;
  /** usando la herramienta */
  u: 0 | 1;
  tool: ToolId;
  /** mantiene [E] */
  e?: 0 | 1;
  m: 0 | 1;
  /** en el suelo (resbalón) */
  dn: 0 | 1;
  slip?: [number, number];
  /** Número de pisada, intensidad de carrera, resistencia y golpe visible. */
  suit?: [number, number, number, number];
  bed?: number;
  car?: 'bag' | 'body' | null;
  dead?: 0 | 1;
  /** fotograma del emoticono visible (-1 = ninguno) */
  em?: number;
}

export interface PlayerOpts {
  texKey?: string;
  pid?: number;
  name?: string;
  /** local = controlado aquí · remote = invitado simulado por el anfitrión · replica = otro conserje visto por un invitado */
  kind?: 'local' | 'remote' | 'replica';
  /** mejoras, especialización y herramientas propias del invitado */
  upg?: Partial<Record<UpgradeId, number>>;
  spec?: SpecId | null;
  available?: ToolId[];
}

/** MOP-13: el conserje controlado por el jugador. */
export class Player extends Actor {
  netPid = 0;
  restId?: number;
  name = 'MOP-13';
  kind: 'local' | 'remote' | 'replica' = 'local';
  /** última entrada recibida (remote) o último estado recibido (replica) */
  net: NetPlayerState | null = null;
  /** teletransporte pendiente para la pantalla del invitado (reaparición) */
  netTp: { seq: number; x: number; y: number } | null = null;
  /** momento (performance.now) de la última entrada recibida de este invitado */
  netAt = 0;
  hp = 100;
  maxHp = 100;
  stamina = 100;
  o2 = 100;
  tool: ToolId = 'fregona';
  tools: Record<ToolId, ToolState>;
  available: ToolId[] = ['fregona'];
  carrying: 'bag' | 'body' | null = null;
  body: Corpse | null = null;
  toolSprite: Phaser.GameObjects.Sprite;
  reticle: Phaser.GameObjects.Image;
  aim = { x: 0, y: 1 };
  using = false;
  invertT = 0;
  safeT = 10;
  hurtFlash = 0;
  shockCd = 0;
  iframeT = 0;
  gaitPhase = 0;
  suit = new SuitMotion();
  readonly boots = new BootTrail();
  private contact = 0;
  private runningStep = false;
  private lastContactAt = -1;
  trackT = 0;
  trackDist = 0;
  sayCd = 0;
  emoteCd = 0;
  dead = false;
  active = true;
  hasSuper = false;
  speedMul = 1;
  slipMul = 1;
  o2Mul = 1;
  staminaMul = 1;
  zeroGControl = 0.5;
  readonly repairSpeed: number;
  readonly weldingTime: number;
  damageMul = 1;
  private wasUsing = false;

  constructor(w: GameScene, x: number, y: number, opts: PlayerOpts = {}) {
    super(w, opts.texKey ?? 'char_player', x, y);
    this.kind = opts.kind ?? 'local';
    this.netPid = opts.pid ?? 0;
    this.floatPh = 2.4 * this.netPid + 1.21;
    if (opts.name) this.name = opts.name;
    this.label = this.name;
    const u = opts.upg ?? w.upg;
    const spec = opts.spec !== undefined ? opts.spec : w.spec;
    this.weldingTime = 3.2 * (1 - 0.25 * Math.min(2,Math.max(0,Number(u.soldador) || 0))) * (spec === 'astillero' ? 0.5 : 1);
    this.repairSpeed = (spec === 'astillero' ? 0.8 : 1) * (u.reparador ? 0.6 : 1) * (spec === 'emergencias' ? 0.67 : 1);
    const cap = (k: ToolId, base: number) => ({ charge: k === 'fregona' || k === 'aspiradora' ? 0 : base, cap: base, dur: 100, broken: false });
    this.tools = {
      fregona: cap('fregona', 100 * (1 + 0.4 * (u.fregona_absorbente ?? 0))),
      espuma: cap('espuma', 100 * (1 + 0.5 * (u.espuma_xl ?? 0)) * (spec === 'emergencias' ? 1.5 : 1)),
      aspiradora: cap('aspiradora', 100 * (u.aspiradora_blindada ? 1.5 : 1)),
      desinfectante: cap('desinfectante', 100 * (1 + 0.5 * (u.desinfectante_plus ?? 0)) * (spec === 'sanitario' ? 2 : 1)),
      crio: cap('crio', 100),
      trampa: cap('trampa', 3 + 2 * (u.trampas_extra ?? 0) + (spec === 'plagas' ? 3 : 0)),
      robot: cap('robot', 1),
      superfregona: cap('superfregona', 100),
    };
    this.speedMul = (1 + 0.12 * (u.patines ?? 0)) * (spec === 'antigravedad' ? 1.1 : 1);
    this.staminaMul = 1 - 0.25 * (u.patines ?? 0);
    this.slipMul = u.botas_adherencia ? 0.4 : 1;
    if (spec === 'antigravedad') this.slipMul *= 0.2;
    this.zeroGControl = spec === 'antigravedad' ? 1.4 : u.botas_adherencia ? 0.9 : 0.5;
    this.o2Mul = u.pulmones ? 0.6 : 1;
    this.maxHp = u.pulmones ? 120 : 100;
    this.damageMul = (u.traje_ignifugo ? 0.4 : 1) * (spec === 'emergencias' ? 0.5 : 1);
    this.hp = this.maxHp;
    this.toolSprite = w.add.sprite(x, y, 'tool_fregona', 0).setScale(HD);
    this.reticle = w.add.image(x, y, 'fx_reticle').setDepth(DEPTH.reticle).setAlpha(0.7).setScale(HD);
    this.available = this.kind === 'replica' ? [...TOOL_ORDER] : opts.available?.length ? [...opts.available] : w.availableTools();
    if (this.kind !== 'local') this.reticle.setVisible(false);
    this.setTool(this.available[0], true);
  }

  get isLocal() { return this.kind === 'local'; }

  get toolState(): ToolState { return this.tools[this.tool]; }

  unlockTool(id: ToolId) {
    if (!this.available.includes(id)) this.available.push(id);
    this.available.sort((a, b) => TOOL_ORDER.indexOf(a) - TOOL_ORDER.indexOf(b));
    this.tools[id].charge = this.tools[id].cap;
    this.tools[id].broken = false;
    this.setTool(id);
  }

  setTool(id: ToolId, silent = false) {
    if (!this.available.includes(id)) {
      if (!silent) { this.w.floatText(this.x, this.y - 22, 'Herramienta no disponible', 'bad'); audio.sfx('error'); }
      return;
    }
    this.tool = id;
    const key = id === 'trampa' ? 'tool_trampa' : id === 'robot' ? 'tool_robot' : `tool_${id}`;
    this.toolSprite.setTexture(key, 0);
    if (id === 'fregona' || id === 'superfregona') this.toolSprite.setOrigin(0.5, 0.12);
    else this.toolSprite.setOrigin(0.2, 0.5);
    if (!silent && this.isLocal) { audio.sfx('pickup'); this.w.floatText(this.x, this.y - 22, TOOLS[id].name, 'tool'); }
    if (this.isLocal) this.w.cleaning.stopLoops();
  }

  cycleTool(dir = 1) {
    const i = this.available.indexOf(this.tool);
    this.setTool(this.available[(i + dir + this.available.length) % this.available.length]);
  }

  hand() {
    const ax = this.facing === 'left' ? -4 : this.facing === 'right' ? 4 : this.facing === 'down' ? 3 : -3;
    return { x: this.x + ax, y: this.y - 6 - this.floatOff };
  }

  mopHead() { return { x: this.x + this.aim.x * 12, y: this.y - 1 + this.aim.y * 11 }; }

  say(text: string, force = false) {
    if (!force && this.sayCd > 0) return;
    this.sayCd = 4;
    this.w.say(this, text);
  }

  sayKey(key: keyof typeof PLAYER_LINES | string, force = false) {
    const arr = PLAYER_LINES[key];
    if (arr) this.say(arr[Math.floor(Math.random() * arr.length)], force);
  }

  hurt(amount: number, cause: string) {
    if (this.dead || amount <= 0) return;
    // en el invitado la salud la dicta el anfitrión (llega en el mensaje 'me')
    if (this.w.netRole === 'client') return;
    // breve invulnerabilidad tras un golpe fuerte (evita muertes instantáneas por acumulación)
    if (amount >= 3) { if (this.iframeT > 0) return; this.iframeT = 0.45; }
    if (cause === 'fuego' || cause.includes('ácid')) amount *= this.damageMul;
    this.hp -= amount;
    this.safeT = 0;
    this.hurtFlash = 0.15;
    if (amount >= 4) bus.emit('player:hurt', amount, cause);
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      this.fallT = 99;
      this.sprite.setAngle(90);
      audio.sfx('hurt');
      this.w.onPlayerDeath(cause, this);
    }
  }

  /** Vuelve al servicio (multijugador: Recursos Humanos envía un MOP de repuesto). */
  respawn(x: number, y: number) {
    this.dead = false;
    this.fallT = 0;
    this.ko = false;
    this.hp = this.maxHp;
    this.o2 = 100;
    this.stamina = 100;
    this.stunT = 0;
    this.vx = 0; this.vy = 0;
    this.gaitPhase = 0;
    this.suit = new SuitMotion();
    this.boots.clear();
    this.runningStep = false;
    this.restId = undefined;
    this.x = x; this.y = y;
    this.carrying = null;
    this.body = null;
    this.sprite.setAngle(0);
    this.safeT = 10;
  }

  /**
   * ANFITRIÓN · conserje de un invitado: la posición la decide su pantalla;
   * aquí se aplican la herramienta (lógica real), los peligros del suelo, el oxígeno y las huellas.
   */
  remoteTick(dt: number) {
    const w = this.w;
    const s = this.net;
    // si su pantalla deja de enviar (pestaña oculta, conexión lenta), el conserje se queda quieto y sin usar nada
    if (s && performance.now() - this.netAt > 1500) { s.u = 0; s.e = 0; s.m = 0; }
    this.sayCd -= dt; this.emoteCd -= dt; this.shockCd -= dt; this.iframeT -= dt; this.invertT -= dt;
    if (this.dead) { if (w.ship.zeroG) this.drift(dt); this.updateSprite(dt); this.updateTool(); this.reticle.setVisible(false); return; }
    if (s) {
      this.x = s.x; this.y = s.y; this.vx = s.vx; this.vy = s.vy;
      this.facing = FACINGS[s.f] ?? 'down';
      const al = Math.hypot(s.ax, s.ay);
      if (al > 0.1) this.aim = { x: s.ax / al, y: s.ay / al };
      this.moving = !!s.m;
      this.readFall(s, dt);
      this.readSuit(s);
      if (s.tool !== this.tool && this.available.includes(s.tool)) this.setTool(s.tool, true);
    }
    if (this.stunT > 0) this.stunT -= dt;
    const placeTool = this.tool === 'trampa' || this.tool === 'robot';
    this.using = !!s?.u && !this.carrying && this.stunT <= 0 && !this.isDown && !placeTool && !this.toolState.broken;
    this.acting = this.using;
    if (!(this.using && (this.tool === 'fregona' || this.tool === 'superfregona'))) this.tools.fregona.charge = Math.max(0, this.tools.fregona.charge - 5 * dt);
    if (this.using) w.cleaning.use(this, dt);
    this.afterMove(dt, w.dirt.surfaceAt(this.x, this.y));
    this.reticle.setVisible(false);
  }

  /** INVITADO · otro conserje (anfitrión u otro invitado): se interpola y se dibuja, incluida su herramienta. */
  replicaTick(dt: number) {
    const s = this.net;
    if (!s) return;
    const d = Math.hypot(s.x - this.x, s.y - this.y);
    if (d > 40) { this.x = s.x; this.y = s.y; }
    else { const k = blend(17, dt); this.x += (s.x - this.x) * k; this.y += (s.y - this.y) * k; }
    this.vx = s.vx; this.vy = s.vy;
    this.facing = FACINGS[s.f] ?? 'down';
    this.aim = { x: s.ax, y: s.ay };
    this.moving = !!s.m;
    this.dead = !!s.dead;
    this.restId = s.bed;
    if (s.dead) this.fallT = 99;
    else this.readFall(s, dt);
    this.carrying = s.car ?? null;
    if (s.tool !== this.tool) this.setTool(s.tool, true);
    this.using = !!s.u && !this.dead;
    this.acting = this.using;
    this.readSuit(s);
    this.breathe(dt);
    this.updateSprite(dt);
    if (s.em !== undefined && s.em >= 0) this.emote.setFrame(s.em).setVisible(!this.hidden).setPosition(Math.round(this.x), Math.round(this.y - 17 - this.floatOff));
    else this.emote.setVisible(false);
    this.updateTool();
    this.reticle.setVisible(false);
    if (this.using) this.w.cleaning.use(this, dt);
  }

  private readSuit(s: NetPlayerState) {
    const data = s.suit;
    if (!Array.isArray(data) || data.length !== 4 || !data.every(Number.isFinite)) return;
    this.stamina = clamp(data[2], 0, 100);
    if (this.kind === 'replica') this.hurtFlash = data[3] ? .1 : 0;
    if (this.contact === (data[0] & 255)) return;
    this.contact = data[0] & 255;
    if (this.dead || !this.active || !this.moving || this.isDown || this.w.ship.zeroG || this.w.t < this.lastContactAt + .095) return;
    const speed = Math.hypot(this.vx,this.vy);
    if (speed < 3 || speed > 170) return;
    this.footfall(!!data[1] && speed > 52);
  }

  private breathe(dt: number) {
    if (this.w.ship.zeroG) this.boots.clear();
    const jet = this.using && ['espuma','crio','desinfectante','aspiradora'].includes(this.tool);
    const inhale = this.suit.update(dt,this.stamina,this.o2,this.hurtFlash>0,jet);
    if (inhale && this.isLocal && !this.dead) audio.sfx('respirator',0,this.suit.load);
  }

  private footfall(sprint: boolean) {
    const w = this.w;
    this.lastContactAt = w.t;
    this.runningStep = sprint;
    const surf = w.dirt.surfaceAt(this.x, this.y);
    const wet = Math.max(surf.water, w.cleaning.wetAt(this.x, this.y));
    this.boots.land(this.x/TILE, this.y/TILE, Math.atan2(this.vx,this.vy), !!(this.contact & 1), wet, w.t);
    const sound = surf.slippery > .3 || surf.slow > .2 || wet > .18 ? 'squelch' : 'step';
    if (this.isLocal) {
      audio.sfx(sound, 0, sprint ? 1 : .75);
      if (sprint && !(wet > .18)) w.fx.dust(this.x, this.y);
    } else {
      // Cada visor recibe el contacto del pie. Reenviar además el audio duplicaría la pisada.
      const play = () => w.soundAt(sound, this.x, this.y, sprint ? .8 : .48, .05);
      if (w.hostSync) w.hostSync.quiet(play);
      else play();
    }
    if (sprint && w.netRole !== 'client') w.echoes.strike(this);
  }

  private lastFallSample = -1;
  private readFall(s: NetPlayerState, dt: number) {
    if (!s.dn || this.w.ship.zeroG) { this.fallT = 0; this.lastFallSample = -1; return; }
    const sample = Number.isFinite(s.slip?.[0]) ? s.slip![0] : 450;
    if (sample !== this.lastFallSample) {
      this.lastFallSample = sample;
      this.fallT = this.fallDuration * Math.max(0.001, Math.min(1, 1 - sample / 1000));
      this.fallYaw = Number.isFinite(s.slip?.[1]) ? s.slip![1] / 1000 : Math.atan2(s.vx,s.vy);
    } else this.fallT = Math.max(0.001, this.fallT - dt);
  }

  /** estado compacto para la red */
  netState(): NetPlayerState {
    const em = this.emote.visible ? Number(this.emote.frame.name) : -1;
    return {
      x: Math.round(this.x * 10) / 10, y: Math.round(this.y * 10) / 10, vx: Math.round(this.vx), vy: Math.round(this.vy),
      f: FACINGS.indexOf(this.facing), ax: Math.round(this.aim.x * 100) / 100, ay: Math.round(this.aim.y * 100) / 100,
      u: this.using ? 1 : 0, tool: this.tool, m: this.moving ? 1 : 0, dn: this.isDown && !this.dead ? 1 : 0,
      suit: [this.contact, this.runningStep ? 1 : 0, Math.round(this.stamina), this.hurtFlash > 0 ? 1 : 0],
      slip: this.isDown && !this.dead ? [Math.round(this.fallPhase * 1000), Math.round(this.fallYaw * 1000)] : undefined,
      bed: this.restId,
      car: this.carrying, dead: this.dead ? 1 : 0, em: Number.isFinite(em) ? em : -1,
    };
  }

  /** acción puntual (colocar trampa, desplegar dron) al empezar a usar la herramienta */
  private useOnce() {
    const w = this.w;
    const ts = this.toolState;
    const at = this.tool === 'trampa' || this.tool === 'robot' ? { x: this.x + this.aim.x * 14, y: this.y + this.aim.y * 12 } : null;
    if (!at) return;
    if (ts.charge < 1) { this.say(this.tool === 'trampa' ? 'No me quedan trampas.' : 'El dron ya está desplegado.'); audio.sfx('error'); return; }
    if (w.map.isSolidPx(at.x, at.y)) { audio.sfx('error'); return; }
    ts.charge -= 1;
    if (this.tool === 'trampa') w.placeTrap(at.x, at.y);
    else w.deployBot(at.x, at.y);
  }

  update(dt: number) {
    if (!this.active) {
      this.toolSprite.setVisible(false);
      this.reticle.setVisible(false);
      this.hidden = true;
      this.updateSprite(dt);
      return;
    }
    if (this.dead) { if (this.w.ship.zeroG) this.drift(dt); this.updateSprite(dt); return; }
    const w = this.w;
    const k = w.keys;
    this.sayCd -= dt;
    this.emoteCd -= dt;
    this.shockCd -= dt;
    this.iframeT -= dt;
    this.invertT -= dt;

    // El arnés de mantenimiento fija al operario mientras manipula el panel. El turno sigue en marcha.
    if (w.ui.modal === 'repair') {
      this.vx = this.vy = 0;
      this.moving = this.acting = this.using = false;
      this.stunT = Math.max(0, this.stunT - dt);
      this.afterMove(dt, w.dirt.surfaceAt(this.x, this.y));
      this.reticle.setVisible(false);
      return;
    }

    let ix = 0, iy = 0;
    const pov = w.deck?.pov;
    if (k.A.isDown || (!pov && k.LEFT.isDown)) ix -= 1;
    if (k.D.isDown || (!pov && k.RIGHT.isDown)) ix += 1;
    if (k.W.isDown || (!pov && k.UP.isDown)) iy -= 1;
    if (k.S.isDown || (!pov && k.DOWN.isDown)) iy += 1;
    if (w.analog.active) { ix += w.analog.dx; iy += w.analog.dy; }
    const input = pov ? w.deck!.firstPersonInput(ix, iy, dt) : null;
    if (input) { ix = input.dx; iy = input.dy; }
    if (w.inputBlocked) { ix = 0; iy = 0; }
    if (this.invertT > 0) { ix = -ix; iy = -iy; }
    const inp = norm(ix, iy);
    const radius = inp.len;
    const strength = w.analog.active ? stickStrength(radius) : Math.min(1, radius);
    if (!strength) inp.x = inp.y = inp.len = 0;

    const hx = this.x, hy = this.y - 6;
    if (input) this.aim = input.aim;
    else if (w.analog.active && w.analog.aimActive) {
      const { ax, ay } = w.analog;
      const a = norm(ax, ay);
      this.aim = { x: a.x, y: a.y };
    }
    else if (!w.pad && w.mouseActive()) {
      const a = norm(w.aimWorld.x - hx, w.aimWorld.y - hy);
      if (a.len > 2) this.aim = { x: a.x, y: a.y };
    } else if (inp.len > 0) this.aim = { x: inp.x, y: inp.y };

    const surf = w.dirt.surfaceAt(this.x, this.y);
    const zeroG = w.ship.zeroG;
    if (zeroG) { this.fallT = 0; this.restId = undefined; }

    if (this.fallT > 0) {
      this.slide(dt);
      this.using = false;
      w.cleaning.stopLoops();
      this.afterMove(dt, surf);
      return;
    }

    const grip = w.pairs.active('grip', w.t);
    const wantsRun = this.suit.run(!zeroG && this.stunT <= 0 && (k.SHIFT.isDown || w.analog.run) && inp.len > 0,
      this.stamina, grip);
    if (wantsRun && !grip) this.stamina = Math.max(0, this.stamina - 20 * this.staminaMul * dt);
    else this.stamina = Math.min(100, this.stamina + (inp.len > 0 ? 9 : 16) * dt);

    const wantsUse = (w.mouseDown || w.spaceUse || w.analog.use) && !this.carrying && this.stunT <= 0 && !w.inputBlocked;
    const placeTool = this.tool === 'trampa' || this.tool === 'robot';
    if (wantsUse && !this.wasUsing && placeTool) this.useOnce();
    this.wasUsing = wantsUse;
    this.using = wantsUse && !placeTool && !this.toolState.broken;
    if (wantsUse && this.toolState.broken && !placeTool && this.sayCd <= 0) this.say('La herramienta está rota o vacía. Toca ir a la Estación.');

    let speed = 62 * this.speedMul * (wantsRun ? 1.55 : 1) * (1 - surf.slow) * (this.carrying === 'bag' ? 0.78 : this.carrying === 'body' ? 0.62 : 1);
    if (this.using) speed *= this.tool === 'fregona' || this.tool === 'superfregona' ? 0.85 : 0.75;
    if (this.stunT > 0) { this.stunT -= dt; speed = 0; }

    const tx = inp.x * strength * speed, ty = inp.y * strength * speed;
    const prevX = this.x, prevY = this.y;
    let dx: number, dy: number;
    if (zeroG) {
      const thrust = 55 * this.zeroGControl;
      const drag = 0.25 + this.zeroGControl * 0.6;
      const x = integrateAxis(this.vx, inp.x * strength * thrust / drag, drag, dt);
      const y = integrateAxis(this.vy, inp.y * strength * thrust / drag, drag, dt);
      const scale = Math.max(1, Math.hypot(x.speed, y.speed) / 80);
      this.vx = x.speed / scale; this.vy = y.speed / scale;
      dx = x.distance / scale; dy = y.distance / scale;
    } else {
      const wet = w.cleaning.wetAt(this.x, this.y);
      const slip = grip ? 0 : Math.max(surf.slippery, wet * 0.5) * (this.slipMul < 1 ? 0.5 : 1);
      const changing = tx * this.vx + ty * this.vy < 0;
      const traction = slip > 0.1 ? Math.max(2, 13 - 10.5 * slip) : changing ? 24 : strength ? 16 : 21;
      const x = integrateAxis(this.vx, tx, traction, dt);
      const y = integrateAxis(this.vy, ty, traction, dt);
      this.vx = x.speed; this.vy = y.speed;
      dx = x.distance; dy = y.distance;
    }

    const pull = w.emerg.pullAt(this.x, this.y, this);
    const r = this.move(dx + pull.x * dt, dy + pull.y * dt);
    if (zeroG) { if (r.hitX) this.vx *= -0.4; if (r.hitY) this.vy *= -0.4; }
    else {
      if (r.hitX || (!tx && Math.abs(this.vx) < 0.01)) this.vx = 0;
      if (r.hitY || (!ty && Math.abs(this.vy) < 0.01)) this.vy = 0;
    }
    const distance = Math.hypot(this.x - prevX, this.y - prevY);
    const sp = Math.hypot(this.vx, this.vy);
    this.moving = sp > 3 && inp.len > 0 && distance > 0.001;
    if (this.using) this.facing = facingFromVec(this.aim.x, this.aim.y, this.facing);
    else if (inp.len > 0) this.facing = facingFromVec(inp.x, inp.y, this.facing);
    this.acting = this.using;

    if (!grip && this.slipCheck(dt, sp, 0.42 * (wantsRun ? 1.8 : 1) * this.slipMul)) this.onSlip();

    if (!zeroG && dt > 0) {
      const before = this.gaitPhase;
      const travel = Math.min(distance / TILE, 8 * dt);
      this.gaitPhase += travel / stepLength(travel / dt);
      // El pie toca el suelo en cada extremo del arco de la pierna.
      if (this.moving && Math.floor(before + 0.5) !== Math.floor(this.gaitPhase + 0.5)) {
        this.contact = (this.contact + 1) & 255;
        if (!this.isDown) this.footfall(wantsRun && sp > 52);
      }
    }

    if (!(this.using && (this.tool === 'fregona' || this.tool === 'superfregona'))) this.tools.fregona.charge = Math.max(0, this.tools.fregona.charge - 5 * dt);
    if (this.using) w.cleaning.use(this, dt);
    else w.cleaning.stopLoops();

    this.afterMove(dt, surf);
  }

  private onSlip() {
    this.using = this.acting = false;
    this.restId = undefined;
    const w = this.w;
    audio.sfx('slip');
    this.sayKey('slip');
    // invitado: las consecuencias (bolsa reventada, cuerpo al suelo, panel roto) las aplica el anfitrión
    if (w.netRole === 'client') { w.netAction({ a: 'slip' }); return; }
    this.slipConsequences();
  }

  /** efectos de un resbalón sobre el mundo (también los aplica el anfitrión cuando resbala un invitado) */
  slipConsequences() {
    const w = this.w;
    w.stats.playerSlips++;
    bus.emit('player:slip');
    if (this.carrying === 'bag') {
      this.carrying = null;
      for (let i = 0; i < 4; i++) w.dirt.add('basura', this.x + (Math.random() - 0.5) * 24, this.y + (Math.random() - 0.5) * 18, 0.7);
      w.playerCaused('Bolsa de basura reventada en un resbalón');
    } else if (this.carrying === 'body' && this.body) {
      w.combat.dropAt(this.body, this.x + this.vx * 0.2, this.y + 4, this);
      this.say('Perdón, perdón, perdón…', true);
    }
    for (const f of w.map.fixtures) {
      if (f.kind !== 'panel' || f.broken) continue;
      const c = w.map.tileCenter(f.spot.tx, f.spot.ty);
      if (Math.hypot(c.x - this.x, c.y - this.y) < 18 && Math.random() < 0.3) { w.emerg.breakPanel(f, 'el conserje se cayó encima', true); break; }
    }
  }

  private afterMove(dt: number, surf: ReturnType<GameScene['dirt']['surfaceAt']>) {
    const w = this.w;
    if (w.ship.zeroG) this.trackT = this.trackDist = 0;
    else if (surf.tracks) this.trackT = 3;
    if (this.trackT > 0 && this.moving) {
      this.trackT -= dt;
      this.trackDist += Math.hypot(this.vx, this.vy) * dt;
      if (this.trackDist > 14 && !surf.tracks) { this.trackDist = 0; w.dirt.add('huellas', this.x, this.y, 0.22, { merge: true }); }
    }
    if (w.ship.oxygen < 25) this.o2 = Math.max(0, this.o2 - ((25 - w.ship.oxygen) / 25) * 7 * this.o2Mul * dt);
    else this.o2 = Math.min(100, this.o2 + 12 * dt);
    if (this.o2 <= 0) this.hurt(5 * dt, 'asfixia');
    const fire = w.emerg.fireAtPx(this.x, this.y);
    if (fire) this.hurt(13 * fire.i * dt, 'fuego');
    if (surf.corrosive && Math.random() < dt * 2) this.hurt(2, 'ácido');
    if (surf.electrified && this.shockCd <= 0) {
      this.shockCd = 2;
      this.stunT = 0.8;
      this.hurt(7, 'descarga eléctrica');
      w.fx.zap(this.x, this.y - 8);
      audio.sfx('zap');
      this.sayKey('shock', true);
      this.setEmote('alert', 1);
    }
    this.safeT += dt;
    if (this.safeT > 6 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + 1.5 * dt);
    if (this.emoteCd <= 0) {
      if (this.stamina < 12) { this.setEmote('sweat', 1.5); this.emoteCd = 4; }
      else if (surf.disgust > 0.6) { this.setEmote('disgust', 1.5); this.emoteCd = 5; if (Math.random() < 0.3) this.sayKey('disgust'); }
      else if (w.creatures.some((c) => c.alive && c.aggressive && Math.hypot(c.x - this.x, c.y - this.y) < 60)) { this.setEmote('fear', 1.2); this.emoteCd = 4; }
    }
    this.breathe(dt);
    this.updateSprite(dt);
    if (this.hurtFlash > 0) { this.hurtFlash -= dt; this.sprite.setTint(0xff7070); } else this.sprite.clearTint();
    this.updateTool();
  }

  private updateTool() {
    const ts = this.toolSprite;
    if (!this.w.ship.zeroG && this.restId !== undefined && !this.moving && !this.using && !this.isDown && !this.dead) {
      const bed = this.w.map.props.find(p => p.id === this.restId);
      if (bed) {
        this.restOn(bed);
        ts.setVisible(false);
        this.reticle.setVisible(false);
        return;
      }
    }
    const h = this.hand();
    const behind = this.facing === 'up';
    const placeTool = this.tool === 'trampa' || this.tool === 'robot';
    ts.setVisible(!this.carrying && !this.isDown && !this.dead);
    if (this.tool === 'fregona' || this.tool === 'superfregona') {
      ts.setFrame(this.tool === 'fregona' && this.toolState.charge / this.toolState.cap > 0.7 ? 1 : 0);
      if (this.using) {
        const head = this.mopHead();
        const ang = Math.atan2(head.y - h.y, head.x - h.x) - Math.PI / 2;
        ts.setPosition(h.x, h.y).setRotation(ang + Math.sin(this.animT * 18) * 0.28).setFlipY(false);
      } else {
        const side = this.facing === 'left' ? -1 : 1;
        ts.setPosition(this.x + side * 6, this.y - 13 - this.floatOff).setRotation(side * 0.18).setFlipY(false);
      }
    } else {
      const ang = Math.atan2(this.aim.y, this.aim.x);
      ts.setPosition(h.x, h.y + 1).setRotation(placeTool ? 0 : ang).setFlipY(!placeTool && this.aim.x < 0);
    }
    ts.setDepth(sortDepth(this.y) + (behind ? -0.001 : 0.001));
    const carry = this.carrying;
    // janitor coloca la carga en las manos. Otra imagen en la lista de Phaser
    // se convertiría en un segundo objeto suelto en la cubierta.
    this.armsUp = !!carry;
    const showRet = !carry && !this.isDown;
    this.reticle.setVisible(showRet);
    if (this.tool === 'fregona' || this.tool === 'superfregona') {
      const mh = this.mopHead();
      this.reticle.setPosition(Math.round(mh.x), Math.round(mh.y)).setScale(this.tool === 'superfregona' ? HD * 2 : HD);
    } else {
      const range = placeTool ? 14 : this.tool === 'aspiradora' ? 26 : this.tool === 'desinfectante' ? 30 : 40;
      this.reticle.setPosition(Math.round(this.x + this.aim.x * range), Math.round(this.y - (placeTool ? 0 : 6) + this.aim.y * range)).setScale(HD);
    }
    this.reticle.setAlpha(this.using ? 0.95 : 0.45);
  }

  tile() { return { tx: Math.floor(this.x / TILE), ty: Math.floor(this.y / TILE) }; }
  facingVec() { return facingVec(this.facing); }
  clampStats() { this.hp = clamp(this.hp, 0, this.maxHp); this.stamina = clamp(this.stamina, 0, 100); }

  destroy() {
    super.destroy();
    this.toolSprite.destroy();
    this.reticle.destroy();
  }
}

export { TOOL_ORDER };
