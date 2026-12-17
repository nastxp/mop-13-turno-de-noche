import { shipStyle, cameraView, type ShipStyle } from '../data/fleet';
import { UPGRADES, SPECIALIZATIONS, type SpecId, type UpgradeId } from '../data/upgrades';
import { UNIFORM_COLORS, type HatStyle } from '../data/crew';

export interface SaveData {
  version: 2;
  credits: number;
  xp: number;
  level: number;
  night: number;
  shifts: number;
  bestInfinite: number;
  daily?: { day: string; score: number };
  upgrades: Partial<Record<UpgradeId, number>>;
  achievements: string[];
  settings: { master: number; music: number; sfx: number; reduceFx: boolean; uiScale: number; autoPause: boolean; touch: 'auto' | 'on' | 'off'; ship: ShipStyle; view: 'deck' | 'pov'; viewSet: boolean };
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
  settings: { master: 0.8, music: 0.45, sfx: 0.8, reduceFx: false, uiScale: 1, autoPause: true, touch: 'auto', ship: 'aurora', view: 'deck', viewSet: false },
  lastSeed: '', history: [], spec: null, look: { uniform: 'amarillo', hat: 'cap' },
  secrets: { notes: [], socks: 0, prophecies: 0, conspiracy: [], eternalCleans: 0, lockers: 0 },
  memory: { roomClean: {}, foam: [], disinfect: [], helped: {} },
  bosses: [], missionsDone: [],
});

/** Recupera cada campo de forma independiente para conservar los avances válidos. */
function normalize(d: SaveData, defaults: SaveData) {
  const s = d.settings;
  s.view = cameraView(s.view);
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
  if (!Object.prototype.hasOwnProperty.call(UNIFORM_COLORS, d.look.uniform)) d.look.uniform = 'amarillo';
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

  load(): SaveData {
    try {
      const pc = window.mopDesktop;
      const profile = pc?.read();
      const raw = profile ?? ((!pc || pc.local) ? localStorage.getItem(KEY) : null);
      if (raw) {
        const old = JSON.parse(raw);
        const f = fresh();
        this.data = { ...f, ...old, version: 2, settings: { ...f.settings, ...(old.settings ?? {}) }, look: { ...f.look, ...(old.look ?? {}) },
          secrets: { ...f.secrets, ...(old.secrets ?? {}) }, memory: { ...f.memory, ...(old.memory ?? {}) } };
        // La elección manual de las versiones anteriores tiene prioridad.
        normalize(this.data, f);
        if (pc && !profile) this.save();
      }
    } catch { /* almacenamiento no disponible */ }
    return this.data;
  }

  save() {
    const value = JSON.stringify(this.data);
    if (window.mopDesktop) {
      let ok = false;
      try { ok = window.mopDesktop.write(value); } catch { /* se avisa abajo */ }
      const warning = document.getElementById('profile-warning');
      if (ok) warning?.remove();
      else if (!warning) {
        const el = document.createElement('div');
        el.id = 'profile-warning';
        el.setAttribute('role', 'alert');
        el.textContent = 'No se pudo guardar la partida. Comprueba el espacio y los permisos de la carpeta de usuario.';
        document.body.append(el);
      }
      return;
    }
    try { localStorage.setItem(KEY, value); } catch { /* navegador sin almacenamiento */ }
  }

  reset() {
    this.data = fresh();
    this.save();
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
