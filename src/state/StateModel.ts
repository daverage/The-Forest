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
  /** Starts above zero: the dread is already there when the forest begins (tuning `distress.start`). */
  distress: number;
  light = 0;
  /** Seconds the player has been standing still. */
  stillSeconds = 0;
  /** Seconds Light has been held at or above the exit threshold. */
  exitHoldSeconds = 0;
  /** Seconds Distress has been at peak (drives check-in and auto-ease). */
  peakSeconds = 0;
  /** Seconds each guide has been followed (decays when not). Drives each guide's build-up. */
  readonly followSeconds: Record<GuideId, number> = { rabbit: 0, deer: 0, support: 0 };
  /**
   * When set, Distress eases towards this value and nothing else moves it:
   * the forest edge and the field (GDD: phases 5 and 6). Null in the forest.
   */
  settleTarget: number | null = null;
  /**
   * How in sync the guides are, 0–1. Grows with consistent following (faster the
   * more guides are followed), fades slowly when you stop. See tuning `harmony`.
   */
  harmony = 0;
  /** At the edge and in the field Light stays full: the guides rest and nothing drains it. */
  lightLocked = false;
  readonly everFollowed = new Set<GuideId>();

  constructor(
    public intensity: IntensitySettings,
    readonly tuning: Tuning = tuningJson,
  ) {
    this.distress = tuning.distress.start;
  }

  /** 0.3 → 1 over 30 s of following: the effect builds the longer you stay. */
  get deerFactor(): number {
    const d = this.tuning.guides.deer;
    return Math.min(1, d.startFactor + ((1 - d.startFactor) * this.followSeconds.deer) / d.buildSeconds);
  }

  /** 0–1 build-up of the rabbit (fog thins) and the third guide (blur clears, birdsong). */
  get rabbitFactor(): number {
    return Math.min(1, this.followSeconds.rabbit / this.tuning.guides.rabbit.buildSeconds);
  }
  get supportFactor(): number {
    return Math.min(1, this.followSeconds.support / this.tuning.guides.support.buildSeconds);
  }

  /** How many voices the deer has quietened: one fewer every 20 s of following. */
  get voiceReduction(): number {
    return Math.floor(this.followSeconds.deer / this.tuning.guides.deer.voiceDropEverySeconds);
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
    } else if (input.following.size === 0) {
      // Alone, the dread keeps building as you walk. Walking after a guide holds it off: it only eases (below).
      delta += d.walkRise * speed;
    }

    let next = this.distress + delta * dt + input.chases * d.chaseSpike * speed;

    // Running only helps down to a floor; the support guide lowers that floor.
    if (input.running) {
      const floor = input.following.has("support") ? g.support.distressFloor : d.runFloor;
      next = Math.max(next, Math.min(this.distress, floor)); // running cannot take it below the floor (it does not lift it to the floor either)
    }

    // Following any guide eases Distress a little, more with more guides (GDD: one helps a
    // little, two help more), down to a floor.
    const followed = input.following.size;
    if (followed > 0 && next > g.followReliefFloor) {
      next = Math.max(g.followReliefFloor, next - g.followRelief * followed * dt);
    }

    // The deer's effect builds the longer it is followed, and eases Distress
    // down to a floor rather than erasing it.
    const deer = input.following.has("deer");
    for (const id of ['rabbit', 'deer', 'support'] as const) {
      this.followSeconds[id] = input.following.has(id) ? this.followSeconds[id] + dt : Math.max(0, this.followSeconds[id] - 2 * dt);
    }
    if (deer && next > g.deer.distressFloor) {
      next = Math.max(g.deer.distressFloor, next - g.deer.distressFall * this.deerFactor * dt);
    }
    if (this.settleTarget !== null) {
      // Edge and field: Distress glides to the target, whatever else is going on.
      const rate = this.tuning.edge.settleRate * dt;
      next = this.distress + Math.max(-rate, Math.min(rate, this.settleTarget - this.distress));
    }
    this.distress = clamp(next, 0, 100);

    // --- Light ------------------------------------------------------------
    // Every guide helps; together they help more. Drains only with no guide.
    const l = this.tuning.light;
    const count = input.following.size;
    const lightDelta = this.lightLocked
      ? Math.max(0, Math.min(1, (100 - this.light) / Math.max(dt, 1e-6)))
      : count === 0
        ? -l.lostGuideDrain
        : count * l.perGuideRise * (1 + this.harmony * l.harmonyBonus);
    this.light = clamp(this.light + lightDelta * dt, 0, 100);

    // --- Harmony ----------------------------------------------------------
    const h = this.tuning.harmony;
    this.harmony = clamp(
      this.harmony + (count === 0 ? -h.decayPerSecond : h.gainPerGuideSecond * count) * dt,
      0,
      1,
    );

    // --- Timers -----------------------------------------------------------
    // The way out opens when Distress itself has come down (and every kind of help has been followed), and stays down for a while.
    this.exitHoldSeconds = this.distress <= this.tuning.exit.distressBelow ? this.exitHoldSeconds + dt : 0;
    this.peakSeconds =
      this.distress >= this.tuning.safety.peakDistress ? this.peakSeconds + dt : 0;
  }
}
