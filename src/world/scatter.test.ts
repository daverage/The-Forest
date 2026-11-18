import { describe, expect, it } from "vitest";
import { coverForTile, grassForTile, speciesAt, treeLook, type Species } from "./scatter";
import tuning from "../state/tuning.json";

const counts = { ferns: 14, rocks: 5, logs: 1 };

describe("ground cover and grass", () => {
  it("is the same every time for a tile, and different between tiles", () => {
    expect(coverForTile(2, 3, counts, 40, 3)).toEqual(coverForTile(2, 3, counts, 40, 3));
    expect(coverForTile(2, 3, counts, 40, 3)).not.toEqual(coverForTile(3, 3, counts, 40, 3));
    expect(grassForTile(1, 1, 50, 40)).toEqual(grassForTile(1, 1, 50, 40));
  });

  it("stays inside its tile, with the requested mix, and keeps the start clear", () => {
    const tile = coverForTile(5, -2, counts, 40, 3);
    expect(tile).toHaveLength(20);
    for (const c of tile) {
      expect(c.x).toBeGreaterThanOrEqual(5 * 40);
      expect(c.x).toBeLessThan(6 * 40);
      expect(c.z).toBeGreaterThanOrEqual(-2 * 40);
      expect(c.z).toBeLessThan(-1 * 40);
    }
    expect(tile.filter((c) => c.kind === "log")).toHaveLength(1);
    // The tile that holds the origin must not put anything within the clearing.
    for (const c of coverForTile(0, 0, { ferns: 400, rocks: 100, logs: 20 }, 40, 3)) expect(Math.hypot(c.x, c.z)).toBeGreaterThanOrEqual(3);
  });

  it("gives grass a size and shade in range", () => {
    for (const t of grassForTile(0, 0, 200, 40)) {
      expect(t.scale).toBeGreaterThanOrEqual(0.6);
      expect(t.scale).toBeLessThanOrEqual(1.5);
      expect(t.shade).toBeGreaterThanOrEqual(0);
      expect(t.shade).toBeLessThan(1);
    }
  });

  it.each([["the journey", tuning.scenery.species], ["explore", tuning.explore.species]] as const)("makes every species in %s, in about the shares asked for, always the same for a place", (_, shares) => {
    const counts: Record<Species, number> = { spruce: 0, fir: 0, pine: 0, birch: 0, snag: 0, oak: 0, beech: 0 };
    const n = 6000;
    for (let i = 0; i < n; i++) counts[speciesAt(i * 1.37, i * -0.91, shares)]++;
    const total = Object.values(shares).reduce((a, b) => a + b, 0);
    for (const k of Object.keys(counts) as Species[]) {
      expect(counts[k] / n, k).toBeGreaterThan((shares[k] / total) * 0.75);
      expect(counts[k] / n, k).toBeLessThan((shares[k] / total) * 1.25);
    }
    expect(speciesAt(12.3, -4.5, shares)).toBe(speciesAt(12.3, -4.5, shares));
  });

  it("the far tree line is only ever spruce or fir", () => {
    for (let i = 0; i < 500; i++) expect(["spruce", "fir"]).toContain(speciesAt(i * 3.1, i * 1.7, tuning.scenery.species, true));
  });

  it("gives every tree its own small lean and height within the limits", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const l = treeLook(i * 2.3, -i * 1.1, 4, 0.18);
      expect(Math.abs(l.leanX)).toBeLessThanOrEqual((4 * Math.PI) / 180 + 1e-9);
      expect(Math.abs(l.leanZ)).toBeLessThanOrEqual((4 * Math.PI) / 180 + 1e-9);
      expect(l.height).toBeGreaterThanOrEqual(0.82 - 1e-9);
      expect(l.height).toBeLessThanOrEqual(1.18 + 1e-9);
      seen.add(l.height.toFixed(3));
    }
    expect(seen.size).toBeGreaterThan(100);
  });

  it("explore's bushes and mushrooms come after the other kinds, so the journey's forest floor is unchanged", () => {
    const base = coverForTile(2, -3, tuning.scenery.cover, 40, 3);
    const more = coverForTile(2, -3, { ...tuning.scenery.cover, bushes: 5, mushrooms: 4 }, 40, 3);
    expect(more.slice(0, base.length)).toEqual(base);
    expect(more.filter((c) => c.kind === "bush")).toHaveLength(5);
    expect(more.filter((c) => c.kind === "mushroom")).toHaveLength(4);
  });
});
