import { describe, expect, it } from "vitest";
import { echoLevels } from "./echo";
import tuning from "../state/tuning.json";

describe("echoLevels", () => {
  it("there is always some echo, even for a voice on your shoulder at rest", () => {
    const e = echoLevels(0.4, 0, tuning);
    expect(e.wet).toBeGreaterThan(0);
    expect(e.dry).toBeGreaterThan(0.8); // still intimate and mostly dry
  });

  it("far voices have more space but the words remain stronger than the echo", () => {
    const far = echoLevels(12, 30, tuning);
    expect(far.amount).toBeGreaterThan(echoLevels(0.4, 30, tuning).amount);
    expect(far.wet).toBeLessThan(far.dry);
  });

  it("the echo grows with distance and with Distress", () => {
    expect(echoLevels(8, 30, tuning).amount).toBeGreaterThan(echoLevels(2, 30, tuning).amount);
    expect(echoLevels(4, 90, tuning).amount).toBeGreaterThan(echoLevels(4, 10, tuning).amount);
  });

  it("the dry take is never ducked below about half, and the amount stays within 0 to 1", () => {
    for (const d of [0.3, 1, 3, 8, 20]) {
      for (const distress of [0, 50, 100]) {
        const e = echoLevels(d, distress, tuning);
        expect(e.dry).toBeGreaterThanOrEqual(0.5);
        expect(e.amount).toBeGreaterThanOrEqual(0);
        expect(e.amount).toBeLessThanOrEqual(1);
      }
    }
  });
});
