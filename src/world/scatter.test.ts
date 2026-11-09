import { describe, expect, it } from "vitest";
import { coverForTile, grassForTile, speciesAt } from "./scatter";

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

  it("makes about the requested share of birches, always the same for a place", () => {
    let birch = 0;
    for (let i = 0; i < 2000; i++) if (speciesAt(i * 1.37, i * -0.91, 0.25) === "birch") birch++;
    expect(birch / 2000).toBeGreaterThan(0.18);
    expect(birch / 2000).toBeLessThan(0.32);
    expect(speciesAt(12.3, -4.5, 0.25)).toBe(speciesAt(12.3, -4.5, 0.25));
  });
});
