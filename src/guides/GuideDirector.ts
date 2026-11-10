/**
 * Runs the three guides as one group (GDD: The guides).
 *
 * The group walks a single straight way (the way out). An invisible anchor
 * keeps about five metres ahead of the player: it matches their pace, pauses if
 * they fall back, and moves off faster if they run. Each guide holds a slot
 * around the anchor. How far apart the slots are depends on harmony (see
 * StateModel): at first the guides pull well apart and drift in and out, so
 * following more than one is hard; as the player follows consistently, harmony
 * rises and they close ranks until they walk as one. So the guides "know" what
 * the others are doing, and getting in step is something the player earns.
 *
 * The next guide arrives only after the player has followed the guide before it for a
 * while (20 s, then 25 s; time spent not following it drains the count); it never arrives on a timer alone.
 * Pure TypeScript (no Babylon), tested in Node.
 */
import type { Rng } from "../audio/rng";
import type { IntensitySettings } from "../state/intensity";
import type { GuideId, Tuning } from "../state/StateModel";
import { GuideBehaviour, type GuideContext, type GuideParams, type Pose } from "./GuideBehaviour";

/**
 * The order the guides arrive in, which mirrors how help often begins (GDD: What the guides
 * represent): first reaching out to friends, family and medical support (the fox), then
 * medication (the rabbit), then therapy (the deer).
 */
