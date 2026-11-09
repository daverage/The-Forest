import { describe, expect, it } from "vitest";
import { PulseSync } from "./pulse";

const IDS = ["rabbit", "deer", "support"] as const;
const spread = (p: PulseSync) => {
  const v = IDS.map((id) => p.value(id));
  return Math.max(...v) - Math.min(...v);
};

describe("PulseSync", () => {
  it("out of sync, the guides keep pulsing at different rhythms", () => {
    const p = new PulseSync(4);
    let maxSpread = 0;
    for (let t = 0; t < 60; t += 0.1) {
      p.update(0.1, 0);
      maxSpread = Math.max(maxSpread, spread(p));
    }
    expect(maxSpread).toBeGreaterThan(0.5);
  });

  it("in full harmony they pulse together", () => {
    const p = new PulseSync(4);
    for (let t = 0; t < 20; t += 0.1) p.update(0.1, 1);
    let worst = 0;
    for (let t = 0; t < 8; t += 0.1) {
      p.update(0.1, 1);
      worst = Math.max(worst, spread(p));
    }
    expect(worst).toBeLessThan(0.03);
  });

  it("drifts together gradually as harmony rises", () => {
    const measure = (h: number) => {
      const p = new PulseSync(4);
      let total = 0;
      for (let t = 0; t < 60; t += 0.1) {
        p.update(0.1, h);
        if (t > 30) total += spread(p);
      }
      return total;
    };
    expect(measure(0.5)).toBeLessThan(measure(0));
    expect(measure(1)).toBeLessThan(measure(0.5));
  });
});
