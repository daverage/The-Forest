import { describe, expect, it } from "vitest";
import { GuideDirector, GUIDE_ORDER } from "./GuideDirector";
import { createRng } from "../audio/rng";
import { INTENSITY_PRESETS } from "../state/intensity";
import tuning from "../state/tuning.json";
import { resolveTrunks, steerAround, treesAround, type TileConfig } from "../world/tiles";
import type { Pose } from "./GuideBehaviour";

const cfg: TileConfig = { tileSize: tuning.world.tileSize, treesPerTile: tuning.world.treesPerTile, clearingRadius: 3, minSpacing: tuning.world.treeSpacing };

/** Walk a steady follower through the real, dense forest and watch whether any guide gets stuck. */
function walkThroughForest(seed: number, seconds: number) {
  const d = new GuideDirector(tuning, INTENSITY_PRESETS.standard, createRng(seed));
  const w = tuning.world;
  const pose: Pose = { x: 0, z: 0, yaw: 0 };
  let prev = { x: 0, z: 0 };
  let trees = treesAround(0, 0, cfg);
  let key = "";
  let behindSlot = 0;
  let samples = 0;
  let maxStuck = 0;
  const harmony = 0.5;

  for (let t = 0; t < seconds; t += 0.1) {
    const k = `${Math.floor(pose.x / cfg.tileSize)},${Math.floor(pose.z / cfg.tileSize)}`;
    if (k !== key) {
      key = k;
      trees = treesAround(pose.x, pose.z, cfg);
    }
    // The player heads for the nearest guide, then along the way, holding forward; trunks block them too.
    const visible = GUIDE_ORDER.map((id) => d.guides[id]).filter((g) => g.visible && g.alpha > 0.3);
    let goal = pose.yaw;
    if (visible.length) {
      const n = visible.reduce((a, b) => (Math.hypot(a.x - pose.x, a.z - pose.z) <= Math.hypot(b.x - pose.x, b.z - pose.z) ? a : b));
      goal = Math.hypot(n.x - pose.x, n.z - pose.z) > 6 ? Math.atan2(n.x - pose.x, n.z - pose.z) : d.pathHeading;
    }
    let dy = Math.atan2(Math.sin(goal - pose.yaw), Math.cos(goal - pose.yaw));
    dy = Math.max(-1.5 * 0.1, Math.min(1.5 * 0.1, dy));
    pose.yaw += dy;
    pose.x += Math.sin(pose.yaw) * tuning.controls.walkSpeed * 0.1;
    pose.z += Math.cos(pose.yaw) * tuning.controls.walkSpeed * 0.1;
    resolveTrunks(pose, trees, w.trunkRadius, w.playerRadius);
    const v = { vx: (pose.x - prev.x) / 0.1, vz: (pose.z - prev.z) / 0.1 };
    prev = { x: pose.x, z: pose.z };

    d.update(
      0.1,
      t + 60,
      30,
      pose,
      v,
      harmony,
      (pos) => resolveTrunks(pos, trees, w.trunkRadius, w.guideBodyRadius),
      (x, z, dx, dz) => steerAround(x, z, dx, dz, trees, w.trunkRadius, w.guideBodyRadius, w.avoidLookAhead, w.avoidMargin),
    );
    // Make the later guides arrive quickly so all three are in the forest for most of the walk.
    if (d.summonedCount < 3 && t > 5 + 12 * d.summonedCount) d.summonNext(pose);

    if (t > 60) {
      for (const id of GUIDE_ORDER) {
        const g = d.guides[id];
        maxStuck = Math.max(maxStuck, g.maxStuckSeconds);
        if (g.visible && g.state === "leading") {
          samples++;
          const f = tuning.guides.formation;
          const slotDist = Math.hypot(g.x - (d.anchor.x), g.z - (d.anchor.z));
          if (slotDist > f.separationMax) behindSlot++; // far from the whole group's anchor
        }
      }
    }
  }
  const relocations = GUIDE_ORDER.reduce((n, id) => n + d.guides[id].relocations, 0);
  return { behindSlot: behindSlot / Math.max(1, samples), maxStuck, relocations };
}

describe("guides in the real forest", () => {
  it("never get stuck on trunks, across many forests", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const r = walkThroughForest(seed, 300);
      // Stuck is broken up by hopping past the obstacle, so it never builds beyond that moment.
      expect(r.maxStuck, `seed ${seed}`).toBeLessThan(1.5);
      // Nobody is left far behind the group, and a fade-and-reappear to get free of a wedge is rare (about once in a dozen five-minute walks).
      expect(r.behindSlot, `seed ${seed}`).toBeLessThan(0.02);
      expect(r.relocations, `seed ${seed}`).toBeLessThanOrEqual(1);
    }
  });
});

describe("steerAround", () => {
  const trunkR = tuning.world.trunkRadius;
  const tree = (x: number, z: number) => ({ x, z, scale: 1, r: 0 });

  it("goes straight when nothing is ahead", () => {
    const d = steerAround(0, 0, 0, 1, [tree(10, 10)], trunkR, 0.35, 3, 0.5);
    expect(d).toEqual({ x: 0, z: 1 });
  });

  it("turns away from a trunk dead ahead, instead of walking into it", () => {
    const d = steerAround(0, 0, 0, 1, [tree(0, 2)], trunkR, 0.35, 3, 0.5);
    expect(Math.abs(d.x)).toBeGreaterThan(0.4);
    expect(Math.hypot(d.x, d.z)).toBeCloseTo(1, 5);
  });

  it("turns to the side away from a trunk that is slightly off to one side", () => {
    const left = steerAround(0, 0, 0, 1, [tree(-0.3, 2)], trunkR, 0.35, 3, 0.5); // trunk to the left (-x)
    const right = steerAround(0, 0, 0, 1, [tree(0.3, 2)], trunkR, 0.35, 3, 0.5);
    expect(left.x).toBeGreaterThan(0);
    expect(right.x).toBeLessThan(0);
  });

  it("ignores trunks behind it or far beside the line", () => {
    expect(steerAround(0, 0, 0, 1, [tree(0, -2), tree(5, 2)], trunkR, 0.35, 3, 0.5)).toEqual({ x: 0, z: 1 });
  });
});
