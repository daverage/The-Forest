/**
 * Explore's animals (pure, tested): a deer, a fox and a rabbit going about their own lives, sparse and natural (GDD: Explore). One of
 * each kind at most, `maxAtOnce` in all. Each comes into being some way ahead, in view but far off in the haze (or grazing in a glade
 * ahead, where it is easy to see), and takes a few seconds to come out of the haze, so the player notices it rather than missing it
 * behind them. It grazes and wanders slowly; if the player comes within its shy distance it moves off, and it never walks towards the
 * player. When its stay is over, or the player has left it far behind, it walks away and
 * fades only once it is out of view or far off in the haze. Fades are slow (no sudden appearances).
 */
import type { Tuning } from "../state/StateModel";

export type WildKind = "deer" | "fox" | "rabbit";
export const WILD_KINDS: readonly WildKind[] = ["deer", "fox", "rabbit"];

export type AnimalPhase = "absent" | "here" | "leaving";

export interface Animal {
  kind: WildKind;
  phase: AnimalPhase;
  x: number;
  z: number;
  /** Babylon yaw: the direction it faces is (sin, cos). */
  facing: number;
  alpha: number;
  moving: boolean;
  /** Is it shown at all (the model's switch). */
  readonly visible: boolean;
}

interface Inner extends Animal {
  stay: number;
  act: "graze" | "wander" | "flee";
  actLeft: number;
  dirX: number;
  dirZ: number;
  leavingFor: number;
  fadingIn: boolean;
  /** A small animal that came out on open ground keeps near where it came (it pecks about rather than wandering into the ferns). */
  openGround: boolean;
}

export interface Pose {
  x: number;
  z: number;
  yaw: number;
}

export interface WildWorld {
  /** Push a position out of any trunk. */
  push: (pos: { x: number; z: number }) => void;
  /** A heading round any trunk ahead (unit vector). */
  steer: (x: number, z: number, dx: number, dz: number) => { x: number; z: number };
  /** Open places (glades) an animal would rather be in, if one is ahead. */
  glades?: ReadonlyArray<{ x: number; z: number; r: number }>;
  /** Footpaths (points along each): open ground where a small animal can be seen over the undergrowth. */
  paths?: ReadonlyArray<ReadonlyArray<{ x: number; z: number }>>;
}

const DEG = Math.PI / 180;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const between = (r: readonly number[], k: number) => r[0] + (r[1] - r[0]) * k;

export class Wildlife {
  private readonly list: Inner[];
  private timer: number;
  /** How often each kind has come, so the player meets all three rather than the same one again and again. */
  private readonly seen: Record<WildKind, number> = { deer: 0, fox: 0, rabbit: 0 };
  /** How many have appeared so far (for tests and the tuning panel). */
  appeared = 0;

  constructor(
    private readonly tuning: Tuning,
    private readonly rng: () => number,
  ) {
    this.list = WILD_KINDS.map((kind) => ({
      kind, phase: "absent", x: 0, z: 0, facing: 0, alpha: 0, moving: false, stay: 0, act: "graze", actLeft: 0, dirX: 0, dirZ: 1, leavingFor: 0, fadingIn: false, openGround: false,
      get visible() { return this.phase !== "absent"; },
    }));
    this.timer = between(tuning.explore.wildlife.firstAfterSeconds, rng());
  }

  get animals(): readonly Animal[] {
    return this.list;
  }

