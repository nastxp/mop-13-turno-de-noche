import { endings, type Priority } from '../core/campaign';
import { watchBrief, watchReport, watchStatus, archiveText, pilot, bindPilot } from './watch';
import { validPass } from '../core/adviser';
import type { Build } from '../core/watch';
import { twin, PAIRS, BOOST_SECONDS } from '../core/twinDoors';
import { titleScreen } from './title';
import { RepairPanel, repairShell } from './RepairPanel';
import { makeBoard, stepBoard, validBoard, type RepairBoard, type RepairKind } from '../core/maintenance';
import { dailyShift, type BonusStatus } from '../core/shiftBonus';
import { icon } from './deckIcons';
import { nextGoal, stampCount, stamps, totalStamps } from '../core/passport';
import { fleet, shipStyle, cameraView, shipIds } from '../data/fleet';
import { showroom, type Exhibit } from '../gfx/deck/Showroom';
import { library } from '../gfx/deck/models';
import { WorldLabels } from './Labels';
import { Minimap } from './Minimap';
import { bindGamepad } from './GamepadControls';
import { TouchControls } from './Touch';
import { mp, MP_AVAILABLE, shareLink, DESKTOP, steam, activity } from '../net/Net';
import { VoiceChat } from '../net/Voice';
import { esc, fmtTime } from '../core/util';
import { TOOLS, TOOL_ORDER } from '../data/tools';
import { UPGRADES, SPECIALIZATIONS, type SpecId } from '../data/upgrades';
import { ROOM_NAMES } from '../data/rooms';
import { inLane } from '../systems/RamAttack';
import { UNIFORM_COLORS, type HatStyle } from '../data/crew';
import { CHALLENGES, MISSIONS, STORY } from '../data/missions';
import { CLORO } from '../data/lines';
import { NOTES } from '../systems/SecretsSystem';
import { ACHIEVEMENTS } from '../systems/HumorSystem';
import { audio } from '../systems/AudioManager';
import { saves } from '../systems/SaveManager';
import type { AlertInfo } from '../systems/EmergencySystem';
import type { Task } from '../systems/MissionManager';
import type { Report } from '../systems/Evaluation';
import type { ToolId, GameMode } from '../types';
import type { GameScene } from '../scenes/GameScene';
import type { ToolState } from '../entities/Player';

export interface HudState {
  stamps?: number;
  bonus: BonusStatus | null;
  hp: number; maxHp: number; stamina: number; o2: number; status: string;
  night: number; mode: GameMode; modeLabel: string; timeStr: string; subStr: string; progress: number;
  clean: number; integrity: number; power: number; oxygen: number; morale: number; zeroG: boolean; contam: number;
  credits: number;
  tool: ToolId; tools: Record<ToolId, ToolState>; available: ToolId[]; carrying: string | null; carryName: string | null;
  tasks: Task[]; alerts: AlertInfo[]; roomName: string; roomClean: number; favors: number;
  boss: { name: string; hp: number; hint: string; shield: boolean } | null;
  /** multijugador: conserjes de la sala */
  roster?: string[];
}

type Modal = 'repair' | 'menu' | 'brief' | 'pause' | 'eval' | 'shop' | 'ship' | 'map' | 'help' | 'mp' | 'lobby' | null;
export type StartMode = 'diaria' | 'historia' | 'infinito' | 'zen' | 'caos' | 'desafio';

export interface UIHandlers {
  start: (mode: StartMode, seed: string, opts?: { challenge?: string }) => void;
  toMenu: () => void;
  /** multijugador */
  mpCreate: (name: string) => Promise<void>;
  mpJoin: (code: string, name: string) => Promise<void>;
  leaveRoom: () => void;
}

/** Sombreros del vestuario y nivel necesario para desbloquearlos. */
const HATS: { id: HatStyle; name: string; level: number }[] = [
  { id: 'cap', name: 'Gorra reglamentaria', level: 1 },
  { id: 'beanie', name: 'Gorro de lana', level: 1 },
  { id: 'hardhat', name: 'Casco de obra', level: 2 },
  { id: 'helmet', name: 'Casco espacial', level: 3 },
  { id: 'medic', name: 'Gorro quirúrgico', level: 4 },
  { id: 'chef', name: 'Gorro de chef', level: 4 },
  { id: 'captain', name: 'Gorra de capitán', level: 6 },
  { id: 'alien', name: 'Antenas alienígenas', level: 8 },
];
const UNIFORM_LEVEL: Record<string, number> = { amarillo: 1, naranja: 1, menta: 2, rosa: 3, violeta: 5, brasa: 4, abisal: 6 };

/** Capa de interfaz en DOM (nítida a cualquier escala): HUD, menús y paneles. */
export class UI {
  root = document.getElementById('ui')!;
  labels = new WorldLabels(document.getElementById('labels')!);
  scene: GameScene | null = null;
  handlers!: UIHandlers;
  modal: Modal = null;
  private repairs?: RepairPanel;
  pinned: string | null = null;
  touch!: TouchControls;
  private hud!: HTMLElement;
  private $: Record<string, HTMLElement> = {};
  private minimap!: Minimap;
  private overlay!: HTMLElement;
  private msgQueue: { text: string; sev: number }[] = [];
  private msgBusy = false;
  private msgTimer = 0;
  private typing = 0;
  private lastRoom = '';
  private heardEcho = -1;
  private panelText = new WeakMap<HTMLElement, string>();
  private tasksCollapsed = false;
  private flashEl!: HTMLElement;
  private vignette!: HTMLElement;
  private toastsEl!: HTMLElement;
  private arrowsEl!: HTMLElement;
  private bigMap: Minimap | null = null;
  private lastAlertsKey = '';
  private lastTasksKey = '';
  private lastToolsKey = '';
  private alertsCollapsed = false;
  private announcedStamps = 0;

  constructor() {
    this.buildHud();
    document.addEventListener('keydown', (e) => this.onKey(e));
    this.touch = new TouchControls(this.root, () => this.scene, { map: () => this.toggleMap(), pause: () => this.pauseFromOutside() });
    bindGamepad({
      overlay: this.overlay,
      modal: () => this.modal,
      scene: () => this.inGame() ? this.scene : null,
      back: () => {
        const back = this.overlay.querySelector<HTMLButtonElement>('[data-act="back"], .lobby [data-act="menu"]');
        if (back) back.click();
        else this.onKey(new KeyboardEvent('keydown', { key: 'Escape' }));
      },
      pause: () => this.pauseFromOutside(),
      map: () => this.toggleMap(),
      tasks: () => this.toggleTasks(),
    });
    this.applySettings();
    // pausa automática al cambiar de pestaña o de ventana
    const autoPause = () => {
      if (!this.inGame() || this.modal) return;
      if (saves.data.settings.autoPause && this.scene!.netRole === 'solo') this.pauseFromOutside();
      else this.scene!.releaseInput();
    };
    window.addEventListener('blur', autoPause);
    document.addEventListener('visibilitychange', () => { if (document.hidden) autoPause(); });
  }

  /** Escala de la interfaz y modo táctil según las opciones guardadas. */
  applySettings() {
    const s = saves.data.settings;
    document.documentElement.style.setProperty('--ui', String(s.uiScale || 1));
    const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
    const on = s.touch === 'on' || (s.touch === 'auto' && coarse);
    this.touch?.setEnabled(on);
    this.lastTasksKey = '';
    this.hud.classList.toggle('touchmode', on);
    this.touch?.setVisible(!this.modal && !this.hud.classList.contains('hidden'));
  }

  private inGame() {
    const sc = this.scene;
    return !!sc && sc.started && !sc.over && sc.cfg.mode !== 'attract';
  }

  pauseFromOutside() {
    if (!this.inGame() || this.modal) return;
    this.scene!.setPaused(true);
    this.showPause();
  }

  // ───────────────────────── HUD ─────────────────────────

