import { Rng } from '../../core/Rng';
import type { RoomId } from '../../types';

export type LoopName = 'spray' | 'vacuum' | 'fire' | 'leak' | 'alarmHum' | 'air' | 'motor';
export type Source = { right: number; height: number; front: number; blocked: boolean };
type Loop = { gain: GainNode; pan: StereoPannerNode | PannerNode; wall?: BiquadFilterNode; sources: AudioScheduledSourceNode[]; level: number };
// Tiempo hasta caer 60 dB y brillo de los ecos tardíos. Las superficies textiles absorben antes.
const acoustic: Record<RoomId, [number, number]> = {
  puente: [.64, 3700], comedor: [.92, 4300], banos: [1.32, 6500], laboratorio: [.81, 4900],
  ingenieria: [1.56, 3450], dormitorios: [.28, 1550], enfermeria: [.53, 2750],
  hidroponico: [.48, 1950], pasillo: [1.18, 4450],
};
const mix: Record<LoopName, number> = {
  spray: 0.093,
  vacuum: 0.096,
  fire: 0.126,
  leak: 0.054,
  alarmHum: 0.068,
  air: 0.089,
  motor: 0.124,
};
const gaps: Record<string, number> = {
  step: 0.092,
  respirator: 1.2,
  skitter: 0.13,
  stalk: 0.11,
  landing: 0.09,
  squelch: 0.103,
  mop: 0.17,
  door: 0.24,
  alarm: 5,
  spark: 0.112,
  sparkle: 0.16,
  chime: 0.53,
  laser: 0.084,
  zap: 0.16,
  clean: 0.22,
  foamhit: 0.122,
};

export class Foley {
  private rng = new Rng(130513);
  private noise: AudioBuffer;
  private active = new Map<LoopName, Loop>();
  private last = new Map<string, number>();
  private foot = 1;
  private rack = 1;
  private room?: RoomId;
  private tails: { time: number; returnGain: AudioParam; damping: AudioParam }[] = [];
  private reflections: GainNode;
  private filter: BiquadFilterNode;
  private pov = false;
  constructor(
    private c: BaseAudioContext,
    private bus: GainNode,
  ) {
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = this.rng.next() * 2 - 1;
    this.filter = c.createBiquadFilter();
    this.filter.frequency.value = 16500;
    this.filter.Q.value = -3;
    this.filter.connect(bus);
    // Reflexiones tempranas asimétricas de acero y un retorno difuso.
    this.reflections = c.createGain();
    this.reflections.gain.value = 0.29;
    this.filter.connect(this.reflections);
    for (const [ms, side, vol] of [
      [21, -0.59, 0.48],
      [34, 0.72, 0.44],
      [59, -0.76, 0.29],
      [81, 0.31, 0.22],
      [114, -0.37, 0.13],
    ]) {
      const delay = c.createDelay(0.15);
      delay.delayTime.value = ms * 0.001;
      const cut = c.createBiquadFilter();
      cut.frequency.value = 4200 - ms * 21;
      const pan = c.createStereoPanner();
      pan.pan.value = side;
      const gain = c.createGain();
      gain.gain.value = vol;
      this.reflections.connect(delay).connect(cut).connect(gain).connect(pan).connect(bus);
    }
    // Tres retardos no coincidentes. Se reutilizan al cruzar la puerta y solo reciben efectos.
    for (const [time, side] of [[.067, -.8], [.079, .16], [.097, .76]]) {
      const delay = c.createDelay(.11), cut = c.createBiquadFilter(), back = c.createGain();
      const pan = c.createStereoPanner(), wet = c.createGain();
      delay.delayTime.value = time;
      cut.Q.value = -6;
      back.gain.value = 0;
      wet.gain.value = .23;
      pan.pan.value = side;
      this.reflections.connect(delay).connect(cut).connect(back).connect(delay);
      cut.connect(wet).connect(pan).connect(bus);
      this.tails.push({ time, returnGain: back.gain, damping: cut.frequency });
    }
  }

