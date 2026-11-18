import { describe, expect, it } from "vitest";
import tuning from "../state/tuning.json";
import texts from "./findTexts.json";
import { generateExploreMap, mapOut, pathDistance } from "./exploreMap";
import { FIND_KINDS, MODEL_FILES, findShape, signposts, findSolids, placeFinds, readingFind, toWorld } from "./finds";

const ft = tuning.explore.finds;
const SEEDS = [2, 77, 1234, 99991, 5150, 31337];

describe("explore's things to find", () => {
  it.each(SEEDS)("seed %i: every text has a place, apart, away from the start, inside the forest, off the paths", (seed) => {
    const map = generateExploreMap(seed, tuning);
    const finds = placeFinds(map, tuning);
    expect(finds.map((f) => f.text.id).sort()).toEqual(texts.texts.map((t) => t.id).sort());
    for (const f of finds) {
      expect(Math.hypot(f.x, f.z)).toBeGreaterThanOrEqual(ft.minFromStart);
      expect(mapOut(map, f.x, f.z, tuning)).toBeLessThan(tuning.edge.thinStart);
      expect(pathDistance(map, f.x, f.z)).toBeGreaterThan(tuning.explore.map.pathHalfWidth + 3);
      for (const s of findSolids(f)) expect(pathDistance(map, s.x, s.z) - s.r).toBeGreaterThan(tuning.explore.map.pathHalfWidth);
      for (const g of finds) if (g !== f) expect(Math.hypot(g.x - f.x, g.z - f.z)).toBeGreaterThanOrEqual(ft.minGap);
    }
    // At least some are found by walking a path (within sight of it).
    expect(finds.filter((f) => pathDistance(map, f.x, f.z) < ft.besidePath + 1).length).toBeGreaterThanOrEqual(3);
  });

  it("uses every kind of object before any repeats, and differs from visit to visit", () => {
    const a = placeFinds(generateExploreMap(2, tuning), tuning);
    const n = Math.min(a.length, FIND_KINDS.length - ft.leaveOut.length);
    for (const f of a) expect(ft.leaveOut).not.toContain(f.kind);
    expect(new Set(a.slice(0, n).map((f) => f.kind)).size).toBe(n);
    const b = placeFinds(generateExploreMap(3, tuning), tuning);
    expect(a.map((f) => `${f.text.id}:${f.kind}`)).not.toEqual(b.map((f) => `${f.text.id}:${f.kind}`));
  });

  it("is the same for the same seed", () => {
    const map = generateExploreMap(4242, tuning);
    expect(placeFinds(map, tuning)).toEqual(placeFinds(map, tuning));
  });

  it.each(FIND_KINDS)("a %s has parts, is solid, and the ruin and shelter can be walked into", (kind) => {
    const { parts, solids } = findShape(kind, 7);
    expect(parts.length).toBeGreaterThan(0);
    expect(solids.length).toBeGreaterThan(0);
    if (kind === "ruin" || kind === "shelter" || kind === "hut") {
      // Straight in from the front (−z) to the middle: no solid in the way of a player (radius 0.4).
      for (let z = -10; z <= 0; z += 0.1) for (const s of solids) expect(Math.hypot(s.x, s.z - z)).toBeGreaterThan(s.r + tuning.world.playerRadius - 0.05);
    }
  });

  it("the stone circle is made of the standing stones, and every piece names a model file", () => {
    for (const seed of [1, 2, 3, 4]) {
      const circle = findShape("circle", seed).pieces!;
      expect(circle.length).toBe(7);
      for (const p of circle) expect(["stone-1", "stone-4"]).toContain(p.key);
      for (const kind of FIND_KINDS) for (const p of findShape(kind, seed).pieces ?? []) expect(MODEL_FILES[p.key]).toBeDefined();
    }
  });

  it.each(SEEDS)("seed %i: signposts never overlap, never stand on a path, and every path has one or shares one", (seed) => {
    const map = generateExploreMap(seed, tuning);
    const signs = signposts(map, tuning);
    const t = tuning.explore.finds.signs;
    for (const a of signs) {
      expect(pathDistance(map, a.x, a.z)).toBeGreaterThan(t.beside - 0.21);
      for (const b of signs) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(t.minApart);
    }
    expect(signs.length).toBeGreaterThanOrEqual(1);
    expect(signs.length).toBeLessThanOrEqual(map.paths.length);
  });

  it("toWorld turns with the find", () => {
    const p = toWorld({ x: 10, z: 5, rot: Math.PI / 2 }, 0, 1);
    expect(p.x).toBeCloseTo(11);
    expect(p.z).toBeCloseTo(5);
  });

  it("the words show when the player walks up, stay a little way back, and go when they leave", () => {
    const finds = placeFinds(generateExploreMap(2, tuning), tuning);
    const f = finds[0];
    expect(readingFind(finds, f.x + 40, f.z, null, tuning)).toBeNull();
    const shown = readingFind(finds, f.x + 2, f.z, null, tuning);
    expect(shown).toBe(f);
    const edge = f.clear * 0.4;
    expect(readingFind(finds, f.x + edge + ft.hideDistance - 1, f.z, shown, tuning)).toBe(f);
    expect(readingFind(finds, f.x + edge + ft.hideDistance + 1, f.z, shown, tuning)).toBeNull();
  });

  it("the draft texts stay short enough to read standing in a wood", () => {
    for (const t of texts.texts) {
      const words = t.body.join(" ").split(/\s+/).length;
      expect(words).toBeLessThanOrEqual(110);
      expect(t.body.join(" ")).not.toMatch(/\bgame\b/i);
    }
  });
});
