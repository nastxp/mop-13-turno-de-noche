import { readCampaign, type Campaign } from '../core/campaign';
import { readArchive, archiveShift, readWatch, type Archive } from '../core/watch';
import { PAIRS } from '../core/twinDoors';
import { CHALLENGES } from '../data/missions';
import { readMask, stampCount, totalStamps, type Passport } from '../core/passport';
import type { Report } from './Evaluation';
import { shipIds, shipStyle, cameraView, type ShipStyle } from '../data/fleet';
import { UPGRADES, SPECIALIZATIONS, type SpecId, type UpgradeId } from '../data/upgrades';
import { ARCHETYPES, UNIFORM_COLORS, type HatStyle } from '../data/crew';

export interface SaveData {
  version: 2;
  credits: number;
  xp: number;
  level: number;
  night: number;
  shifts: number;
  bestInfinite: number;
  passport: Passport;
  campaign: Partial<Record<ShipStyle,Campaign>>;
  workbench: Partial<Record<ShipStyle, Archive>>;
  contacts: string[];
  routes: Partial<Record<ShipStyle, { solo?: number; team?: number }>>;
  daily?: { day: string; score: number };
  upgrades: Partial<Record<UpgradeId, number>>;
  achievements: string[];
  settings: { master: number; music: number; sfx: number; reduceFx: boolean; lightMode: boolean; mobileAuto: boolean; uiScale: number; autoPause: boolean; touch: 'auto' | 'on' | 'off'; ship: ShipStyle; view: 'deck' | 'pov'; viewSet: boolean };
  lastSeed: string;
  history: { date: string; mode: string; grade: string; credits: number; night: number }[];
  spec: SpecId | null;
  look: { uniform: string; hat: HatStyle };
  secrets: { notes: number[]; socks: number; prophecies: number; conspiracy: number[]; eternalCleans: number; lockers: number };
  /** la nave recuerda tu forma de jugar */
  memory: { roomClean: Record<string, number[]>; foam: number[]; disinfect: number[]; helped: Record<string, number> };
  bosses: string[];
  missionsDone: string[];
}

const KEY = 'mop13-save-v1';

const fresh = (): SaveData => ({
  version: 2, credits: 0, xp: 0, level: 1, night: 1, shifts: 0, bestInfinite: 0, upgrades: {}, achievements: [],
  settings: { master: 0.8, music: 0.45, sfx: 0.8, reduceFx: false, lightMode: false, mobileAuto: true, uiScale: 1, autoPause: true, touch: 'auto', ship: 'aurora', view: 'deck', viewSet: false },
  passport: {}, campaign: {}, workbench: {}, contacts: [], routes: {}, lastSeed: '', history: [], spec: null, look: { uniform: 'amarillo', hat: 'cap' },
  secrets: { notes: [], socks: 0, prophecies: 0, conspiracy: [], eternalCleans: 0, lockers: 0 },
  memory: { roomClean: {}, foam: [], disinfect: [], helped: {} },
  bosses: [], missionsDone: [],
});

const validRoute = (t: unknown): t is number => typeof t === 'number' && Number.isSafeInteger(t) && t > 0;

