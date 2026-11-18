import { describe, expect, it } from "vitest";
import { hillSurface } from "./hills";
import tuning from "../state/tuning.json";

describe("distant terrain", () => {
  const cfg = tuning.scenery.hills;
  for (const [radius, height, phase] of [[cfg.radius, cfg.height, 0.7], [cfg.farRadius, cfg.farHeight, 2.4]]) {
    it(`closes the ${radius}m ring without a geometry or colour seam`, () => {
      const surface = hillSurface(radius, height, phase, cfg);
      const edge = cfg.bands + 1;
      expect(surface.positions.slice(-edge * 3)).toEqual(surface.positions.slice(0, edge * 3));
      expect(surface.colors.slice(-edge * 4)).toEqual(surface.colors.slice(0, edge * 4));
      expect(surface.positions.every(Number.isFinite)).toBe(true);
      expect(surface.colors.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)).toBe(true);
      const count = surface.positions.length / 3;
      expect(surface.indices.every((i) => Number.isInteger(i) && i >= 0 && i < count)).toBe(true);
    });
  }

  it("stays under 5,000 triangles for both layers and has no collapsed triangles", () => {
    const surface = hillSurface(cfg.radius, cfg.height, 0.7, cfg);
    expect((surface.indices.length / 3) * 2).toBeLessThan(5000);
    const { positions: p, indices } = surface;
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = indices.slice(i, i + 3).map((v) => v * 3);
      const u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
      const v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
      expect(Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])).toBeGreaterThan(0);
    }
  });
});
