import type { Rhythm } from './watch';
import type { RoomId } from '../types';
export type Move = 'curar' | 'guiar' | 'descargar' | 'relevar' | 'avisar' | 'flanquear' | 'esquivar';
export type Offer = { action: Move; role: string; room: RoomId; bond: number; distance: number };
export type Frame = {
  pressure: Rhythm;
  health: number;
  hull: number;
  threat: number;
  pests: number;
  gravity: boolean;
  vacuum: number;
  spray: number;
  pairs: number;
  actions: Offer[];
};
type Vote = { choice: number; tone: 'seco' | 'amable' };

export function validPass(pass: string) {
  return pass.length >= 16 && pass.length <= 96 && !/^sk-/i.test(pass.trim());
}

// Una instancia por anfitrión y turno. La clave de OpenAI nunca llega aquí.
export class Adviser {
  #pass = '';
  private next = 0;
  private active?: AbortController;
  private errors = 0;
  used = 0;
  accepted = 0;
  get enabled() {
    return !!this.#pass && this.errors < 2 && this.used < 8;
  }
  optIn(pass: string) {
    if (validPass(pass)) this.#pass = pass;
  }
  close() {
    this.#pass = '';
    this.active?.abort();
  }
  ready(now: number) {
    return this.enabled && !this.active && now >= this.next;
  }
  async choose(now: number, frame: Frame): Promise<Vote | null> {
    if (!this.ready(now) || frame.actions.length < 2) return null;
    const controller = (this.active = new AbortController());
    const timer = setTimeout(() => controller.abort(), 2400);
    this.next = now + 35;
    this.used++;
    try {
      const r = await fetch('/mp/adviser', {
        method: 'POST',
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pass: this.#pass, frame }),
      });
      if (!r.ok) {
        if ([401, 403, 404, 429, 503].includes(r.status)) this.close();
        throw Error('Sin servicio');
      }
      const result = await r.json();
      if (
        controller.signal.aborted ||
        !Number.isInteger(result?.choice) ||
        result.choice < 0 ||
        result.choice >= frame.actions.length ||
        !['seco', 'amable'].includes(result.tone)
      )
        throw Error('Orden inválida');
      this.accepted++;
      return { choice: result.choice, tone: result.tone };
    } catch {
      this.errors++;
      return null;
    } finally {
      clearTimeout(timer);
      this.active = undefined;
    }
  }
}