  private buildHud() {
    this.root.innerHTML = `
      <div id="hud" class="hidden">
        <div class="vignette"></div>
        <div class="flash"></div>
        <div class="hud-tl panel">
          ${icon('mop13', 'portrait')}
          <div class="bars">
            <div class="bar hp"><span class="lbl">SALUD</span><div class="track"><i data-k="hp"></i></div></div>
            <div class="bar st"><span class="lbl">RESIST.</span><div class="track"><i data-k="st"></i></div></div>
            <div class="bar o2" data-k="o2row"><span class="lbl">OXÍGENO</span><div class="track"><i data-k="o2"></i></div></div>
            <div class="status" data-k="status"></div>
          </div>
        </div>
        <div class="clock panel">
          <div class="night" data-k="night"></div>
          <button class="time scan" type="button" data-k="scan" title="Escanear residuos · G" aria-label="Escanear residuos"><span data-k="time">22:00</span><small data-k="scanHint">G · RADAR</small></button>
          <div class="sub" data-k="sub"></div>
          <div class="prog"><i data-k="prog"></i></div>
          <div class="zerog hidden" data-k="zerog">GRAVEDAD CERO</div>
          <div class="mp-roster hidden" data-k="roster"></div>
          <button class="mic-btn hidden" data-k="mic" title="Chat de voz · V"></button>
        </div>
        <div class="bossbar panel hidden" data-k="boss">
          <div class="bn">${icon('boss')}<span data-k="bossname"></span><b data-k="bossshield">ESCUDO</b></div>
          <div class="btrack"><i data-k="bosshp"></i></div>
          <div class="bh" data-k="bosshint"></div>
        </div>
        <div class="ship panel">
          ${['clean:Limpieza', 'integrity:Integridad', 'power:Energía', 'oxygen:Oxígeno', 'morale:Moral', 'contam:Contagio']
            .map((s) => { const [k, l] = s.split(':'); return `<div class="row" data-k="row_${k}"><span>${l.toUpperCase()}</span><div class="track"><i data-k="s_${k}"></i></div><b data-k="v_${k}"></b></div>`; }).join('')}
          <div class="credits"><span>${icon('coin')}CRÉDITOS (EST.)</span><span data-k="credits">0</span></div>
        </div>
        <div class="hud-tasks panel" data-k="tasks"></div>
        <div class="hud-alerts" data-k="alerts"></div>
        <div class="hud-tools panel">
          <div class="slots">${TOOL_ORDER.map((t) => `<div class="slot" data-slot="${t}"><span class="k"></span>${icon(t)}<div class="cap"><i></i></div></div>`).join('')}</div>
          <div class="toolinfo"><div class="n" data-k="toolname"></div><div class="d" data-k="tooldesc"></div><div class="carry" data-k="carry"></div></div>
        </div>
        <div class="hud-minimap panel" data-k="mm" title="Mapa [M]"><canvas data-k="mmc"></canvas><div class="room-name" data-k="room"></div></div>
        <div class="hud-msg idle" data-k="msg">${icon('cloro')}<div><div class="who">CL-0R0 · SUPERVISIÓN</div><div class="txt" data-k="msgtxt"></div></div>
          <div class="dodge" data-k="dodge" role="status" aria-atomic="true"></div>
        </div>
        <div class="banner" data-k="banner"></div>
        <button class="rush hidden" data-k="rush"></button>
        <div class="toasts"></div>
        <div data-k="arrows"></div>
      </div>
      <div id="overlay"></div>`;
    this.hud = this.root.querySelector('#hud')!;
    this.overlay = this.root.querySelector('#overlay')!;
    this.hud.querySelectorAll<HTMLElement>('[data-k]').forEach((el) => (this.$[el.dataset.k!] = el));
    this.flashEl = this.hud.querySelector('.flash')!;
    this.vignette = this.hud.querySelector('.vignette')!;
    this.toastsEl = this.hud.querySelector('.toasts')!;
    this.arrowsEl = this.$.arrows;
    this.minimap = new Minimap(this.$.mmc as HTMLCanvasElement, 3);
    this.$.scan.addEventListener('click', () => {
      const w = this.scene;
      if (w?.started && !w.over && !this.modal && (w.pack.echo?.openUntil ?? 0) > w.t) {
        if (w.player.tool !== 'espuma') w.player.setTool('espuma');
      } else w?.scan();
      this.$.scan.blur();
    });
    this.$.rush.addEventListener('click', () => { this.scene?.acceptRush(); this.$.rush.blur(); });
    this.$.mm.style.pointerEvents = 'auto';
    this.$.mm.addEventListener('click', () => this.toggleMap());
    // micrófono del HUD: activar, silenciar (modo abierto) o mantener pulsado para hablar
    const mic = this.$.mic;
    mic.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const v = mp.voice;
      if (!v) return;
      if (!v.enabled) { void v.enable(); return; }
      if (v.settings.mode === 'ptt') { try { mic.setPointerCapture(e.pointerId); } catch { /* */ } v.setPtt(true); }
      else v.toggleMute();
    });
    const up = () => { if (mp.voice?.settings.mode === 'ptt') mp.voice.setPtt(false); };
    mic.addEventListener('pointerup', up);
    mic.addEventListener('pointercancel', up);
    this.$.tasks.addEventListener('click', () => this.toggleTasks());
    this.hud.querySelectorAll<HTMLElement>('.slot').forEach((el) => {
      el.style.pointerEvents = 'auto';
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const sc = this.scene;
        if (sc && sc.started && !sc.over) sc.player.setTool(el.dataset.slot as ToolId);
      });
    });
    this.$.alerts.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('.ahdr')) {
        this.alertsCollapsed = !this.alertsCollapsed;
        this.lastAlertsKey = '';
        audio.sfx('click');
        return;
      }
      const el = (e.target as HTMLElement).closest('.alert') as HTMLElement | null;
      if (!el) return;
      const id = el.dataset.id!;
      this.pinned = this.pinned === id ? null : id;
      audio.sfx('click');
      this.lastAlertsKey = '';
    });
  }

  attach(scene: GameScene) {
    this.$.rush.classList.add('hidden');
    this.$.rush.dataset.phase = '';
    this.scene = scene;
    this.minimap.setMap(scene.map);
    this.pinned = null;
    this.tasksCollapsed = this.alertsCollapsed = window.innerWidth < 680 || window.innerHeight < 530;
    this.lastRoom = '';
    this.heardEcho = -1;
    window.clearTimeout(this.msgTimer);
    window.clearInterval(this.typing);
    this.msgBusy = false;
    this.$.msg.classList.add('idle');
    this.$.msg.classList.remove('evading', 'clear-lane');
    this.$.dodge.textContent = '';
    this.toastsEl.replaceChildren();
    this.msgQueue = [];
    this.lastAlertsKey = '';
    this.lastTasksKey = '';
    this.lastToolsKey = '';
    this.labels.clear();
    this.applySettings();
  }

  showHud(on: boolean) {
    if (on && this.scene) activity(this.scene.netRole!=='solo' ? 'coop' : this.scene.cfg.mode==='diaria' ? 'daily' : 'solo');
    if (!on) this.announcedStamps = 0;
    this.hud.classList.toggle('hidden', !on);
    this.touch?.setVisible(on && !this.modal);
  }

  private bar(k: string, v: number) {
    const el = this.$[k];
    if (el) el.style.transform = `scaleX(${Math.max(0, Math.min(1, v)).toFixed(3)})`;
  }

  private shipRow(k: string, v: number, color: string) {
    const i = this.$[`s_${k}`];
    i.style.width = `${Math.round(v)}%`;
    i.style.background = color;
    const b = this.$[`v_${k}`];
    b.textContent = `${Math.round(v)}%`;
    b.style.color = color;
  }

  updateHud(s: HudState) {
    this.bar('hp', s.hp / s.maxHp);
    this.bar('st', s.stamina / 100);
    this.bar('o2', s.o2 / 100);
    this.$.o2row.classList.toggle('hidden', s.o2 >= 99.5 && s.oxygen > 30);
    const boost = this.scene?.pairs.countdown(this.scene.t) ?? '';
    this.$.status.textContent = s.status || boost;
    this.$.status.classList.toggle('boost', !!boost && !s.status);
    if (s.stamps && this.scene) {
      const known = (saves.data.passport[this.scene.shipStyle] ?? 0) | this.announcedStamps;
      const newStamps = stamps.filter(mark => s.stamps! & mark.bit & ~known);
      if (newStamps.length) {
        this.announcedStamps |= s.stamps;
        const goal = this.scene.cfg.duration ? 'Llega a las 06:00' : 'Ficha la salida';
        this.toast(`${newStamps.map(mark => mark.title).join(' · ')} · ${goal} para sellar el pasaporte`, 'achievement');
      }
    }
    const bonus = s.bonus;
    const indicator = this.$.rush as HTMLButtonElement;
    indicator.classList.toggle('hidden', !bonus);
    if (bonus) {
      const guest = this.scene?.netRole === 'client';
      const action = guest ? 'El anfitrión puede triplicar la prima' : this.touch.enabled ? 'Toca para optar a 36 CR' : 'F / B · Arriesgar por 36 CR';
      const label = bonus.phase === 'offer' ? `+12 CR en ${bonus.left} s · ${action}` :
        bonus.phase === 'rush' ? `Prima de 36 CR · ${bonus.count}/6 residuos · ${bonus.left} s` :
        bonus.phase === 'paid' ? `Prima cobrada · +${bonus.amount} CR` :
        bonus.phase === 'expired' ? 'Se agotó el tiempo · Prima perdida' : `Racha ×${bonus.count} · ${bonus.left} s`;
      if (indicator.dataset.phase !== bonus.phase && ['offer','paid','rush'].includes(bonus.phase))
        audio.sfx(bonus.phase === 'paid' ? 'coin' : 'pickup');
      indicator.dataset.phase = bonus.phase;
      indicator.disabled = bonus.phase !== 'offer' || guest;
      if (indicator.textContent !== label) indicator.textContent = label;
    }
    this.$.night.textContent = s.modeLabel;
    this.$.time.textContent = s.timeStr;
    const remaining = this.scene?.scanLeft ?? 0;
    const scene = this.scene;
    const watch = scene?.watch?.enabled ? scene.watch.data : undefined;
    const target = !!(scene && watch?.signal && scene.started && !scene.over &&
      scene.map.roomAtPx(scene.player.x, scene.player.y) === watch.signal);
    if (target && watch && remaining <= 0 && this.heardEcho !== watch.part) {
      this.heardEcho = watch.part;
      audio.sfx('echoBeacon');
    }
    const radar = this.$.scan;
    const hunt = scene?.pack?.echo;
    const countdown = hunt && scene ? Math.max(0, Math.ceil(hunt.until-scene.t)) : 0;
    const opening = hunt && scene ? Math.max(0, Math.ceil(hunt.openUntil-scene.t)) : 0;
    const pulse = !!(countdown && !opening && scene?.pack.inRange(scene.player) && remaining <= 0);
    radar.classList.toggle('has-echo',target || !!countdown);
    radar.classList.toggle('hunting',!!countdown);
    radar.title=opening ? 'Equipar espuma' : pulse ? (hunt?.armored ? 'Abrir placas · G' : 'Romper el cerco · G') : 'Escanear residuos · G';
    radar.classList.toggle('pack-pulse',pulse);
    radar.classList.toggle('pack-open',!!opening);
    radar.setAttribute('aria-label', opening ? 'Placas abiertas, equipar espuma' : pulse ? (hunt?.armored ? 'Abrir placas con el radar' : 'Romper el cerco con el radar') : target ? 'Rastrear eco de la caja negra' : 'Escanear residuos');
    this.$.scanHint.textContent = opening ? 'ESPUMA' : pulse ? (this.touch.enabled ? 'PULSO' : 'G · PULSO')
      : countdown && hunt?.armored ? (remaining>0 ? Math.ceil(remaining)+' s' : 'ACÉRCATE')
      : countdown ? (remaining>0 ? 'ESPUMA' : 'ACÉRCATE') : target
      ? remaining > 0 ? `${Math.ceil(remaining)}s` : this.touch.enabled ? 'ECO' : 'G · ECO'
      : remaining > 0 ? (remaining > 5.5 ? 'RASTREO' : `${Math.ceil(remaining)} s`)
      : this.touch.enabled ? 'RADAR' : 'G · RADAR';
    const signal = scene?.echoes?.pulse;
    const lure = signal && scene ? Math.max(0, Math.ceil(signal.until-scene.t)) : 0;
    const ram=scene?.ram?.current;
    const impact=ram && scene ? Math.max(0,Math.ceil(ram.until-scene.t)) : 0;
    // Se usa la posición local, también en el invitado. El aviso no espera a la
    // cola de radio y se retira al impactar o interrumpirse la embestida.
    const active = scene && ram && !ram.hitAt && !scene.over && !scene.player.dead;
    const exposed = !!(active && inLane(ram, scene.player));
    const guide = active && (ram.braced || (exposed && impact <= 2))
      ? exposed ? '¡Sal de la franja!' : 'Fuera de la franja' : '';
    if (this.$.dodge.textContent !== guide) {
      this.$.dodge.textContent = guide;
      this.$.msg.classList.toggle('evading', !!guide);
      this.$.msg.classList.toggle('clear-lane', !!guide && !exposed);
    }
    const phase = !ram?.braced ? 'Placa' : exposed ? '¡Sal!' : 'Carga';
    this.$.sub.textContent = ram && !ram.hitAt ? (impact ? phase+' · '+impact+' s' : '¡Carga!') : opening ? 'Cierre · ' + opening + ' s'
      : countdown ? (hunt?.armored ? 'Coraza · ' : 'Cerco · ') + countdown + ' s' : lure ? 'Cebo · '+lure+' s' : s.subStr;
    (this.$.prog as HTMLElement).style.width = `${Math.round(s.progress * 100)}%`;
    this.$.zerog.classList.toggle('hidden', !s.zeroG);
    const col = (v: number) => (v >= 70 ? '#5dff9b' : v >= 40 ? '#ffd23f' : '#ff4d5a');
    this.shipRow('clean', s.clean, col(s.clean));
    this.shipRow('integrity', s.integrity, col(s.integrity));
    this.shipRow('power', s.power, col(s.power));
    this.shipRow('oxygen', s.oxygen, s.oxygen >= 60 ? '#4ff0ff' : col(s.oxygen));
    this.shipRow('morale', s.morale, col(s.morale));
    this.$.row_contam.classList.toggle('hidden', s.contam < 1);
    if (s.contam >= 1) this.shipRow('contam', s.contam, s.contam > 50 ? '#ff4d5a' : '#b8e04a');
    this.$.credits.textContent = `${s.credits}`;
    const rosterTxt = s.roster?.length ? `SALA ${mp.session?.code ?? ''} · ${s.roster.join(' · ')}` : '';
    this.$.roster.classList.toggle('hidden', !rosterTxt);
    if (this.$.roster.textContent !== rosterTxt) this.$.roster.textContent = rosterTxt;
    this.renderMicButton();
    // jefe
    this.$.boss.classList.toggle('hidden', !s.boss);
    if (s.boss) {
      this.$.bossname.textContent = s.boss.name.toUpperCase();
      this.$.bossshield.classList.toggle('hidden', !s.boss.shield);
      (this.$.bosshp as HTMLElement).style.transform = `scaleX(${Math.max(0, Math.min(1, s.boss.hp)).toFixed(3)})`;
      this.$.bosshint.textContent = s.boss.hint;
    }
    // herramientas (solo las disponibles, numeradas en orden)
    const toolsKey = s.available.join(',');
    if (toolsKey !== this.lastToolsKey) {
      this.lastToolsKey = toolsKey;
      for (const t of TOOL_ORDER) {
        const el = this.hud.querySelector<HTMLElement>(`[data-slot="${t}"]`)!;
        const i = s.available.indexOf(t);
        el.classList.toggle('hidden', i < 0);
        el.querySelector('.k')!.textContent = i >= 0 ? String(i + 1) : '';
      }
    }
    for (const t of s.available) {
      const el = this.hud.querySelector<HTMLElement>(`[data-slot="${t}"]`)!;
      const st = s.tools[t];
      el.classList.toggle('on', s.tool === t);
      el.classList.toggle('suggested', !!opening && t === 'espuma' && s.tool !== t);
      el.classList.toggle('broken', st.broken);
      const fill = el.querySelector<HTMLElement>('.cap i')!;
      const v = st.charge / st.cap;
      const tankLike = t === 'fregona' || t === 'superfregona' || t === 'aspiradora';
      fill.style.width = `${Math.round(v * 100)}%`;
      fill.style.background = tankLike ? (v > 0.85 ? '#ff4d5a' : v > 0.6 ? '#ffd23f' : '#5dff9b') : (v < 0.2 ? '#ff4d5a' : '#4ff0ff');
    }
    const ts = s.tools[s.tool];
    const def = TOOLS[s.tool];
    this.$.toolname.textContent = def.name.toUpperCase();
    const amount = s.tool === 'trampa' || s.tool === 'robot' ? `${Math.round(ts.charge)}` : `${Math.round((ts.charge / ts.cap) * 100)} %`;
    this.$.tooldesc.textContent = `${def.capacityLabel}: ${amount} · Estado: ${Math.round(ts.dur)} %  ·  [Q] cambiar`;
    this.$.carry.textContent = s.carrying === 'body' ? `Llevas a ${s.carryName ?? 'un tripulante'} → cápsula médica (enfermería)` : s.carrying ? 'Llevas una bolsa de basura → vertedero del pasillo' : '';
    // sala actual
    this.$.room.textContent = `${s.roomName.toUpperCase()} · ${Math.round(s.roomClean)} %`;
    if (s.roomName !== this.lastRoom) {
      this.lastRoom = s.roomName;
      const b = this.$.banner;
      b.innerHTML = `${esc(s.roomName.toUpperCase())}<small>LIMPIEZA ${Math.round(s.roomClean)} %</small>`;
      b.style.opacity = '1';
      clearTimeout((b as any)._t);
      (b as any)._t = setTimeout(() => (b.style.opacity = '0'), 1800);
    }
    this.renderTasks(s.tasks, s.favors);
    this.renderAlerts(s.alerts);
    const severe = s.alerts.some((a) => a.sev === 3 && !a.by);
    this.vignette.classList.toggle('on', severe);
    this.vignette.classList.toggle('calm', saves.data.settings.reduceFx);
    if (this.scene) this.minimap.draw(this.scene, s.alerts, this.pinned);
    if (this.bigMap && this.scene && this.modal === 'map') {
      this.bigMap.draw(this.scene, s.alerts, this.pinned);
      this.updateDoors(this.scene);
    }
  }

  setTasksCollapsed(v: boolean) {
    this.tasksCollapsed = v;
    this.lastTasksKey = '';
  }

  private renderTasks(tasks: Task[], favors: number) {
    const key = tasks.map((t) => `${t.id}${t.progress}${t.target}${t.done}${t.failed}`).join('|') + favors + this.tasksCollapsed;
    if (key === this.lastTasksKey) return;
    this.lastTasksKey = key;
    const el = this.$.tasks;
    el.classList.toggle('collapsed', this.tasksCollapsed);
    const done = tasks.filter((t) => t.done).length;
    if (this.tasksCollapsed) {
      const next = tasks.find((t) => !t.done && !t.failed && t.kind !== 'survive');
      const title = next?.kind === 'room_clean' && next.room && this.scene
        ? `Fregar ${this.scene.map.room(next.room).def?.short ?? ROOM_NAMES[next.room]} · ${next.target} %` : next?.title;
      el.innerHTML = `<h4>TAREAS ${done}/${tasks.length} <small>${this.touch.enabled ? '＋' : '[TAB] VER'}</small></h4>${title ? `<div class="next">▸ ${esc(title)}</div>` : ''}`;
      return;
    }
    const rows = tasks.map((t) => {
      const pr = t.pct ? `${t.progress}/${t.target}%` : t.kind === 'survive' ? '' : `${t.progress}/${t.target}`;
      return `<div class="task ${t.done ? 'done' : ''} ${t.failed ? 'failed' : ''}"><div class="box"></div><div>${esc(t.title)}</div><div class="pr">${pr}</div></div>`;
    }).join('');
    el.innerHTML = `<h4>TAREAS ${done}/${tasks.length} <small>${this.touch.enabled ? '−' : '[TAB] OCULTAR'}</small></h4>${rows}
      <div class="tip">Favores: ${favors} · acércate a un tripulante y pulsa [E].</div>`;
  }

  private renderAlerts(alerts: AlertInfo[]) {
    const sorted = alerts.slice().sort((a, b) => (b.id === this.pinned ? 9 : 0) - (a.id === this.pinned ? 9 : 0) || (a.by ? 1 : 0) - (b.by ? 1 : 0) || b.sev - a.sev);
    const shown = this.alertsCollapsed ? [] : sorted.slice(0, 4);
    const key = sorted.map((a) => `${a.id}${a.title}${a.timer ? Math.ceil(a.timer) : ''}${a.room}${a.by ?? ''}`).join('|') + this.pinned + this.alertsCollapsed;
    if (key === this.lastAlertsKey) return;
    this.lastAlertsKey = key;
    if (!sorted.length) { this.$.alerts.innerHTML = ''; return; }
    const worst = Math.max(...sorted.map((a) => a.sev));
    const head = `<div class="ahdr sev${worst}"><span>ALERTAS <b>${sorted.length}</b></span>
      ${this.alertsCollapsed ? `<span class="icons">${sorted.slice(0, 7).map((a) => icon(a.icon)).join('')}</span>` : ''}
      <small>${this.alertsCollapsed ? '▾' : '▴'}</small></div>`;
    const rows = shown.map((a) => {
      const pinned = a.id === this.pinned;
      return `<div class="alert sev${a.sev} ${pinned ? 'pinned' : ''} ${a.by ? 'handled' : ''}" data-id="${esc(a.id)}" title="${esc(a.risk ?? '')}">
        ${icon(a.icon)}
        <div class="body"><div class="t">${esc(a.title)}</div><div class="r">${esc(ROOM_NAMES[a.room])}${pinned ? ' · <span class="pin">PRIORIDAD</span>' : ''}</div>
          ${a.by ? `<div class="by">Atendido por ${esc(a.by)}</div>` : ''}${pinned && a.risk ? `<div class="risk">${esc(a.risk)}</div>` : ''}</div>
        <div class="tm">${a.timer !== undefined ? fmtTime(a.timer) : ''}</div>
      </div>`;
    }).join('');
    const more = !this.alertsCollapsed && sorted.length > shown.length ? `<div class="amore">+${sorted.length - shown.length} más · ver mapa [M]</div>` : '';
    this.$.alerts.innerHTML = head + rows + more;
  }

  /** Flechas en el borde de la pantalla hacia incidencias prioritarias fuera de vista. */
  updateArrows(alerts: AlertInfo[], view: { x: number; y: number; w: number; h: number }, zoom: number) {
    const targets = alerts.filter((a) => (a.id === this.pinned || a.id.startsWith('fatiga:') || (a.sev === 3 && !a.by)) && (a.x || a.y)).slice(0, 3);
    const W = window.innerWidth, H = window.innerHeight;
    const html: string[] = [];
    const p = this.scene?.player;
    for (const a of targets) {
      const pr = this.labels.project ? this.labels.project(a.x, a.y) : null;
      const sx = pr ? pr.x : (a.x - view.x) * zoom, sy = pr ? pr.y : (a.y - view.y) * zoom;
      if (sx > 40 && sy > 40 && sx < W - 40 && sy < H - 40) continue;
      const cx = W / 2, cy = H / 2;
      const ang = Math.atan2(sy - cy, sx - cx);
      // Mantener la flecha y su distancia fuera de los joysticks y los botones laterales.
      const touch = this.touch.enabled, portrait = touch && H>W;
      const marginX = touch ? Math.min(W*.25,portrait ? 84 : 130) : 60;
      const marginY = Math.min(H*.42, portrait ? (sy<cy ? 148 : 258) : touch ? 134 : 60);
      const t = Math.min(Math.abs((cx - marginX) / Math.cos(ang)), Math.abs((cy - marginY) / Math.sin(ang)));
      const ax = cx + Math.cos(ang) * t, ay = cy + Math.sin(ang) * t;
      const col = a.id === this.pinned || a.sev === 2 ? '#ffd23f' : '#ff4d5a';
      const dist = p ? Math.round(Math.hypot(a.x - p.x, a.y - p.y) / 16) : 0;
      html.push(`<div class="arrow" style="left:${ax}px;top:${ay}px">
        <svg class="tri" viewBox="0 0 34 34" style="transform:rotate(${ang}rad)"><polygon points="33,17 20,7 20,27" fill="${col}" stroke="#000" stroke-width="2"/><rect x="3" y="7" width="20" height="20" fill="#0d0b1d" stroke="${col}" stroke-width="2"/></svg>
        ${icon(a.icon)}<span class="dist">${dist} m</span></div>`);
    }
    const s = html.join('');
    if (this.arrowsEl.innerHTML !== s) this.arrowsEl.innerHTML = s;
  }

  // ───────────────────────── mensajes ─────────────────────────

  message(text: string, sev = 1) {
    if (sev >= 3) this.msgQueue.unshift({ text, sev });
    else this.msgQueue.push({ text, sev });
    if (this.msgQueue.length > 4) this.msgQueue.length = 4;
    if (!this.msgBusy) this.nextMsg();
  }

  private nextMsg() {
    const m = this.msgQueue.shift();
    const box = this.$.msg;
    if (!m) { this.msgBusy = false; box.classList.add('idle'); return; }
    this.msgBusy = true;
    audio.sfx('chime');
    box.classList.remove('idle');
    box.classList.toggle('sev3', m.sev >= 3);
    const txt = this.$.msgtxt;
    txt.textContent = '';
    let i = 0;
    window.clearInterval(this.typing);
    this.typing = window.setInterval(() => {
      i += 2;
      txt.textContent = m.text.slice(0, i);
      if (i >= m.text.length) window.clearInterval(this.typing);
    }, 22);
    this.msgTimer = window.setTimeout(() => this.nextMsg(), Math.max(3800, m.text.length * 55));
  }

  toast(text: string, ic = 'task') {
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `${icon(ic === 'achievement' ? 'coin' : ic)}<span>${esc(text)}</span>`;
    this.toastsEl.appendChild(el);
    setTimeout(() => el.remove(), 3900);
    while (this.toastsEl.children.length > 3) this.toastsEl.firstElementChild?.remove();
  }

  removeLabel(id: string) { this.labels.hide(id); }

  flash(color: number) {
    if (saves.data.settings.reduceFx) return;
    this.flashEl.style.background = `#${color.toString(16).padStart(6, '0')}`;
    this.flashEl.style.transition = 'none';
    this.flashEl.style.opacity = '0.28';
    setTimeout(() => { this.flashEl.style.transition = 'opacity 0.5s'; this.flashEl.style.opacity = '0'; }, 30);
  }

  // ───────────────────────── modales ─────────────────────────

  private open(modal: Modal, html: string, dim = true) {
    this.clearPreview?.();
    this.clearPreview = undefined;
    this.repairs = undefined;
    this.modal = modal;
    this.overlay.innerHTML = `<div class="screen ${dim ? 'dim' : ''}">${html}</div>`;
    const first = this.overlay.querySelector<HTMLElement>('button.primary, button');
    first?.focus({ preventScroll: true });
    this.touch?.setVisible(false);
    this.hud.inert = true;
  }

  close() {
    this.clearPreview?.();
    this.clearPreview = undefined;
    this.repairs = undefined;
    this.modal = null;
    this.hud.inert = false;
    this.overlay.innerHTML = '';
    this.bigMap = null;
    this.touch?.setVisible(!this.hud.classList.contains('hidden'));
  }

  private on(sel: string, fn: (el: HTMLElement) => void) {
    this.overlay.querySelectorAll<HTMLElement>(sel).forEach((el) => el.addEventListener('click', () => { audio.sfx('click'); fn(el); }));
  }

  syncRepair(board: RepairBoard | null, reason?: 'done' | 'cancel' | 'gone') {
    const sc = this.scene;
    if (!board) {
      if (this.modal !== 'repair') return;
      this.close();
      sc?.consumeInteractKey();
      sc?.releaseInput();
      if (reason === 'done') { this.toast('Mantenimiento completado', 'task'); audio.sfx('ok'); }
      else if (reason === 'gone') this.toast('La intervención ya no está disponible', 'task');
      return;
    }
    if (!sc || !this.inGame() || (this.modal && this.modal !== 'repair') || !validBoard(board)) return;
    if (!this.repairs) {
      sc.releaseInput();
      this.open('repair', repairShell, false);
      this.labels.hide('prompt');
      this.repairs = new RepairPanel(this.overlay.querySelector<HTMLElement>('.maintenance')!, (ticket, revision, index) => {
        if (sc.netRole === 'client') sc.netAction({ a: 'repair', ticket, revision, index });
        else sc.interaction.work(ticket, revision, index);
      });
      audio.sfx('click');
    }
    this.repairs.update(board);
  }

  private volumeControls(): string {
    const s = saves.data.settings;
    return `<div class="vol">
      <label for="master">General</label><input id="master" type="range" min="0" max="1" step="0.05" value="${s.master}" data-vol="master">
      <label for="music">Música</label><input id="music" type="range" min="0" max="1" step="0.05" value="${s.music}" data-vol="music">
      <label for="sfx">Efectos</label><input id="sfx" type="range" min="0" max="1" step="0.05" value="${s.sfx}" data-vol="sfx">
      <label class="chk"><input type="checkbox" data-k="reduce" ${s.reduceFx ? 'checked' : ''}> Reducir efectos visuales intensos (destellos, temblores)</label>
    </div>`;
  }

  private bindVolume() {
    this.overlay.querySelectorAll<HTMLInputElement>('[data-vol]').forEach((el) => el.addEventListener('input', () => {
      const k = el.dataset.vol as 'master' | 'music' | 'sfx';
      saves.data.settings[k] = parseFloat(el.value);
      audio.setVolumes({ [k]: saves.data.settings[k] });
      saves.save();
    }));
    const chk = this.overlay.querySelector<HTMLInputElement>('[data-k="reduce"]');
    chk?.addEventListener('change', () => { saves.data.settings.reduceFx = chk.checked; saves.save(); if (this.scene) this.scene.fx.reduced = chk.checked; });
  }

  /** Nombre de la próxima noche del modo Historia. */
  private nextNightName(): string {
    const n = saves.data.night;
    const m = STORY[(n - 1) % STORY.length]?.mission;
    const id = n > STORY.length ? STORY[1 + ((n - 2) % (STORY.length - 1))].mission : m;
    return id ? MISSIONS[id].name : 'Turno de prueba';
  }

  private seed = '';

  showMenu() {
    activity('menu');
    this.showHud(false);
    this.open('menu', titleScreen(this.nextNightName(), this.seed), false);
    const camera = this.overlay.querySelector<HTMLSelectElement>('[data-k="camera"]')!;
    camera.addEventListener('change', () => {
      saves.data.settings.view = cameraView(camera.value);
      saves.data.settings.viewSet = true;
      saves.save();
    });
    const field = this.overlay.querySelector<HTMLInputElement>('[data-k="seed"]')!;
    field.addEventListener('input', () => { this.seed = field.value.trim().toUpperCase(); });
    this.on('[data-act="story"]', () => this.handlers.start('historia', this.seed));
    this.on('[data-act="fleet"]', () => this.showFleet());
    if (DESKTOP) this.on('[data-act="exit"]', () => window.close());
    this.on('[data-act="mp"]', () => (mp.session?.code ? this.showLobby() : this.showMultiplayer()));
    this.on('[data-act="modes"]', () => this.showModes());
    this.on('[data-act="profile"]', () => this.showProfile());
    this.on('[data-act="options"]', () => this.showOptions(() => this.showMenu()));
    this.on('[data-act="help"]', () => this.showHelp(() => this.showMenu()));
  }

  private showModes() {
    activity('menu');
    const d = saves.data;
    const daily = dailyShift();
    this.open('help', `<div class="card sub-menu"><h2>MÁS MODOS</h2>
      <button class="daily-shift" data-act="daily">
        <b>Guardia diaria · ${fleet[daily.ship].name}</b>
        <span>3 minutos · ${d.daily?.day===daily.day?`Récord de hoy · ${d.daily.score} puntos`:'Consigue tu primera marca del día'}</span>
      </button>
      <div class="menu-grid">
        <button data-act="infinite">Turno infinito<small>Récord ${fmtTime(d.bestInfinite)}</small></button>
        <button data-act="zen">Limpieza zen<small>Sin emergencias graves</small></button>
        <button data-act="chaos">Modo caos<small>Todo, a la vez</small></button>
        <button data-act="workshop">Taller de prácticas<small>Cinco averías sin límite de tiempo</small></button>
        <button data-act="challenges">Desafíos<small>${d.missionsDone.filter((x) => x.startsWith('c_')).length}/${CHALLENGES.length} superados</small></button>
      </div>
      <div class="row-btns"><button data-act="back">Volver</button></div></div>`);
    this.on('[data-act="daily"]', () => this.handlers.start('diaria', ''));
    this.on('[data-act="infinite"]', () => this.handlers.start('infinito', this.seed));
    this.on('[data-act="zen"]', () => this.handlers.start('zen', this.seed));
    this.on('[data-act="chaos"]', () => this.handlers.start('caos', this.seed));
    this.on('[data-act="challenges"]', () => this.showChallenges(this.seed));
    this.on('[data-act="workshop"]', () => this.showWorkshop());
    this.on('[data-act="back"]', () => this.showMenu());
  }

  /** Usa las mismas piezas y reglas del turno. No modifica la nave, los créditos ni el guardado. */
  private showWorkshop(done = new Set<RepairKind>(), last?: RepairKind) {
    activity('workshop');
    const stations: [RepairKind, string, string][] = [
      ['drain', 'Inodoro', 'Ajustar la presión'],
      ['circuit', 'Cortocircuito', 'Restablecer la corriente'],
      ['pipe', 'Fuga', 'Alinear válvulas'],
      ['hull', 'Brecha', 'Fijar el parche'],
      ['reactor', 'Reactor', 'Regular la potencia'],
    ];
    this.open('help', `<div class="card sub-menu"><h2>Taller de prácticas</h2>
      <p role="status">${last ? '¡Reparación completada! ' : ''}${done.size} de ${stations.length} en esta sesión.</p>
      <p>Practica sin reloj ni gastos. Puedes repetir cada avería y pedir una pista en cualquier momento.</p>
      <div class="menu-grid">${stations.map(([id, name, label]) => `<button data-practice="${id}">${name}
        <small>${done.has(id) ? '✓ Completado · Repetir' : label}</small></button>`).join('')}</div>
      <div class="row-btns"><button data-act="back">Volver</button></div></div>`);
    for (const [kind] of stations) {
      this.on(`[data-practice="${kind}"]`, () => {
        const board = makeBoard(kind, 1, `práctica/${kind}/${Date.now()}`);
        this.open('repair', repairShell, false);
        const el = this.overlay.querySelector<HTMLElement>('.maintenance')!;
        const panel = new RepairPanel(el, (_, revision, index) => {
          if (index === -1) return this.showWorkshop(done);
          if (revision !== board.revision) return;
          if (stepBoard(board, index) === 'done') {
            audio.sfx('ok');
            this.showWorkshop(done.add(kind), kind);
          } else panel.update(board);
        }, true);
        this.repairs = panel;
        panel.update(board);
      });
    }
    this.on('[data-act="back"]', () => this.showModes());
  }

  private showPassport() {
    const { passport, settings, routes } = saves.data;
    const count = stampCount(passport);
    this.open('help', `<div class="card passport">
      <div class="eyebrow">MOP-13 &nbsp; / &nbsp; Expediente de servicio</div>
      <h2>Pasaporte de la flota <span>${count} / ${totalStamps}</span></h2>
      <p>Consigue cada sello en un turno, a solas o en equipo. Llega a las 06:00 o ficha la salida en Zen o Infinito. Los sellos no caducan. Completa las cuatro parejas de puertas y termina el turno para guardar tu mejor tiempo por nave, en solitario o en equipo.</p>
      <div class="ports">${shipIds.map(id => `<button data-port="${id}" aria-pressed="${settings.ship === id}">
        <small>${fleet[id].number} · ${fleet[id].type}</small><strong>${fleet[id].name}</strong>
        ${stamps.map(s => `<span class="${(passport[id] ?? 0) & s.bit ? 'earned' : ''}">${(passport[id] ?? 0) & s.bit ? '✓' : '○'} ${s.title}</span>`).join('')}
        ${routes[id]?.solo ? `<small>Ruta en solitario · ${fmtTime(routes[id]!.solo!)}</small>` : ''}
        ${routes[id]?.team ? `<small>Ruta en equipo · ${fmtTime(routes[id]!.team!)}</small>` : ''}
        <em>${id === settings.ship ? 'Nave elegida' : 'Elegir nave'}</em></button>`).join('')}</div>
      ${archiveText(settings.ship,saves.data.workbench[settings.ship])}
      ${stamps.map(s => `<p><b>${s.title}</b> · ${s.goal}.</p>`).join('')}
      <div class="flight-log">${count === totalStamps ? 'Uniforme Eclipse desbloqueado' : `Uniforme Eclipse · Faltan ${totalStamps - count} de ${totalStamps} sellos`}</div>
      <div class="row-btns"><button class="primary" data-act="play">${count === totalStamps ? 'Abrir vestuario' : 'Volver al menú'}</button>
      <button data-act="back">Mi conserje</button></div></div>`);
    this.on('[data-port]', el => {
      settings.ship = shipStyle(el.dataset.port);
      saves.save();
      this.showPassport();
      this.overlay.querySelector<HTMLElement>('[aria-pressed=true]')?.focus({ preventScroll: true });
    });
    this.on('[data-act=play]', () => count === totalStamps ? this.showWardrobe() : this.showMenu());
    this.on('[data-act=back]', () => this.showProfile());
  }

  private showProfile() {
    const d = saves.data;
    const specOk = d.level >= 5;
    this.open('help', `<div class="card sub-menu"><h2>MI CONSERJE</h2>
      <p>Nivel ${d.level} · ${d.xp}/${saves.xpForLevel(d.level)} XP · ${d.shifts} turnos</p>
      <div class="menu-grid">
        <button data-act="shop">Taquilla de mejoras<small>${d.credits} créditos</small></button>
        <button data-act="wardrobe">Vestuario<small>Uniforme y casco</small></button>
        <button data-act="spec" ${specOk ? '' : 'disabled'}>Especialización<small>${specOk ? (d.spec ? SPECIALIZATIONS[d.spec].name : 'Sin elegir') : 'Nivel 5'}</small></button>
        <button data-act="secrets">Archivo secreto<small>${this.secretCount()} hallazgos</small></button>
        <button data-act="passport">Pasaporte de la flota<small>${stampCount(d.passport)} / ${totalStamps} sellos</small></button>
        <button data-act="badges">Logros<small>${d.achievements.length}/${Object.keys(ACHIEVEMENTS).length}</small></button>
      </div>
      <div class="row-btns"><button data-act="back">Volver</button></div></div>`);
    this.on('[data-act="shop"]', () => this.showShop());
    this.on('[data-act="wardrobe"]', () => this.showWardrobe());
    this.on('[data-act="spec"]', () => this.showSpecs());
    this.on('[data-act="secrets"]', () => this.showSecrets());
    this.on('[data-act="passport"]', () => this.showPassport());
    this.on('[data-act="badges"]', () => this.showBadges());
    this.on('[data-act="back"]', () => this.showMenu());
  }

  // ───────────────────────── multijugador ─────────────────────────

  private mpName(): string {
    try { return localStorage.getItem('mop13-mpname') || ''; } catch { return ''; }
  }

  private saveMpName(n: string) {
    try { localStorage.setItem('mop13-mpname', n); } catch { /* sin almacenamiento */ }
  }

  /** Pantalla para crear una sala o unirse con un código. */
  showMultiplayer(code = '', error = '') {
    if (!MP_AVAILABLE) {
      this.open('mp', `<div class="card mp"><h2>MULTIJUGADOR COOPERATIVO</h2>
        <p>El multijugador necesita el servidor (versión Hostinger).</p>
        <p style="color:var(--muted)">Esta versión es una página estática sin servidor. Publica el juego con el paquete de Node.js y comparte el enlace de tu dominio.</p>
        <div class="row-btns"><button class="primary" data-act="back">Volver</button></div></div>`);
      this.on('[data-act="back"]', () => this.showMenu());
      return;
    }
    if (steam) { this.showSteamRoom(error); return; }
    const name = this.mpName() || `MOP-${Math.floor(10 + Math.random() * 89)}`;
    this.open('mp', `<div class="card mp"><h2>MULTIJUGADOR COOPERATIVO</h2>
      <p style="color:var(--muted)">Hasta 4 conserjes en la misma nave. El anfitrión comparte el código y simula la nave. Toda la cuadrilla comparte los objetivos y los sellos.</p>
      ${DESKTOP ? `<p class="camera-tip">Servidor · ${esc(new URL(window.mopDesktop!.server).hostname)} · Micrófono opcional</p>` : ''}
      <div class="mp-row"><label>Tu nombre</label><input data-k="name" maxlength="16" value="${esc(name)}"></div>
      <div class="mp-cols">
        <div class="mp-box"><h3>CREAR SALA</h3><p>Serás el anfitrión: tu ordenador simula la nave.</p>
          <button class="primary" data-act="create">Crear sala</button></div>
        <div class="mp-box"><h3>UNIRSE</h3><p>Escribe el código que te han pasado.</p>
          <input class="mp-code" data-k="code" maxlength="5" placeholder="ABCDE" value="${esc(code)}" autocomplete="off" spellcheck="false">
          <button data-act="join">Unirse</button></div>
      </div>
      <div class="mp-status ${error ? 'err' : ''}" role="status" aria-live="polite" data-k="mpstatus">${esc(error)}</div>
      <div class="row-btns"><button data-act="back">Volver</button></div></div>`);
    const $ = (k: string) => this.overlay.querySelector<HTMLInputElement>(`[data-k="${k}"]`)!;
    const roomPanel = $('mpstatus');
    const status = (t: string, err = false) => {
      roomPanel.textContent = t;
      roomPanel.classList.toggle('err', err);
    };
    if (!error) {
      // El diagnóstico HTTP nunca impide probar WebSocket en un alojamiento con proxy.
      fetch(new URL('./mp/ice', location.href), { cache: 'no-store', signal: AbortSignal.timeout(4500) })
        .then(async r => { if (!r.ok || !Array.isArray((await r.json()).iceServers)) throw Error('relay'); })
        .catch(() => {
          if (roomPanel.isConnected && !roomPanel.textContent)
            status('El servicio de salas no responde. Puedes intentar conectar o volver al menú y jugar en solitario.', true);
        });
    }
    const getName = () => { const n = $('name').value.trim().slice(0, 16) || name; this.saveMpName(n); return n; };
    const busy = (b: boolean) => this.overlay.querySelectorAll('button').forEach((x) => ((x as HTMLButtonElement).disabled = b));
    $('code').addEventListener('input', () => { $('code').value = $('code').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
    this.on('[data-act="back"]', () => this.showMenu());
    this.on('[data-act="create"]', async () => {
      busy(true); status('Conectando con el servidor…');
      try { await this.handlers.mpCreate(getName()); } catch (e) { busy(false); status((e as Error).message || 'No se pudo crear la sala.', true); }
    });
    this.on('[data-act="join"]', async () => {
      const c = $('code').value.trim();
      if (c.length !== 5) { status('El código tiene 5 caracteres.', true); return; }
      busy(true); status('Buscando la sala…');
      try { await this.handlers.mpJoin(c, getName()); } catch (e) { busy(false); status((e as Error).message || 'No se pudo entrar.', true); }
    });
    if (code.length === 5) $('code').focus();
  }

  private showSteamRoom(error: string) {
    activity('menu');
    const invited = steam!.invited();
    this.open('mp', `<div class="card mp"><h2>CUADRILLA DE STEAM</h2>
      <p>Hasta cuatro conserjes en una sala privada. Solo se puede entrar por invitación.</p>
      <div class="mp-row"><label for="crew-name">Tu nombre</label><input id="crew-name" data-k="name" maxlength="16" value="MOP-${Math.floor(10+Math.random()*90)}"></div>
      <div class="mp-cols"><div class="mp-box"><h3>ANFITRIÓN</h3><p>Elige la nave y reúne a tus amigos.</p>
        <button class="primary" data-act="create">Crear sala privada</button></div>
        <div class="mp-box"><h3>INVITADO</h3><p>Acepta la invitación en Steam y confirma aquí.</p>
          <button data-act="join" ${invited ? '' : 'disabled'}>${invited ? 'Aceptar invitación' : 'Sin invitaciones'}</button>
        </div></div><div class="mp-status ${error ? 'err' : ''}" role="status">${esc(error)}</div>
        <div class="row-btns"><button data-act="back">Volver</button></div></div>`);
    this.on('[data-act=back]',()=>this.showMenu());
    this.on('[data-act=create], [data-act=join]',async el=>{
      const name = this.overlay.querySelector<HTMLInputElement>('[data-k=name]')!.value.trim() || 'Conserje';
      this.overlay.querySelectorAll('button').forEach(b=>b.disabled=true);
      this.overlay.querySelector('.mp-status')!.textContent='Conectando a Steam…';
      try {
        if (el.dataset.act==='create') await this.handlers.mpCreate(name);
        else await this.handlers.mpJoin('STEAM',name);
      } catch(e) { this.showSteamRoom((e as Error).message); }
    });
  }

  /** Sala de espera: código grande, enlace y lista de conserjes. */
  showLobby() {
    const s = mp.session;
    if (!s?.code) { this.showMultiplayer(); return; }
    const host = s.isHost;
    const peers = [...s.peers.values()].sort((a, b) => a.pid - b.pid);
    activity('lobby');
    const link = steam ? '' : shareLink(s.code);
    this.open('lobby', `<div class="card mp lobby"><h2>SALA DE CONSERJES</h2>
      ${steam ? `<p>Sala privada · Steam</p>${host ? '<button data-act="invite">Invitar amigos</button>' : ''}` : `<div class="mp-codebig" title="Código de la sala">${esc(s.code)}</div>
      <div class="mp-link"><input data-k="link" readonly value="${esc(link)}"><button data-act="copy">Copiar enlace</button></div>`}
      <h3>CONSERJES (${peers.length}/4)</h3>
      <ul class="mp-peers">${peers.map((p) => `<li data-pid="${p.pid}" class="${mp.voice?.speaking(p.pid) ? 'talk' : ''}"><i style="background:${esc(UNIFORM_COLORS[p.look?.uniform]?.top ?? '#ffcf33')}"></i>${esc(p.name)}${p.host ? ' <b>ANFITRIÓN</b>' : ''}${p.pid === s.pid ? ' <small>(tú)</small>' : ''}<span class="vstate">${this.peerVoiceTag(p.pid)}</span></li>`).join('')}</ul>
      ${steam ? '<p>Para hablar, utiliza el chat de voz de Steam.</p>' : `<div class="voice-box" data-voice>${this.voiceInner()}</div>`}
      ${host
        ? `<h3>MODO</h3><div class="mp-modes">
            <button class="primary" data-mode="historia">Historia · Noche ${saves.data.night}</button>
            <button data-mode="diaria">Guardia diaria · 3 min</button><button data-mode="infinito">Turno infinito</button><button data-mode="zen">Limpieza zen</button><button data-mode="caos">Modo caos</button><button data-act="coopchallenge">Desafíos</button></div>
            <p style="color:var(--muted)">Puedes empezar solo: quien se una después entrará directamente en la nave.</p>`
        : '<p class="mp-wait">Esperando a que el anfitrión empiece el turno…</p>'}
      <div class="row-btns"><button data-act="leave">Salir de la sala</button><button data-act="menu">Menú</button></div></div>`);
    this.on('[data-act=invite]',()=>steam?.send({t:'invite'}));
    this.on('[data-act="copy"]', () => {
      const inp = this.overlay.querySelector<HTMLInputElement>('[data-k="link"]')!;
      const done = () => this.toast('Enlace copiado. Pásaselo a tu tripulación.', 'task');
      try { navigator.clipboard.writeText(link).then(done, () => { inp.select(); document.execCommand('copy'); done(); }); }
      catch { inp.select(); document.execCommand('copy'); done(); }
    });
    this.on('[data-act=coopchallenge]', () => this.showChallenges('', () => this.showLobby()));
    this.on('[data-mode]', (el) => this.handlers.start(el.dataset.mode as StartMode, ''));
    this.on('[data-act="leave"]', () => this.handlers.leaveRoom());
    this.on('[data-act="menu"]', () => this.showMenu());
    this.bindVoice();
  }

  /** la lista de la sala cambia: si está abierta, se redibuja */
  onRoomChange() { if (this.modal === 'lobby') this.showLobby(); }

  // ───────────────────────── chat de voz ─────────────────────────

  private peerVoiceTag(pid: number): string {
    const v = mp.voice;
    if (!v) return '';
    if (pid === mp.session?.pid) return v.enabled ? (v.micOk ? (v.transmitting ? 'MIC' : 'SILENCIO') : 'ESCUCHA') : '';
    if (!v.members.has(pid)) return '';
    const st = v.linkState(pid);
    return st === 'conectado' ? 'VOZ' : st === 'sin conexión' ? 'SIN VOZ' : v.enabled ? '···' : 'EN VOZ';
  }

  /** contenido del panel de voz (sala de espera y pausa) */
  private voiceInner(): string {
    const v = mp.voice;
    if (!v) return '';
    if (!VoiceChat.supported) return '<h3>VOZ</h3><p class="vnote">Este navegador no permite el chat de voz.</p>';
    const set = v.settings;
    const others = [...v.links.values()];
    const status = !v.enabled
      ? 'Desactivado. Nadie te oye y tú no oyes a nadie.'
      : !v.micOk ? (v.micError || 'Solo escuchas.')
      : set.mode === 'ptt' ? (v.ptt ? 'Hablando…' : 'Mantén pulsada V (o el botón del micrófono) para hablar.')
      : v.muted ? 'Micrófono silenciado. Pulsa V para volver a hablar.' : 'Micrófono abierto. Pulsa V para silenciarlo.';
    const failed = others.some((l) => l.state === 'sin conexión');
    return `<h3>VOZ</h3>
      <div class="vrow">
        <button data-v="toggle" class="${v.enabled ? '' : 'primary'}">${v.enabled ? 'Salir del chat de voz' : 'Activar micrófono'}</button>
        ${v.enabled && !v.micOk && VoiceChat.secure ? '<button data-v="retry">Volver a pedir el micrófono</button>' : ''}
      </div>
      <p class="vnote ${v.enabled && !v.micOk ? 'warn' : ''}">${esc(status)}</p>
      ${!VoiceChat.secure ? '<p class="vnote warn">El navegador solo deja usar el micrófono en páginas HTTPS (o en localhost).</p>' : ''}
      <div class="vol vgrid">
        <span>Modo</span><select data-v="mode">
          <option value="open" ${set.mode === 'open' ? 'selected' : ''}>Micrófono abierto (V silencia)</option>
          <option value="ptt" ${set.mode === 'ptt' ? 'selected' : ''}>Pulsar V para hablar</option></select>
        <span>Volumen de voces</span><input type="range" min="0" max="1" step="0.05" value="${set.volume}" data-v="vol">
        <label class="chk"><input type="checkbox" data-v="prox" ${set.proximity ? 'checked' : ''}> Voz por proximidad: a quien está lejos en la nave se le oye más bajo</label>
      </div>
      ${v.enabled && others.length ? `<p class="vnote">Conexiones: ${others.map((l) => `${esc(mp.session?.peers.get(l.pid)?.name ?? '?')} · ${l.state}`).join(' · ')}</p>` : ''}
      ${failed ? '<p class="vnote warn">Alguna conexión directa ha fallado (redes muy cerradas). El servidor admite un TURN propio: mira el README.</p>' : ''}`;
  }

  private bindVoice() {
    const box = this.overlay.querySelector<HTMLElement>('[data-voice]');
    const v = mp.voice;
    if (!box || !v) return;
    box.querySelector('[data-v="toggle"]')?.addEventListener('click', () => { audio.sfx('click'); if (v.enabled) v.disable(); else void v.enable(); });
    box.querySelector('[data-v="retry"]')?.addEventListener('click', () => { audio.sfx('click'); void v.openMic(); });
    const mode = box.querySelector<HTMLSelectElement>('[data-v="mode"]');
    mode?.addEventListener('change', () => { v.settings.mode = mode.value as 'open' | 'ptt'; v.ptt = false; v.muted = false; v.saveSettings(); });
    const vol = box.querySelector<HTMLInputElement>('[data-v="vol"]');
    vol?.addEventListener('input', () => { v.settings.volume = parseFloat(vol.value); v.saveSettings(); });
    const prox = box.querySelector<HTMLInputElement>('[data-v="prox"]');
    prox?.addEventListener('change', () => { v.settings.proximity = prox.checked; v.saveSettings(); });
  }

  /** el estado del chat de voz cambió: se refresca el panel (sin tocar lo que se está arrastrando) */
  onVoiceChange() {
    this.renderMicButton();
    const box = this.overlay.querySelector<HTMLElement>('[data-voice]');
    // si el jugador está tocando un control del panel (deslizador, desplegable) no se redibuja bajo su dedo
    const busy = box?.contains(document.activeElement) && (document.activeElement as HTMLElement).tagName !== 'BUTTON';
    if (box && !busy) { box.innerHTML = this.voiceInner(); this.bindVoice(); }
    this.overlay.querySelectorAll<HTMLElement>('.mp-peers li[data-pid]').forEach((li) => {
      const tag = li.querySelector('.vstate');
      if (tag) tag.textContent = this.peerVoiceTag(Number(li.dataset.pid));
    });
  }

  /** quién está hablando ahora mismo */
  onVoiceLevels() {
    const v = mp.voice;
    this.overlay.querySelectorAll<HTMLElement>('.mp-peers li[data-pid]').forEach((li) => li.classList.toggle('talk', !!v?.speaking(Number(li.dataset.pid))));
    this.renderMicButton();
  }

  private renderMicButton() {
    const btn = this.$.mic;
    const v = mp.voice;
    const show = !!v && !!mp.session?.code && VoiceChat.supported && !!this.scene && this.scene.netRole !== 'solo';
    btn.classList.toggle('hidden', !show);
    if (!show || !v) return;
    const label = !v.enabled ? 'VOZ: NO' : !v.micOk ? 'SOLO ESCUCHAS' : v.settings.mode === 'ptt' ? (v.ptt ? 'HABLANDO' : 'MIC: MANTÉN V') : v.muted ? 'MIC SILENCIADO' : 'MIC ABIERTO';
    if (btn.textContent !== label) btn.textContent = label;
    btn.classList.toggle('on', v.transmitting);
    btn.classList.toggle('talk', !!mp.session && v.speaking(mp.session.pid));
  }

  private secretCount() {
    const s = saves.data.secrets;
    return s.notes.length + (s.socks ? 1 : 0) + (s.prophecies ? 1 : 0) + s.conspiracy.length + (s.eternalCleans ? 1 : 0) + (s.lockers ? 1 : 0);
  }

  /** Acceso a los desafíos de fauna. Solo se eligen fichas conocidas del juego. */
  showSharedChallenge(id: string) {
    const challenge = CHALLENGES.find(c => c.id === 'm_' + id);
    if (!challenge || !['ariete','ecos','coraza','cerco'].includes(id)) return;
    const profile = id === 'ariete' ? {
      specimen: 'ariete' as const, label: 'Ariete',
      tip: 'Mantén E junto a la pared marcada para fijar una placa. Tienes tres segundos para salir de la franja.',
      goal: 'Bloquea dos de las tres embestidas.',
    } : id === 'ecos' ? {
      specimen: 'rata' as const, label: 'Roedor de chatarra',
      tip: 'Coloca una trampa y corre junto a ella. Al ver el aro azul, deja libre el paso.',
      goal: 'Atrae y captura dos ratas por eco.',
    } : id === 'coraza' ? {
      specimen: 'centinela' as const, label: 'Centinela',
      tip: 'Toca PULSO en el reloj para abrir las placas. Cuando brillen en azul, usa la espuma.',
      goal: 'Dispersa a dos de las tres parejas.',
    } : {
      specimen: 'invasor' as const, label: 'Rasgador',
      tip: 'Acércate a uno de los dos y toca PULSO en el reloj. También sirve un impacto de espuma.',
      goal: 'Rompe dos de los tres cercos.',
    };
    const model: Exhibit = { ship:saves.data.settings.ship, specimen:profile.specimen };
    this.open('help', `<div class="card showroom encounter">
      <div class="eyebrow">MOP-13 &nbsp; / &nbsp; Desafío de fauna</div><h2>${esc(challenge.name)}</h2>
      <div class="wr"><div class="model-bay"><canvas class="preview" aria-label="${profile.label}"></canvas></div>
        <section><h3>${profile.label}</h3><p>${profile.tip}</p>
          <strong>${profile.goal}</strong>
          <p class="limit">Sobrevive al turno de 2 min 30 s.</p>
        </section></div>
      <div class="row-btns"><button class="primary" data-act="play">Jugar</button>
        <button data-act="back">Menú principal</button></div></div>`);
    this.on('[data-act=play]', () => this.handlers.start('desafio', this.seed, { challenge:challenge.id }));
    this.on('[data-act=back]', () => this.showMenu());
    this.clearPreview = showroom(this.overlay.querySelector<HTMLCanvasElement>('.preview')!, model, saves.data.settings.reduceFx);
  }

  showChallenges(seed = '', back: () => void = () => this.showModes()) {
    const done = new Set(saves.data.missionsDone);
    this.open('help', `<div class="card challenges"><h2>DESAFÍOS Y MISIONES</h2>
      <p style="color:var(--muted)">Llega a las 06:00 y cumple el objetivo del parte inicial. En equipo, el desafío cuenta para todos.</p>
      <div class="chal-grid">${CHALLENGES.map((c) => `<button class="chal ${done.has(`c_${c.id}`) ? 'done' : ''}" data-ch="${c.id}">
        <span class="n">${done.has(`c_${c.id}`) ? '✔ ' : ''}${esc(c.name)}</span><span class="d">${esc(c.desc)}</span>
        ${c.mission && MISSIONS[c.mission].boss ? '<span class="tag">JEFE</span>' : ''}</button>`).join('')}</div>
      <div class="row-btns"><button class="primary" data-act="back">Volver</button></div></div>`);
    this.on('[data-act="back"]', back);
    this.on('[data-ch]', (el) => this.handlers.start('desafio', seed, { challenge: el.dataset.ch }));
  }

private clearPreview?: () => void;

  showGraphicsError() {
    this.showHud(false);
    this.open('help', `<div class="card"><h2>No se pudo iniciar la vista 3D</h2>
      <p class="camera-tip">Cubierta 3D y POV requieren WebGL 2. Activa la aceleración gráfica o actualiza el controlador de tu tarjeta. Tu progreso se conserva.</p>
      <div class="row-btns"><button class="primary" data-act="back">Volver al menú</button></div></div>`);
    this.on('[data-act="back"]', () => this.handlers.toMenu());
  }

  private modelWindow(label: string) {
    return `<div class="model-bay">
      <canvas class="preview" aria-label="${label}"></canvas>
      <div class="turntable"><button data-rotate="-1" aria-label="Girar a la izquierda">↶</button>
      <button data-preview="zoom" aria-pressed="false">Detalle</button>
      <button data-preview="action" aria-pressed="false">Acción</button><button data-rotate="1" aria-label="Girar a la derecha">↷</button></div></div>`;
  }

  private showFleet() {
    const model: Exhibit = { ship: saves.data.settings.ship, specimen: 'invasor' };
    this.open('help', `<div class="card showroom fleet"><div class="eyebrow">MOP-13 &nbsp; / &nbsp; Operaciones</div><h2>Elegir nave</h2>
      <div class="wr">${this.modelWindow('Modelo tridimensional del espécimen')}
      <section><div class="ship-list">${shipIds.map(id => `<button data-ship="${id}">
        <i>${fleet[id].number}</i><span>${fleet[id].name}<small>${fleet[id].type}</small></span></button>`).join('')}</div>
        <h3 data-k="species"></h3><p data-k="log"></p>
        <div class="opts"><button data-specimen="invasor">Rasgador</button><button data-specimen="centinela">Centinela</button><button data-specimen="ariete">Ariete</button><button data-specimen="rata">Rata</button><button data-specimen="glorp">Glorp</button></div>
      </section></div>
      <div class="row-btns"><button class="primary" data-act="select">Elegir nave</button><button data-act="back">Cancelar</button></div></div>`);
    const refresh = () => {
      const current=fleet[model.ship];
      const sentinel=model.specimen==='centinela',ram=model.specimen==='ariete';
      this.overlay.querySelector<HTMLElement>('[data-k=species]')!.textContent=ram ? 'Ariete' : sentinel ? 'Centinela' : current.species;
      this.overlay.querySelector<HTMLElement>('[data-k=log]')!.textContent=ram ? 'Repliega la cresta antes de embestir. Usa la espuma para ganar cuatro segundos y fija la placa en la pared.' : sentinel ? 'Sus placas ámbar repelen la espuma. El pulso del radar las abre y deja al descubierto las branquias azules.' : current.log;
      this.overlay.querySelector<HTMLElement>('[data-preview=action]')!.textContent = ram ? 'Preparar carga' : sentinel ? 'Abrir placas' : 'Acción';
      this.overlay.querySelector<HTMLElement>('[data-act=select]')!.textContent='Embarcar en ' + current.name;
      this.overlay.querySelectorAll<HTMLElement>('[data-ship], [data-specimen]').forEach(el => {
        el.setAttribute('aria-pressed',String(el.dataset.ship === model.ship || el.dataset.specimen === model.specimen));
      });
    };
    this.on('[data-ship]', el => { model.ship=shipStyle(el.dataset.ship);refresh(); });
    this.on('[data-specimen]', el => { model.specimen=el.dataset.specimen as Exhibit['specimen'];refresh(); });
    this.on('[data-act=back]', () => this.showMenu());
    this.on('[data-act=select]', () => {
      saves.data.settings.ship=model.ship;
      saves.save();
      this.showMenu();
    });
    this.clearPreview = showroom(this.overlay.querySelector<HTMLCanvasElement>('.preview')!, model, saves.data.settings.reduceFx);
    refresh();
    this.overlay.querySelector<HTMLElement>('[data-ship][aria-pressed=true]')?.focus({preventScroll:true});
  }

  showWardrobe() {
    const d = saves.data;
    const model = {ship:d.settings.ship,...d.look};
    this.open('help', `<div class="card wardrobe showroom">
      <div class="eyebrow">MOP-13 &nbsp; / &nbsp; Equipo personal</div><h2>Vestuario</h2>
      <div class="wr">${this.modelWindow('Uniforme y casco de tu conserje en 3D')}
        <section>
          <h3>Uniforme</h3>
          <div class="opts swatches">${Object.entries(UNIFORM_COLORS).map(([id,u])=>{
            const level = UNIFORM_LEVEL[id] ?? 1;
            const lock = id === 'eclipse' && stampCount(d.passport) < totalStamps ? ` · ${totalStamps} sellos` : level > d.level ? ` · Nv. ${level}` : '';
            return `<button data-u="${id}" ${lock ? 'disabled' : ''}><i style="background:${u.top}"></i>${esc(u.label)}${lock}</button>`;
          }).join('')}</div>
          <h3>Casco y accesorios</h3>
          <div class="opts">${HATS.map(h=>`<button data-h="${h.id}" ${h.level>d.level?'disabled':''}>${esc(h.name)}${h.level>d.level?` · Nv. ${h.level}`:''}</button>`).join('')}</div>
        </section></div>
      <div class="row-btns"><button class="primary" data-act="save">Guardar y volver</button><button data-act="back">Cancelar</button></div></div>`);
    const refresh = () => this.overlay.querySelectorAll<HTMLElement>('[data-u], [data-h]').forEach(el => {
      el.setAttribute('aria-pressed',String(el.dataset.u === model.uniform || el.dataset.h === model.hat));
    });
    this.on('[data-u]',el=>{model.uniform=el.dataset.u!;refresh();});
    this.on('[data-h]',el=>{model.hat=el.dataset.h as HatStyle;refresh();});
    this.on('[data-act=back]', () => this.showProfile());
    this.on('[data-act=save]', () => {
      d.look = {uniform:model.uniform,hat:model.hat};
      saves.save();
      audio.sfx('coin');
      this.handlers.toMenu();
    });
    this.clearPreview = showroom(this.overlay.querySelector<HTMLCanvasElement>('.preview')!, model, d.settings.reduceFx);
    refresh();
    this.overlay.querySelector<HTMLElement>('[data-u][aria-pressed=true]')?.focus({preventScroll:true});
  }

  showSpecs() {
    const d = saves.data;
    this.open('help', `<div class="card"><h2>ESPECIALIZACIÓN</h2>
      <p style="color:var(--muted)">A partir del nivel 5, MOP-13 puede especializarse. Puedes cambiarla entre turnos.</p>
      ${(Object.keys(SPECIALIZATIONS) as SpecId[]).map((id) => `<div class="up spec ${d.spec === id ? 'on' : ''}"><div><span class="n">${esc(SPECIALIZATIONS[id].name)}</span>
        <div class="d">${esc(SPECIALIZATIONS[id].desc)}</div></div><button data-spec="${id}" ${d.spec === id ? 'disabled' : ''}>${d.spec === id ? 'ACTIVA' : 'ELEGIR'}</button></div>`).join('')}
      <div class="row-btns"><button class="primary" data-act="back">Volver</button>${d.spec ? '<button data-act="none">Sin especialización</button>' : ''}</div></div>`);
    this.on('[data-spec]', (el) => { d.spec = el.dataset.spec as SpecId; saves.save(); audio.sfx('coin'); this.showSpecs(); });
    this.on('[data-act="none"]', () => { d.spec = null; saves.save(); this.showSpecs(); });
    this.on('[data-act="back"]', () => this.showProfile());
  }

  showSecrets() {
    const s = saves.data.secrets;
    const notes = NOTES.map((n, i) => s.notes.includes(i) ? `<p class="note">📄 ${esc(n)}</p>` : `<p class="note locked">📄 ??? — nota sin encontrar</p>`).join('');
    const consp = CLORO.conspiracy.map((c, i) => s.conspiracy.includes(i) ? `<p class="note">📡 ${esc(c)}</p>` : '<p class="note locked">📡 ??? — transmisión interceptada</p>').join('');
    this.open('help', `<div class="card secrets"><h2>ARCHIVO SECRETO DE MOP-13</h2>
      <p style="color:var(--muted)">Cosas que la Corporación preferiría que no supieras. Se encuentran limpiando, mirando donde no se debe y desobedeciendo con educación.</p>
      <div class="sec-stats">
        <span>🧦 Calcetines misteriosos <b>${s.socks}</b></span>
        <span>🚽 Profecías del inodoro <b>${s.prophecies}</b></span>
        <span>♾ Mancha Eterna limpiada <b>${s.eternalCleans}</b></span>
        <span>🔒 Taquilla de MOP-1 <b>${s.lockers ? 'abierta' : 'sin encontrar'}</b></span>
      </div>
      <h3>NOTAS BAJO LA SUCIEDAD (${s.notes.length}/${NOTES.length})</h3>${notes}
      <h3>MENSAJES DE CL-0R0 QUE NO DEBERÍAS HABER OÍDO (${s.conspiracy.length}/${CLORO.conspiracy.length})</h3>${consp}
      <div class="row-btns"><button class="primary" data-act="back">Volver</button></div></div>`);
    this.on('[data-act="back"]', () => this.showProfile());
  }

  showOptions(back: () => void) {
    const s = saves.data.settings;
    this.open('help', `<div class="card options" style="max-width:560px"><h2>OPCIONES</h2>
      ${this.volumeControls()}
      <div class="vol">
        <label for="uiscale">Tamaño de la interfaz</label><input id="uiscale" type="range" min="0.8" max="1.4" step="0.05" value="${s.uiScale}" data-k="uiscale">
        <label for="viewsel">Cámara de juego</label><select data-k="viewsel" id="viewsel">
          <option value="deck" ${s.view === 'deck' ? 'selected' : ''}>Cubierta 3D</option>
          <option value="pov" ${s.view === 'pov' ? 'selected' : ''}>POV · Primera persona</option></select>
        <small class="view-note" data-k="viewnote" role="status"></small>
        <label for="touchsel">Controles táctiles</label><select id="touchsel" data-k="touchsel">
          <option value="auto" ${s.touch === 'auto' ? 'selected' : ''}>Automático</option>
          <option value="on" ${s.touch === 'on' ? 'selected' : ''}>Siempre</option>
          <option value="off" ${s.touch === 'off' ? 'selected' : ''}>Nunca</option></select>
        <label class="chk"><input type="checkbox" data-k="mobileauto" ${s.mobileAuto ? 'checked' : ''} ${s.lightMode ? 'disabled' : ''}> Ajustar la calidad 3D al rendimiento del móvil desde el próximo turno</label>
        <label class="chk"><input type="checkbox" data-k="lightmode" ${s.lightMode ? 'checked' : ''}> Modo ligero · menos resolución y reflejos desde el próximo turno</label>
        <label class="chk"><input type="checkbox" data-k="autopause" ${s.autoPause ? 'checked' : ''}> Pausar al cambiar de ventana o pestaña</label>
      </div>
      <div class="row-btns"><button class="primary" data-act="back">Volver</button><button data-act="reset">Borrar partida guardada</button></div></div>`);
    this.bindVolume();
    const ui = this.overlay.querySelector<HTMLInputElement>('[data-k="uiscale"]')!;
    ui.addEventListener('input', () => { s.uiScale = parseFloat(ui.value); saves.save(); this.applySettings(); });
    const lite = this.overlay.querySelector<HTMLInputElement>('[data-k="lightmode"]')!;
    const adaptive = this.overlay.querySelector<HTMLInputElement>('[data-k="mobileauto"]')!;
    adaptive.addEventListener('change', () => { s.mobileAuto = adaptive.checked; saves.save(); });
    lite.addEventListener('change', () => { s.lightMode = lite.checked; adaptive.disabled = lite.checked; saves.save(); });
    const ts = this.overlay.querySelector<HTMLSelectElement>('[data-k="touchsel"]')!;
    ts.addEventListener('change', () => { s.touch = ts.value as 'auto' | 'on' | 'off'; saves.save(); this.applySettings(); });
    const vs = this.overlay.querySelector<HTMLSelectElement>('[data-k="viewsel"]')!;
    vs.addEventListener('change', () => {
      s.view = cameraView(vs.value);
      s.viewSet = true;
      saves.save();
      // se aplica al reiniciar la escena (en partida, al empezar el siguiente turno)
      if (this.inGame()) {
        this.overlay.querySelector<HTMLElement>('[data-k="viewnote"]')!.textContent = 'La cámara se aplicará en el próximo turno.';
      }
    });
    const ap = this.overlay.querySelector<HTMLInputElement>('[data-k="autopause"]')!;
    ap.addEventListener('change', () => { s.autoPause = ap.checked; saves.save(); });
    this.on('[data-act="back"]', back);
    this.on('[data-act="reset"]', (el) => {
      if (el.dataset.confirm) {
        saves.reset();
        this.seed = '';
        this.applySettings();
        const { master, music, sfx } = saves.data.settings;
        audio.setVolumes({ master, music, sfx });
        this.handlers.toMenu();
        return;
      }
      el.dataset.confirm = '1';
      el.textContent = '¿Seguro? Pulsa otra vez para borrarlo todo';
    });
  }

  showBadges() {
    const got = new Set(saves.data.achievements);
    this.open('help', `<div class="card"><h2>LOGROS</h2>
      ${steam ? '<button data-act="steam-badges">Ver logros en Steam</button>' : ''}
      ${Object.entries(ACHIEVEMENTS).map(([id, a]) => `<p style="opacity:${got.has(id) ? 1 : 0.45}">${got.has(id) ? '🏆' : '·'} <b>${esc(a.name)}</b> — ${esc(a.desc)}</p>`).join('')}
      <div class="row-btns"><button class="primary" data-act="back">Volver</button></div></div>`);
    this.on('[data-act=steam-badges]',()=>steam?.send({t:'achievements'}));
    this.on('[data-act="back"]', () => this.showProfile());
  }

  showHelp(back: () => void) {
    this.open('help', `<div class="card help"><h2>CÓMO SE JUEGA</h2>
      <p>Eres MOP-13, conserje de tercera en la USC Desastre. La tripulación se encarga de las emergencias: seguridad dispara, ingeniería repara, la médica reanima. Tú limpias lo que dejan. Y a veces echas una mano.</p>
      <h3>CONTROLES</h3>
      <ul>
        <li><kbd>WASD</kbd>/<kbd>FLECHAS</kbd> moverse · <kbd>SHIFT</kbd> correr (gasta resistencia y resbalas más)</li>
        <li><kbd>CLIC IZQ.</kbd> o <kbd>ESPACIO</kbd> usar herramienta (apunta con el ratón)</li>
        <li>Pulsa <kbd>E</kbd> en una avería para abrir su panel. Acciona las piezas con un clic, un toque o su número. «Activar guía» marca el siguiente paso. Sal con Esc o B. El turno sigue en marcha.</li>
        <li>Mantén <kbd>E</kbd> para reanimar, recoger cuerpos, vaciar papeleras o bloquear puertas.</li>
        <li><kbd>C</kbd> alterna Cubierta 3D y POV. En 3D, usa la rueda para acercar la cámara. En POV, gira con las flechas o haz clic para mirar con el ratón. Esc libera el cursor.</li>
        <li><kbd>Q</kbd> / <kbd>1</kbd>–<kbd>8</kbd> cambiar herramienta · <kbd>TAB</kbd> tareas · <kbd>M</kbd> mapa · <kbd>ESC</kbd> pausa</li>
        <li>En móvil: joystick izquierdo para moverte, derecho para apuntar y usar, botón <kbd>E</kbd> para interactuar.</li>
      </ul>
      <h3>MANDO</h3>
      <p>Palanca izquierda para moverte y derecha para mirar o apuntar. Usa LT para correr, RT o X para limpiar y A para interactuar. Cambia de herramienta con LB y RB, y de cámara con Y. Abre el mapa con Vista, las tareas con ↑ y la pausa con Menú.</p>
      <p>En los menús, usa la cruceta para moverte y ajustar valores, A para aceptar y B para volver. LB y RB recorren las opciones en orden. La palanca derecha desplaza el texto.</p>
      <h3>HERRAMIENTAS</h3>
      <ul>
        <li><b>Fregona</b>: limpia casi todo. Acláralo en la Estación del conserje. Deja el suelo mojado… también para los alienígenas.</li>
        <li><b>Espuma</b> apaga incendios, enfría equipos y sella fugas e inodoros. También inmoviliza criaturas.</li>
        <li><b>Aspiradora</b>: sólidos, ratas, insectos y criaturas aturdidas. Los líquidos la averían.</li>
        <li><b>Desinfectante</b> (nivel 2): moho, esporas, mocos y vómito. Cura a los infectados.</li>
        <li><b>Criogenia</b> (nivel 3): congela charcos, tuberías y criaturas. El hielo se derrite.</li>
        <li><b>Trampas</b> y <b>dron</b>: colócalos y deja que trabajen por ti.</li>
      </ul>
      <h3>RADAR DE RESIDUOS</h3>
      <p>Pulsa E, A en el mando o el botón de interacción junto a una avería para abrir su panel. Ajusta la presión del inodoro, gira los contactos, alinea las válvulas, fija el parche o equilibra el reactor. Puedes activar la guía para ver el siguiente paso. El turno sigue en marcha. Esc o B te permite salir.</p>
      <p>En gravedad cero flotan también la tripulación, los bichos y los drones. Frena con impulsos cortos en sentido contrario y aléjate de las brechas. Si falla el generador, repara el panel del puente. En la misión Gravedad cero dura todo el turno.</p>
      <p>Pulsa G, la derecha de la cruceta o el reloj para iluminar los residuos cercanos. El azul indica manchas, el ámbar con una barra indica sólidos y la cruz roja marca peligros eléctricos o corrosivos. Se recarga en nueve segundos.</p>
      <p>Para atraer una rata, coloca una trampa y corre a dos casillas o menos. Al encenderse el aro azul, deja libre la trampa. El eco dura siete segundos. Recupera la trampa con E después de la captura. Sin gravedad no hay pisadas.</p>
      <p>Los Centinelas tienen placas ámbar. Usa el radar cerca de uno para abrirlas. Cuando veas el azul, rocía a uno con espuma antes de que termine la cuenta de cierre.</p>
      <p>En un cerco, los Rasgadores se separan. El reloj marca los segundos que quedan. Acércate a uno a menos de cuatro casillas con la línea de visión despejada. Cuando aparezca PULSO, toca el reloj o pulsa G. Si se está recargando, usa la espuma.</p>
      <p>Una sobrecarga en cadena calienta un equipo conectado a un panel averiado. Reparar el panel también salva el equipo. La espuma lo enfría y deja el panel para después.</p>
      <h3>RACHAS Y PRIMAS</h3>
      <p>Encadena cuatro residuos con un máximo de 12 segundos entre ellos. Espera 9 segundos para cobrar 12 CR o pulsa F, B en el mando o el aviso para triplicar la prima. Entrará una plaga y tendrás 45 segundos para retirar otros seis residuos. Solo arriesgas esa prima. Hay dos oportunidades por turno y las decide el anfitrión. Las huellas, la espuma, el hielo y el agua no cuentan. En Zen no hay primas.</p>
      <h3>PACTOS Y CAJA NEGRA</h3>
      <p>La Turbina alarga el alcance de la fregona y la aspiradora. El Filtro reduce la saturación y el llenado del depósito. Doble núcleo combina ambas ventajas. El módulo elegido ya funciona al fichar.</p>
      <p>Completa el objetivo para ganar un favor y termina el turno para mejorar el módulo de esa nave hasta el nivel III. Cada sala diferente cuenta al retirar un residuo válido. Los mismos residuos sirven para las puertas.</p>
      <p>Si cruje el casco, busca la fisura ámbar y aprieta los pernos. Pulsa G o toca el reloj en esa sala para ganar 10 segundos una vez. Muévete después del pulso. Algunas criaturas investigan el lugar del eco.</p>
      <p>El mapa indica los ecos de la caja negra. Activa el radar en las dos salas por orden para recuperar una grabación. Puedes releerla en el pasaporte al terminar. Completar un pacto garantiza la próxima señal si quedan grabaciones. Prueba la semilla ECO13. La guardia diaria mantiene el equipo fijo.</p>
      <h3>PUERTAS GEMELAS</h3>
      <p>Las dos salas que se miran desde el pasillo comparten un circuito. Retira dos residuos en cada una o recoge el último que quede. Se encienden dos luces por puerta. No cuentan las obras de arte, la espuma, el hielo ni las huellas y el agua que aparecen después de empezar.</p>
      <p>Elige dónde terminar. Arriba ganas Turbo para fregar y aspirar más rápido y con más alcance. La fregona deja de saturarse. El depósito de la aspiradora puede llenarse y los líquidos siguen siendo peligrosos. Abajo ganas Agarre para correr sin cansarte ni resbalar. Toda la cuadrilla recibe ${BOOST_SECONDS} segundos por pareja, una vez por turno. Consulta el mapa para elegir la ruta.</p>
      <h3>GUARDIA DIARIA</h3>
      <p>La guardia diaria cambia a las 00:00 UTC. Cada residuo suma 10 puntos, cada punto de limpieza 2, cada tarea 75 y cada prima triplicada 120. La mejor racha se multiplica por 15. Termina los tres minutos para guardar la puntuación del equipo.</p>
      <h3>CONSEJOS</h3>
      <ul>
        <li>Si alguien muere, recoge el cuerpo con [E] y llévalo a la cápsula médica de la enfermería. No, por el vertedero no.</li>
        <li>El agua cerca de un panel provoca cortocircuitos. El aceite y la basura arden.</li>
        <li>Las alertas muestran quién las está atendiendo. Si nadie puede, te toca.</li>
        <li>Desde la mesa holográfica del puente puedes bloquear salas, inundarlas de espuma o purgar la ventilación.</li>
        <li>Haz clic en una alerta para marcarla como prioridad y verás una flecha hacia ella.</li>
      </ul>
      <div class="row-btns"><button class="primary" data-act="back">Volver</button></div></div>`);
    this.on('[data-act="back"]', back);
  }

  showShop(back: () => void = () => this.showProfile()) {
    const d = saves.data;
    const render = () => {
      this.open('shop', `<div class="card shop"><h2>TAQUILLA DE MEJORAS</h2>
        <div class="wallet">CRÉDITOS DISPONIBLES: ${d.credits} · NIVEL ${d.level}</div>
        ${UPGRADES.map((u) => {
          const lv = d.upgrades[u.id] ?? 0;
          const max = lv >= u.costs.length;
          const cost = max ? 0 : u.costs[lv];
          const locked = (u.minLevel ?? 1) > d.level;
          return `<div class="up"><div><span class="n">${esc(u.name)}</span><span class="br">${u.branch.toUpperCase()}</span>
            <div class="d">${esc(u.desc)}</div><div class="lv">NIVEL ${lv}/${u.costs.length}${locked ? ` · REQUIERE NIVEL ${u.minLevel}` : ''}</div></div>
            <button data-buy="${u.id}" ${max || locked || d.credits < cost ? 'disabled' : ''}>${max ? 'MÁXIMO' : `${cost} CR`}</button></div>`;
        }).join('')}
        <div class="row-btns"><button class="primary" data-act="back">Volver</button></div></div>`);
      this.on('[data-act="back"]', back);
      this.on('[data-buy]', (el) => {
        const u = UPGRADES.find((x) => x.id === el.dataset.buy)!;
        const lv = d.upgrades[u.id] ?? 0;
        const cost = u.costs[lv];
        if (cost === undefined || d.credits < cost || (u.minLevel ?? 1) > d.level) return;
        d.credits -= cost;
        d.upgrades[u.id] = lv + 1;
        saves.save();
        audio.sfx('coin');
        render();
      });
    };
    render();
  }

  showBriefing(title: string, memo: string, tasks: Task[], onStart: () => void) {
    this.open('brief', `<div class="card brief"><h2>${esc(title)}</h2>
      <div class="eyebrow">${fleet[this.scene!.shipStyle].name} &nbsp; / &nbsp; ${fleet[this.scene!.shipStyle].type}</div>
      <div class="flight-log"><b>Pasaporte · ${stampCount(saves.data.passport)}/${totalStamps}</b> ${nextGoal(saves.data.passport, this.scene!.shipStyle, this.scene!.cfg.mode === 'zen')}</div>
      ${watchBrief(this.scene!)}
      ${this.scene!.cfg.mode === 'historia' && this.scene!.netRole !== 'client' ? `<div class="flight-log route-choice">
        <label for="duty">Prioridad de esta noche</label>
        <select id="duty">
          <option value="taller">Astillero · reduce el desgaste</option>
          <option value="rescate">Rescate · un favor extra</option>
          <option value="ciencia">Investigación · dos trampas extra</option>
        </select>
        <span>Desgaste ${this.scene!.logbook.before.wear} % · ${this.scene!.logbook.before.faults.length} soportes pendientes · ${this.scene!.logbook.before.endings.length}/5 finales</span>
      </div>` : ''}
      <div class="memo"><div class="hdr"><span>MEMORÁNDUM INTERNO · CL-0R0</span><span>CONFIDENCIAL</span></div>
        <p>${esc(memo)}</p>
        <p><b>Tareas asignadas:</b></p>
        <ul>${tasks.map((t) => `<li>${esc(t.title)}</li>`).join('')}</ul>
      </div>
      <details class="watch-guide"><summary>Controles, rachas y puertas gemelas</summary>
      ${this.scene?.deck ? `<p class="camera-tip">${this.scene.deck.pov
        ? this.touch.enabled ? 'POV · Palanca derecha para mirar y botón USAR para limpiar.' : 'POV · Clic para capturar el ratón. Gira con el ratón o con las flechas. Esc libera el cursor.'
        : 'Cubierta 3D · Rueda del ratón para acercar o alejar la cámara.'} Cambia la cámara con C o desde la pausa.</p>`
        : ''}
      <div class="controls">
        ${this.touch.enabled ? `<div>Palanca izquierda para moverte</div>
        <div>${this.scene?.deck?.pov ? 'Palanca derecha para mirar' : 'Palanca derecha para apuntar y usar'}</div>
        <div>Pulsa <kbd>E</kbd> para reparar. Mantén para otras tareas.</div>
        <div>Pulsa <kbd>⟳</kbd> para cambiar de herramienta</div>` :
        `<div><kbd>WASD</kbd> moverse · <kbd>SHIFT</kbd> correr</div>
        <div><kbd>CLIC</kbd>/<kbd>ESPACIO</kbd> usar herramienta</div>
        <div><kbd>E</kbd> reparar · mantener para otras tareas</div>
        <div><kbd>Q</kbd> <kbd>1</kbd>–<kbd>8</kbd> herramienta</div>
        <div><kbd>TAB</kbd> tareas · <kbd>M</kbd> mapa · <kbd>G</kbd> radar</div>
        <div><kbd>ESC</kbd> pausa</div>`}
      </div>
      ${this.scene?.rules.has('zen') ? '' : '<p class="bonus-tip">Encadena 4 residuos en intervalos de 12 s. Cobra 12 CR o arriesga la prima ante una plaga y limpia 6 más en 45 s por 36 CR.</p>'}
      <p class="bonus-tip"><b>Puertas gemelas</b> · Limpia dos residuos o el último en cada sala enfrentada. Termina arriba para ganar Turbo o abajo para ganar Agarre. Consulta el mapa.</p>
      <p class="pad-keys">A Interactuar · RT Usar · LT Correr · LB / RB Herramientas · Y Cámara · Menú Pausa</p>
      </details>${steam || !MP_AVAILABLE ? '' : pilot(this.scene!)}
      <div class="row-btns"><button class="primary" data-act="go">Fichar y empezar el turno</button></div>
      <div class="launch-status" role="status"><span></span><progress max="100"></progress></div></div>`);
    const watch = this.scene!.watch;
    const { deck, shipStyle } = this.scene!;
    const status = this.overlay.querySelector<HTMLElement>('.launch-status')!;
    const label = status.querySelector('span')!;
    const bar = status.querySelector('progress')!;
    const prepare = () => {
      const show = () => {
        const step = deck?.stage ?? 'cargo';
        const percent = Math.floor(library.progress(shipStyle) * 100);
        const text = step === 'cargo' ? 'Modelos y texturas · ' + percent + ' %'
          : step === 'light' ? 'Preparando luces y materiales'
          : step === 'deck' ? 'Abriendo la cubierta' : 'Cubierta lista';
        if (label.textContent !== text) label.textContent = text;
        if (step === 'cargo' || step === 'ready') bar.value = step === 'ready' ? 100 : percent;
        else bar.removeAttribute('value');
      };
      show();
      const timer = setInterval(show, 120);
      return (deck?.prepare() ?? library.ready(shipStyle)).then(show, error => {
        label.textContent = 'Carga interrumpida · Pulsa Fichar para reintentar';
        throw error;
      }).finally(() => clearInterval(timer));
    };
    let task: Promise<void> | null = prepare();
    task.catch(() => { task = null; });
    const clearPilot = bindPilot(this.overlay);
    this.on('[data-rig]',el=>{
      watch.select(el.dataset.rig as Build);
      for(const b of this.overlay.querySelectorAll<HTMLElement>('[data-rig]'))
        b.setAttribute('aria-pressed',String(b.dataset.rig===watch.data.build));
    });
    this.overlay.querySelector<HTMLElement>('[data-act="go"]')?.focus({preventScroll:true});
    this.on('[data-act="go"]', () => {
      const field = this.overlay.querySelector<HTMLInputElement>('[data-pass]');
      const pass = field?.value.trim() ?? '';
      if (field && pass && !validPass(pass)) {
        field.value = '';
        field.dispatchEvent(new Event('input'));
        field.focus();
        field.setCustomValidity('Usa un pase de prueba de al menos 16 caracteres o deja el campo vacío.');
        field.reportValidity();
        return;
      }
      const begin = () => {
        const duty = this.overlay.querySelector<HTMLSelectElement>('#duty')?.value;
        if (duty) this.scene!.logbook.priority = duty as Priority;
        watch.begin(steam ? '' : pass);
        clearPilot?.();
        this.close(); onStart();
      };
      if (deck?.stage === 'ready') return begin();
      // Con una conexión lenta el turno espera a los modelos: el reloj no corre mientras tanto.
      const button = this.overlay.querySelector<HTMLButtonElement>('[data-act="go"]')!;
      const text = button.textContent;
      button.disabled = true;
      button.textContent = 'Preparando el turno…';
      status.scrollIntoView({ block: 'nearest' });
      (task ??= prepare()).then(
        () => { if (button.isConnected) begin(); },
        () => {
          task = null;
          if (!button.isConnected) return;
          button.disabled = false;
          button.textContent = text;
          this.toast('No se han podido descargar los modelos de la nave. Revisa la conexión y vuelve a intentarlo.', 'alarm');
        },
      );
    });
  }

  showPause() {
    const sc = this.scene;
    if (!sc) return;
    const guest = sc.netRole === 'client';
    const stats = sc.deck?.pauseStats();
    const rate = (name: string, values: NonNullable<typeof stats>['deck']) => values
      ? '<li><b>' + name + '</b> · ' + values.fps.toLocaleString('es-ES') + ' FPS · P95 ' + values.p95 + ' ms · ' +
        values.slow + ' de ' + values.count + ' intervalos superan 50 ms</li>'
      : '<li><b>' + name + '</b> · Faltan imágenes para medir</li>';
    this.open('pause', `<div class="card" style="max-width:520px"><h2>PAUSA</h2>
      <p>Semilla de esta nave: <b style="color:var(--yellow)">${esc(sc.cfg.seed)}</b> · Favores restantes: ${sc.favors}</p>
      ${sc.netRole !== 'solo' ? `<p style="color:var(--yellow)">Sala ${esc(mp.session?.code ?? '')}: la nave no se detiene mientras estás en pausa.</p>` : ''}
      ${sc.netRole !== 'solo' && mp.voice ? `<div class="voice-box" data-voice>${this.voiceInner()}</div>` : ''}
      ${this.volumeControls()}
      <div class="row-btns">
        <button class="primary" data-act="resume">Continuar</button>
        <button data-act="help">Controles</button>
        ${sc.deck ? `<button data-act="camera">${sc.deck.pov ? 'Cubierta 3D' : 'Primera persona'}</button>` : ''}
        <button data-act="options">Opciones</button>
        ${guest ? '' : '<button data-act="restart">Reiniciar turno</button>'}
        <button data-act="quit">${guest ? 'Salir de la sala' : sc.cfg.duration ? 'Abandonar el turno' : 'Fichar la salida'}</button>
      </div>
      ${stats ? `<details class="cadence"><summary>Rendimiento</summary>
        <ul>${rate('Cubierta 3D', stats.deck)}${rate('POV', stats.pov)}</ul>
        <p>Texturas ${stats.compressed ? 'KTX2' : 'WebP'} · Últimos 240 intervalos por cámara como máximo. El 95 % duró lo indicado en P95 o menos. Un valor bajo indica mayor fluidez.</p>
        <button data-act="measure">Preparar informe local</button>
        <textarea data-perf hidden readonly rows="6" aria-label="Informe de rendimiento"></textarea>
        <p>Incluye el renderizador que identifica el navegador. Solo se muestra en este dispositivo.</p>
      </details>` : ''}</div>`);
    this.bindVolume();
    this.bindVoice();
    this.on('[data-act="measure"]', async button => {
      const area = this.overlay.querySelector<HTMLTextAreaElement>('[data-perf]');
      if (!area || !sc.deck || !stats) return;
      if (area.hidden) {
        const {renderer, width, height} = sc.deck.displayInfo();
        const line = (name:string, data:typeof stats.deck) => name + ' · ' + (data
          ? data.fps + ' FPS · P95 ' + data.p95 + ' ms · ' + data.slow + '/' + data.count + ' por encima de 50 ms'
          : 'faltan muestras');
        area.value = ['MOP-13 · ' + sc.shipStyle + ' · ' + sc.cfg.mode + ' · ' + sc.netRole,
          'WebGL 2 · ' + renderer, width + '×' + height + ' px · ' + (sc.deck.lightMode ? 'Ligero · ' : sc.deck.adaptive.status + ' · ') + (stats.compressed ? 'KTX2' : 'WebP'),
          line('Cubierta 3D', stats.deck), line('POV', stats.pov),
          'Memoria JS · ' + ((performance as Performance & {memory?: {usedJSHeapSize: number}}).memory
            ? Math.round((performance as any).memory.usedJSHeapSize / 1048576) + ' MiB' : 'no disponible'),
          'Tiempo de turno · ' + Math.floor(sc.t) + ' s · ' + sc.players.length + ' en la nave'].join('\n');
        area.hidden = false;
        button.textContent = 'Copiar informe';
        area.scrollIntoView({block:'nearest'});
      } else {
        try {
          await navigator.clipboard.writeText(area.value);
          button.textContent = 'Informe copiado';
        } catch {
          area.focus();
          area.select();
          button.textContent = 'Seleccionado para copiar';
        }
      }
    });
    this.on('[data-act="camera"]', () => { sc.deck?.toggle(); this.close(); sc.setPaused(false); });
    this.on('[data-act="resume"]', () => { this.close(); sc.setPaused(false); });
    this.on('[data-act="help"]', () => this.showHelp(() => this.showPause()));
    this.on('[data-act="options"]', () => this.showOptions(() => this.showPause()));
    this.on('[data-act="restart"]', () => { this.close(); sc.restartShift(); });
    this.on('[data-act="quit"]', () => { this.close(); sc.setPaused(false); if (guest) this.handlers.leaveRoom(); else sc.endShift('quit'); });
  }

  showShipPanel() {
    const sc = this.scene;
    if (!sc || this.modal) return;
    sc.setPaused(true);
    const render = () => {
      const rooms = sc.map.rooms.filter((r) => r.id !== 'pasillo');
      this.open('ship', `<div class="card shippanel"><h2>PANEL DE CONTROL DE LA NAVE</h2>
        <p>Energía ${Math.round(sc.ship.power)} % · Oxígeno ${Math.round(sc.ship.oxygen)} % · Gravedad ${sc.ship.gravity ? 'ACTIVA' : 'DESACTIVADA'} · Contagio ${Math.round(sc.disease.globalContam())} %</p>
        <div class="rooms">${rooms.map((r) => {
          const locked = r.doors.length > 0 && r.doors.every((d) => d.locked);
          const threat = sc.emerg.roomThreat(r.id);
          const fires = sc.emerg.roomFireCount(r.id);
          const contam = Math.round(sc.disease.contam.get(r.id) ?? 0);
          return `<div class="rm ${threat ? 'threat' : ''}"><div class="n" style="color:${r.accent}">${esc(r.name.toUpperCase())}</div>
            <div class="s">Limpieza ${Math.round(sc.dirt.roomClean(r.id))} %${contam ? ` · contagio ${contam} %` : ''}${fires ? ` · ${fires} focos de fuego` : ''}${sc.emerg.breachIn(r.id) ? ' · FUGA' : ''}</div>
            <button data-lock="${r.id}">${locked ? 'Desbloquear' : 'Bloquear'} puertas</button>
            <button data-foam="${r.id}" ${sc.cooldownLeft('foam') > 0 ? 'disabled' : ''}>Supresión de incendios</button>
            <button data-purge="${r.id}" ${sc.cooldownLeft('purge') > 0 ? 'disabled' : ''}>Purgar ventilación</button></div>`;
        }).join('')}</div>
        <p style="font-size:17px;color:var(--muted)">Supresión: llena la sala de espuma (apaga el fuego… y lo pone todo perdido). Purga: elimina polvo, esporas y contagio de la sala, pero consume oxígeno. Recarga: ${Math.ceil(sc.cooldownLeft('foam'))} s / ${Math.ceil(sc.cooldownLeft('purge'))} s.</p>
        <div class="row-btns">
          ${sc.emerg.blackoutT > 0 ? '<button data-act="power">Reiniciar energía</button>' : ''}
          <button class="primary" data-act="close">Cerrar [ESC]</button></div></div>`);
      this.on('[data-act="close"]', () => { this.close(); sc.setPaused(false); });
      this.on('[data-act="power"]', () => { sc.restorePower(); render(); });
      this.on('[data-lock]', (el) => { sc.lockRoom(el.dataset.lock as any); render(); });
      this.on('[data-foam]', (el) => { sc.suppressFire(el.dataset.foam as any); this.close(); sc.setPaused(false); });
      this.on('[data-purge]', (el) => { sc.purgeVents(el.dataset.purge as any); render(); });
    };
    render();
  }

  /** El plano conserva la misma disposición que la cubierta, también en POV. */
  private updateDoors(sc: GameScene) {
    const root = this.overlay.querySelector<HTMLElement>('[data-doors]');
    if (!root) return;
    const panel = root.querySelector<HTMLElement>('[data-watch]');
    const state = sc.watch.snapshot();
    if(panel && state) {
      const label = sc.watch.pilotStatus();
      const markup = watchStatus(state,sc.shipStyle,label);
      if (this.panelText.get(panel) !== markup) {
        this.panelText.set(panel, markup);
        panel.innerHTML = markup;
      }
    }
    const here = sc.map.roomAtPx(sc.player.x, sc.player.y);
    const pairs = sc.pairs;
    const count = `${pairs.completed}/${PAIRS}`;
    const badge = root.querySelector('b')!;
    if (badge.textContent !== count) badge.textContent = count;
    const passage = root.querySelector('[data-passage]')!;
    const pct = `Pasillo · ${Math.floor(sc.dirt.roomClean('pasillo'))} %`;
    if (passage.textContent !== pct) passage.textContent = pct;
    for (const cell of root.querySelectorAll<HTMLElement>('[data-door]')) {
      const room = sc.map.room(cell.dataset.door as keyof typeof ROOM_NAMES);
      const slot = room.slot;
      const linked = pairs.linked(slot);
      const stage = linked ? 'linked' : pairs.level(slot) === 2 ? 'ready' : pairs.level(twin(slot)) === 2 ? 'target' : 'idle';
      const doorLabel = linked ? 'Unidas' : stage === 'ready' ? 'Lista' : `${pairs.level(slot)}/2`;
      const line = `${Math.floor(sc.dirt.roomClean(room.id))} % · ${doorLabel}`;
      const output = cell.querySelector('small')!;
      if (output.textContent !== line) output.textContent = line;
      if (cell.dataset.stage !== stage) cell.dataset.stage = stage;
      cell.classList.toggle('echo-target',state?.signal===room.id);
      cell.classList.toggle('here', room.id === here);
    }
  }

  toggleMap() {
    const sc = this.scene;
    if (!sc || !this.inGame() || (this.modal && this.modal !== 'map')) return;
    if (this.modal === 'map') { this.close(); sc.setPaused(false); return; }
    sc.setPaused(true);
    this.open('map', `<div class="card bigmap" style="max-width:960px"><h2>MAPA DE LA USC DESASTRE</h2>
      <canvas data-k="big"></canvas>
      <div class="legend"><span><i style="background:#ffd23f"></i>MOP-13</span><span><i style="background:#e8e6f8"></i>Tripulación</span><span><i style="background:#5dff9b"></i>Criatura</span><span><i style="background:#ff8a3d"></i>Fuego</span><span><i style="background:#ff4d5a"></i>Puerta bloqueada / alerta grave</span></div>
      <section class="doors" data-doors>
        <div class="door-head">Puertas gemelas <b></b> <span data-passage></span></div>
        <div class="door-grid">${sc.map.rooms.filter(r => r.slot >= 0).sort((a,b) => a.slot - b.slot).map(r =>
          `<div data-door="${r.id}" title="${esc(r.name)}"><i style="background:${r.accent}"></i><span>${esc(r.def!.short)}</span><small></small></div>`).join('')}</div>
        ${sc.watch.enabled?'<div class="watch-note" data-watch></div>':''}
        <details class="door-guide"><summary>Cómo activar Turbo y Agarre</summary><p>Retira dos residuos o el último en las dos salas de una columna. La segunda puerta activa ${BOOST_SECONDS} s para todo el equipo.</p>
        <p><strong>Arriba · Turbo</strong> Friega y aspira con más rapidez y alcance. <strong>Abajo · Agarre</strong> Corre sin cansarte ni resbalar.</p></details>
      </section>
      <div class="row-btns"><button class="primary" data-act="close">Cerrar [M]</button></div></div>`);
    const c = this.overlay.querySelector<HTMLCanvasElement>('[data-k="big"]')!;
    this.bigMap = new Minimap(c, 7);
    this.bigMap.setMap(sc.map);
    this.bigMap.draw(sc, sc.allAlerts(), this.pinned);
    this.updateDoors(sc);
    this.on('[data-act="close"]', () => { this.close(); sc.setPaused(false); });
  }

  toggleTasks() {
    this.tasksCollapsed = !this.tasksCollapsed;
    this.lastTasksKey = '';
  }

  showEvaluation(r: Report, levelUps: number, onNext: () => void, onRetry: () => void, onMenu: () => void, opts: { guest?: boolean } = {}) {
    activity('report');
    this.showHud(false);
    const ledger = r.ledger.map((l) => `<tr><td>${esc(l.label)}</td><td class="${l.amount >= 0 ? 'good' : 'bad'}">${l.amount >= 0 ? '+' : ''}${l.amount}</td></tr>`).join('');
    const modeName: Record<string, string> = { historia: `Noche ${r.night}`, infinito: 'Turno infinito', zen: 'Limpieza zen', caos: 'Modo caos', desafio: 'Desafío', diaria: 'Guardia diaria' };
    const d = saves.data;
    const earned = stamps.filter(s => (r.personal?.fresh ?? 0) & s.bit).map(s => s.title);
    const previous = r.personal?.previous;
    const record = r.dailyScore === undefined ? '' : previous === undefined ? 'Primera marca del día' :
      r.dailyScore > previous ? `¡Nuevo récord! +${r.dailyScore - previous} puntos` :
      r.dailyScore === previous ? 'Has igualado tu récord' : `A ${previous - r.dailyScore} puntos de tu récord`;
    const specUnlocked = levelUps && d.level >= 5 && d.level - levelUps < 5;
    this.open('eval', `<div class="card eval" style="max-width:900px">
      <h2>INFORME CORPORATIVO DE FIN DE TURNO</h2>
      <p style="color:var(--muted);font-size:18px">${esc(modeName[r.mode] ?? r.mode)} · Semilla ${esc(r.seed)} · ${esc(r.survived)}</p>
      <div class="flight-log" data-k="results">
        <b>${r.total > 0 ? '+' : ''}${r.total} CR · +${r.xp} XP</b>
        ${record ? `<strong>${r.dailyScore} pts · ${record}</strong>` : ''}
        ${r.voyage ? `<span>Próxima guardia · Desgaste ${r.voyage.wear} % · ${r.voyage.faults} soportes por soldar</span>` : ''}
        ${r.voyage?.ending && Object.prototype.hasOwnProperty.call(endings,r.voyage.ending) ? `<div class="night-finale"><small>FIN DE TRAVESÍA</small><h3>${endings[r.voyage.ending][0]}</h3><p>${endings[r.voyage.ending][1]}</p></div>` : ''}
        ${watchReport(r,this.scene?.shipStyle??d.settings.ship,d.workbench[this.scene?.shipStyle??d.settings.ship])}
        ${r.doors ? `<strong>Puertas gemelas · ${r.doors.pairs}/${PAIRS}${r.doors.seconds ? ' · ' + fmtTime(r.doors.seconds) : ''}</strong>` : ''}
        ${r.personal?.routeBest ? `<span>${r.personal.newRoute ? 'Nueva mejor ruta' : 'Mejor ruta'} ${r.doors?.team ? 'en equipo' : 'en solitario'} · ${fmtTime(r.personal.routeBest)}</span>` : ''}
        ${r.assignment ? `<span>${r.assignment.done ? 'Misión cumplida' : 'Misión pendiente'} · ${esc(r.assignment.title)}</span>` : ''}
        ${r.challenge ? `<span>${r.challenge.done ? 'Desafío superado' : 'Desafío pendiente'} · ${esc(r.challenge.title)}</span>` : ''}
        ${earned.length ? `<strong>Sellos nuevos · ${earned.join(' · ')}</strong>` : ''}
        <span>Pasaporte ${stampCount(d.passport)}/${totalStamps} · ${nextGoal(d.passport, this.scene?.shipStyle ?? d.settings.ship, r.mode === 'zen')}</span>
      </div>
      <div class="stamp ${r.empty ? 'neutral' : esc(r.grade)}">${r.empty ? 'SIN ACTIVIDAD' : esc(r.grade)}</div>
      <div class="corp">${esc(r.corporate)}</div>
      ${r.empty ? '' : `<p style="color:var(--muted)">«${esc(r.gradeLine)}» — CL-0R0</p>`}
      <div class="cols">
        <div><h3>ESTADÍSTICAS</h3><table>${r.stats.map((s) => `<tr><td>${esc(s.label)}</td><td class="${s.cls ?? ''}">${esc(s.value)}</td></tr>`).join('')}</table>
          ${r.story.length ? `<h3>LO QUE PASÓ ESTA NOCHE</h3>${r.story.map((x) => `<div class="caused" style="color:var(--muted)">· ${esc(x)}</div>`).join('')}` : ''}</div>
        <div><h3>NÓMINA</h3><table>${ledger}<tr class="total"><td>TOTAL A COBRAR</td><td>${r.total >= 0 ? '+' : ''}${r.total} CR</td></tr></table>
          <p style="font-size:17px;color:var(--muted)">+${r.xp} XP${levelUps ? ` · ¡Subes al nivel ${d.level}!` : ''}${specUnlocked ? ' · ¡Especialización desbloqueada!' : ''}</p>
          ${r.playerCaused.length ? `<h3>INCIDENTES PROVOCADOS POR USTED</h3>${r.playerCaused.map((c) => `<div class="caused">· ${esc(c)}</div>`).join('')}` : ''}
          ${r.badges.length ? `<h3>INSIGNIAS</h3><div class="badges">${r.badges.map((b) => `<span class="badge" title="${esc(b.desc)}">🏆 ${esc(b.name)}</span>`).join('')}</div>` : ''}
        </div>
      </div>
      <div class="row-btns">
        ${opts.guest
          ? '<p class="mp-wait" style="flex-basis:100%">Esperando a que el anfitrión empiece el siguiente turno…</p><button data-act="shop">Taquilla de mejoras</button><button data-act="menu">Salir de la sala</button>'
          : `<button class="primary" data-act="next">${r.mode === 'historia' && r.reason === 'time' ? 'Siguiente noche' : 'Nuevo turno'}</button>
        <button data-act="retry">Repetir esta nave</button>
        <button data-act="shop">Taquilla de mejoras</button>
        <button data-act="menu">${mp.session?.code ? 'Volver a la sala' : 'Menú principal'}</button>`}
      </div></div>`);
    this.on('[data-act="next"]', onNext);
    this.on('[data-act="retry"]', onRetry);
    this.on('[data-act="menu"]', onMenu);
    this.on('[data-act="shop"]', () => this.showShop(() => this.showEvaluation(r, levelUps, onNext, onRetry, onMenu, opts)));
  }

  private onKey(e: KeyboardEvent) {
    if (this.modal === 'repair') { this.repairs?.key(e); return; }
    const sc = this.scene;
    const inGame = this.inGame();
    if (e.code === 'KeyG' && inGame && !this.modal && !e.repeat) sc?.scan();
    if (e.code === 'KeyF' && inGame && !this.modal && !e.repeat) sc?.acceptRush();
    if (e.code === 'KeyC' && inGame && !this.modal && !e.repeat) sc?.deck?.toggle();
    if (e.key === 'Tab' && inGame && !this.modal) {
      e.preventDefault();
      this.toggleTasks();
      return;
    }
    if (this.modal && !inGame && e.key === 'Escape') {
      this.overlay.querySelector<HTMLButtonElement>('[data-act="back"]')?.click();
      return;
    }
    if (e.key === 'Escape') {
      if (!inGame) return;
      e.preventDefault();
      if (this.modal === 'pause') { this.close(); sc!.setPaused(false); }
      else if (this.modal === 'ship' || this.modal === 'map') { this.close(); sc!.setPaused(false); }
      else if (this.modal === 'help') { this.showPause(); }
      else if (!this.modal) { sc!.setPaused(true); this.showPause(); }
      return;
    }
    if ((e.key === 'm' || e.key === 'M') && inGame && (!this.modal || this.modal === 'map')) {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT') return;
      this.toggleMap();
    }
  }
}

export const ui = new UI();
