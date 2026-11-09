import { describe, expect, it } from "vitest";
import { strideMetres, synthFootstep } from "./footsteps";
import { createRng } from "../rng";

const SR = 12000;

describe("footsteps", () => {
  it("makes quiet, finite, short steps that start and end softly", () => {
    for (const surface of ["leaves", "grass"] as const) {
      const s = synthFootstep(surface, SR, createRng(3));
      for (const v of s) expect(Number.isFinite(v)).toBe(true);
      const peak = s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      expect(peak).toBeGreaterThan(0.3);
      expect(peak).toBeLessThanOrEqual(0.51);
      expect(s.length / SR).toBeLessThan(0.4);
      expect(Math.abs(s[s.length - 1])).toBeLessThan(0.02);
    }
  });

  it("different seeds give different steps, so a walk is not a machine", () => {
    const a = synthFootstep("leaves", SR, createRng(1));
    const b = synthFootstep("leaves", SR, createRng(2));
    expect(Array.from(a.slice(100, 120))).not.toEqual(Array.from(b.slice(100, 120)));
  });

  it("grass is lower and softer than leaves (less high-frequency energy)", () => {
    const energy = (x: Float32Array) => {
      let e = 0;
      for (let i = 1; i < x.length; i++) e += (x[i] - x[i - 1]) ** 2; // differences emphasise highs
      return e / x.reduce((a, v) => a + v * v, 1e-9);
    };
    expect(energy(synthFootstep("grass", SR, createRng(4)))).toBeLessThan(energy(synthFootstep("leaves", SR, createRng(4))));
  });

  it("running strides are longer", () => {
    expect(strideMetres(1.1, true)).toBeGreaterThan(strideMetres(1.1, false));
  });
});
