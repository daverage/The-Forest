/**
 * Runs all three guides (GDD: The guides → How guides appear). The rabbit
 * appears first (after the intensity's first-appearance time, or when Distress
 * first passes 60), the deer about a minute later, then the third guide, each
 * at the edge of vision or near the others. Their paths drift towards each
 * other so the player can follow two or three at once. Pure TypeScript.
 */
import type { Rng } from "../audio/rng";
import type { IntensitySettings } from "../state/intensity";
import type { GuideId, Tuning } from "../state/StateModel";
import { GuideBehaviour, type GuideParams, type Pose } from "./GuideBehaviour";

export const GUIDE_ORDER: readonly GuideId[] = ["rabbit", "deer", "support"];

export class GuideDirector {
  readonly guides: Record<GuideId, GuideBehaviour>;
  private summoned = 0;
  private nextAt: number | null = null;

  constructor(
    private readonly tuning: Tuning,
    private intensity: IntensitySettings,
    rng: Rng,
  ) {
    const g = tuning.guides;
    const base = (speed: number, dart?: GuideParams["dart"]): GuideParams => ({
      speed,
      waitSeconds: intensity.guideWaitSeconds,
      fadeSeconds: g.deer.fadeSeconds,
      spawnDistanceMin: g.deer.spawnDistanceMin,
      spawnDistanceMax: g.deer.spawnDistanceMax,
      spawnConeDeg: g.deer.spawnConeDeg,
      lookBackEverySeconds: g.deer.lookBackEverySeconds,
      lookBackSeconds: g.deer.lookBackSeconds,
      dart,
    });
    this.guides = {
      rabbit: new GuideBehaviour(base(g.rabbit.speed, { moveSeconds: g.rabbit.dartMoveSeconds, pauseSeconds: g.rabbit.dartPauseSeconds }), tuning, rng),
      deer: new GuideBehaviour(base(g.deer.speed), tuning, rng),
      support: new GuideBehaviour(base(g.support.speed), tuning, rng),
    };
  }

  setIntensity(intensity: IntensitySettings): void {
    this.intensity = intensity;
  }

  get allSummoned(): boolean {
    return this.summoned >= GUIDE_ORDER.length;
  }

  /** Summon the next guide in order now (also used by the tuning panel). */
  summonNext(player: Pose, elapsed: number): GuideId | null {
    if (this.allSummoned) return null;
    const id = GUIDE_ORDER[this.summoned++];
    const anchor = this.anchor();
    if (anchor) this.guides[id].summonNear(anchor, player);
    else this.guides[id].summon(player);
    this.nextAt = this.allSummoned ? null : elapsed + this.tuning.guides.staggerSeconds;
    return id;
  }

  /** Advance every guide; returns which ones the player is following. */
  update(
    dt: number,
    elapsed: number,
    distress: number,
    player: Pose,
    collide?: (pos: { x: number; z: number }) => void,
  ): Set<GuideId> {
    const due =
      this.summoned === 0
        ? elapsed >= this.intensity.guideFirstAppearSeconds || distress >= this.tuning.guides.firstAppearDistress
        : this.nextAt !== null && elapsed >= this.nextAt;
    if (due) this.summonNext(player, elapsed);

    const following = new Set<GuideId>();
    for (const id of GUIDE_ORDER) {
      if (this.guides[id].update(dt, player, collide, this.attractorFor(id))) following.add(id);
    }
    return following;
  }

  /** The guides settle near the player in the field. */
  restAll(around: { x: number; z: number }): void {
    for (const id of GUIDE_ORDER) {
      const gb = this.guides[id];
      gb.rest(around);
    }
    this.nextAt = null;
    this.summoned = GUIDE_ORDER.length;
  }

  private active(id: GuideId): boolean {
    const g = this.guides[id];
    return g.visible && g.alpha > 0.3 && g.state !== "fadingOut" && g.state !== "resting";
  }

  /** A guide for a newcomer to appear next to. */
  private anchor(): { x: number; z: number; heading: number } | null {
    for (const id of GUIDE_ORDER) if (this.active(id)) return this.guides[id];
    return null;
  }

  /** Centre of the other guides, so each path drifts towards them. */
  private attractorFor(id: GuideId): { x: number; z: number } | null {
    const others = GUIDE_ORDER.filter((o) => o !== id && this.active(o));
    if (others.length === 0) return null;
    return {
      x: others.reduce((s, o) => s + this.guides[o].x, 0) / others.length,
      z: others.reduce((s, o) => s + this.guides[o].z, 0) / others.length,
    };
  }
}
