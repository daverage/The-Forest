/**
 * Help is easy to find (GDD: The guides → Choosing). If the player is not
 * following any guide, then after a few seconds the guides become easier to spot
 * and to hear: a bigger, brighter glow, a pillar of light above the trees, louder
 * and more frequent chimes. It rises gradually, and eases away as soon as the
 * player follows again. The guides never move towards the player; they just
 * become impossible to miss. Pure logic.
 */
import type { Tuning } from "../state/StateModel";

export class Beacon {
  /** 0–1: how strongly the guides are calling attention to themselves. */
  value = 0;
  private idle = 0;

  constructor(private readonly tuning: Tuning) {}

  /**
   * @param anyGuide  a guide is on screen (visible and not resting)
   * @param following how many guides the player is following right now
   */
  update(dt: number, anyGuide: boolean, following: number): number {
    const b = this.tuning.beacon;
    if (!anyGuide) {
      this.idle = 0;
      this.value = Math.max(0, this.value - dt / b.fallSeconds);
    } else if (following > 0) {
      this.idle = 0;
      this.value = Math.max(0, this.value - dt / b.fallSeconds);
    } else {
      this.idle += dt;
      if (this.idle >= b.afterSeconds) this.value = Math.min(1, this.value + dt / b.riseSeconds);
    }
    return this.value;
  }
}
