/**
 * Guide behaviour (GDD: The guides). A guide appears at the edge of vision,
 * waits a few seconds, then walks at a steady pace and pauses if the player
 * falls back. It never calls the player, never comes towards them and never
 * blocks the path: following is always the player's choice. If the player
 * strays too far for too long the guide fades and reappears elsewhere later.
 *
 * Pure TypeScript (no Babylon), tested in Node. Used for the deer now; the
 * rabbit and the third guide reuse it with different speeds.
 */
import type { Rng } from "../audio/rng";
import { wrapAngle } from "../audio/VoiceDirector";
import type { Tuning } from "../state/StateModel";

export type GuideState = "hidden" | "fadingIn" | "waiting" | "leading" | "looking" | "fadingOut";

export interface GuideParams {
  speed: number;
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

const DEG = Math.PI / 180;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class GuideBehaviour {
  state: GuideState = "hidden";
  x = 0;
  z = 0;
  /** Direction of travel. */
  heading = 0;
  /** Direction the model faces (turns to look back at the player). */
  facing = 0;
  alpha = 0;
  moving = false;
  /** Seconds beyond the lose distance. */
  farSeconds = 0;

  private timer = 0;
  private respawnIn = 0;
  private autoRespawn = false;
  private lookTimer = 0;
  private wander = 0;
  private wanderTimer = 0;

  constructor(
    private readonly params: GuideParams,
    private readonly tuning: Tuning,
    private readonly rng: Rng,
  ) {}

  get visible(): boolean {
    return this.state !== "hidden";
  }

  /** Appear at the edge of the player's vision, ahead of them. */
  summon(player: Pose): void {
    const p = this.params;
    const angle = player.yaw + (this.rng() * 2 - 1) * p.spawnConeDeg * DEG;
    const dist = lerp(p.spawnDistanceMin, p.spawnDistanceMax, this.rng());
    this.x = player.x + Math.sin(angle) * dist;
    this.z = player.z + Math.cos(angle) * dist;
    this.heading = angle + (this.rng() * 2 - 1) * 20 * DEG; // away from the player
    this.facing = this.heading;
    this.alpha = 0;
    this.state = "fadingIn";
    this.timer = 0;
    this.farSeconds = 0;
    this.lookTimer = p.lookBackEverySeconds * (0.7 + 0.6 * this.rng());
    this.autoRespawn = true;
  }

  /**
   * Advance one frame. `collide` lets the world push the guide out of trunks.
   * Returns whether the player is following (near enough and roughly behind).
   */
  update(dt: number, player: Pose, collide?: (pos: { x: number; z: number }) => void): boolean {
    const p = this.params;
    const g = this.tuning.guides;

    if (this.state === "hidden") {
      if (this.autoRespawn) {
        this.respawnIn -= dt;
        if (this.respawnIn <= 0) this.summon(player);
      }
      return false;
    }

    const dx = player.x - this.x;
    const dz = player.z - this.z;
    const dist = Math.hypot(dx, dz);
    const towardPlayer = Math.atan2(dx, dz);
    this.moving = false;

    switch (this.state) {
      case "fadingIn":
        this.alpha = Math.min(1, this.alpha + dt / p.fadeSeconds);
        if (this.alpha >= 1) {
          this.state = "waiting";
          this.timer = 0;
        }
        break;
      case "waiting":
        this.timer += dt;
        if (this.timer >= p.waitSeconds) this.state = "leading";
        break;
      case "leading":
      case "looking": {
        this.lookTimer -= dt;
        if (this.state === "leading" && this.lookTimer <= 0 && dist < g.followRadiusMax) {
          this.state = "looking";
          this.timer = 0;
        }
        if (this.state === "looking") {
          this.timer += dt;
          if (this.timer >= p.lookBackSeconds) {
            this.state = "leading";
            this.lookTimer = p.lookBackEverySeconds * (0.7 + 0.6 * this.rng());
          }
          break;
        }
        // Pause if the player has fallen back beyond the follow radius.
        if (dist <= g.followRadiusMax) {
          this.wanderTimer -= dt;
          if (this.wanderTimer <= 0) {
            this.wander = (this.rng() * 2 - 1) * 12 * DEG; // radians per second
            this.wanderTimer = 3 + this.rng() * 4;
          }
          this.heading += this.wander * dt;
          this.x += Math.sin(this.heading) * p.speed * dt;
          this.z += Math.cos(this.heading) * p.speed * dt;
          if (collide) {
            const pos = { x: this.x, z: this.z };
            collide(pos);
            this.x = pos.x;
            this.z = pos.z;
          }
          this.moving = true;
        }
        break;
      }
      case "fadingOut":
        this.alpha = Math.max(0, this.alpha - dt / p.fadeSeconds);
        if (this.alpha <= 0) {
          this.state = "hidden";
          this.respawnIn = lerp(g.respawnMinSeconds, g.respawnMaxSeconds, this.rng());
        }
        break;
    }

    // Visual facing eases towards the player while looking back, else along the path.
    const wantFacing = this.state === "looking" ? towardPlayer : this.heading;
    this.facing += wrapAngle(wantFacing - this.facing) * Math.min(1, dt * 4);

    // Too far for too long: fade away and come back later (relapse is recoverable).
    if (this.state !== "fadingOut" && this.state !== "fadingIn") {
      if (dist > g.loseDistance) this.farSeconds += dt;
      else this.farSeconds = 0;
      if (this.farSeconds >= g.loseSeconds) {
        this.state = "fadingOut";
        this.farSeconds = 0;
      }
    }

    // Following = near enough, visible, and the player is roughly behind the guide.
    if (this.alpha < 0.5 || this.state === "fadingOut") return false;
    const behind = Math.abs(wrapAngle(towardPlayer - this.heading)) >= g.followBehindMinDeg * DEG;
    return dist <= g.followRadiusMax && behind;
  }
}