  /** Every frame. `allowed`: new animals may come (they always may finish what they are doing). */
  update(dt: number, player: Pose, world: WildWorld, allowed = true): void {
    const w = this.tuning.explore.wildlife;
    const present = this.list.filter((a) => a.phase !== "absent").length;
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = between(w.everySeconds, this.rng());
      const absent = this.list.filter((a) => a.phase === "absent");
      if (allowed && present < w.maxAtOnce && absent.length > 0) this.arrive(this.pick(absent), player, world);
    }
    for (const a of this.list) if (a.phase !== "absent") this.live(a, dt, player, world);
  }

  private pick(all: Inner[]): Inner {
    const kinds = this.tuning.explore.wildlife.kinds;
    // The kinds seen least so far come first; the weights choose among them.
    const least = Math.min(...all.map((a) => this.seen[a.kind]));
    const from = all.filter((a) => this.seen[a.kind] === least);
    const total = from.reduce((t, a) => t + kinds[a.kind].weight, 0);
    let at = this.rng() * total;
    for (const a of from) if ((at -= kinds[a.kind].weight) < 0) return a;
    return from[from.length - 1];
  }

  /** Bring one in now (the tuning panel's button). Returns its kind, or null if all are already about. */
  summon(player: Pose, world: WildWorld): WildKind | null {
    const absent = this.list.filter((a) => a.phase === "absent");
    if (absent.length === 0) return null;
    const a = this.pick(absent);
    this.arrive(a, player, world);
    return a.kind;
  }

  /** Seconds until the next one may come (for the tuning panel). */
  get nextIn(): number {
    return Math.max(0, this.timer);
  }

  private arrive(a: Inner, player: Pose, world: WildWorld): void {
    const w = this.tuning.explore.wildlife;
    const kind = w.kinds[a.kind];
    const range = kind.appearDistance;
    const ahead = (x: number, z: number, far: number) => {
      const d = Math.hypot(x - player.x, z - player.z);
      const off = Math.abs(wrap(Math.atan2(x - player.x, z - player.z) - player.yaw));
      return d >= range[0] && d <= far && off <= w.appearWithinDeg * DEG;
    };
    // A glade ahead and in view is where it would be: grazing in the open, easy to see.
    const glade = (world.glades ?? []).find((g) => ahead(g.x, g.z, range[1] * w.gladeReach));
    // A small animal would be lost in the ferns: it comes out onto a footpath ahead (open ground) when there is one.
    const onPath: Array<{ x: number; z: number }> = [];
    if (kind.openGround) for (const path of world.paths ?? []) for (const pt of path) if (ahead(pt.x, pt.z, range[1])) onPath.push(pt);
    let pos: { x: number; z: number };
    if (onPath.length > 0) {
      const pt = onPath[Math.floor(this.rng() * onPath.length)];
      pos = { x: pt.x, z: pt.z };
    } else if (glade) {
      const ga = this.rng() * Math.PI * 2;
      const gr = glade.r * 0.6 * Math.sqrt(this.rng());
      pos = { x: glade.x + Math.sin(ga) * gr, z: glade.z + Math.cos(ga) * gr };
    } else {
      const b = player.yaw + (this.rng() * 2 - 1) * w.appearWithinDeg * DEG;
      const d = between(range, this.rng());
      pos = { x: player.x + Math.sin(b) * d, z: player.z + Math.cos(b) * d };
    }
    world.push(pos);
    a.x = pos.x;
    a.z = pos.z;
    a.facing = this.rng() * Math.PI * 2;
    a.alpha = 0;
    a.phase = "here";
    a.fadingIn = true;
    a.moving = false;
    a.stay = between(w.staySeconds, this.rng());
    a.act = "graze";
    a.actLeft = between(w.grazeSeconds, this.rng());
    a.leavingFor = 0;
    a.openGround = !!kind.openGround && (onPath.length > 0 || !!glade);
    this.seen[a.kind]++;
    this.appeared++;
  }

  private live(a: Inner, dt: number, player: Pose, world: WildWorld): void {
    const w = this.tuning.explore.wildlife;
    const k = w.kinds[a.kind];
    const dx = a.x - player.x;
    const dz = a.z - player.z;
    const d = Math.hypot(dx, dz) || 1e-6;
    const away = { x: dx / d, z: dz / d };
    const offCentre = Math.abs(wrap(Math.atan2(dx, dz) - player.yaw));
    const fade = dt / w.fadeSeconds;
    if (a.fadingIn) {
      a.alpha = Math.min(1, a.alpha + fade);
      if (a.alpha >= 1) a.fadingIn = false;
    }
    a.stay -= dt;
    if (a.phase === "here" && (a.stay <= 0 || d > w.goneDistance)) {
      a.phase = "leaving";
      a.act = "wander";
      a.dirX = away.x;
      a.dirZ = away.z;
    }
    let speed = 0;
    if (d < k.shyDistance) {
      // Too close: it moves off, straight away from the player.
      a.act = "flee";
      a.actLeft = 2;
      a.dirX = away.x;
      a.dirZ = away.z;
    }
    if (a.act === "flee") {
      a.dirX = away.x;
      a.dirZ = away.z;
      speed = k.fleeSpeed;
      a.actLeft -= dt;
      if (d > k.shyDistance * 1.6 && a.actLeft <= 0) {
        a.act = "graze";
        a.actLeft = between(w.grazeSeconds, this.rng());
      }
    } else if (a.phase === "leaving") {
      a.dirX = away.x;
      a.dirZ = away.z;
      speed = k.walkSpeed;
    } else {
      a.actLeft -= dt;
      if (a.actLeft <= 0) {
        if (a.act === "graze") {
          a.act = "wander";
          a.actLeft = between(w.wanderSeconds, this.rng());
          const h = this.rng() * Math.PI * 2;
          a.dirX = Math.sin(h);
          a.dirZ = Math.cos(h);
        } else {
          a.act = "graze";
          a.actLeft = between(w.grazeSeconds, this.rng());
        }
      }
      if (a.act === "wander") {
        // Never towards the player: a heading that would close the distance is turned away.
        if (a.dirX * away.x + a.dirZ * away.z < 0) {
          a.dirX = -a.dirX;
          a.dirZ = -a.dirZ;
        }
        speed = k.walkSpeed * (a.openGround ? 0.5 : 1);
      }
    }
    a.moving = speed > 0;
    if (speed > 0) {
      const dir = world.steer(a.x, a.z, a.dirX, a.dirZ);
      // Steering round a trunk may never bring it nearer the player.
      const toward = dir.x * away.x + dir.z * away.z;
      const step = toward < 0 ? { x: dir.x - toward * away.x, z: dir.z - toward * away.z } : dir;
      const pos = { x: a.x + step.x * speed * dt, z: a.z + step.z * speed * dt };
      world.push(pos);
      if (Math.hypot(pos.x - player.x, pos.z - player.z) < d) {
        // The push out of a trunk would bring it closer: stay put this frame.
        pos.x = a.x;
        pos.z = a.z;
      }
      if (Math.hypot(pos.x - a.x, pos.z - a.z) > 1e-6) a.facing = Math.atan2(pos.x - a.x, pos.z - a.z);
      a.x = pos.x;
      a.z = pos.z;
    }
    if (a.phase === "leaving") {
      a.leavingFor += dt;
      // Gone only where the player cannot watch it go: out of view, far off in the haze, or after a long while walking away.
      if (offCentre > w.outOfViewDeg * DEG || d > w.goneDistance || a.leavingFor > w.leaveSeconds) {
        a.fadingIn = false;
        a.alpha = Math.max(0, a.alpha - fade);
        if (a.alpha <= 0) {
          a.phase = "absent";
          a.moving = false;
        }
      }
    }
  }
}