export const GUIDE_ORDER: readonly GuideId[] = ["support", "rabbit", "deer"];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class GuideDirector {
  readonly guides: Record<GuideId, GuideBehaviour>;
  /** Seconds until the first guide arrives (or null once it has). For the tuning panel. */
  get firstGuideIn(): number | null {
    return this.summoned === 0 ? Math.max(0, this.intensity.guideFirstAppearSeconds - this.lastElapsed) : null;
  }
  private lastElapsed = 0;
  /** Off in the anxiety-only mode: no guide ever comes, and nothing here moves. */
  private enabled = true;
  setEnabled(on: boolean): void {
    this.enabled = on;
  }
  /** The group's reference point, always on the way. */
  anchor = { x: 0, z: 0 };
  /** Direction of the way out. */
  pathHeading = 0;
  /** The way twists and turns (gentle S-bends) until the way out opens; then it holds its heading so the meadow lies straight ahead. */
  private winding = true;
  private readonly windPhase = [0, 0];
  /** Current sideways spread between the outer guides, in metres. */
  separation = 0;
  /** Seconds the player has followed the most recently arrived guide (lapses drain it); the next guide comes at the tuning's threshold. */
  followProgress = 0;

  private summoned = 0;
  private clock = 0;
  private anchorSpeed = 0;
  private presence = 0;
  private readonly respawnIn: Record<GuideId, number> = { rabbit: 0, deer: 0, support: 0 };

  constructor(
    private readonly tuning: Tuning,
    private intensity: IntensitySettings,
    private readonly rng: Rng,
  ) {
    const g = tuning.guides;
    this.windPhase[0] = rng() * Math.PI * 2;
    this.windPhase[1] = rng() * Math.PI * 2;
    const base = (): GuideParams => ({
      waitSeconds: intensity.guideWaitSeconds,
      fadeSeconds: g.deer.fadeSeconds,
      spawnDistanceMin: g.deer.spawnDistanceMin,
      spawnDistanceMax: g.deer.spawnDistanceMax,
      spawnConeDeg: g.deer.spawnConeDeg,
      lookBackEverySeconds: g.deer.lookBackEverySeconds,
      lookBackSeconds: g.deer.lookBackSeconds,
    });
    this.guides = {
      rabbit: new GuideBehaviour(base(), tuning, rng),
      deer: new GuideBehaviour(base(), tuning, rng),
      support: new GuideBehaviour(base(), tuning, rng),
    };
  }

  /** Assisted follow (on by default): guides count as followed from further away. Off, the player must stay closer. */
  setAssisted(on: boolean): void {
    const k = on ? 1 : this.tuning.guides.assistedOffRadiusFactor;
    for (const id of GUIDE_ORDER) this.guides[id].followScale = k;
  }

  setIntensity(intensity: IntensitySettings): void {
    this.intensity = intensity;
  }

  get allSummoned(): boolean {
    return this.summoned >= GUIDE_ORDER.length;
  }

  get summonedCount(): number {
    return this.summoned;
  }

  /** Guides that are in the group right now. */
  private active(id: GuideId): boolean {
    const g = this.guides[id];
    return g.visible && g.alpha > 0.3 && g.state !== "fadingOut" && g.state !== "resting";
  }

  /** Bring in the next guide in order (also used by the tuning panel). */
  summonNext(player: Pose): GuideId | null {
    if (this.allSummoned) return null;
    const id = GUIDE_ORDER[this.summoned++];
    const guide = this.guides[id];
    if (this.summoned === 1) {
      guide.summon(player);
      this.setWay(player, guide);
    } else {
      guide.summonNear(this.anchor, this.pathHeading, this.tuning.guides.intro.newcomerWaitSeconds);
    }
    this.followProgress = 0;
    return id;
  }

  /**
   * Auto-ease (GDD: Get-outs during play): for someone who has been at their peak for a while, the newest guide appears
   * close by (it fades in a few metres ahead and waits; it never walks towards them), or the first guide comes in if none
   * has yet. Following stays the player's choice.
   */
  easeNow(player: Pose): void {
    if (this.summoned === 0) {
      this.summonNext(player);
      return;
    }
    const id = GUIDE_ORDER[this.summoned - 1];
    const a = this.tuning.guides.autoEase;
    const guide = this.guides[id];
    guide.appearNear(player, a.distanceMin, a.distanceMax, a.coneDeg);
    if (this.summoned === 1) this.setWay(player, guide);
  }

  /** The way runs from the player towards where the first guide appeared. */
  private setWay(player: Pose, guide: { x: number; z: number }): void {
    this.anchor = { x: guide.x, z: guide.z };
    this.pathHeading = Math.atan2(guide.x - player.x, guide.z - player.z);
    this.anchorSpeed = 0;
  }

  /**
   * Advance the group one frame. `velocity` is the player's actual velocity,
   * `harmony` comes from the StateModel. Returns which guides the player follows.
   */
  update(
    dt: number,
    elapsed: number,
    distress: number,
    player: Pose,
    velocity: { vx: number; vz: number },
    harmony: number,
    collide?: (pos: { x: number; z: number }) => void,
    avoid?: GuideContext["avoid"],
  ): Set<GuideId> {
    const g = this.tuning.guides;
    const f = g.formation;
    this.clock += dt;
    this.lastElapsed = elapsed;
    if (!this.enabled) return new Set<GuideId>();

    // The first guide comes only after the dread has built (Distress at firstAppearMinDistress) and a minimum wait, or at firstAppearMaxSeconds.
    if (this.summoned === 0) {
      // Not before the dread has had its time: after the set time AND once Distress has really built, or, at the latest, a hard limit.
      // (There is no earlier "rescue": the anxiety has to be felt before any help comes.)
      const waited = elapsed >= this.intensity.guideFirstAppearSeconds;
      if (waited && (distress >= g.firstAppearMinDistress || elapsed >= g.firstAppearMaxSeconds)) this.summonNext(player);
    } else if (this.summoned < GUIDE_ORDER.length) {
      // Each newcomer arrives only after the player has followed for a while.
      const need = this.summoned === 1 ? g.intro.secondAfterFollowSeconds : g.intro.thirdAfterFollowSeconds;
      if (this.followProgress >= need) this.summonNext(player);
    }

    this.respawnLost(dt, player);
    if (this.playing) this.playStep(dt, player);

    const active = GUIDE_ORDER.filter((id) => this.active(id));
    const leading = active.some((id) => this.guides[id].state === "leading" || this.guides[id].state === "looking");
    // The way bends: two slow waves of turning, so the path wanders in S-curves rather than running straight. Bends only
    // while the group is moving on (never while it waits), and gently enough (a turning circle of 12 m or more) to follow.
    if (this.winding && leading) {
      const w = g.winding;
      const moving = clamp(this.anchorSpeed / w.fullAtSpeed, 0, 1);
      const turn = w.turnRate1 * Math.sin((2 * Math.PI * this.clock) / w.period1 + this.windPhase[0]) + w.turnRate2 * Math.sin((2 * Math.PI * this.clock) / w.period2 + this.windPhase[1]);
      this.pathHeading += turn * moving * dt;
    }
    const dirX = Math.sin(this.pathHeading);
    const dirZ = Math.cos(this.pathHeading);

    // --- The anchor: about anchorGap ahead of the player, pausing if they fall back.
    let targetSpeed = 0;
    if (active.length > 0 && leading) {
      const ax = this.anchor.x - player.x;
      const az = this.anchor.z - player.z;
      const away = ax * dirX + az * dirZ; // metres the anchor is ahead of the player along the way
      const playerAlong = Math.max(0, velocity.vx * dirX + velocity.vz * dirZ);
      if (Math.hypot(ax, az) <= f.anchorPauseDistance) {
        targetSpeed = clamp(playerAlong + f.anchorGain * (f.anchorGap - away), 0, f.anchorMaxSpeed);
      }
    }
    this.anchorSpeed += (targetSpeed - this.anchorSpeed) * Math.min(1, dt * 3);
    this.anchor.x += dirX * this.anchorSpeed * dt;
    this.anchor.z += dirZ * this.anchorSpeed * dt;

    // --- The formation: sideways spread shrinks with harmony, and breathes in and out.
    this.presence += ((active.length >= 2 ? 1 : 0) - this.presence) * Math.min(1, dt / f.presenceRampSeconds);
    const breath = 1 - f.breathDepth * (0.5 + 0.5 * Math.sin((2 * Math.PI * this.clock) / f.breathSeconds));
    // Even in step, the guides never stand in a line or on one another: there is always `separationMin` between the first two.
    this.separation = (f.separationMin + (f.separationMax - f.separationMin) * (1 - clamp(harmony, 0, 1))) * breath * this.presence;
    const half = this.separation / 2;
    const rightX = Math.cos(this.pathHeading);
    const rightZ = -Math.sin(this.pathHeading);
    const calm = 1 - 0.8 * clamp(harmony, 0, 1);
    // Slots are by arrival order: the first two guides stand either side of the way, the third
    // stands centrally, a little ahead. (With one guide it simply stands on the way.)
    const slot = (id: GuideId) => {
      const index = GUIDE_ORDER.indexOf(id);
      let lateral = 0;
      let forward = 0;
      if (index === 0) lateral = -half;
      else if (index === 1) lateral = half;
      else forward = f.deerAheadMin + f.foxAhead * this.separation * 0.5;
      // Each guide has its own slow drift to and fro and back and forth (a different rhythm each), so they never settle into a
      // neat formation or move as one.
      const w = f.wander[id];
      lateral += w.lateral * Math.sin((2 * Math.PI * this.clock) / w.seconds + w.phase);
      forward += w.forward * Math.sin((2 * Math.PI * this.clock) / (w.seconds * 1.37) + w.phase * 2.1);
      // The rabbit darts ahead and back; harmony calms it.
      if (id === "rabbit") {
        forward += f.rabbitAhead + f.dartAmplitude * calm * (0.5 + 0.5 * Math.sin((2 * Math.PI * this.clock) / f.dartSeconds));
      }
      return { x: this.anchor.x + rightX * lateral + dirX * forward, z: this.anchor.z + rightZ * lateral + dirZ * forward };
    };

    const chaseSpeed = Math.min(f.chaseMaxSpeed, this.anchorSpeed + f.chaseExtraSpeed);
    // A guide only fades when the player has strayed from the whole group (so following one
    // guide never costs the player the others).
    const nearest = active.length ? Math.min(...active.map((id) => Math.hypot(this.guides[id].x - player.x, this.guides[id].z - player.z))) : 0;
    const groupNear = nearest <= g.loseDistance;
    const following = new Set<GuideId>();
    // Slots first, then any two that fall too close are pushed apart, so the guides never merge.
    const slots = {} as Record<GuideId, { x: number; z: number }>;
    for (const id of GUIDE_ORDER) slots[id] = slot(id);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < GUIDE_ORDER.length; i++) {
        for (let j = i + 1; j < GUIDE_ORDER.length; j++) {
          const a = slots[GUIDE_ORDER[i]];
          const b = slots[GUIDE_ORDER[j]];
          const ddx = b.x - a.x;
          const ddz = b.z - a.z;
          const dd = Math.hypot(ddx, ddz);
          if (dd < f.minGap) {
            const push = (f.minGap - dd) / 2;
            const ux = dd > 1e-6 ? ddx / dd : rightX;
            const uz = dd > 1e-6 ? ddz / dd : rightZ;
            a.x -= ux * push;
            a.z -= uz * push;
            b.x += ux * push;
            b.z += uz * push;
          }
        }
      }
    }
    for (const id of GUIDE_ORDER) {
      // A slot that falls inside a trunk is moved out of it, so no guide is sent to stand in a tree.
      const target = slots[id];
      collide?.(target);
      const ctx: GuideContext = { target, pathHeading: this.pathHeading, chaseSpeed, groupNear, collide, avoid };
      if (this.guides[id].update(dt, player, ctx)) following.add(id);
    }
    // Whatever the guides are doing (one stops to look back while the others walk on), they never pass through each other.
    for (let i = 0; i < GUIDE_ORDER.length; i++) {
      for (let j = i + 1; j < GUIDE_ORDER.length; j++) {
        const a = this.guides[GUIDE_ORDER[i]];
        const b = this.guides[GUIDE_ORDER[j]];
        if (!a.visible || !b.visible || a.state === "fadingIn" || b.state === "fadingIn") continue;
        const ddx = b.x - a.x;
        const ddz = b.z - a.z;
        const dd = Math.hypot(ddx, ddz);
        const space = f.minGap * 0.8;
        if (dd >= space) continue;
        const move = Math.min(space - dd, 6 * dt) / 2;
        const ux = dd > 1e-6 ? ddx / dd : rightX;
        const uz = dd > 1e-6 ? ddz / dd : rightZ;
        a.x -= ux * move;
        a.z -= uz * move;
        b.x += ux * move;
        b.z += uz * move;
      }
    }
    for (const id of GUIDE_ORDER) this.keepClear(this.guides[id], player, dt, collide);
    // Only following the guide who arrived last counts (it stands for the help you were just given), and
    // only while you are actually walking after it: standing near it earns nothing. A lapse costs: the
    // count drains while you are not following it at all.
    if (this.summoned > 0 && this.summoned < GUIDE_ORDER.length) {
      const latest = GUIDE_ORDER[this.summoned - 1];
      const advancing = velocity.vx * dirX + velocity.vz * dirZ >= g.intro.minAdvanceSpeed;
      if (following.has(latest)) {
        if (advancing) this.followProgress += dt;
      } else {
        this.followProgress = Math.max(0, this.followProgress - g.intro.lapseDrainPerSecond * dt);
      }
    }
    return following;
  }

  /**
   * Personal space: a guide never lets the player stand on it (and so lose it): inside `guides.personalSpace` it steps away from them,
   * smoothly, a little faster than the player can walk up to it. It only ever moves away, never towards the player.
   */
  private keepClear(guide: GuideBehaviour, player: Pose, dt: number, collide?: (pos: { x: number; z: number }) => void): void {
    if (!guide.visible || guide.state === "fadingIn" || guide.state === "fadingOut") return;
    const space = this.tuning.guides.personalSpace;
    const dx = guide.x - player.x;
    const dz = guide.z - player.z;
    const dist = Math.hypot(dx, dz);
    if (dist >= space) return;
    const ux = dist > 1e-6 ? dx / dist : Math.sin(this.pathHeading);
    const uz = dist > 1e-6 ? dz / dist : Math.cos(this.pathHeading);
    const move = Math.min(space - dist, this.tuning.guides.personalSpaceSpeed * dt);
    guide.x += ux * move;
    guide.z += uz * move;
    const pos = { x: guide.x, z: guide.z };
    collide?.(pos);
    guide.x = pos.x;
    guide.z = pos.z;
  }

  private playing = false;
  private readonly playTimer: Record<GuideId, number> = { rabbit: 0, deer: 0, support: 0 };

  /** In the meadow, once the player chooses to stay a little longer: the animals play (the rabbit hops about, the fox chases it, the deer wanders). */
  setPlaying(on: boolean): void {
    this.playing = on;
    if (!on) for (const id of GUIDE_ORDER) this.guides[id].playGoal = null;
  }

  /** A random spot for play near the player, never close to them. */
  private playSpot(player: Pose): { x: number; z: number } {
    const pl = this.tuning.guides.play;
    for (let tries = 0; tries < 6; tries++) {
      const a = this.rng() * Math.PI * 2;
      const r = lerp(pl.radiusMin, pl.radiusMax, this.rng());
      const spot = { x: player.x + Math.sin(a) * r, z: player.z + Math.cos(a) * r };
      if (Math.hypot(spot.x - player.x, spot.z - player.z) >= pl.keepFromPlayer) return spot;
    }
    return { x: player.x + pl.radiusMax, z: player.z };
  }

  private playStep(dt: number, player: Pose): void {
    const pl = this.tuning.guides.play;
    const rabbit = this.guides.rabbit;
    const fox = this.guides.support;
    const deer = this.guides.deer;
    for (const id of GUIDE_ORDER) this.playTimer[id] -= dt;
    // The rabbit hops from spot to spot, with pauses.
    if (this.playTimer.rabbit <= 0 && !rabbit.playGoal) {
      const spot = this.playSpot(player);
      rabbit.playGoal = { ...spot, speed: pl.rabbitSpeed };
      this.playTimer.rabbit = lerp(pl.rabbitPauseMin, pl.rabbitPauseMax, this.rng());
    }
    // The fox chases the rabbit; caught, the rabbit bounds away and the fox waits a moment before the next chase.
    const gap = Math.hypot(rabbit.x - fox.x, rabbit.z - fox.z);
    if (gap < pl.catchDistance) {
      const spot = this.playSpot(player);
      rabbit.playGoal = { x: spot.x, z: spot.z, speed: pl.rabbitSpeed * 1.4 };
      this.playTimer.rabbit = lerp(pl.rabbitPauseMin, pl.rabbitPauseMax, this.rng());
      fox.playGoal = null;
      this.playTimer.support = pl.foxPauseSeconds;
    } else if (this.playTimer.support <= 0) {
      fox.playGoal = { x: rabbit.x, z: rabbit.z, speed: pl.foxSpeed };
    }
    // The deer wanders slowly, with long pauses.
    if (this.playTimer.deer <= 0 && !deer.playGoal) {
      const spot = this.playSpot(player);
      deer.playGoal = { ...spot, speed: pl.deerSpeed };
      this.playTimer.deer = lerp(pl.deerPauseMin, pl.deerPauseMax, this.rng());
    }
  }

  setWinding(on: boolean): void {
    this.winding = on;
  }

  /** The most the way's heading changes in a second (radians), at the peak of a bend. */
  static maxTurnRate(tuning: Tuning): number {
    const w = tuning.guides.winding;
    return w.turnRate1 + w.turnRate2;
  }

  /** A guide that faded away because the player strayed comes back 20–40 s later. */
  private respawnLost(dt: number, player: Pose): void {
    const g = this.tuning.guides;
    for (const id of GUIDE_ORDER) {
      const guide = this.guides[id];
      if (!(guide.state === "hidden" && guide.needsRespawn)) continue;
      this.respawnIn[id] -= dt;
      if (this.respawnIn[id] > 0) {
        continue;
      }
      const othersActive = GUIDE_ORDER.some((o) => o !== id && this.active(o));
      const anchorFar = Math.hypot(this.anchor.x - player.x, this.anchor.z - player.z) > g.formation.respawnReanchorDistance;
      if (!othersActive || anchorFar) {
        guide.summon(player); // at the edge of vision, ahead of the player
        if (!othersActive) this.setWay(player, guide); // the group re-forms around the returning guide
      } else {
        guide.summonNear(this.anchor, this.pathHeading, g.intro.newcomerWaitSeconds);
      }
    }
    // (Timers are re-armed when a guide is lost, below.)
    for (const id of GUIDE_ORDER) {
      const guide = this.guides[id];
      if (guide.state === "fadingOut") this.respawnIn[id] = lerp(g.respawnMinSeconds, g.respawnMaxSeconds, this.rng());
    }
  }

  /** The guides settle near the player in the meadow. */
  restAll(around: { x: number; z: number }): void {
    for (const id of GUIDE_ORDER) this.guides[id].rest(around);
    this.summoned = GUIDE_ORDER.length;
  }
}
