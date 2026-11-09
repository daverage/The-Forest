/**
 * Running stamina (GDD: Mechanics → Running): 8 s of running, 6 s to recover.
 * Once empty, running stays off until stamina has recovered to `resumeAt`, so it
 * never stutters on and off. Pure logic.
 */
import type { Tuning } from "../state/StateModel";

export class Stamina {
  /** 0–1. */
  level = 1;
  private exhausted = false;

  constructor(private readonly tuning: Tuning) {}

  /** Returns whether the player is actually running this frame. */
  update(dt: number, wantsRun: boolean, moving: boolean): boolean {
    const s = this.tuning.stamina;
    const running = wantsRun && moving && !this.exhausted && this.level > 0;
    if (running) {
      this.level = Math.max(0, this.level - dt / s.runSeconds);
      if (this.level < 1e-6) {
        this.level = 0;
        this.exhausted = true;
      }
    } else {
      this.level = Math.min(1, this.level + dt / s.recoverSeconds);
      if (this.exhausted && this.level >= s.resumeAt) this.exhausted = false;
    }
    return running;
  }
}
