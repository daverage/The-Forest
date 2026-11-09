import { describe, expect, it } from "vitest";
import { Beacon } from "./beacon";
import tuning from "../state/tuning.json";

const run = (b: Beacon, seconds: number, anyGuide: boolean, following: number) => {
  for (let t = 0; t < seconds; t += 0.1) b.update(0.1, anyGuide, following);
};

describe("Beacon", () => {
  it("stays quiet while the player is following", () => {
    const b = new Beacon(tuning);
    run(b, 60, true, 1);
    expect(b.value).toBe(0);
  });

  it("builds gradually once the player has not followed for a few seconds", () => {
    const b = new Beacon(tuning);
    run(b, tuning.beacon.afterSeconds - 1, true, 0);
    expect(b.value).toBe(0);
    run(b, tuning.beacon.riseSeconds / 2 + 1, true, 0);
    expect(b.value).toBeGreaterThan(0.3);
    expect(b.value).toBeLessThan(1);
    run(b, 20, true, 0);
    expect(b.value).toBe(1);
  });

  it("eases away within a couple of seconds when the player follows again", () => {
    const b = new Beacon(tuning);
    run(b, 30, true, 0);
    expect(b.value).toBe(1);
    run(b, tuning.beacon.fallSeconds + 0.2, true, 1);
    expect(b.value).toBe(0);
  });

  it("does nothing when there is no guide to find", () => {
    const b = new Beacon(tuning);
    run(b, 60, false, 0);
    expect(b.value).toBe(0);
  });

  it("never changes faster than about a second (no flashing)", () => {
    const b = new Beacon(tuning);
    let last = 0;
    let worst = 0;
    for (let t = 0; t < 40; t += 0.05) {
      const v = b.update(0.05, true, t > 25 ? 1 : 0);
      worst = Math.max(worst, Math.abs(v - last) / 0.05);
      last = v;
    }
    expect(worst).toBeLessThanOrEqual(1 / tuning.beacon.fallSeconds + 1e-9);
  });
});
