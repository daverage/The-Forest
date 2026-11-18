import { describe, expect, it } from "vitest";
import { segmentsToSolids, sliceAt } from "./slice";

// A box with no front face (an open-fronted room, 2 wide, 2 deep, 2 tall): four walls minus the front, as triangles.
function openRoom(): { pos: number[]; ind: number[] } {
  const pos: number[] = [];
  const ind: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => {
    const i = pos.length / 3;
    pos.push(...a, ...b, ...c, ...d);
    ind.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  quad([-1, 0, 1], [1, 0, 1], [1, 2, 1], [-1, 2, 1]); // back (z = 1)
  quad([-1, 0, -1], [-1, 0, 1], [-1, 2, 1], [-1, 2, -1]); // left
  quad([1, 0, -1], [1, 0, 1], [1, 2, 1], [1, 2, -1]); // right
  return { pos, ind };
}

describe("collision from a model's shape", () => {
  it("slices the walls at a height and leaves the open front open", () => {
    const { pos, ind } = openRoom();
    const solids = segmentsToSolids(sliceAt(pos, ind, 1));
    expect(solids.length).toBeGreaterThan(10);
    for (const s of solids) expect(s.z > 0.99 || Math.abs(Math.abs(s.x) - 1) < 1e-6).toBe(true); // only on the three walls
    // Walking straight in through the front, down the middle: nothing in the way of a 0.4 m player.
    for (let z = -2; z <= 0.3; z += 0.05) for (const s of solids) expect(Math.hypot(s.x, s.z - z)).toBeGreaterThan(s.r + 0.4 - 1e-6);
  });

  it("a plane above or below the model gives nothing", () => {
    const { pos, ind } = openRoom();
    expect(sliceAt(pos, ind, 3)).toEqual([]);
    expect(sliceAt(pos, ind, -1)).toEqual([]);
  });

  it("does not pile up circles where faces lie close together", () => {
    const segs: Array<[number, number, number, number]> = [[0, 0, 4, 0], [0, 0.05, 4, 0.05], [0, 0.02, 4, 0.02]];
    expect(segmentsToSolids(segs).length).toBeLessThan(20);
  });
});
