import { Rng } from '../../core/Rng';

// «Último relevo». Dieciséis compases en fa sostenido menor, con dos respuestas
// al motivo. El ritmo cambia al pasar de vigilancia a incidente o a fiesta.
const chords = [
  [30, 49, 56, 57, 64],
  [26, 50, 54, 57, 61],
  [33, 52, 56, 59, 61],
  [28, 47, 54, 56, 61],
  [30, 52, 57, 61, 68],
  [35, 50, 57, 61, 66],
  [26, 49, 54, 57, 64],
  [25, 49, 53, 59, 68],
];
const motif: number[][] = [
  [73, 0, 0, 68, 71, 0, 69, 0],
  [66, 0, 0, 0, 0, 64, 66, 0],
  [0, 0, 64, 0, 68, 0, 71, 0],
  [68, 0, 0, 0, 0, 0, 0, 0],
  [73, 0, 0, 68, 71, 0, 76, 0],
  [74, 0, 0, 0, 71, 0, 69, 0],
  [66, 0, 0, 0, 64, 0, 66, 0],
  [65, 0, 0, 0, 0, 0, 68, 0],
  [69, 0, 0, 73, 76, 0, 0, 0],
  [0, 0, 73, 0, 69, 0, 66, 0],
  [64, 0, 0, 0, 0, 0, 61, 0],
  [59, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 69, 0, 68, 0, 66, 0],
  [64, 0, 0, 0, 62, 0, 61, 0],
  [57, 0, 61, 0, 64, 0, 66, 0],
  [68, 0, 0, 0, 0, 0, 0, 0],
];
type Voice = 'keys' | 'glass' | 'sub' | 'kick' | 'rim' | 'hat';
const tau = 2 * Math.PI;
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);

/** Cada timbre se calcula una sola vez. Las notas se transponen al reproducirlo. */
function instrument(c: BaseAudioContext, voice: Voice) {
  const duration = { keys: 3.3, glass: 2.6, sub: 2.1, kick: 0.46, rim: 0.25, hat: 0.155 }[voice];
  const sr = 24000;
  const buffer = c.createBuffer(1, Math.ceil(duration * sr), sr);
  const a = buffer.getChannelData(0);
  const rng = new Rng(1849);
  let prev = 0;
  for (let i = 0; i < a.length; i++) {
    const t = i / sr;
    const rnd = rng.next() * 2 - 1;
    const hiss = (rnd - prev) * 0.55;
    prev = rnd;
    const p = t * tau * (voice === 'sub' ? 55 : 440);
    let sample = 0;
    switch (voice) {
      case 'keys':
        sample =
          (0.66 * Math.sin(p + 0.62 * Math.sin(2.007 * p) * Math.exp(-t * 8)) +
            0.24 * Math.sin(p * 1.0018) +
            0.09 * Math.sin(p * 3.017) * Math.exp(-t * 5)) *
            Math.exp(-t * 1.44) +
          0.055 * rnd * Math.exp(-t * 170);
        break;
      case 'glass':
        sample =
          (0.55 * Math.sin(p) +
            0.21 * Math.sin(p * 2.005) +
            0.16 * Math.sin(p * 4.137) * Math.exp(-t * 8) +
            0.055 * Math.sin(p * 5.42) * Math.exp(-t * 13)) *
          Math.exp(-t * 2.6);
        break;
      case 'sub':
        sample =
          Math.tanh(1.13 * Math.sin(p) + 0.31 * Math.sin(p * 2) + 0.18 * Math.sin(p * 3) * Math.exp(-t * 8)) *
          Math.exp(-t * 0.53);
        break;
      case 'kick':
        sample =
          Math.sin(tau * (49 * t + 2.18 * (1 - Math.exp(-t * 53)))) * Math.exp(-t * 10) +
          0.14 * rnd * Math.exp(-t * 240);
        break;
      case 'rim':
        sample =
          (0.45 * Math.sin(t * tau * 182) + 0.22 * Math.sin(t * tau * 367)) * Math.exp(-t * 32) +
          0.41 * hiss * Math.exp(-t * 17);
        break;
      case 'hat':
        sample = (hiss * 0.69 + 0.1 * Math.sin(t * tau * 6300)) * Math.exp(-t * 32);
        break;
    }
    a[i] = sample * Math.min(1, (a.length - i) / 120, i / (voice === 'keys' ? 138 : voice === 'sub' ? 215 : 14));
  }
  return buffer;
}

