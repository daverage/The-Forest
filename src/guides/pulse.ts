/**
 * The guides' glow pulses (GDD: How guides appear → harmony). Out of sync, each
 * guide pulses at its own rhythm. As harmony rises the rhythms drift together
 * until all three breathe as one. It is how the player can *see* that the
 * guides are coming into step. Pure maths.
 */
import type { GuideId } from "../state/StateModel";

const TWO_PI = Math.PI * 2;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Pulse rate of each guide on its own, in Hz. */
const OWN_RATE: Record<GuideId, number> = { rabbit: 0.37, deer: 0.19, support: 0.13 };
const START_PHASE: Record<GuideId, number> = { rabbit: 0, deer: 2.1, support: 4.2 };

export class PulseSync {
  private readonly phase: Record<GuideId, number> = { ...START_PHASE };
  private common = 0;

  /** `commonSeconds` is the shared breathing period once in sync (tuning `visual.pulseSeconds`). */
  constructor(private readonly commonSeconds: number) {}

  update(dt: number, harmony: number): void {
    const h = Math.min(1, Math.max(0, harmony));
    const commonRate = 1 / this.commonSeconds;
    this.common += TWO_PI * commonRate * dt;
    for (const id of Object.keys(this.phase) as GuideId[]) {
      this.phase[id] += TWO_PI * lerp(OWN_RATE[id], commonRate, h) * dt;
      // Pull gently towards the shared phase, harder the more in sync they are.
      this.phase[id] += wrap(this.common - this.phase[id]) * Math.min(1, dt * h * 1.5);
    }
  }

  /** 0–1 brightness of this guide's pulse right now. */
  value(id: GuideId): number {
    return 0.5 + 0.5 * Math.sin(this.phase[id]);
  }
}
