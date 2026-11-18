import { expect, it } from "vitest";
import { meadowPatch, plantRank, withinPlantBudget } from "./vegetation";
import { grassForTile } from "../world/scatter";
import tuning from "../state/tuning.json";

it("lower tiers retain a stable subset of nearby plants", () => {
  const points = [-1, 0, 1].flatMap(x => [-1, 0, 1].flatMap(z => grassForTile(x, z, 200, 40)));
  const tiers = [0, 1, 2].map(level => new Set(points.filter(p => withinPlantBudget(p, { x: 0, z: 0, density: tuning.quality.grassDensity[level], distance: tuning.quality.grassDistance[level], fade: 8, band: .06 }))));
  expect(tiers[2].size).toBeLessThan(tiers[1].size);
  expect(tiers[1].size).toBeLessThan(tiers[0].size);
  for (const p of tiers[2]) expect(tiers[1].has(p)).toBe(true);
  for (const p of tiers[1]) expect(tiers[0].has(p)).toBe(true);
});

it("patches remain continuous across tiles, and ranks handle negative coordinates", () => {
  for (let x = -200; x < 200; x += 7.3) {
    expect(plantRank(x, -x)).toBeGreaterThanOrEqual(0);
    expect(plantRank(x, -x)).toBeLessThan(1);
    expect(meadowPatch(x, -x, 12)).toBeGreaterThanOrEqual(0);
    expect(meadowPatch(x, -x, 12)).toBeLessThanOrEqual(1);
    expect(Math.abs(meadowPatch(x, 40 - .001, 12) - meadowPatch(x, 40 + .001, 12))).toBeLessThan(.001);
  }
});
