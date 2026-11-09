/**
 * One guide (GDD: The guides). It appears at the edge of vision (or beside the
 * others), waits a few seconds, then holds its slot in the group's formation
 * while the group walks the way out (see GuideDirector). It looks back at the
 * player now and then. It never calls the player, never comes towards them and
 * never blocks their path: following is always the player's choice. If the
 * player strays too far for too long the guide fades and the director brings it
 * back later.
 *
 * Pure TypeScript (no Babylon), tested in Node.
 */
import type { Rng } from "../audio/rng";
import { wrapAngle } from "../audio/VoiceDirector";
import type { Tuning } from "../state/StateModel";

export type GuideState = "hidden" | "fadingIn" | "waiting" | "leading" | "looking" | "fadingOut" | "resting";

export interface GuideParams {
  waitSeconds: number;
  fadeSeconds: number;
  spawnDistanceMin: number;
  spawnDistanceMax: number;
  spawnConeDeg: number;
  lookBackEverySeconds: number;
  lookBackSeconds: number;
}

export interface Pose {
  x: number;
  z: number;
  yaw: number;
}

/** What the director tells a guide each frame. */
export interface GuideContext {
  /** The guide's slot in the formation. Null: stay where you are. */
  target: { x: number; z: number } | null;
  /** Direction of the way (radians, direction = (sin, cos)). */
  pathHeading: number;
  /** Fastest the guide may move this frame to keep its slot. */
  chaseSpeed: number;
  /**
   * Whether the player is within the lose distance of at least one guide. A guide
   * only fades if the player has strayed from the whole group, not just from it.
   */
  groupNear: boolean;
  /** Lets the world push the guide out of trunks. */
  collide?: (pos: { x: number; z: number }) => void;
  /** Turns a direction of travel to go round a trunk ahead (unit vector in, unit vector out). */
  avoid?: (x: number, z: number, dx: number, dz: number) => { x: number; z: number };
}

