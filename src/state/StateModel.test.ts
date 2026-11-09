import { describe, expect, it } from "vitest";
import { StateModel, type FrameInput, type GuideId } from "./StateModel";
import { INTENSITY_PRESETS } from "./intensity";

const frame = (over: Partial<FrameInput> = {}): FrameInput => ({
  dt: 1,
  moving: true,
  running: false,
  chases: 0,
  following: new Set<GuideId>(),
  ...over,
});

const run = (m: StateModel, seconds: number, over: Partial<FrameInput> = {}) => {
  for (let i = 0; i < seconds; i++) m.update(frame(over));
};

describe("StateModel", () => {
  it("distress rises slowly while walking", () => {
    const m = new StateModel(INTENSITY_PRESETS.standard);
    run(m, 10);
    expect(m.distress).toBeCloseTo(6);
  });

  it("standing still raises distress faster after the delay", () => {
    const m = new StateModel(INTENSITY_PRESETS.standard);
    run(m, 10, { moving: false });
    expect(m.distress).toBeGreaterThan(20);
  });

  it("running lowers distress but not below the floor", () => {
    const m = new StateModel(INTENSITY_PRESETS.standard);
    m.distress = 60;
    run(m, 30, { running: true });
    expect(m.distress).toBe(40);
  });

  it("the support guide lowers the running floor", () => {
    const m = new StateModel(INTENSITY_PRESETS.standard);
    m.distress = 60;
    run(m, 60, { running: true, following: new Set<GuideId>(["support"]) });
    expect(m.distress).toBe(10);
  });

  it("gentle intensity escalates at half speed", () => {
    const gentle = new StateModel(INTENSITY_PRESETS.gentle);
    const standard = new StateModel(INTENSITY_PRESETS.standard);
    run(gentle, 10);
    run(standard, 10);
    expect(gentle.distress).toBeCloseTo(standard.distress / 2);
  });

  it("light drains when no guide is followed and never goes negative", () => {
    const m = new StateModel(INTENSITY_PRESETS.standard);
    m.light = 2;
    run(m, 10);
    expect(m.light).toBe(0);
  });

  it("exit needs all three guides and sustained light", () => {
    const m = new StateModel(INTENSITY_PRESETS.standard);
    const all = new Set<GuideId>(["rabbit", "deer", "support"]);
    run(m, 200, { following: new Set<GuideId>(["rabbit"]) });
    expect(m.light).toBe(100);
    expect(m.exitUnlocked).toBe(false);
    run(m, 60, { following: all });
    expect(m.exitUnlocked).toBe(true);
  });
});
