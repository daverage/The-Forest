import { describe, expect, it } from "vitest";
import tuning from "../state/tuning.json";
import { edgeRadius, exploreSeed, generateExploreMap, gladeAt, mapOut, mapTreeLine, pathDistance, treeAllowed } from "./exploreMap";
import { inField } from "./edge";
import { resolveTrunks, steerAround, tileOf, treesAround, type TileConfig, type Tree } from "./tiles";
import { createRng } from "../audio/rng";

const cfg: TileConfig = { tileSize: tuning.world.tileSize, treesPerTile: tuning.world.treesPerTile, clearingRadius: 3, minSpacing: tuning.world.treeSpacing };
const m = tuning.explore.map;
const R = tuning.explore.forestRadius;
const SEEDS = [7, 123, 99991, 5];
const forestAround = (map: ReturnType<typeof generateExploreMap>, x: number, z: number): Tree[] =>
  treesAround(x, z, cfg, 1, map.seed).filter((t) => treeAllowed(map, t, tuning));

describe("explore's map, made at load", () => {
  it("is the same for the same seed and different for another", () => {
    expect(generateExploreMap(42, tuning)).toEqual(generateExploreMap(42, tuning));
    expect(generateExploreMap(42, tuning).edge).not.toEqual(generateExploreMap(43, tuning).edge);
    const rng = createRng(3);
    expect(exploreSeed(rng)).not.toBe(exploreSeed(rng));
  });

  it("has a real edge at a fixed distance: forest inside, meadow from the edge outwards, never a perfect circle", () => {
    for (const seed of SEEDS) {
      const map = generateExploreMap(seed, tuning);
      expect(Math.min(...map.edge)).toBeGreaterThanOrEqual(R - m.edgeAmplitude - 1e-9);
      expect(Math.max(...map.edge)).toBeLessThanOrEqual(R + m.edgeAmplitude + 1e-9);
      expect(Math.max(...map.edge) - Math.min(...map.edge)).toBeGreaterThan(10);
      for (const a of [0, 1.3, 2.9, 4.4]) {
        const r = edgeRadius(map, Math.sin(a), Math.cos(a));
        expect(inField(mapOut(map, Math.sin(a) * (r - 1), Math.cos(a) * (r - 1), tuning), tuning)).toBe(false);
        expect(inField(mapOut(map, Math.sin(a) * r, Math.cos(a) * r, tuning), tuning)).toBe(true);
      }
    }
  });

  it("has footpaths from the start out into the meadow, always heading outwards, with no trunk on them", () => {
    for (const seed of SEEDS) {
      const map = generateExploreMap(seed, tuning);
      expect(map.paths).toHaveLength(m.paths);
      for (const path of map.paths) {
        expect(path[0]).toEqual({ x: 0, z: 0 });
        const end = path[path.length - 1];
        expect(inField(mapOut(map, end.x, end.z, tuning), tuning)).toBe(true);
        for (let i = 6; i < path.length; i++) expect(Math.hypot(path[i].x, path[i].z)).toBeGreaterThan(Math.hypot(path[i - 1].x, path[i - 1].z));
      }
      // Walk the first path: no trunk within the path's width plus a trunk's radius.
      for (const p of map.paths[0].filter((_, i) => i % 3 === 0)) {
        for (const t of forestAround(map, p.x, p.z)) {
          if (Math.hypot(t.x - p.x, t.z - p.z) < 10) expect(pathDistance(map, t.x, t.z)).toBeGreaterThan(m.pathHalfWidth + tuning.world.trunkRadius * t.scale);
        }
      }
    }
  });

  it("has open glades, apart from one another, with no trees in them", () => {
    const map = generateExploreMap(7, tuning);
    expect(map.glades.length).toBeGreaterThanOrEqual(m.paths + 1);
    for (const g of map.glades) {
      for (const t of forestAround(map, g.x, g.z)) expect(Math.hypot(t.x - g.x, t.z - g.z)).toBeGreaterThanOrEqual(g.r - 1e-9);
      expect(gladeAt(map, g.x, g.z)).not.toBeNull();
    }
  });

  it("takes about five minutes to walk straight out to the meadow in any direction, picking a way round the trunks", () => {
    const speed = tuning.controls.walkSpeed;
    const dt = 0.1;
    SEEDS.forEach((seed, n) => {
      const map = generateExploreMap(seed, tuning);
      const heading = 0.3 + n * 1.7;
      const pos = { x: 0, z: 0 };
      let key = "";
      let trees: Tree[] = [];
      let t = 0;
      while (!inField(mapOut(map, pos.x, pos.z, tuning), tuning) && t < 900) {
        const k = `${tileOf(pos.x, cfg.tileSize)},${tileOf(pos.z, cfg.tileSize)}`;
        if (k !== key) {
          key = k;
          trees = forestAround(map, pos.x, pos.z);
        }
        const dir = steerAround(pos.x, pos.z, Math.sin(heading), Math.cos(heading), trees, tuning.world.trunkRadius, tuning.world.playerRadius, 3, 0.2);
        pos.x += dir.x * speed * dt;
        pos.z += dir.z * speed * dt;
        resolveTrunks(pos, trees, tuning.world.trunkRadius, tuning.world.playerRadius);
        t += dt;
      }
      expect(t / 60).toBeGreaterThan(4.2);
      expect(t / 60).toBeLessThan(5.9);
    });
  });

  it("seen from the meadow, the forest's edge is a line of trees beyond the real ones; none deep in the forest", () => {
    const map = generateExploreMap(7, tuning);
    expect(mapTreeLine(map, 0, 100, tuning)).toHaveLength(0);
    const from = { x: 0, z: edgeRadius(map, 0, 1) + 40 };
    const trees = mapTreeLine(map, from.x, from.z, tuning);
    expect(trees.length).toBeGreaterThan(60);
    for (const t of trees) expect(Math.hypot(t.x - from.x, t.z - from.z)).toBeGreaterThanOrEqual(tuning.explore.treeLine.minDistance);
    expect(trees.filter((t) => Math.abs(Math.atan2(t.x - from.x, -(t.z - from.z))) < 0.6).length).toBeGreaterThan(20);
  });
});
