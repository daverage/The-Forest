import { describe, expect, it } from "vitest";
import tuning from "./tuning.json";

describe("trigger numbers the audit relies on", () => {
  it("there is a quiet start and a first guide only after real dread", () => {
    expect(tuning.pacing.startQuietSeconds).toBeGreaterThanOrEqual(25);
    expect(tuning.guides.firstAppearMinDistress).toBeGreaterThanOrEqual(65);
    expect(tuning.guides.firstAppearMaxSeconds).toBeGreaterThanOrEqual(60);
  });
  it("the anxiety-only mode lasts about three minutes and never goes fully dark", () => {
    expect(tuning.anxietyMode.seconds).toBe(180);
    expect(tuning.anxietyMode.fadeSeconds).toBeGreaterThanOrEqual(1);
    expect(tuning.anxietyMode.endAlpha).toBeLessThan(1);
  });
  it("relief needs all three guides", () => {
    expect(tuning.guides.relief.floorByCount[3]).toBe(0);
    expect(tuning.guides.relief.floorByCount[2]).toBeGreaterThan(0);
  });
});
