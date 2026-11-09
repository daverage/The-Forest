import { describe, expect, it } from "vitest";
import { stepPlayer, touchTurn } from "./controller";
import { visualParams } from "../visual/VisualDirector";
import tuning from "../state/tuning.json";

describe("stepPlayer", () => {
  it("walks forward along the facing direction", () => {
    const p = { x: 0, z: 0, yaw: 0 };
    stepPlayer(p, { forward: 1, turn: 0 }, 1, 90, tuning);
    expect(p.z).toBeCloseTo(tuning.controls.walkSpeed);
    expect(p.x).toBeCloseTo(0);
  });

  it("left and right turn instead of side-stepping", () => {
    const p = { x: 0, z: 0, yaw: 0 };
    stepPlayer(p, { forward: 0, turn: 1 }, 1, 90, tuning);
    expect(p.yaw).toBeCloseTo(Math.PI / 2);
    expect(p.x).toBe(0);
    expect(p.z).toBe(0);
  });
});

describe("touchTurn", () => {
  const width = 800;
  it("ignores tiny movements", () => expect(touchTurn(5, width, tuning)).toBe(0));
  it("turns right for a right slide and left for a left slide", () => {
    expect(touchTurn(60, width, tuning)).toBeGreaterThan(0);
    expect(touchTurn(-60, width, tuning)).toBeLessThan(0);
  });
  it("reaches full speed within a short slide, never more", () => {
    const full = width * tuning.controls.touchFullDeflectionFraction;
    expect(touchTurn(full, width, tuning)).toBe(1);
    expect(touchTurn(full * 3, width, tuning)).toBe(1);
  });
  it("a short slide on a phone is fast enough: 100 px is over half speed", () => {
    expect(touchTurn(100, 800, tuning) * tuning.controls.touchTurnMaxDegPerSecond).toBeGreaterThan(75);
  });
});

describe("visualParams", () => {
  const base = { distress: 0, light: 0, rabbit: 0, sync: 0, field: 0, brightness: 1 };
  it("is brighter at calm than at peak, and brightness scales it", () => {
    const calm = visualParams({ ...base, distress: 0 }, tuning);
    const peak = visualParams({ ...base, distress: 100 }, tuning);
    expect(calm.ambient).toBeGreaterThan(peak.ambient);
    expect(calm.fogDensity).toBeLessThan(peak.fogDensity);
    expect(visualParams({ ...base, distress: 50, brightness: 1.5 }, tuning).ambient).toBeGreaterThan(
      visualParams({ ...base, distress: 50 }, tuning).ambient,
    );
  });
  it("never goes fully black", () => {
    expect(Math.max(...visualParams({ ...base, distress: 100 }, tuning).sky)).toBeGreaterThan(0.05);
  });
  it("Light pushes the fog back and warms the sky", () => {
    const dark = visualParams({ ...base, distress: 60, light: 0 }, tuning);
    const lit = visualParams({ ...base, distress: 60, light: 100 }, tuning);
    expect(lit.fogDensity).toBeLessThan(dark.fogDensity);
    expect(lit.sky[0] / lit.sky[2]).toBeGreaterThan(dark.sky[0] / dark.sky[2]); // warmer: more red per blue
  });
  it("the rabbit thins the fog by up to 40%", () => {
    const a = visualParams({ ...base, distress: 60 }, tuning);
    const b = visualParams({ ...base, distress: 60, rabbit: 1 }, tuning);
    expect(b.fogDensity / a.fogDensity).toBeCloseTo(0.6, 1);
    expect(b.ambient).toBeGreaterThan(a.ambient);
  });
  it("the meadow is the brightest and clearest place, with green ground", () => {
    const forest = visualParams({ ...base, distress: 20, light: 100 }, tuning);
    const meadow = visualParams({ ...base, distress: 5, light: 100, field: 1 }, tuning);
    expect(meadow.ambient).toBeGreaterThan(forest.ambient);
    expect(meadow.fogDensity).toBeLessThan(forest.fogDensity);
    expect(meadow.ground[1]).toBeGreaterThan(meadow.ground[0]); // green
    expect(Math.max(...meadow.sky)).toBeLessThanOrEqual(1);
  });

  it("guides coming into step lighten the atmosphere even before Light has built up", () => {
    const apart = visualParams({ ...base, distress: 50, light: 0, sync: 0 }, tuning);
    const inStep = visualParams({ ...base, distress: 50, light: 0, sync: 1 }, tuning);
    expect(inStep.fogDensity).toBeLessThan(apart.fogDensity);
    expect(inStep.ambient).toBeGreaterThan(apart.ambient);
  });
});