/** Recupera cada campo de forma independiente para conservar los avances válidos. */
function normalize(d: SaveData, defaults: SaveData) {
  const s = d.settings;
  s.view = cameraView(s.view);
  s.lightMode = s.lightMode === true;
  s.mobileAuto = s.mobileAuto !== false;
  s.ship = shipStyle(s.ship);
  if (!['auto', 'on', 'off'].includes(s.touch)) s.touch = 'auto';
  for (const key of ['master', 'music', 'sfx', 'uiScale'] as const) {
    const [min, max] = key === 'uiScale' ? [.8, 1.4] : [0, 1];
    if (!Number.isFinite(s[key]) || s[key] < min || s[key] > max) s[key] = defaults.settings[key];
  }
  for (const key of ['level', 'night', 'shifts', 'credits', 'xp'] as const) {
    if (!Number.isSafeInteger(d[key]) || d[key] < defaults[key]) d[key] = defaults[key];
  }
  if (d.xp >= 100 + (d.level - 1) * 80) d.xp = 0;
  if (!d.daily || !/^\d{4}-\d{2}-\d{2}$/.test(d.daily.day) || !Number.isSafeInteger(d.daily.score) || d.daily.score < 0) delete d.daily;
  if (!Number.isFinite(d.bestInfinite) || d.bestInfinite < 0) d.bestInfinite = 0;
  d.campaign = Object.fromEntries(shipIds.map(id => [id,readCampaign(d.campaign?.[id])]));
  d.passport = Object.fromEntries(shipIds.map(id => [id, readMask(d.passport?.[id])]));
  const names = new Set(Object.values(ARCHETYPES).flatMap(c=>c.names));
  d.contacts = Array.isArray(d.contacts) ? [...new Set(d.contacts.filter(n=>names.has(n)))].slice(-12) : [];
  d.workbench = Object.fromEntries(shipIds.map(id=>[id,readArchive(d.workbench?.[id])]));
  const routes = d.routes;
  d.routes = {};
  for (const id of shipIds) {
    for (const kind of ['solo', 'team'] as const) {
      const t = routes?.[id]?.[kind];
      if (validRoute(t)) (d.routes[id] ??= {})[kind] = t;
    }
  }
  if (!['cap', 'beanie', 'hardhat', 'helmet', 'medic', 'chef', 'captain', 'alien'].includes(d.look.hat)) d.look.hat = 'cap';
  if (!Object.prototype.hasOwnProperty.call(UNIFORM_COLORS, d.look.uniform) ||
      (d.look.uniform === 'eclipse' && stampCount(d.passport) < totalStamps)) d.look.uniform = 'amarillo';
  if (!Object.prototype.hasOwnProperty.call(SPECIALIZATIONS, d.spec ?? '')) d.spec = null;
  const levels = d.upgrades;
  d.upgrades = {};
  for (const u of UPGRADES) {
    const lv = levels?.[u.id] ?? 0;
    if (Number.isInteger(lv) && lv > 0) d.upgrades[u.id] = Math.min(lv,u.costs.length);
  }
  for (const key of ['bosses', 'achievements', 'missionsDone'] as const) {
    d[key] = Array.isArray(d[key]) ? d[key].filter(x => typeof x === 'string') : [];
  }
  d.history = Array.isArray(d.history) ? d.history.slice(-20) : [];
  const numbers = (a: unknown) => Array.isArray(a) ? a.filter(Number.isFinite) : [];
  const m = d.memory;
  m.foam = numbers(m.foam).slice(-5);
  m.disinfect = numbers(m.disinfect).slice(-5);
  m.roomClean = Object.fromEntries(Object.entries(m.roomClean ?? {}).map(([k, a]) => [k, numbers(a).slice(-5)]));
  m.helped = Object.fromEntries(Object.entries(m.helped ?? {}).filter(([, n]) => Number.isFinite(n)));
  d.secrets.notes = numbers(d.secrets.notes);
  d.secrets.conspiracy = numbers(d.secrets.conspiracy);
}

/** El prototipo de PC guardaba en el navegador integrado. Solo se importa en el perfil local vacío. */
class SaveManager {
  data: SaveData = fresh();
  private blocked = false;

  load(): SaveData {
    try {
      const pc = window.mopDesktop;
      const profile = pc?.read();
      const raw = profile ?? ((!pc || pc.local) ? localStorage.getItem(KEY) : null);
      if (raw) {
        const old = JSON.parse(raw);
        if (!old || typeof old !== 'object' || Array.isArray(old) || old.version > 2) throw Error('profile');
        const f = fresh();
        const restored = { ...f, ...old, version: 2, settings: { ...f.settings, ...(old.settings ?? {}) }, look: { ...f.look, ...(old.look ?? {}) },
          secrets: { ...f.secrets, ...(old.secrets ?? {}) }, memory: { ...f.memory, ...(old.memory ?? {}) } };
        // La elección manual de las versiones anteriores tiene prioridad.
        normalize(restored, f);
        this.data = restored;
        if (pc && !profile) this.save();
      }
    } catch {
      // Un perfil ilegible o de otra versión nunca se sobrescribe al abrir Ajustes.
      this.blocked = true;
      this.warning('No se pudo leer el perfil. Tu partida anterior se conserva. Los cambios de esta sesión son temporales.');
    }
    return this.data;
  }

