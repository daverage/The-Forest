/**
 * The single source of truth for the experience (GDD: Core loop, Architecture).
 *
 * Inputs (player, guides) report what happened this frame; outputs (audio,
 * visual, world directors) read `distress` and `light` and nothing else.
 * Pure TypeScript with no Babylon imports, so it can be unit-tested in Node.
 */
import tuningJson from "./tuning.json";
import type { IntensitySettings } from "./intensity";

export type Tuning = typeof tuningJson;
export type GuideId = "rabbit" | "deer" | "support";

export interface FrameInput {
  /** Seconds since last update. */
  dt: number;
  moving: boolean;
  running: boolean;
  /** Number of voice chases triggered this frame (gaze check). */
  chases: number;
  /** Guides the player is currently following. */
  following: ReadonlySet<GuideId>;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export class StateModel {
  distress = 0;
  light = 0;
  /** Seconds the player has been standing still. */
  stillSeconds = 0;
  /** Seconds Light has been held at or above the exit threshold. */
  exitHoldSeconds = 0;
  /** Seconds Distress has been at peak (drives check-in and auto-ease). */
  peakSeconds = 0;
  /** Seconds the deer has been followed (decays when not). Drives its build-up and voice reduction. */
  deerFollowSeconds = 0;
  readonly everFollowed = new Set<GuideId>();

  constructor(
    public intensity: IntensitySettings,
    readonly tuning: Tuning = tuningJson,
  ) {}

  /** 0.3 → 1 over 30 s of following: the effect builds the longer you stay. */
  get deerFactor(): number {
    const d = this.tuning.guides.deer;
    return Math.min(1, d.startFactor + ((1 - d.startFactor) * this.deerFollowSeconds) / d.buildSeconds);
  }

  /** How many voices the deer has quietened: one fewer every 20 s of following. */
  get voiceReduction(): number {
    return Math.floor(this.deerFollowSeconds / this.tuning.guides.deer.voiceDropEverySeconds);
  }

  get exitUnlocked(): boolean {
    const t = this.tuning.exit;
    const guidesOk = !t.requireAllGuidesFollowed || this.everFollowed.size === 3;
    return guidesOk && this.exitHoldSeconds >= t.holdSeconds;
  }

  update(input: FrameInput): void {
    const { dt } = input;
    const d = this.tuning.distress;
    const g = this.tuning.guides;
    const speed = this.intensity.escalationSpeed;

    for (const id of input.following) this.everFollowed.add(id);

    // --- Distress ---------------------------------------------------------
    this.stillSeconds = input.moving ? 0 : this.stillSeconds + dt;

    let delta = 0;
    if (input.running) {
      delta -= d.runFall;
    } else if (this.stillSeconds > d.stillDelaySeconds) {
      delta += d.stillRise * speed;
    } else {
      delta += d.walkRise * speed;
    }

    let next = this.distress + delta * dt + input.chases * d.chaseSpike * speed;

    // Running only helps down to a floor; the support guide lowers that floor.
    if (input.running && this.distress >= (input.following.has("support") ? g.support.distressFloor : d.runFloor)) {
      const floor = input.following.has("support") ? g.support.distressFloor : d.runFloor;
      next = Math.max(next, floor);
    }

    // The deer's effect builds the longer it is followed, and eases Distress
    // down to a floor rather than erasing it.
    const deer = input.following.has("deer");
    this.deerFollowSeconds = deer ? this.deerFollowSeconds + dt : Math.max(0, this.deerFollowSeconds - 2 * dt);
    if (deer && next > g.deer.distressFloor) {
      next = Math.max(g.deer.distressFloor, next - g.deer.distressFall * this.deerFactor * dt);
    }
    this.distress = clamp(next, 0, 100);

    // --- Light ------------------------------------------------------------
    // Every guide helps; together they help more. Drains only with no guide.
    const l = this.tuning.light;
    const count = input.following.size;
    const lightDelta =
      count === 0
        ? -l.lostGuideDrain
        : count * l.perGuideRise + (count === 3 ? l.allThreeBonus : 0);
    this.light = clamp(this.light + lightDelta * dt, 0, 100);

    // --- Timers -----------------------------------------------------------
    this.exitHoldSeconds =
      this.light >= this.tuning.exit.lightThreshold ? this.exitHoldSeconds + dt : 0;
    this.peakSeconds =
      this.distress >= this.tuning.safety.peakDistress ? this.peakSeconds + dt : 0;
  }
}