// El banco sigue al contexto de audio. Reintentar el turno reutiliza las muestras.
const banks = new WeakMap<BaseAudioContext, Map<Voice, AudioBuffer>>();
function bankFor(c: BaseAudioContext) {
  let bank = banks.get(c);
  if (!bank) {
    bank = new Map<Voice, AudioBuffer>();
    banks.set(c, bank);
  }
  return bank;
}

export class Score {
  private bank: Map<Voice, AudioBuffer>;

  /** Una voz por intervalo libre tras el primer gesto, sin iniciar la reproducción. */
  static prepare(c: AudioContext) {
    const bank = bankFor(c);
    const queue: Voice[] = ['sub', 'keys', 'kick', 'hat', 'glass', 'rim'];
    const next = () => {
      if (!queue.length || c.state === 'closed') return;
      const run = () => {
        if (c.state === 'closed') return;
        const voice = queue.shift()!;
        if (!bank.has(voice)) bank.set(voice, instrument(c, voice));
        next();
      };
      if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 350 });
      else setTimeout(run, 32);
    };
    next();
  }

  private out: GainNode;
  private padWave: PeriodicWave;
  private active = new Set<AudioScheduledSourceNode>();
  private cursor = 0;
  private next = 0;
  private pressure = 0;
  private tempo = 80;
  private dance = false;
  private stopAt = Infinity;

  constructor(
    private c: BaseAudioContext,
    bus: AudioNode,
  ) {
    this.bank = bankFor(c);
    this.out = c.createGain();
    this.out.connect(bus);
    this.padWave = c.createPeriodicWave(new Float32Array(7), new Float32Array([0, 1, 0.28, 0.13, 0.06, 0.025, 0.016]));
    // Dos reflexiones discretas a distinta distancia del oyente.
    for (const side of [-1, 1]) {
      const delay = c.createDelay();
      delay.delayTime.value = side === 1 ? 0.374 : 0.56;
      const eq = c.createBiquadFilter();
      eq.frequency.value = 2650;
      const gain = c.createGain();
      gain.gain.value = 0.164;
      const pan = c.createStereoPanner();
      pan.pan.value = side * 0.82;
      this.out.connect(delay).connect(eq).connect(gain).connect(pan).connect(bus);
    }
    this.next = c.currentTime + 0.06;
  }

  private voice(src: AudioScheduledSourceNode, at: number, end: number) {
    this.active.add(src);
    src.onended = () => this.active.delete(src);
    src.start(at);
    src.stop(end);
  }

  private note(voice: Voice, at: number, gain: number, pan: number, pitch = 0, len = 4) {
    const c = this.c;
    let buffer = this.bank.get(voice);
    if (!buffer) {
      buffer = instrument(c, voice);
      this.bank.set(voice, buffer);
    }
    const s = c.createBufferSource();
    s.buffer = buffer;
    const rate = pitch ? hz(pitch) / (voice === 'sub' ? 55 : 440) : 1;
    s.playbackRate.value = rate;
    const stop = at + Math.min(len, buffer.duration / rate);
    const volume = c.createGain(),
      place = c.createStereoPanner();
    place.pan.value = pan;
    volume.gain.setValueAtTime(gain, at);
    volume.gain.setValueAtTime(gain, Math.max(at, stop - 0.075));
    volume.gain.linearRampToValueAtTime(0, stop);
    s.connect(volume).connect(place).connect(this.out);
    this.voice(s, at, stop);
  }

  private swell(pitch: number, at: number, duration: number, side: number, level: number) {
    const c = this.c;
    const osc = c.createOscillator(),
      envelope = c.createGain(),
      pan = c.createStereoPanner();
    osc.setPeriodicWave(this.padWave);
    osc.frequency.value = hz(pitch);
    osc.detune.setValueAtTime(side * 4, at);
    osc.detune.linearRampToValueAtTime(-side * 2, at + duration);
    pan.pan.value = side * 0.68;
    const g = envelope.gain;
    g.setValueAtTime(0, at);
    g.linearRampToValueAtTime(level, at + 0.55);
    g.linearRampToValueAtTime(level * 0.66, at + duration * 0.79);
    g.linearRampToValueAtTime(0, at + duration + 0.6);
    osc.connect(envelope).connect(pan).connect(this.out);
    this.voice(osc, at, at + duration + 0.62);
  }

  /** Programación por reloj de audio. Un parón largo descarta el tiempo perdido. */
  schedule(until: number, tension: number, party: boolean, muted = false) {
    if (this.next < this.c.currentTime - 0.05) this.next = this.c.currentTime + 0.025;
    while (this.next < until && this.next < this.stopAt) {
      const step = this.cursor % 16;
      const bar = Math.floor(this.cursor / 16);
      this.pressure += (tension - this.pressure) * 0.13;
      if (step === 0) this.dance = party;
      this.tempo += ((this.dance ? 119 : 80 + this.pressure * 24) - this.tempo) * 0.1;
      const tick = 15 / this.tempo;
      const t = this.next + (step % 2 ? tick * 0.05 : 0);
      if (!muted) this.play(bar, step, t, tick);
      this.next += tick;
      this.cursor++;
    }
  }

  private play(bar: number, s: number, t: number, d: number) {
    const [root, a, b, c, e] = chords[bar % 8];
    const drive = this.dance ? 1 : this.pressure;
    const section = Math.floor(bar / 8) % 4;
    // Al borde de la rotura se repliegan las teclas y aparece un segundo pulso grave.
    const danger = this.dance ? 0 : Math.max(0, Math.min(1, (drive - .49) * 3.5));
    if (danger && (s === 2 || s === 10)) this.note('kick', t, danger * .084, s === 2 ? -.16 : .16);
    if (s === 0) {
      [a, b, c, e].forEach((n, j) => {
        for (const side of [-1, 1])
          this.swell(n, t + 0.019 * j, 16 * d, side, (0.029 - j * 0.0028) * (1 - drive * 0.29 - danger * .21));
      });
      this.note('sub', t, 0.135, 0, root, d * (drive > 0.45 ? 3.7 : 11.5));
    }
    if (s % 2 === 0) {
      const phrase = motif[bar % 16][s / 2];
      if (phrase && section !== 3) {
        this.note('keys', t, 0.104 - drive * 0.022 - danger * .042, -0.19, phrase);
        if (s === 0 || section === 1) this.note('glass', t + 0.013, 0.033, 0.52, phrase + 12);
      }
    }
    if ([3, 6, 10, 14].includes(s) && (section !== 0 || drive > 0.21 || bar % 2 === 1)) {
      const n = [a, c, b, e][[3, 6, 10, 14].indexOf(s)];
      this.note('keys', t, 0.027 + drive * 0.025, s % 3 ? 0.48 : -0.49, n + 12, d * 4.4);
    }
    if (s === 12 || (drive > 0.36 && (s === 3 || s === 6 || s === 10))) {
      this.note(
        'sub',
        t,
        0.078 + drive * 0.038,
        0,
        root + (s === 10 ? 12 : s === 12 && bar % 2 === 0 ? 7 : 0),
        d * 2.4,
      );
    }
    const beat = drive > 0.22 || section === 1 || section === 2;
    if (beat) {
      if (s === 0 || s === 8 || (this.dance && s % 4 === 0) || (drive > 0.45 && (s === 6 || s === 11)))
        this.note('kick', t, 0.094 + drive * 0.098, 0);
      if (s === 4 || s === 12) this.note('rim', t, 0.054 + drive * 0.055, 0.12);
      if (s % 4 === 2 || (drive > 0.51 && s % 2 === 0))
        this.note('hat', t, 0.026 + drive * 0.032, s % 4 === 2 ? 0.41 : -0.27);
      if (drive > 0.61 && s >= 13) this.note('hat', t, 0.024, -0.42);
    }
    if (this.dance && s % 4 === 2) for (const n of [a, b, e]) this.note('glass', t, 0.043, 0.15, n, d * 1.83);
  }

  stop() {
    this.stopAt = this.c.currentTime;
    this.out.gain.setTargetAtTime(0, this.stopAt, 0.025);
    for (const source of this.active) source.stop(this.stopAt + 0.14);
    this.active.clear();
  }
}
