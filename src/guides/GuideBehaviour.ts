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
  /** The way it last walked, so its body faces where it is going (a guide never walks backwards). */
  private moveHeading = 0;
  /** Whether the player is following this guide right now. */
  following = false;
  /** Scales how close the player must be to count as following: 1 with assisted follow (the default), smaller without it. */
  followScale = 1;
  /** Seconds beyond the lose distance. */
  farSeconds = 0;
  /** Seconds the guide has been making no progress towards its slot (a trunk in the way). */
  stuckSeconds = 0;
  /** Longest it has been stuck (for tests and the tuning panel). */
  maxStuckSeconds = 0;
  /** How often it had to slip away and reappear to get free of a trunk (for tests). */
  relocations = 0;
  /** Set when the guide faded away because the player strayed; the director clears it when it returns. */
  needsRespawn = false;

  private timer = 0;
  private age = 0;
  private progressTimer = 0;
  private alongSum = 0;
  private expectedSum = 0;
  private relocateTo: { x: number; z: number } | null = null;
  private quickFade = false;
  private quickFadeIn = false;
  private restAround: { x: number; z: number } | null = null;
  /** In the meadow, a spot to wander or hop to (set by the director while the animals play); null: stand and rest. */
  playGoal: { x: number; z: number; speed: number } | null = null;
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
    this.quickFade = false;
    this.quickFadeIn = false;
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

  /** Appear (fade in, never walk in) a few metres ahead of the player: the auto-ease for someone at their peak. */
  appearNear(player: Pose, min: number, max: number, coneDeg: number): void {
    const angle = player.yaw + (this.rng() * 2 - 1) * coneDeg * DEG;
    const dist = lerp(min, max, this.rng());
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

  /**
   * In the meadow the guides stop and rest where they are, calm and unhurried. They never
   * jump: one that is a little far from the player strolls over (see update).
   */
  rest(around: { x: number; z: number }): void {
    this.state = "resting";
    this.moving = false;
    this.following = false;
    this.farSeconds = 0;
    this.needsRespawn = false;
    this.restAround = { x: around.x, z: around.z };
  }

  /**
   * A free spot a couple of metres on towards the slot (or a little to either side), found by
   * trying the landing point and asking the world whether a trunk would push it back.
   */
  private freeSpotTowards(ux: number, uz: number, d: number, ctx: GuideContext): { x: number; z: number } | null {
    const hop = Math.min(2.5, d);
    for (const deg of [0, 35, -35, 70, -70, 110, -110]) {
      const a = (deg * Math.PI) / 180;
      const dirx = ux * Math.cos(a) - uz * Math.sin(a);
      const dirz = uz * Math.cos(a) + ux * Math.sin(a);
      const landing = { x: this.x + dirx * hop, z: this.z + dirz * hop };
      const probe = { ...landing };
      ctx.collide?.(probe);
      if (Math.hypot(probe.x - landing.x, probe.z - landing.z) < 0.05) return landing;
    }
    return null;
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
      case "resting": {
        this.alpha = Math.min(1, this.alpha + dt / p.fadeSeconds);
        if (this.playGoal) {
          // Playing in the meadow: head for the spot at its own pace, facing the way it goes. Never towards the player: it is
          // pushed away, faster than it can walk, if it strays within 3 m of them (guides never crowd or chase the player).
          const gx = this.playGoal.x - this.x;
          const gz = this.playGoal.z - this.z;
          const gd = Math.hypot(gx, gz);
          if (gd < 0.4) this.playGoal = null;
          else {
            const step = Math.min(gd, this.playGoal.speed * dt);
            const nx = this.x + (gx / gd) * step;
            const nz = this.z + (gz / gd) * step;
            // Never step into the 3.5 m round the player: give that goal up (the director picks another).
            const nearNew = Math.hypot(player.x - nx, player.z - nz);
            if (nearNew < g.play.keepFromPlayer && nearNew < dist) this.playGoal = null;
            else {
              this.x = nx;
              this.z = nz;
            }
            if (!this.playGoal) return false;
            this.facing += wrapAngle(Math.atan2(gx, gz) - this.facing) * Math.min(1, dt * 5);
            this.moving = true;
          }
          if (dist < g.play.keepFromPlayer && dist > 0.01) {
            this.x -= (dx / dist) * 3.2 * dt;
            this.z -= (dz / dist) * 3.2 * dt;
          }
          this.following = false;
          return false;
        }
        this.facing += wrapAngle(towardPlayer - this.facing) * Math.min(1, dt * 2);
        // Stroll to within resting distance of where the meadow began, if not already close.
        if (this.restAround) {
          const rx = this.restAround.x - this.x;
          const rz = this.restAround.z - this.z;
          const rd = Math.hypot(rx, rz);
          if (rd > g.restRadiusMax) {
            const speed = Math.min(1.2, rd - g.restRadiusMax);
            this.x += (rx / rd) * speed * dt;
            this.z += (rz / rd) * speed * dt;
            this.moving = true;
          }
        }
        this.following = false;
        return false;
      }
      case "fadingIn":
        this.alpha = Math.min(1, this.alpha + dt / (this.quickFadeIn ? g.unstickFadeSeconds : p.fadeSeconds));
        if (this.alpha >= 1) {
          // A guide that only slipped past a trunk goes straight back to leading; a new one waits.
          this.state = this.quickFadeIn ? "leading" : "waiting";
          this.quickFade = false;
          this.quickFadeIn = false;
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
        if (this.state === "leading" && this.lookTimer <= 0 && dist < g.followRadiusMax * this.followScale) {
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
          // Looking back means stopping and turning, like an animal glancing round; it never walks backwards while facing the player.
          const speed = this.state === "looking" ? 0 : Math.min(ctx.chaseSpeed, d * 3);
          if (speed > 0.05) {
            const ux = tx / d;
            const uz = tz / d;
            const dir = ctx.avoid ? ctx.avoid(this.x, this.z, ux, uz) : { x: ux, z: uz };
            const px = this.x;
            const pz = this.z;
            this.x += dir.x * speed * dt;
            this.z += dir.z * speed * dt;
            if (ctx.collide) {
              const pos = { x: this.x, z: this.z };
              ctx.collide(pos);
              this.x = pos.x;
              this.z = pos.z;
            }
            this.moving = true;
            this.moveHeading = Math.atan2(dir.x, dir.z);
            // Stuck? Judge by how far it got in the direction it was trying to go, over a window of
            // time. Being pushed back and forth between two trunks looks like movement but gains
            // nothing; chasing a slot that is itself moving about does gain ground.
            if (d > 1.5) {
              this.alongSum += (this.x - px) * ux + (this.z - pz) * uz;
              this.expectedSum += speed * dt;
              this.progressTimer += dt;
              if (this.progressTimer >= 1.2) {
                const stuck = this.expectedSum > 0.5 && this.alongSum < this.expectedSum * 0.25;
                this.stuckSeconds = stuck ? this.stuckSeconds + this.progressTimer : 0;
                this.progressTimer = 0;
                this.alongSum = 0;
                this.expectedSum = 0;
              }
            } else {
              this.progressTimer = 0;
              this.alongSum = 0;
              this.expectedSum = 0;
              this.stuckSeconds = 0;
            }
            this.maxStuckSeconds = Math.max(this.maxStuckSeconds, this.stuckSeconds);
            if (this.stuckSeconds >= 1.2) {
              // Wedged: slip away and reappear at a free spot nearer the slot (a short fade, never a pop).
              this.stuckSeconds = 0;
              this.progressTimer = 0;
              this.alongSum = 0;
              this.expectedSum = 0;
              this.relocations++;
              this.relocateTo = this.freeSpotTowards(ux, uz, d, ctx) ?? { x: ctx.target.x, z: ctx.target.z };
              this.state = "fadingOut";
              this.quickFade = true;
            }
          }
        }
        break;
      case "fadingOut":
        this.alpha = Math.max(0, this.alpha - dt / (this.quickFade ? g.unstickFadeSeconds : p.fadeSeconds));
        if (this.alpha <= 0) {
          if (this.relocateTo) {
            // Not lost, just stuck: reappear at the slot and carry on.
            this.x = this.relocateTo.x;
            this.z = this.relocateTo.z;
            this.relocateTo = null;
            this.state = "fadingIn";
            this.following = false;
            this.quickFadeIn = true;
          } else {
            this.state = "hidden";
            this.needsRespawn = true;
          }
        }
        break;
    }

    // Visual facing eases towards the player while looking back, else along the way.
    const wantFacing = this.moving ? this.moveHeading : this.state === "looking" ? towardPlayer : ctx.pathHeading;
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
      ? dist <= (g.followRadiusMax + g.followKeepExtraRadius) * this.followScale && rel >= g.followKeepBehindMinDeg * DEG
      : dist <= g.followRadiusMax * this.followScale && rel >= g.followBehindMinDeg * DEG;
    return this.following;
  }
}
