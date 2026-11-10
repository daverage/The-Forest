/**
 * Restraint for the distress effects: used, not overused. Every one-off effect (a nursery rhyme, a creak, a sound behind you, the
 * forest holding its breath, a presence at the edge of the view) asks this pacer for permission first. It says no when:
 *  - the experience has only just begun (nothing in the first seconds: the forest is quiet before it turns),
 *  - any other effect happened too recently (so they never pile up; the gap shortens as Distress rises),
 *  - this kind of effect happened too recently, or is the one that just happened (so there is variety),
 * and everything is spaced further apart for someone who is being helped (following two or three guides) and on gentler
 * intensities. It keeps no measure of its own: it is a rate limiter on top of Distress, which stays the one thing that decides.
 */
import type { Tuning } from "../state/StateModel";

export type EventKind = "rhyme" | "creak" | "behind" | "hush" | "peripheral";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export class EventPacer {
  private clock = 0;
  private lastAny = -Infinity;
  private lastOfKind: Partial<Record<EventKind, number>> = {};
  private lastKind: EventKind | null = null;
  private distress = 0;
  private helped = 0;
  private escalation = 1;

  constructor(private readonly tuning: Tuning) {}

  update(dt: number): void {
    this.clock += dt;
  }

  /** What the pacer needs to know each frame: Distress, how many guides are being followed, the intensity's escalation speed. */
  setContext(distress: number, helped: number, escalationSpeed: number): void {
    this.distress = distress;
    this.helped = helped;
    this.escalation = escalationSpeed;
  }

  /** How many times longer everything is spaced: more for a helped player, more on gentler intensities, less on Full. */
  spacingFactor(): number {
    const p = this.tuning.pacing;
    const helpedFactor = this.helped >= 3 ? p.helpedFactor * 2 : this.helped === 2 ? p.helpedFactor : this.helped === 1 ? 1 + (p.helpedFactor - 1) * 0.4 : 1;
    return helpedFactor / Math.min(1.25, Math.max(0.5, this.escalation));
  }

  /** The least time between any two effects at the current Distress, in seconds. */
  globalGap(): number {
    const p = this.tuning.pacing;
    const d = clamp01(this.distress / 100);
    return (p.globalGapCalm + (p.globalGapPeak - p.globalGapCalm) * d) * this.spacingFactor();
  }

  kindGap(kind: EventKind): number {
    return this.tuning.pacing.kindGap[kind] * this.spacingFactor();
  }

  /** Ask to do an effect now. If it is allowed, the pacer notes it and returns true. */
  request(kind: EventKind): boolean {
    const p = this.tuning.pacing;
    if (this.clock < p.startQuietSeconds) return false;
    // The presence effects get first call: the background ones (rhyme, creak) wait a little longer after any effect, so a presence
    // (which only checks every few seconds) is not always beaten to the free slot.
    const wait = kind === "rhyme" || kind === "creak" ? this.globalGap() * 1.5 : this.globalGap();
    const recovery = this.lastKind ? p.quietAfter[this.lastKind] * this.spacingFactor() : 0;
    if (this.clock - this.lastAny < Math.max(wait, recovery)) return false;
    const since = this.clock - (this.lastOfKind[kind] ?? -Infinity);
    if (since < this.kindGap(kind)) return false;
    // Never the same kind twice running, unless a long while has passed.
    if (this.lastKind === kind && since < this.kindGap(kind) * 3) return false;
    this.lastAny = this.clock;
    this.lastOfKind[kind] = this.clock;
    this.lastKind = kind;
    return true;
  }
}
