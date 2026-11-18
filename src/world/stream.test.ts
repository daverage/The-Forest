import { describe, expect, it } from "vitest";
import tuning from "../state/tuning.json";
import { edgeRadius, generateExploreMap, pathDistance, treeAllowed } from "./exploreMap";
import { nearestOnStream, streamDistance } from "./stream";
import { placeFinds, streamProps } from "./finds";
import { treesAround } from "./tiles";

const st = tuning.explore.stream;
const SEEDS = [2, 77, 1234, 99991, 5150, 31337, 4242, 808];

describe("explore's brook", () => {
  it("is the same for the same seed", () => {
    expect(generateExploreMap(77, tuning).stream).toEqual(generateExploreMap(77, tuning).stream);
  });

  it("there is one in (nearly) every forest, and (nearly) every one crosses a path with a bridge", () => {
    const maps = SEEDS.map((s) => generateExploreMap(s, tuning));
    expect(maps.filter((m) => m.stream).length).toBeGreaterThanOrEqual(SEEDS.length - 1);
    expect(maps.filter((m) => (m.stream?.bridges.length ?? 0) > 0).length).toBeGreaterThanOrEqual(SEEDS.length - 1);
  });

  it.each(SEEDS)("seed %i: rises away from the paths, runs out into the meadow, bridges sit on paths", (seed) => {
    const map = generateExploreMap(seed, tuning);
    const s = map.stream;
    if (!s) return;
    expect(pathDistance(map, s.pool.x, s.pool.z)).toBeGreaterThan(st.headFromPaths);
    const r0 = Math.hypot(s.pool.x, s.pool.z);
    expect(r0).toBeGreaterThanOrEqual(st.headRadius[0] - 1e-6);
    expect(r0).toBeLessThanOrEqual(st.headRadius[1] + 1e-6);
    const end = s.points[s.points.length - 1];
    expect(Math.hypot(end.x, end.z)).toBeGreaterThan(edgeRadius(map, end.x, end.z));
    for (const b of s.bridges) {
      expect(pathDistance(map, b.x, b.z)).toBeLessThan(0.5);
      expect(nearestOnStream(s, b.x, b.z).d).toBeLessThan(0.5);
    }
  });

  it.each(SEEDS)("seed %i: no tree grows in or right by the water, and no find stands near it", (seed) => {
    const map = generateExploreMap(seed, tuning);
    const s = map.stream;
    if (!s) return;
    const cfg = { tileSize: tuning.world.tileSize, treesPerTile: tuning.world.treesPerTile, clearingRadius: 0, minSpacing: tuning.world.treeSpacing };
    for (const p of [s.points[5], s.points[Math.floor(s.points.length / 2)], s.pool]) {
      const near = treesAround(p.x, p.z, cfg, 1, seed).filter((t) => treeAllowed(map, t, tuning));
      for (const t of near) expect(streamDistance(s, t.x, t.z, tuning)).toBeGreaterThanOrEqual(st.clearance - 1e-6);
    }
    for (const f of placeFinds(map, tuning)) expect(streamDistance(s, f.x, f.z, tuning)).toBeGreaterThan(tuning.explore.finds.awayFromWater);
    const props = streamProps(map, tuning);
    expect(props[0].kind).toBe("spring");
    expect(props.filter((p) => p.kind === "bridge").length).toBe(s.bridges.length);
  });
});
