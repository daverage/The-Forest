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
  it("is brighter at calm than at peak, and brightness scales it", () => {
    const calm = visualParams(0, tuning, 1);
    const peak = visualParams(100, tuning, 1);
    expect(calm.ambient).toBeGreaterThan(peak.ambient);
    expect(calm.fogDensity).toBeLessThan(peak.fogDensity);
    expect(visualParams(50, tuning, 1.5).ambient).toBeGreaterThan(visualParams(50, tuning, 1).ambient);
  });
  it("never goes fully black", () => {
    expect(Math.max(...visualParams(100, tuning, 1).sky)).toBeGreaterThan(0.05);
  });
});
