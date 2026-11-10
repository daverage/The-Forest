/**
 * The feeling of being watched (pure scheduler). Now and then, never often, and only while Distress is up and the player is alone
 * with it, one of three things happens, picked by the weights in tuning:
 *  - "behind": a small sound a few metres away, outside the field of view (a leaf, a twig), that stops the moment the player turns to it,
 *  - "hush": the forest holds its breath for a couple of seconds,
 *  - "peripheral": a dark presence at the edge of the view that cannot be turned to.
 * Nothing here is a figure, a voice or a pursuer, and nothing comes closer. Each must be allowed by the EventPacer first.
 */
import type { Tuning } from "../state/StateModel";
import type { EventPacer } from "./pacer";
import type { Rng } from "./rng";

export type PresenceKind = "behind" | "hush" | "peripheral";

export interface PresenceInput {
  distress: number;
  /** How many guides are being followed. With all three the presence is gone altogether. */
  helped: number;
  /** 0 in the forest, 1 in the meadow. */
  field: number;
}

export class PresenceDirector {
  private timer: number;
  private rest = 0;
  private occurrences = 0;
  private lastKind: PresenceKind | null = null;

  constructor(
    private readonly tuning: Tuning,
    private readonly pacer: EventPacer,
    private readonly rng: Rng,
  ) {
    this.timer = tuning.presence.checkSeconds;
  }

  /** Returns what should happen now, or null (usually null). */
  update(dt: number, input: PresenceInput): PresenceKind | null {
    const p = this.tuning.presence;
    this.rest = Math.max(0, this.rest - dt);
    if (this.rest > 0) return null;
    if (input.field > 0.3 || input.distress < p.fromDistress || input.helped >= 3) return null;
    this.timer -= dt;
    if (this.timer > 0) return null;
    this.timer = p.checkSeconds * (0.8 + 0.4 * this.rng());
    const d = Math.min(1, Math.max(0, (input.distress - p.fromDistress) / (100 - p.fromDistress)));
    if (this.rng() > p.chanceAtLow + (p.chanceAtPeak - p.chanceAtLow) * d) return null;
    // The first appearance is never the forest going quiet (easy to miss): the player should learn that something is there.
    const kinds = (Object.keys(p.weights) as PresenceKind[]).filter(kind => kind !== this.lastKind && !(this.occurrences === 0 && kind === "hush"));
    const total = kinds.reduce((s, k) => s + p.weights[k], 0);
    let r = this.rng() * total;
    let pick = kinds[kinds.length - 1];
    for (const k of kinds) {
      r -= p.weights[k];
      if (r <= 0) {
        pick = k;
        break;
      }
    }
    if (!this.pacer.request(pick)) return null;
    // All three kinds share one rest: swapping a sound for a shadow must not bypass it.
    // Each recurrence earns more quiet time rather than becoming a familiar background rhythm.
    const [lo, hi] = p.restSeconds;
    this.rest = Math.min(p.maxRestSeconds, lo + (hi - lo) * this.rng() + this.occurrences * p.restGrowthSeconds) * (1 + (1 - d) * p.calmRestExtraFactor) * Math.max(1, this.pacer.spacingFactor());
    this.occurrences++;
    this.lastKind = pick;
    return pick;
  }
}
