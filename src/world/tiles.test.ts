import { describe, expect, it } from "vitest";
import { resolveTrunks, tileOf, treesAround, treesForTile, type TileConfig } from "./tiles";
import tuning from "../state/tuning.json";

const cfg: TileConfig = { tileSize: 40, treesPerTile: 45, clearingRadius: 3 };

describe("endless forest tiles", () => {
  it("generates the same trees for the same tile every time", () => {
    expect(treesForTile(5, -3, cfg)).toEqual(treesForTile(5, -3, cfg));
  });

  it("keeps trees inside their tile and out of the starting clearing", () => {
    const trees = treesForTile(0, 0, cfg);
    expect(trees.length).toBeGreaterThan(30);
    for (const t of trees) {
      expect(t.x).toBeGreaterThanOrEqual(0);
      expect(t.x).toBeLessThan(40);
      expect(Math.hypot(t.x, t.z)).toBeGreaterThanOrEqual(3);
    }
  });

  it("has trees around the player wherever they are, so there is no edge", () => {
    for (const [x, z] of [[0, 0], [5000, -3000], [-123456, 98765]]) {
      const trees = treesAround(x, z, cfg);
      expect(trees.length).toBeGreaterThan(300);
      const near = trees.filter((t) => Math.hypot(t.x - x, t.z - z) < 40);
      expect(near.length).toBeGreaterThan(20);
    }
  });

  it("tileOf handles negative coordinates", () => {
    expect(tileOf(-0.1, 40)).toBe(-1);
    expect(tileOf(39.9, 40)).toBe(0);
  });
});

describe("tree spacing", () => {
  const spaced: TileConfig = { ...cfg, treesPerTile: tuning.world.treesPerTile, minSpacing: tuning.world.treeSpacing };

  it("keeps trunks apart, even across tile borders, so crowns do not pass through each other", () => {
    for (const [x, z] of [[0, 0], [41, -39], [4000, 7000]]) {
      const trees = treesAround(x, z, spaced);
      for (let i = 0; i < trees.length; i++)
        for (let j = i + 1; j < trees.length; j++) {
          expect(Math.hypot(trees[i].x - trees[j].x, trees[i].z - trees[j].z)).toBeGreaterThanOrEqual(spaced.minSpacing! * 0.8 - 1e-9);
        }
    }
  });

  it("still leaves a dense forest, the same one every time", () => {
    const a = treesAround(10, 10, spaced);
    expect(a.length).toBeGreaterThan(260);
    expect(treesAround(10, 10, spaced)).toEqual(a);
  });
});

describe("resolveTrunks", () => {
  it("pushes the player out of a trunk and slides along it", () => {
    const tree = { x: 0, z: 5, scale: 1, r: 0 };
    const pos = { x: 0.1, z: 4.5 }; // overlapping
    resolveTrunks(pos, [tree], 0.25, 0.4);
    expect(Math.hypot(pos.x - tree.x, pos.z - tree.z)).toBeGreaterThanOrEqual(0.65 - 1e-9);
  });

  it("leaves a free player alone", () => {
    const pos = { x: 0, z: 0 };
    resolveTrunks(pos, [{ x: 10, z: 10, scale: 1, r: 0 }], 0.25, 0.4);
    expect(pos).toEqual({ x: 0, z: 0 });
  });
});
