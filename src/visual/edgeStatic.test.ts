import { describe, expect, it } from "vitest";
import { clearInner, coveredShare, staticAmount } from "./edgeStatic";
import { INTENSITY_PRESETS } from "../state/intensity";
import tuning from "../state/tuning.json";

describe("screen-edge static: the safety limits", () => {
  it("Gentle never has any, and the others never exceed their cap", () => {
    for (const d of [0, 50, 70, 90, 100]) expect(staticAmount(d, INTENSITY_PRESETS.gentle.maxStatic, tuning)).toBe(0);
    for (const name of ["standard", "full"] as const) {
      const cap = INTENSITY_PRESETS[name].maxStatic;
      for (const d of [0, 40, 55, 70, 90, 100]) expect(staticAmount(d, cap, tuning)).toBeLessThanOrEqual(cap + 1e-12);
      expect(staticAmount(100, cap, tuning)).toBeCloseTo(cap, 9);
    }
  });

  it("none at low Distress, rising smoothly and never falling as Distress rises", () => {
    const cap = 0.4;
    expect(staticAmount(30, cap, tuning)).toBe(0);
    let last = 0;
    for (let d = 0; d <= 100; d++) {
      const a = staticAmount(d, cap, tuning);
      expect(a).toBeGreaterThanOrEqual(last - 1e-12);
      last = a;
    }
  });

  it("never covers more than the cap of the screen, or reaches the middle", () => {
    for (const cap of [0.2, 0.4]) {
      const inner = clearInner(cap, cap, tuning);
      expect(inner).toBeGreaterThan(0.3); // a clear middle always remains
      expect(coveredShare(inner)).toBeLessThanOrEqual(0.7);
      expect(coveredShare(clearInner(cap / 2, cap, tuning))).toBeLessThan(coveredShare(inner));
    }
    expect(coveredShare(clearInner(0, 0.4, tuning))).toBe(0);
  });

  it("keeps the documented flicker limits: about 8 Hz and low contrast", () => {
    expect(tuning.visual.staticUpdateHz).toBeLessThanOrEqual(8);
    expect(tuning.visual.staticMaxContrast).toBeLessThanOrEqual(0.15);
  });
});
