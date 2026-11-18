import type { Tree } from "../world/tiles";

/**
 * The watcher (pure state machine and placement). Two kinds share this state machine. The APPARITION stands still in the distance,
 * half behind a trunk, off to one side of where the player is looking (`placeApparition`). The COMPANION is a presence that keeps the player company from just off to the side and behind,
 * never straight behind, never in front, at a steady distance. It does not chase: it never comes nearer, and it moves only to keep
 * its place beside and behind the player, never faster than `followTurnDegPerSec`, and never while it can be seen. A quick turn can
 * catch it at the edge of the view; then it stands still, and as soon as the player turns towards it (or it nears the centre) it
 * vanishes. It fades in slowly (no sudden appearance); vanishing is quicker, because a dim shape going away is never a flash.
 */
export type PresencePhase = "idle" | "in" | "here" | "out";

export interface WatcherSpot {
  x: number;
  z: number;
}

export interface WatcherTuning {
  /** It vanishes when the player turns towards it while it is within this share of the screen's width either side of the centre... */
  vanishScreenFraction: number;
  /** ...where "turning towards it" means turning its way at least this fast (degrees per second)... */
  vanishTurnDegPerSec: number;
  /** ...or when the player is this close (metres). */
  vanishDistance: number;
  /** It keeps its place only while this share of the screen width beyond the edge of the view. */
  followViewMargin: number;
  /** The fastest it swings round the player to keep its place (degrees per second). */
  followTurnDegPerSec: number;
}

const DEG = Math.PI / 180;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** How far across the screen a bearing `ang` (radians off centre) sits: 0 at the centre, 0.5 at the left or right edge. */
export function screenOffset(ang: number, halfWide: number): number {
  return ang >= Math.PI / 2 ? Infinity : (0.5 * Math.tan(ang)) / Math.tan(halfWide);
}

/** Angle between where the player looks and the spot, radians (0 = dead centre). Babylon yaw: direction = (sin a, cos a). */
export function offCentre(px: number, pz: number, yaw: number, spot: WatcherSpot): number {
  return Math.abs(wrap(Math.atan2(spot.x - px, spot.z - pz) - yaw));
}

/** Its place: `relDeg` round from where the player faces (positive to the right), `distance` away. */
export function placeFlank(px: number, pz: number, yaw: number, relDeg: number, distance: number): WatcherSpot {
  const b = yaw + relDeg * DEG;
  return { x: px + Math.sin(b) * distance, z: pz + Math.cos(b) * distance };
}

export interface ApparitionPlacement {
  /** Never nearer the centre of the view than this (degrees)... */
  minOffCentreDeg: number;
  /** ...and no further out than this share of half the view's width. */
  edgeFraction: number;
  /** How far round a trunk to look for one to stand behind (metres). */
  trunkSearch: number;
}

/**
 * Where the apparition stands: a bearing off to one side but inside the view, `distance` away, and if there is a trunk near that
 * line, just beside it and a little beyond it, so the trunk hides part of the figure. `halfWide` is half the view's width (radians).
 */
export function placeApparition(
  px: number,
  pz: number,
  yaw: number,
  halfWide: number,
  distance: number,
  trees: readonly Tree[],
  rng: () => number,
  t: ApparitionPlacement,
): WatcherSpot {
  const side = rng() < 0.5 ? -1 : 1;
  const lo = t.minOffCentreDeg * DEG;
  const hi = Math.max(lo, halfWide * t.edgeFraction);
  const bearing = yaw + side * (lo + rng() * (hi - lo));
  const want = { x: px + Math.sin(bearing) * distance, z: pz + Math.cos(bearing) * distance };
  let best: Tree | null = null;
  let bestD = t.trunkSearch;
  for (const tree of trees) {
    const d = Math.hypot(tree.x - want.x, tree.z - want.z);
    if (d < bestD && Math.hypot(tree.x - px, tree.z - pz) >= distance * 0.8) {
      const ang = offCentre(px, pz, yaw, tree);
      if (ang >= lo && ang <= hi) {
        best = tree;
        bestD = d;
      }
    }
  }
  if (!best) return want;
  // Just past the trunk, stepped out to the side away from the centre of the view, so it seems to stand behind the tree.
  const away = Math.atan2(best.x - px, best.z - pz);
  const out = Math.sign(wrap(away - yaw)) || side;
  const step = 0.45 * best.scale + 0.25;
  return {
    x: best.x + Math.sin(away) * 0.9 + Math.sin(away + (out * Math.PI) / 2) * step,
    z: best.z + Math.cos(away) * 0.9 + Math.cos(away + (out * Math.PI) / 2) * step,
  };
}

export class PeripheralPresence {
  phase: PresencePhase = "idle";
  /** 0 to 1, the share of the full strength. */
  alpha = 0;
  spot: WatcherSpot = { x: 0, z: 0 };
  /** While it keeps its place: where, relative to the player's facing (radians), and how far. Cleared once it is seen. */
  follow: { rel: number; distance: number } | null = null;
  /** True once it has been looked towards: it is going and will not return. */
  fled = false;
  /** 1 while it is off to the side; once it has fled, falls to 0 as the view nears it, so it is gone before the centre. */
  gazeFade = 1;
  private time = 0;
  private lingerFor = 7;
  private lastYaw: number | null = null;
  private outSeconds: number;

