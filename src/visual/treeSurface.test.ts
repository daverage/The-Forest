import { describe, expect, it } from "vitest";
import { treeSurface } from "./treeSurface";
import tuning from "../state/tuning.json";

describe("continuous tree bark", () => {
  const { trunkHeight: h, trunkRadius: r } = tuning.world;
  const roots = tuning.scenery.roots;
  const surface = treeSurface(h, r, tuning.scenery.trunkTopRatio, roots);
  const stride = roots.segments + 1;

  it("keeps the same vertical texture scale on root flares and the upper trunk", () => {
    for (let i = stride; i < surface.sideVertexCount; i++) {
      const dy = surface.positions[i * 3 + 1] - surface.positions[(i - stride) * 3 + 1];
      const dv = surface.uvs[i * 2 + 1] - surface.uvs[(i - stride) * 2 + 1];
      expect(dv / dy).toBeCloseTo(1 / h, 10);
    }
  });

  it("closes every ring exactly while wrapping the bark once around it", () => {
    for (let start = 0; start < surface.sideVertexCount; start += stride) {
      expect(surface.positions.slice(start * 3, start * 3 + 3)).toEqual(surface.positions.slice((start + roots.segments) * 3, (start + roots.segments) * 3 + 3));
      expect(surface.uvs[(start + roots.segments) * 2] - surface.uvs[start * 2]).toBe(1);
    }
  });

  it("buries the base and blends the buttresses into the tapered trunk without flat collar faces", () => {
    expect(surface.positions[1] + h / 2).toBeCloseTo(-roots.buriedDepth);
    for (let j = 0; j < stride; j++) {
      const i = (4 * stride + j) * 3;
      expect(Math.hypot(surface.positions[i], surface.positions[i + 2])).toBeCloseTo(r * (1 - (1 - tuning.scenery.trunkTopRatio) * (roots.height * 2) / h));
    }
    for (let i = 0; i < surface.indices.length; i += 3) {
      if (surface.indices[i] >= surface.sideVertexCount) continue; // the stem's top cap is intentionally flat
      const ys = surface.indices.slice(i, i + 3).map(v => surface.positions[v * 3 + 1]);
      expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0);
    }
    expect(surface.indices.length / 3).toBeLessThan(500);
  });
});