  private warning(message: string) {
    const el = document.getElementById('profile-warning') ?? document.createElement('div');
    el.id = 'profile-warning';
    el.setAttribute('role', 'alert');
    el.textContent = message;
    if (!el.isConnected) document.body.append(el);
  }

  save() {
    if (this.blocked) return;
    try {
      const value = JSON.stringify(this.data);
      if (window.mopDesktop) {
        if (!window.mopDesktop.write(value)) throw Error('write');
      } else localStorage.setItem(KEY, value);
      document.getElementById('profile-warning')?.remove();
    } catch {
      this.warning('No se pudo guardar la partida. Comprueba el espacio y los permisos de almacenamiento.');
    }
  }

  reset() {
    this.blocked = false;
    this.data = fresh();
    this.save();
  }

  /** La contabilidad del equipo es común. El historial, los sellos y la marca diaria son locales. */
  settle(report: Report, ship: ShipStyle, day: string | undefined, guest = false, challenge?: string) {
    const d = this.data;
    const before = readMask(d.passport[ship]);
    const earned = report.empty ? 0 : readMask(report.stamps);
    report.personal = { fresh: earned & ~before, previous: d.daily?.day === day ? d.daily?.score : undefined };
    if (report.empty) return 0;
    const route = report.doors;
    const finished = report.reason === 'time' || (report.reason === 'quit' && (report.mode === 'zen' || report.mode === 'infinito'));
    report.watch = readWatch(report.watch);
    if(finished && report.watch && report.mode!=='diaria') {
      d.workbench[ship] = archiveShift(readArchive(d.workbench[ship]), report.watch);
    }
    if (finished && route?.pairs === PAIRS && validRoute(route.seconds)) {
      const kind = guest || route.team ? 'team' : 'solo';
      const times = d.routes[ship] ??= {};
      const previous = times[kind];
      report.personal.newRoute = previous === undefined || route.seconds < previous;
      report.personal.routeBest = times[kind] = Math.min(previous ?? Infinity, route.seconds);
    }
    if (report.reason === 'time' && report.mode === 'desafio' && report.challenge?.done &&
        CHALLENGES.some(c => c.id === challenge) && !d.missionsDone.includes(`c_${challenge}`)) {
      d.missionsDone.push(`c_${challenge}`);
    }
    d.passport[ship] = before | earned;
    d.credits = Math.max(0, d.credits + report.total);
    d.shifts++;
    this.recordDaily(day, report.dailyScore);
    d.history.push({ date: new Date().toISOString(), mode: report.mode + (guest ? ' (cooperativo)' : ''),
      grade: report.grade, credits: report.total, night: report.night });
    if (d.history.length > 20) d.history.shift();
    return this.addXp(report.xp);
  }

  recordDaily(day?: string, score?: number) {
    if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isSafeInteger(score) || score! < 0) return;
    if (this.data.daily && (this.data.daily.day > day || (this.data.daily.day === day && this.data.daily.score >= score!))) return;
    this.data.daily = { day, score: score! };
  }

  xpForLevel(level: number) { return 100 + (level - 1) * 80; }

  addXp(xp: number): number {
    let ups = 0;
    this.data.xp += xp;
    while (this.data.xp >= this.xpForLevel(this.data.level)) {
      this.data.xp -= this.xpForLevel(this.data.level);
      this.data.level++;
      ups++;
    }
    return ups;
  }
}

export const saves = new SaveManager();
