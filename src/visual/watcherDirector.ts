/**
 * The watcher's own rhythm (pure). A presence keeps the player company now and then, growing with Distress: its visits come further
 * apart while the player is calm and closer together near the peak, last longer and stand nearer at the peak. During a visit it is
 * just off to the side and behind (see presence.ts), and it is mostly heard, not seen: sometimes its footsteps fall in with the
 * player's own for a few steps, almost in time, and sometimes it breathes.
 *
 * Limits (GDD non-negotiables): it does not chase, never comes nearer, never touches or blocks; never in the meadow; gone entirely
 * with all three guides followed; following guides spaces it out; gentler intensities space it out and quieten it.
 */
import type { Tuning } from "../state/StateModel";
import type { Rng } from "../audio/rng";

export interface WatcherInput {
  distress: number;
  /** Guides being followed (0–3). */
  helped: number;
  /** 0 in the forest, 1 in the meadow. */
  field: number;
  /** Intensity escalation speed (Gentle 0.5, Standard 1, Full 1.25): slower intensities space it out. */
  escalation: number;
  /** Is a visit under way (the figure is still there)? The clock to the next one waits until it has gone. */
  busy: boolean;
}

export interface WatcherVisit {
  /** Where it keeps to, round from the player's facing (degrees, positive to the right): beside and behind. */
  relDeg: number;
  /** Metres from the player. */
  distance: number;
  /** Seconds it stays if it is not spotted. */
  stay: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const between = (r: readonly number[], k: number) => lerp(r[0], r[1], k);

export class WatcherDirector {
  private timer: number;
  private clock = 0;
  private pending: number[] = [];
  private boutLeft = 0;
  private breathTimer = 0;

  constructor(
    private readonly tuning: Tuning,
    private readonly rng: Rng,
  ) {
    this.timer = tuning.presence.watcher.firstAfterSeconds;
  }

  /** 0 at `fromDistress`, 1 at 100. */
  level(distress: number): number {
    const w = this.tuning.presence.watcher;
    return Math.min(1, Math.max(0, (distress - w.fromDistress) / (100 - w.fromDistress)));
  }

  /** How strongly the figure shows at this Distress (multiplies its opacity). */
  strength(distress: number): number {
    return between(this.tuning.presence.watcher.alpha, this.level(distress));
  }

  /** Is it allowed at all right now? */
  allowed(input: Pick<WatcherInput, "distress" | "helped" | "field">): boolean {
    const w = this.tuning.presence.watcher;
    return input.field < 0.3 && input.helped < 3 && input.distress >= w.fromDistress;
  }

  /** Seconds between visits at this Distress and help (before the random spread). */
  interval(input: Pick<WatcherInput, "distress" | "helped" | "escalation">): number {
    const w = this.tuning.presence.watcher;
    const help = w.helpedFactor[Math.min(w.helpedFactor.length - 1, Math.max(0, Math.floor(input.helped)))];
    return between(w.intervalSeconds, this.level(input.distress)) * help / Math.max(0.25, input.escalation);
  }

  /** Every frame. Returns a new visit, or null. */
  update(dt: number, input: WatcherInput): WatcherVisit | null {
    this.clock += dt;
    if (!this.allowed(input) || input.busy) return null;
    this.timer -= dt;
    if (this.timer > 0) return null;
    const w = this.tuning.presence.watcher;
    const d = this.level(input.distress);
    this.timer = this.interval(input) * (0.75 + 0.5 * this.rng());
    const side = this.rng() < 0.5 ? -1 : 1;
    const near = lerp(w.distanceCalm[0], w.distancePeak[0], d);
    const far = lerp(w.distanceCalm[1], w.distancePeak[1], d);
    this.boutLeft = 0;
    this.pending = [];
    this.breathTimer = between(w.firstBreathSeconds, this.rng());
    return {
      relDeg: side * between(w.flankDeg, this.rng()),
      distance: lerp(near, far, this.rng()),
      stay: between(w.visitSeconds, d),
    };
  }

