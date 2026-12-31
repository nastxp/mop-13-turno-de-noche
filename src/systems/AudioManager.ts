import { Score } from './audio/Score';
import { Foley, type LoopName } from './audio/Foley';
import type { RoomId } from '../types';

type Volumes = { master: number; music: number; sfx: number };

/** La misma mezcla estéreo sirve para el juego y las pruebas con OfflineAudioContext. */
export class Mix {
  readonly foley: Foley;
  private master: GainNode;
  private music: GainNode;
  private effects: GainNode;
  private duck: GainNode;
  private focus: GainNode;
  private paused = false;

  constructor(
    private c: BaseAudioContext,
    vol: Volumes,
  ) {
    this.master = c.createGain();
    this.music = c.createGain();
    this.effects = c.createGain();
    this.duck = c.createGain();
    this.focus = c.createGain();
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 9;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.19;
    this.music.connect(this.duck).connect(this.focus).connect(limiter);
    this.effects.connect(limiter);
    limiter.connect(this.master).connect(c.destination);
    this.foley = new Foley(c, this.effects);
    this.levels(vol, true);
  }
  levels(vol: Volumes, initial = false) {
    const set = (n: GainNode, value: number) => {
      if (initial) n.gain.value = value;
      else n.gain.setTargetAtTime(value, this.c.currentTime, 0.024);
    };
    set(this.master, vol.master);
    set(this.effects, vol.sfx * 1.78);
    set(this.music, vol.music * 2.08);
  }
  start() {
    return new Score(this.c, this.music);
  }
  pause(paused: boolean) {
    if (this.paused === paused) return;
    this.paused = paused;
    this.focus.gain.setTargetAtTime(paused ? 0.38 : 1, this.c.currentTime, 0.15);
  }
  cue(name: string, pan = 0, gain = 1, source?: import('./audio/Foley').Source) {
    if (!this.foley.play(name, pan, gain, source)) return;
    if (name === 'strain' || name === 'alarm' || name === 'chime' || name === 'death' || name === 'explosion') {
      const at = this.c.currentTime;
      const g = this.duck.gain;
      g.cancelScheduledValues(at);
      g.setTargetAtTime(0.42, at, 0.022);
      g.setTargetAtTime(1, at + (name === 'chime' ? 0.38 : 0.94), 0.34);
    }
  }
}

class AudioManager {
  ctx: AudioContext | null = null;
  private mixer?: Mix;
  private score?: Score;
  private timer?: number;
  private vol: Volumes = { master: 0.8, music: 0.45, sfx: 0.8 };
  private intensity = 0;
  party = false;

  init() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return;
      try {
        const c: AudioContext = new AC();
        this.mixer = new Mix(c, this.vol);
        this.ctx = c;
        Score.prepare(c);
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
  }

  setVolumes(v: Partial<Volumes>) {
    Object.assign(this.vol, v);
    this.mixer?.levels(this.vol);
  }
  sfx(name: string, pan = 0, gain = 1, source?: import('./audio/Foley').Source) {
    if (this.ctx?.state === 'running' && this.vol.sfx * this.vol.master > 0) this.mixer?.cue(name, pan, gain, source);
  }
  loop(name: LoopName, level: number, side = 0, source?: import('./audio/Foley').Source) {
    this.mixer?.foley.loop(name, level, side, source);
  }
  environment(room: RoomId, pov: boolean, power: number) {
    this.mixer?.foley.space(room, pov, Math.max(0, Math.min(1, power)));
  }
  stopLoops() {
    this.mixer?.foley.stop();
  }
  pause(paused: boolean) {
    this.mixer?.pause(paused);
  }
  setIntensity(v: number) {
    this.intensity = Math.max(0, Math.min(1, v));
  }
  startMusic() {
    if (!this.mixer || this.timer !== undefined) return;
    this.pause(false);
    this.score = this.mixer.start();
    const fill = () => {
      if (this.ctx?.state === 'running')
        this.score?.schedule(
          this.ctx.currentTime + 0.32,
          this.intensity,
          this.party,
          this.vol.music * this.vol.master === 0,
        );
    };
    fill();
    this.timer = window.setInterval(fill, 80);
  }
  stopMusic() {
    if (this.timer !== undefined) window.clearInterval(this.timer);
    this.timer = undefined;
    this.score?.stop();
    this.score = undefined;
    this.intensity = 0;
    this.party = false;
  }
}
export const audio = new AudioManager();