const DEG = Math.PI / 180;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class GuideBehaviour {
  state: GuideState = "hidden";
  x = 0;
  z = 0;
  /** Direction the model faces (turns to look back at the player). */
  facing = 0;
  /** Direction of the way. */
  heading = 0;
  alpha = 0;
  moving = false;
  /** Whether the player is following this guide right now. */
  following = false;
  /** Seconds beyond the lose distance. */
  farSeconds = 0;
  /** Seconds the guide has been making no progress towards its slot (a trunk in the way). */
  stuckSeconds = 0;
  /** Longest it has been stuck (for tests and the tuning panel). */
  maxStuckSeconds = 0;
  /** How often it had to hop or fade-and-reappear to get free (for tests). */
  hops = 0;
  relocations = 0;
  /** Set when the guide faded away because the player strayed; the director clears it when it returns. */
  needsRespawn = false;

  private timer = 0;
  private age = 0;
  private lastHopAt = -100;
  private progressTimer = 0;
  private progressStart = 0;
  private relocateTo: { x: number; z: number } | null = null;
  private wait: number;
  private lookTimer = 0;

  constructor(
    private readonly params: GuideParams,
    private readonly tuning: Tuning,
    private readonly rng: Rng,
  ) {
    this.wait = params.waitSeconds;
  }

  get visible(): boolean {
    return this.state !== "hidden";
  }

  private begin(waitSeconds: number): void {
    this.alpha = 0;
    this.state = "fadingIn";
    this.timer = 0;
    this.wait = waitSeconds;
    this.farSeconds = 0;
    this.following = false;
    this.needsRespawn = false;
    this.lookTimer = this.params.lookBackEverySeconds * (0.7 + 0.6 * this.rng());
  }

  /** Appear at the edge of the player's vision, ahead of them. */
  summon(player: Pose): void {
    const p = this.params;
    const angle = player.yaw + (this.rng() * 2 - 1) * p.spawnConeDeg * DEG;
    const dist = lerp(p.spawnDistanceMin, p.spawnDistanceMax, this.rng());
    this.x = player.x + Math.sin(angle) * dist;
    this.z = player.z + Math.cos(angle) * dist;
    this.heading = angle;
    this.facing = angle;
    this.begin(this.params.waitSeconds);
  }

  /** Appear near the rest of the group (a newcomer joins), then take a slot. */
  summonNear(anchor: { x: number; z: number }, heading: number, waitSeconds: number): void {
    const g = this.tuning.guides;
    const a = this.rng() * Math.PI * 2;
    const dist = lerp(g.spawnNearAnchorMin, g.spawnNearAnchorMax, this.rng());
    this.x = anchor.x + Math.sin(a) * dist;
    this.z = anchor.z + Math.cos(a) * dist;
    this.heading = heading;
    this.facing = heading;
    this.begin(waitSeconds);
  }

  /** In the meadow the guides settle close by and rest, calm and unhurried. */
  rest(around: { x: number; z: number }): void {
    const g = this.tuning.guides;
    const a = this.rng() * Math.PI * 2;
    const dist = lerp(g.restRadiusMin, g.restRadiusMax, this.rng());
    this.x = around.x + Math.sin(a) * dist;
    this.z = around.z + Math.cos(a) * dist;
    this.state = "resting";
    this.moving = false;
    this.following = false;
    this.farSeconds = 0;
    this.needsRespawn = false;
  }

  /**
   * Hop past an obstacle: try landing a couple of metres on towards the slot, then
   * a little to either side, and take the first spot that is free of trunks.
   */
  private hopFree(ux: number, uz: number, d: number, ctx: GuideContext): boolean {
    const hop = Math.min(2.5, d);
    for (const deg of [0, 35, -35, 70, -70, 110, -110]) {
      const a = (deg * Math.PI) / 180;
      const dirx = ux * Math.cos(a) - uz * Math.sin(a);
      const dirz = uz * Math.cos(a) + ux * Math.sin(a);
      const landing = { x: this.x + dirx * hop, z: this.z + dirz * hop };
      const probe = { ...landing };
      ctx.collide?.(probe);
      if (Math.hypot(probe.x - landing.x, probe.z - landing.z) < 0.05) {
        this.x = landing.x;
        this.z = landing.z;
        return true;
      }
    }
    return false;
  }

  /** Advance one frame. Returns whether the player is following this guide. */
  update(dt: number, player: Pose, ctx: GuideContext): boolean {
    const p = this.params;
    const g = this.tuning.guides;
    if (this.state === "hidden") return false;

    this.age += dt;
    this.heading = ctx.pathHeading;
    const dx = player.x - this.x;
    const dz = player.z - this.z;
    const dist = Math.hypot(dx, dz);
    const towardPlayer = Math.atan2(dx, dz);
    this.moving = false;

    switch (this.state) {
      case "resting":
        this.alpha = Math.min(1, this.alpha + dt / p.fadeSeconds);
        this.facing += wrapAngle(towardPlayer - this.facing) * Math.min(1, dt * 2);
        this.following = false;
        return false;
      case "fadingIn":
        this.alpha = Math.min(1, this.alpha + dt / p.fadeSeconds);
        if (this.alpha >= 1) {
          this.state = "waiting";
          this.timer = 0;
        }
        break;
      case "waiting":
        this.timer += dt;
        if (this.timer >= this.wait) this.state = "leading";
        break;
      case "leading":
      case "looking":
        this.lookTimer -= dt;
        if (this.state === "leading" && this.lookTimer <= 0 && dist < g.followRadiusMax) {
          this.state = "looking";
          this.timer = 0;
        } else if (this.state === "looking") {
          this.timer += dt;
          if (this.timer >= p.lookBackSeconds) {
            this.state = "leading";
            this.lookTimer = p.lookBackEverySeconds * (0.7 + 0.6 * this.rng());
          }
        }
        // Hold the slot in the formation (still walking while looking back), going round trunks.
        if (ctx.target) {
          const tx = ctx.target.x - this.x;
          const tz = ctx.target.z - this.z;
          const d = Math.hypot(tx, tz);
          const speed = Math.min(ctx.chaseSpeed, d * 3);
          if (speed > 0.05) {
            const ux = tx / d;
            const uz = tz / d;
            const dir = ctx.avoid ? ctx.avoid(this.x, this.z, ux, uz) : { x: ux, z: uz };
            this.x += dir.x * speed * dt;
            this.z += dir.z * speed * dt;
            if (ctx.collide) {
              const pos = { x: this.x, z: this.z };
              ctx.collide(pos);
              this.x = pos.x;
              this.z = pos.z;
            }
            this.moving = true;
            // Stuck? Judge by progress towards the slot over a window of time, not by how far it
            // moved in one frame (being pushed back and forth between two trunks looks like movement).
            if (d > 1.5) {
              this.progressTimer += dt;
              if (this.progressTimer >= 1.2) {
                this.stuckSeconds = this.progressStart - d < 0.3 ? this.stuckSeconds + this.progressTimer : 0;
                this.progressTimer = 0;
                this.progressStart = d;
              }
            } else {
              this.progressTimer = 0;
              this.progressStart = d;
              this.stuckSeconds = 0;
            }
            this.maxStuckSeconds = Math.max(this.maxStuckSeconds, this.stuckSeconds);
            if (this.stuckSeconds >= 1.2) {
              this.stuckSeconds = 0;
              this.progressTimer = 0;
              this.progressStart = d;
              if (this.age - this.lastHopAt < 5 || !this.hopFree(ux, uz, d, ctx)) {
                // Hopping hasn't worked (or only just did): fade out and reappear at the slot.
                this.relocations++;
                this.relocateTo = { x: ctx.target.x, z: ctx.target.z };
                this.state = "fadingOut";
              } else {
                this.lastHopAt = this.age;
                this.hops++;
              }
            }
          }
        }
        break;
      case "fadingOut":
        this.alpha = Math.max(0, this.alpha - dt / p.fadeSeconds);
        if (this.alpha <= 0) {
          if (this.relocateTo) {
            // Not lost, just stuck: reappear at the slot and carry on.
            this.x = this.relocateTo.x;
            this.z = this.relocateTo.z;
            this.relocateTo = null;
            this.state = "fadingIn";
            this.following = false;
          } else {
            this.state = "hidden";
            this.needsRespawn = true;
          }
        }
        break;
    }

    // Visual facing eases towards the player while looking back, else along the way.
    const wantFacing = this.state === "looking" ? towardPlayer : ctx.pathHeading;
    this.facing += wrapAngle(wantFacing - this.facing) * Math.min(1, dt * 4);

    // Strayed from the whole group for too long: fade away and come back later (relapse is recoverable).
    if (this.state !== "fadingOut" && this.state !== "fadingIn") {
      if (!ctx.groupNear) this.farSeconds += dt;
      else this.farSeconds = 0;
      if (this.farSeconds >= g.loseSeconds) {
        this.state = "fadingOut";
        this.farSeconds = 0;
      }
    }

    // Following = near enough and roughly behind the guide. Once following, the
    // test relaxes a little, so it doesn't flicker at the edge of the range.
    if (this.alpha < 0.5 || this.state === "fadingOut") {
      this.following = false;
      return false;
    }
    const rel = Math.abs(wrapAngle(towardPlayer - ctx.pathHeading)); // 180° = directly behind
    this.following = this.following
      ? dist <= g.followRadiusMax + g.followKeepExtraRadius && rel >= g.followKeepBehindMinDeg * DEG
      : dist <= g.followRadiusMax && rel >= g.followBehindMinDeg * DEG;
    return this.following;
  }
}
