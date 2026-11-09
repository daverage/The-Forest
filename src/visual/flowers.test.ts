import { describe, expect, it } from "vitest";
import { FLOWER_KINDS, buildFlower, kindOfFlower } from "./flowers";

describe("meadow flowers", () => {
  it("has six kinds that together cover every hue", () => {
    expect(FLOWER_KINDS.length).toBe(6);
    expect(FLOWER_KINDS[FLOWER_KINDS.length - 1].upTo).toBe(1);
    const seen = new Set<number>();
    for (let h = 0; h <= 1; h += 0.01) seen.add(kindOfFlower(h));
    expect(seen.size).toBe(6);
    expect(kindOfFlower(1)).toBe(5);
    expect(kindOfFlower(-1)).toBe(0);
  });

  it("every kind is a valid, light mesh that stands on a stem and has its own height", () => {
    for (const { kind, height } of FLOWER_KINDS) {
      const g = buildFlower(kind);
      expect(g.indices.length % 3).toBe(0);
      expect(g.positions.length / 3).toBe(g.normals.length / 3);
      expect(g.colors.length / 4).toBe(g.positions.length / 3);
      expect(Math.max(...g.indices)).toBeLessThan(g.positions.length / 3);
      expect(g.indices.length / 3).toBeLessThan(80); // a phone draws thousands of these
      expect(g.positions.every(Number.isFinite)).toBe(true);
      const ys = g.positions.filter((_, i) => i % 3 === 1);
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(-0.001); // the foot is on the ground
      expect(Math.max(...ys)).toBeGreaterThan(height * 0.95); // the head is at the stem's top
      expect(Math.max(...ys)).toBeLessThan(height + 0.1);
    }
  });

  it("the stem is a real part of every flower: most of the height is stem, not bloom", () => {
    for (const { kind, height } of FLOWER_KINDS) {
      const g = buildFlower(kind);
      const ys = g.positions.filter((_, i) => i % 3 === 1);
      const low = ys.filter((y) => y < height * 0.5).length;
      expect(low).toBeGreaterThan(8);
    }
  });

  it("the flowers are different colours (not six copies of one)", () => {
    const main = (kind: Parameters<typeof buildFlower>[0]) => {
      const c = buildFlower(kind).colors;
      return [c[c.length - 4], c[c.length - 3], c[c.length - 2]].map((v) => v.toFixed(1)).join();
    };
    expect(new Set(["daisy", "buttercup", "poppy", "cornflower"].map((k) => main(k as never))).size).toBeGreaterThan(2);
  });
});