  space(room: RoomId, pov: boolean, power: number) {
    const c = this.c;
    if (this.room !== room || this.pov !== pov) {
      const [rt, cutoff] = acoustic[room];
      for (const tail of this.tails) {
        const gain = Math.min(.78, 10 ** (-3 * tail.time / rt));
        tail.returnGain.setTargetAtTime(gain, c.currentTime, .09);
        tail.damping.setTargetAtTime(cutoff * (pov ? .78 : 1), c.currentTime, .12);
      }
      this.room = room;
      this.pov = pov;
      const echo = room === 'pasillo' ? 0.45 : room === 'ingenieria' ? 0.52 : room === 'dormitorios' ? 0.13 : 0.26;
      this.reflections.gain.setTargetAtTime(echo * (pov ? 0.83 : 1), c.currentTime, 0.32);
      this.filter.frequency.setTargetAtTime(pov ? 8400 : 16500, c.currentTime, 0.15);
    }
    const rpm = room === 'ingenieria' ? 1 : room === 'pasillo' ? 0.52 : room === 'dormitorios' ? 0.16 : 0.37;
    this.loop('motor', rpm * (0.15 + 0.85 * power), -0.35);
    this.loop('air', (room === 'hidroponico' ? 0.95 : 0.63) * (0.22 + 0.78 * power), 0.48);
  }

  private localize(pan: PannerNode, wall: BiquadFilterNode, source: Source) {
    const t = this.c.currentTime;
    pan.positionX.setTargetAtTime(source.right, t, .055);
    pan.positionY.setTargetAtTime(source.height, t, .055);
    pan.positionZ.setTargetAtTime(-source.front, t, .055);
    wall.frequency.setTargetAtTime(source.blocked ? 960 : 15800, t, .09);
  }

  loop(name: LoopName, level: number, side = 0, source?: Source) {
    const c = this.c,
      at = c.currentTime;
    const value = Math.min(1, Math.max(0, level)) * (source?.blocked ? .44 : 1);
    const existing = this.active.get(name);
    if (value < 0.001) {
      if (existing) {
        existing.gain.gain.setTargetAtTime(0, at, 0.047);
        for (const node of existing.sources) node.stop(at + 0.29);
        this.active.delete(name);
      }
      return;
    }
    if (existing) {
      if (Math.abs(existing.level - value) > 0.008) {
        existing.level = value;
        existing.gain.gain.setTargetAtTime(value * mix[name], at, name === 'motor' || name === 'air' ? 0.49 : 0.1);
      }
      if ('pan' in existing.pan) {
        if (Math.abs(existing.pan.pan.value - side) > .025) existing.pan.pan.setTargetAtTime(side, at, .1);
      } else if (existing.wall && source) this.localize(existing.pan, existing.wall, source);
      return;
    }
    const gain = c.createGain(),
      sources: AudioScheduledSourceNode[] = [];
    let pan: Loop['pan'], wall: BiquadFilterNode | undefined;
    gain.gain.value = 0;
    if (source && c.createPanner) {
      pan = c.createPanner();
      pan.panningModel = 'HRTF';
      pan.rolloffFactor = 0; // El nivel de la fuga ya incluye la atenuación por distancia.
      wall = c.createBiquadFilter();
      wall.Q.value = -4;
      this.localize(pan, wall, source);
      gain.connect(pan).connect(wall).connect(this.filter);
    } else {
      pan = c.createStereoPanner();
      pan.pan.value = side;
      gain.connect(pan).connect(this.filter);
    }
    const freqs = { air: 660, motor: 124, spray: 3500, vacuum: 770, fire: 895, leak: 2980, alarmHum: 305 };
    const filter = c.createBiquadFilter();
    filter.type = name === 'leak' || name === 'air' || name === 'vacuum' ? 'bandpass' : 'lowpass';
    filter.frequency.value = freqs[name];
    filter.Q.value = 1.1;
    const n = c.createBufferSource();
    n.buffer = this.noise;
    n.loop = true;
    n.playbackRate.value = 0.83 + this.rng.next() * 0.32;
    n.connect(filter).connect(gain);
    n.start(at, this.rng.next());
    sources.push(n);
    const rotor = (freq: number, level: number, mod: number) => {
      const o = c.createOscillator(),
        v = c.createGain();
      o.frequency.setValueAtTime(freq * (name === 'vacuum' ? 0.55 : 0.98), at);
      o.frequency.exponentialRampToValueAtTime(freq, at + 0.24);
      v.gain.value = level;
      const lfo = c.createOscillator(),
        depth = c.createGain();
      lfo.frequency.value = mod;
      depth.gain.value = level * 0.24;
      lfo.connect(depth).connect(v.gain);
      o.connect(v).connect(gain);
      o.start();
      lfo.start();
      sources.push(o, lfo);
    };
    if (name === 'motor') {
      rotor(55, 0.51, 0.167);
      rotor(82.36, 0.21, 0.203);
      rotor(165.22, 0.099, 0.621);
    }
    if (name === 'vacuum') {
      rotor(103, 0.35, 4);
      rotor(313, 0.18, 2.1);
      rotor(626, 0.046, 3.8);
    }
    if (name === 'leak') rotor(1480, 0.124, 2.3);
    if (name === 'air' || name === 'fire') {
      const lfo = c.createOscillator(),
        v = c.createGain();
      v.gain.value = name === 'air' ? 190 : 341;
      lfo.frequency.value = name === 'air' ? 0.14 : 5.7;
      lfo.connect(v).connect(filter.frequency);
      lfo.start();
      sources.push(lfo);
    }
    gain.gain.setTargetAtTime(value * mix[name], at, name === 'air' || name === 'motor' ? 0.5 : 0.042);
    this.active.set(name, { gain, pan, wall, sources, level: value });
  }

