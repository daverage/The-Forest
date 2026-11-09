import { describe, expect, it } from "vitest";
import { along, fieldMix, horizonTrees, inField, keepFraction, thinTrees, type EdgeLine } from "./edge";
import { treesAround } from "./tiles";
import tuning from "../state/tuning.json";

const edge: EdgeLine = { ox: 0, oz: 0, heading: 0 }; // facing +z
const cfg = { tileSize: 40, treesPerTile: 45, clearingRadius: 3 };

describe("forest edge", () => {
  it("measures distance along the heading, negative behind", () => {
    expect(along(edge, 3, 10)).toBeCloseTo(10);
    expect(along(edge, 0, -5)).toBeCloseTo(-5);
    expect(along({ ...edge, heading: Math.PI / 2 }, 10, 3)).toBeCloseTo(10);
  });

  it("keeps all trees early on, none in the meadow", () => {
    expect(keepFraction(0, tuning)).toBe(1);
    expect(keepFraction(tuning.edge.thinEnd, tuning)).toBe(0);
    expect(keepFraction(40, tuning)).toBeGreaterThan(0);
    expect(keepFraction(40, tuning)).toBeLessThan(1);
  });

  it("trees thin out ahead, stay dense behind", () => {
    const trees = treesAround(0, 40, cfg, 2);
    const kept = thinTrees(trees, edge, tuning);
    const count = (ts: typeof trees, lo: number, hi: number) => ts.filter((t) => t.z >= lo && t.z < hi).length;
    expect(count(kept, 80, 200)).toBe(0);
    expect(count(kept, -40, 10)).toBe(count(trees, -40, 10));
    expect(count(kept, 20, 60)).toBeLessThan(count(trees, 20, 60));
  });

  it("without an edge nothing is removed", () => {
    const trees = treesAround(0, 0, cfg);
    expect(thinTrees(trees, null, tuning)).toHaveLength(trees.length);
  });

  it("the meadow mix rises from the forest to the field", () => {
    expect(fieldMix(0, tuning)).toBe(0);
    expect(fieldMix(tuning.edge.fieldStart, tuning)).toBe(1);
    expect(inField(tuning.edge.fieldStart, tuning)).toBe(true);
    expect(inField(tuning.edge.fieldStart - 1, tuning)).toBe(false);
  });

  it("gives the meadow a far tree line on the far side only, the same every time", () => {
    const ring = horizonTrees({ ox: 5, oz: -3, heading: 0.7 }, tuning);
    expect(ring.length).toBeGreaterThan(tuning.scenery.horizonTrees * 0.3);
    expect(ring).toEqual(horizonTrees({ ox: 5, oz: -3, heading: 0.7 }, tuning));
    const e = { ox: 5, oz: -3, heading: 0.7 };
    for (const t of ring) {
      expect(along(e, t.x, t.z)).toBeGreaterThanOrEqual(tuning.edge.fieldStart + tuning.scenery.horizonMinAlong);
      expect(Math.hypot(t.x - e.ox, t.z - e.oz)).toBeLessThan(220); // inside the far clip, so it can be seen
    }
  });
});