  constructor(
    private readonly fadeIn: number,
    private readonly fadeOut: number,
    private readonly vanishSeconds = fadeOut,
  ) {
    this.outSeconds = fadeOut;
  }

  /**
   * Begin one at `spot`. With `follow`, it keeps that place relative to the player while out of sight. `staySeconds` counts from
   * the moment it starts to appear; if it is not spotted by then, it goes.
   */
  show(spot: WatcherSpot, staySeconds: number, follow?: { rel: number; distance: number }): void {
    if (this.phase !== "idle") return;
    this.spot = { ...spot };
    this.follow = follow ? { ...follow } : null;
    this.lingerFor = Math.max(0, staySeconds - this.fadeIn);
    this.lastYaw = null;
    this.phase = "in";
    this.fled = false;
    this.gazeFade = 1;
    this.time = 0;
  }

  /** How strongly it shows right now (0 to 1). */
  get shown(): number {
    return this.alpha * this.gazeFade;
  }

  /** Is it there, keeping the player company (not seen, not going)? */
  get present(): boolean {
    return (this.phase === "in" || this.phase === "here") && !this.fled;
  }

  /** Make it go (the player is helped, or the meadow begins). A gentle fade, never a pop. */
  dismiss(): void {
    if (this.phase === "in" || this.phase === "here") {
      this.phase = "out";
      this.outSeconds = this.fadeOut;
      this.time = 0;
    }
  }

  /** The player is about to look at it: it is gone, quickly. */
  vanish(): void {
    if (this.phase === "in" || this.phase === "here" || (this.phase === "out" && !this.fled)) {
      this.phase = "out";
      this.fled = true;
      this.follow = null;
      this.outSeconds = Math.min(this.outSeconds, this.vanishSeconds);
      this.time = 0;
    }
  }

  /**
   * Every frame. Out of sight, it keeps its place beside and behind the player (at the same distance, swinging round no faster than
   * followTurnDegPerSec). In sight, it stands still. Spotted (the player turns towards it inside the middle band, it is within half
   * that band of the centre however it got there, or the player is close), it goes, fading with the angle so it is gone before the
   * centre at any turning speed.
   */
  watch(px: number, pz: number, yaw: number, dt: number, halfWide: number, t: WatcherTuning): void {
    const lastYaw = this.lastYaw;
    this.lastYaw = yaw;
    if (this.phase === "idle") return;
    let rel = wrap(Math.atan2(this.spot.x - px, this.spot.z - pz) - yaw);
    let across = screenOffset(Math.abs(rel), halfWide);
    if (this.follow) {
      if (across > 0.5 + t.followViewMargin) {
        const bearing = Math.atan2(this.spot.x - px, this.spot.z - pz);
        const want = wrap(yaw + this.follow.rel - bearing);
        const maxStep = t.followTurnDegPerSec * DEG * dt;
        const b = bearing + Math.max(-maxStep, Math.min(maxStep, want));
        this.spot = { x: px + Math.sin(b) * this.follow.distance, z: pz + Math.cos(b) * this.follow.distance };
        rel = wrap(b - yaw);
        across = screenOffset(Math.abs(rel), halfWide);
      } else {
        this.follow = null; // in view now: it stands still where it is
      }
    }
    if (this.fled) {
      const band = t.vanishScreenFraction;
      const k = Math.min(1, Math.max(0, (across - band * 0.4) / (band * 0.6)));
      this.gazeFade = Math.min(this.gazeFade, k * k * (3 - 2 * k)); // only ever goes down
      return;
    }
    const turningTowards = lastYaw !== null && dt > 0 && (wrap(yaw - lastYaw) / dt) * Math.sign(rel) >= t.vanishTurnDegPerSec * DEG;
    const near = Math.hypot(this.spot.x - px, this.spot.z - pz) < t.vanishDistance;
    const central = across <= t.vanishScreenFraction * 0.5;
    if (near || central || (turningTowards && across <= t.vanishScreenFraction)) this.vanish();
  }

  update(dt: number): void {
    this.time += dt;
    const smooth = (k: number) => k * k * (3 - 2 * k);
    switch (this.phase) {
      case "in":
        this.alpha = smooth(Math.min(1, this.time / this.fadeIn));
        if (this.time >= this.fadeIn) {
          this.phase = "here";
          this.time = 0;
        }
        break;
      case "here":
        this.alpha = 1;
        if (this.time >= this.lingerFor) {
          this.phase = "out";
          this.outSeconds = this.fadeOut;
          this.time = 0;
        }
        break;
      case "out":
        this.alpha = Math.max(0, this.alpha - dt / this.outSeconds);
        if (this.alpha <= 0) {
          this.phase = "idle";
          this.follow = null;
        }
        break;
      default:
        this.alpha = 0;
    }
  }

  get visible(): boolean {
    return this.phase !== "idle";
  }
}