  /**
   * The player took a step while it is there. Sometimes a short run of its own steps begins, landing with the player's, a hair
   * behind; it ends after a few steps or when the player stops.
   */
  playerStep(distress: number, escalation: number): void {
    const w = this.tuning.presence.watcher;
    if (distress < w.footstepsFromDistress) return;
    if (this.boutLeft <= 0) {
      if (this.rng() >= between(w.footstepBoutChance, this.level(distress)) * Math.min(1, escalation)) return;
      this.boutLeft = Math.round(between(w.footstepBoutSteps, this.rng()));
    }
    this.boutLeft--;
    this.pending.push(this.clock + between(w.footstepLagSeconds, this.rng()));
  }

  /** How many of its steps fall due now (call once per frame after `update`). */
  dueSteps(): number {
    const before = this.pending.length;
    this.pending = this.pending.filter((t) => t > this.clock);
    return before - this.pending.length;
  }

  /** Should it breathe now? Call every frame while it is there. */
  breathe(dt: number, distress: number, escalation: number): boolean {
    this.breathTimer -= dt;
    if (this.breathTimer > 0) return false;
    const w = this.tuning.presence.watcher;
    this.breathTimer = between(w.breathEverySeconds, this.level(distress)) * (0.7 + 0.6 * this.rng()) / Math.max(0.25, escalation);
    return true;
  }

  /** The visit is over (or it has been seen): no more of its steps. */
  stop(): void {
    this.pending = [];
    this.boutLeft = 0;
  }

  /** Volume of one of its steps at this Distress (a share of the player's own footstep level). */
  stepVolume(distress: number): number {
    return between(this.tuning.presence.watcher.footstepVolume, this.level(distress));
  }

  /** Volume of a breath at this Distress. */
  breathVolume(distress: number): number {
    return between(this.tuning.presence.watcher.breathVolume, this.level(distress));
  }
}

/**
 * The apparition's rhythm (pure): a figure glimpsed in the distance among the trees, ahead and off to one side. Its own timer, also
 * growing with Distress (more often, nearer, more solid); it waits while either figure is showing, so the two never overlap.
 */
export class ApparitionDirector {
  private timer: number;

  constructor(
    private readonly tuning: Tuning,
    private readonly rng: Rng,
  ) {
    this.timer = tuning.presence.apparition.firstAfterSeconds;
  }

  level(distress: number): number {
    const a = this.tuning.presence.apparition;
    return Math.min(1, Math.max(0, (distress - a.fromDistress) / (100 - a.fromDistress)));
  }

  allowed(input: Pick<WatcherInput, "distress" | "helped" | "field">): boolean {
    return input.field < 0.3 && input.helped < 3 && input.distress >= this.tuning.presence.apparition.fromDistress;
  }

  interval(input: Pick<WatcherInput, "distress" | "helped" | "escalation">): number {
    const a = this.tuning.presence.apparition;
    const help = a.helpedFactor[Math.min(a.helpedFactor.length - 1, Math.max(0, Math.floor(input.helped)))];
    return between(a.intervalSeconds, this.level(input.distress)) * help / Math.max(0.25, input.escalation);
  }

  /** Every frame. Returns the distance for a new apparition, or null. `busy`: either figure is showing. */
  update(dt: number, input: WatcherInput): number | null {
    if (!this.allowed(input) || input.busy) return null;
    this.timer -= dt;
    if (this.timer > 0) return null;
    const a = this.tuning.presence.apparition;
    const d = this.level(input.distress);
    this.timer = this.interval(input) * (0.75 + 0.5 * this.rng());
    return lerp(lerp(a.distanceCalm[0], a.distancePeak[0], d), lerp(a.distanceCalm[1], a.distancePeak[1], d), this.rng());
  }

  /** How strongly it shows at this Distress (multiplies its opacity). */
  strength(distress: number): number {
    return between(this.tuning.presence.apparition.alpha, this.level(distress));
  }
}
