import { shipIds, type ShipStyle } from '../data/fleet';

export const encounters: Record<ShipStyle, { event: string; label: string }> = {
  aurora: { event: 'criatura', label: 'Fuga del laboratorio' },
  fragua: { event: 'ratas', label: 'Plaga en las tuberías' },
  nexo: { event: 'insectos', label: 'Enjambre devoracables' },
};

export function dailyShift(now = Date.now()) {
  const day = new Date(now).toISOString().slice(0, 10);
  return {
    day,
    ship: shipIds[Math.floor(now / 86400000) % shipIds.length],
    seed: 'D' + day.replace(/-/g, ''),
    duration: 180,
  };
}

export type BonusStatus = {
  phase: 'chain' | 'offer' | 'rush' | 'paid' | 'expired';
  count: number;
  left: number;
  amount: number;
};

/** Una sola contabilidad por nave. Todo el tiempo es tiempo simulado, incluida la pausa. */
export class ShiftBonus {
  private streak = 0;
  private last = -Infinity;
  private phase: BonusStatus['phase'] = 'chain';
  private until = 0;
  private extra = 0;
  private offers = 0;
  private ready = 0;
  private lastPaid = 0;
  best = 0;
  credits = 0;
  completed = 0;

  advance(t: number) {
    if (t - this.last > 12) this.streak = 0;
    if (t < this.until) return;
    if (this.phase === 'offer') this.settle(t, 12);
    else if (this.phase === 'rush') this.settle(t, 0);
    else this.phase = 'chain';
  }

  clean(t: number, remaining: number) {
    this.advance(t);
    this.last = t;
    this.best = Math.max(this.best, ++this.streak);
    if (this.phase === 'rush') {
      if (++this.extra === 6) {
        this.completed++;
        this.settle(t, 36);
      }
    } else if (this.phase === 'chain' && this.streak >= 4 && t >= this.ready && this.offers < 2) {
      this.offers++;
      if (remaining < 54) this.settle(t, 12);
      else {
        this.phase = 'offer';
        this.until = t + 9;
      }
    }
  }

  accept(t: number) {
    this.advance(t);
    if (this.phase !== 'offer') return false;
    this.phase = 'rush';
    this.until = t + 45;
    this.extra = 0;
    return true;
  }

  private settle(t: number, amount: number) {
    this.phase = amount ? 'paid' : 'expired';
    this.lastPaid = amount;
    this.credits += amount;
    this.ready = t + 55;
    this.until = t + 3;
  }

  status(t: number): BonusStatus | null {
    if (this.phase === 'chain' && this.streak < 2) return null;
    return {
      phase: this.phase,
      count: this.phase === 'rush' ? this.extra : this.streak,
      amount: this.lastPaid,
      left: Math.max(0, Math.ceil((this.phase === 'chain' ? this.last + 12 : this.until) - t)),
    };
  }
}
