/**
 * Automatic quality step-down (GDD: Performance budget). If the average frame
 * rate stays below the threshold for the window, drop one level:
 *   0 full, 1 no blur, 2 also lower resolution.
 * Pure logic. The caller applies the level.
 */
import type { Tuning } from "../state/StateModel";

export class QualityGovernor {
  level = 0;
  private elapsed = 0;
  private frames = 0;

  constructor(private readonly tuning: Tuning) {}

  update(dt: number): number {
    if (!Number.isFinite(dt) || dt <= 0) return this.level;
    const q = this.tuning.quality;
    this.elapsed += dt;
    this.frames++;
    if (this.elapsed >= q.lowSeconds) {
      const fps = this.frames / this.elapsed;
      if (fps < q.lowFps && this.level < 2) this.level++;
      this.elapsed = 0;
      this.frames = 0;
    }
    return this.level;
  }
}