  stop() {
    for (const key of this.active.keys()) this.loop(key, 0);
    this.last.clear();
  }

  play(name: string, side = 0, amplitude = 1, at?: Source) {
    const c = this.c,
      now = c.currentTime;
    if (now - (this.last.get(name) ?? -Infinity) < (gaps[name] ?? 0.054)) return false;
    this.last.set(name, now);
    if (name === 'step' || name === 'squelch') side = (this.foot *= -1) * 0.172;
    if (name === 'mop') side = (this.rack *= -1) * 0.257;
    let panner: PannerNode | StereoPannerNode;
    if (at && c.createPanner) {
      panner = c.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 1.45;
      panner.rolloffFactor = .63;
      panner.setPosition(at.right, at.height, -at.front);
    } else {
      panner = c.createStereoPanner();
      panner.pan.value = Math.min(0.94, Math.max(-0.94, side));
    }
    if (at?.blocked) {
      const wall = c.createBiquadFilter();
      wall.type = 'lowpass';
      wall.frequency.value = 980;
      amplitude *= .43;
      panner.connect(wall).connect(this.filter);
    } else panner.connect(this.filter);
    const pitch = this.rng.range(0.936, 1.065);
    const envelope = (src: AudioNode, volume: number, duration: number, delay: number, attack = 0.004) => {
      const g = c.createGain(),
        at = now + delay;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(volume * amplitude, at + attack);
      g.gain.exponentialRampToValueAtTime(0.00005, at + duration);
      src.connect(g).connect(panner);
    };
    const tone = (
      freq: number,
      len: number,
      level: number,
      end = freq,
      delay = 0,
      wave: OscillatorType = 'sine',
      attack = 0.004,
    ) => {
      const o = c.createOscillator(),
        at = now + delay;
      o.type = wave;
      o.frequency.setValueAtTime(freq, at);
      o.frequency.exponentialRampToValueAtTime(end, at + len);
      envelope(o, level, len, delay, attack);
      o.start(at);
      o.stop(at + len + 0.01);
    };
    const noise = (freq: number, end: number, len: number, level: number, delay = 0, q = 0.92, attack = 0.009) => {
      const src = c.createBufferSource(),
        filter = c.createBiquadFilter(),
        at = now + delay;
      src.buffer = this.noise;
      filter.type = 'bandpass';
      filter.Q.value = q;
      filter.frequency.setValueAtTime(freq * pitch, at);
      filter.frequency.exponentialRampToValueAtTime(end * pitch, at + len);
      src.connect(filter);
      envelope(filter, level, len, delay, attack);
      src.start(at, this.rng.next() * 0.75);
      src.stop(at + len + 0.015);
    };
    const bell = (a: number, b: number, vol = 0.09) => {
      tone(a, 0.33, vol);
      tone(a * 2.013, 0.16, vol * 0.25);
      tone(b, 0.7, vol * 0.82, b, 0.108);
      tone(b * 2.012, 0.29, vol * 0.16, b * 2, 0.109);
    };
    const water = (n: number, time: number, level: number) => {
      for (let j = 0; j < n; j++) {
        const f = this.rng.range(370, 1040);
        tone(f, 0.082, level * this.rng.range(0.5, 1.2), f * 1.72, this.rng.next() * time);
      }
    };
    switch (name) {
      case 'respirator':
        // Filtro de entrada y descarga de la válvula, siempre dentro del propio casco.
        noise(510, 1420, .48, .099, 0, 1.3, .15);
        noise(860, 290, .76, .115, .49, .85, .18);
        noise(2380, 1370, .085, .039, .48, 1.65);
        break;
      case 'step':
      case 'squelch':
        tone(148 * pitch, 0.18, 0.146, 52, 0, 'sine', 0.006);
        tone(285 * pitch, 0.102, 0.049, 178, 0.012);
        noise(380, 165, 0.192, 0.33, 0, 1.65);
        noise(2400, 810, 0.103, 0.071, 0.036);
        tone(1187 * pitch, 0.129, 0.019, 1073, 0.059);
        if (name === 'squelch') {
          noise(1440, 452, 0.225, 0.154);
          water(4, 0.114, 0.046);
        }
        break;
      case 'mop':
        noise(560, 1440, 0.283, 0.173, 0, 1.87, 0.061);
        noise(3060, 713, 0.234, 0.065, 0.037, 1.73, 0.038);
        noise(197, 419, 0.27, 0.15, 0.018);
        water(3, 0.154, 0.027);
        break;
      case 'door':
        noise(480, 128, 0.14, 0.275);
        tone(122, 0.27, 0.122, 47);
        noise(1830, 325, 0.503, 0.171, 0.033, 0.82, 0.055);
        tone(248 * pitch, 0.252, 0.069, 86, 0.034, 'triangle', 0.043);
        tone(113, 0.234, 0.149, 51, 0.231);
        noise(695, 314, 0.144, 0.24, 0.227);
        break;
      case 'alarm':
      case 'horn':
        for (const d of [0, 0.406]) {
          tone(455, 0.334, 0.105, 661, d, 'triangle', 0.059);
          tone(910, 0.25, 0.034, 1322, d, 'sine', 0.061);
        }
        break;
      case 'click':
        noise(3900, 750, 0.047, 0.075);
        tone(828, 0.068, 0.035, 398);
        break;
      case 'echoBeacon':
        tone(659.25, 0.24, 0.044, 659.25, 0, 'sine');
        tone(987.77, 0.37, 0.038, 987.77, 0.14, 'sine');
        tone(987.77, 0.42, 0.014, 987.77, 0.43, 'sine');
        break;
      case 'doorReady':
        tone(523.25, 0.23, 0.057);
        tone(783.99, 0.32, 0.045, 783.99, 0.092);
        break;
      case 'turboOn':
      case 'gripOn': {
        const notes = name === 'turboOn' ? [523.25, 659.25, 783.99, 1046.5] : [392, 523.25, 659.25, 783.99];
        notes.forEach((f, i) => tone(f, 0.39, 0.054, f, i * 0.068, 'triangle', 0.01));
        break;
      }
      case 'ramStep':
        noise(410,115,.14,.118,0,1.12);
        noise(2400,635,.068,.084,.013);
        tone(109*pitch,.14,.069,54,.005,'triangle');
        break;
      case 'ramBlock':
      case 'ramTear': {
        // Contacto grave, compresión del amortiguador o desgarro y remaches sueltos.
        const held=name==='ramBlock';
        noise(164,57,.49,.28,0,1.34,.005);
        tone(124*pitch,.31,.16,39,.002,'triangle');
        noise(held ? 990 : 3300,held ? 144 : 455,held ? .26 : .74,.15,.032,1.25);
        tone(held ? 417 : 539,.44,.038,held ? 394 : 167,.043);
        for(let i=0;i<(held?2:5);i++)
          noise(3100+this.rng.next()*1270,610,.102,.107-i*.012,.065+i*.061,2.7,.002);
        break;
      }
      case 'strain':
        noise(220, 73, .78, .23, 0, 1.68, .067);
        tone(186 * pitch, .54, .067, 96, .031, 'triangle', .12);
        tone(464, .48, .048, 318, .14, 'sine', .115);
        noise(2450, 640, .081, .25, .48, 1.24);
        tone(897, .37, .032, 825, .5);
        noise(3740, 1160, .66, .085, .52, .87, .072);
        break;
      case 'scan':
        tone(264, .28, .054, 1040, 0, 'sine');
        tone(1040, .35, .033, 831, .23, 'sine');
        tone(1320, .44, .016, 1024, .38, 'sine');
        break;
      case 'pickup':
      case 'repair':
        noise(461, 720, 0.148, 0.22);
        noise(4900, 1550, 0.097, 0.119, 0.054);
        tone(495, 0.19, 0.082, 660, 0.055);
        break;
      case 'clean':
        bell(659.25, 987.77, 0.082);
        break;
      case 'sparkle':
        bell(1108.73, 1661.22, 0.052);
        break;
      case 'coin':
        bell(880, 1108.73);
        break;
      case 'capture':
      case 'ok':
        bell(554.37, 830.61);
        break;
      case 'chime':
        bell(659.25, 493.88, 0.085);
        break;
      case 'rinse':
      case 'pour':
      case 'flush':
        noise(912, 2040, 0.69, 0.195, 0, 0.81, 0.065);
        noise(1813, 310, 0.586, 0.191, 0.192, 0.89, 0.06);
        water(11, 0.49, 0.063);
        break;
      case 'steam':
      case 'seal':
      case 'foamhit':
        noise(3200, 705, name === 'foamhit' ? 0.09 : 0.716, name === 'foamhit' ? 0.063 : 0.196);
        break;
      case 'plop':
      case 'gulp':
      case 'squish':
      case 'vomit':
        noise(655, 200, name === 'vomit' ? 0.654 : 0.22, 0.257);
        water(name === 'vomit' ? 12 : 3, 0.195, 0.054);
        tone(210, 0.164, 0.111, 390);
        break;
      case 'spark':
      case 'zap':
      case 'trap':
      case 'laser':
      case 'break':
      case 'freeze':
        noise(4406, 1932, 0.133, 0.123);
        tone(1847 * pitch, 0.136, 0.047, 411);
        if (name === 'break' || name === 'freeze')
          for (let j = 0; j < 4; j++) tone(1804 + j * 458, 0.27, 0.052, 2304 + j * 315, j * 0.043);
        break;
      case 'skitter':
        for (let i = 0; i < 3; i++) noise(3820, 1560, 0.05, 0.083, 0.045 * i, 2.1);
        tone(1860 * pitch, 0.083, 0.028, 3940, 0.02, 'triangle');
        noise(3740, 870, 0.133, 0.079, 0.077, 6.1);
        break;
      case 'stalk':
        noise(245, 2070, 0.192, 0.19, 0.003, 1.9);
        tone(64 * pitch, 0.175, 0.094, 153, 0.01, 'triangle');
        noise(3957, 833, 0.064, 0.097, 0.148);
        break;
      case 'bite':
        noise(2260, 310, 0.078, 0.195);
        noise(328, 119, 0.116, 0.166, 0.064);
        tone(151 * pitch, 0.105, 0.104, 51, 0.039, 'triangle');
        break;
      case 'alien':
      case 'roar':
        noise(190, 840, 0.29, 0.208);
        tone(280 * pitch, 0.31, 0.069, 93, 0.027, 'triangle');
        tone(188, 0.25, 0.077, 558);
        if (name === 'roar') {
          noise(134, 530, 1.12, 0.34);
          tone(87, 0.93, 0.21, 41, 0, 'triangle');
        }
        break;
      case 'explosion':
        noise(1720, 83, 1.1, 0.327);
        noise(361, 75, 1.05, 0.51, 0.068);
        tone(142, 0.83, 0.29, 37);
        tone(56, 1.15, 0.22, 29, 0.17);
        break;
      case 'slip':
        noise(2100, 570, 0.256, 0.2);
        noise(4480, 1900, 0.111, 0.11, 0.045);
        tone(724, 0.146, 0.042, 325, 0.039);
        noise(975, 332, 0.194, 0.134, 0.137);
        break;
      case 'landing':
        noise(680, 132, 0.24, 0.29);
        tone(119, 0.262, 0.235, 44);
        noise(2480, 710, 0.097, 0.147, 0.032);
        tone(305, 0.124, 0.06, 184, 0.078);
        noise(628, 124, 0.38, 0.12, 0.111);
        break;
      case 'death':
        tone(277, 1.82, 0.149, 88);
        tone(220, 1.48, 0.093, 73, 0.28);
        noise(3200, 331, 0.86, 0.113);
        break;
      case 'hurt':
      case 'thud':
      case 'error':
        tone(189, 0.283, 0.193, 57, 0, 'triangle');
        noise(711, 130, 0.191, 0.178);
        break;
    }
    return true;
  }
}
