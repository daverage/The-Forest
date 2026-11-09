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
    expect(m.distress).toBeCloseTo(4.5);
  });

  it("walking alone builds Distress into the spiral within about three minutes (the forest is short)", () => {
    const m = new StateModel(INTENSITY_PRESETS.standard);
    run(m, 60);
    expect(m.distress).toBeGreaterThan(22);
    expect(m.distress).toBeLessThan(32);
    run(m, 120);
    expect(m.distress).toBeGreaterThan(70);
    expect(m.distress).toBeLessThan(90);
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
    expect(m.light).toBeCloseTo(0);
  });

  it("every guide raises light, and more guides raise it faster", () => {
    const rates = (["deer", "support"] as GuideId[]).map((id) => {
      const m = new StateModel(INTENSITY_PRESETS.standard);
      run(m, 10, { following: new Set<GuideId>([id]) });
      return m.light;
    });
    expect(rates.every((r) => r > 0)).toBe(true);

    const one = new StateModel(INTENSITY_PRESETS.standard);
    const three = new StateModel(INTENSITY_PRESETS.standard);
    run(one, 10, { following: new Set<GuideId>(["rabbit"]) });
    run(three, 10, { following: new Set<GuideId>(["rabbit", "deer", "support"]) });
    expect(three.light).toBeGreaterThan(one.light * 3);
  });

  it("all three guides, followed from the start, reach the exit threshold in under two minutes; one guide takes far longer", () => {
    const three = new StateModel(INTENSITY_PRESETS.standard);
    run(three, 115, { following: new Set<GuideId>(["rabbit", "deer", "support"]) });
    expect(three.light).toBeGreaterThanOrEqual(85);

    const one = new StateModel(INTENSITY_PRESETS.standard);
    run(one, 115, { following: new Set<GuideId>(["rabbit"]) });
    expect(one.light).toBeLessThan(40);
  });

  it("harmony grows with consistent following, faster with more guides, and fades slowly", () => {
    const all = new Set<GuideId>(["rabbit", "deer", "support"]);
    const one = new StateModel(INTENSITY_PRESETS.standard);
    const three = new StateModel(INTENSITY_PRESETS.standard);
    run(one, 60, { following: new Set<GuideId>(["rabbit"]) });
    run(three, 60, { following: all });
    expect(three.harmony).toBeCloseTo(one.harmony * 3, 2);
    const kept = three.harmony;
    run(three, 20, {});
    expect(three.harmony).toBeLessThan(kept);
    expect(three.harmony).toBeGreaterThan(kept - 0.05); // fading is much gentler than building
  });

  it("guides in sync lift Light faster", () => {
    const apart = new StateModel(INTENSITY_PRESETS.standard);
    const inStep = new StateModel(INTENSITY_PRESETS.standard);
    inStep.harmony = 1;
    run(apart, 10, { following: new Set<GuideId>(["rabbit"]) });
    run(inStep, 10, { following: new Set<GuideId>(["rabbit"]) });
    expect(inStep.light).toBeGreaterThan(apart.light * 1.8);
  });

  it("the way out needs the guides in step, not just Light", () => {
    const m = new StateModel(INTENSITY_PRESETS.standard);
    const all = new Set<GuideId>(["rabbit", "deer", "support"]);
    m.light = 100;
    m.harmony = 0.3;
    for (const id of all) m.everFollowed.add(id);
    run(m, 30, { following: all });
    expect(m.light).toBe(100);
    expect(m.exitUnlocked).toBe(false);
    run(m, 120, { following: all });
    expect(m.exitUnlocked).toBe(true);
  });

  it("exit needs every guide followed at least once and sustained light", () => {
    const m = new StateModel(INTENSITY_PRESETS.standard);
    run(m, 700, { following: new Set<GuideId>(["rabbit", "deer"]) });
    expect(m.light).toBe(100);
    expect(m.exitUnlocked).toBe(false);
    run(m, 5, { following: new Set<GuideId>(["support"]) });
    run(m, 60, { following: new Set<GuideId>(["rabbit"]) });
    expect(m.exitUnlocked).toBe(true);
  });

  it("following eases Distress down to a floor but never erases it", () => {
    const m = new StateModel(INTENSITY_PRESETS.standard);
    m.distress = 70;
    run(m, 120, { following: new Set<GuideId>(["deer"]) });
    expect(m.distress).toBeCloseTo(m.tuning.guides.followReliefFloor, 0);
    expect(m.distress).toBeGreaterThan(0);
  });

  it("following one guide helps a little, two help more, three more still", () => {
    const after = (ids: GuideId[]) => {
      const m = new StateModel(INTENSITY_PRESETS.standard);
      m.distress = 60;
      run(m, 10, { following: new Set<GuideId>(ids) });
      return m.distress;
    };
    const none = after([]);
    const one = after(["support"]);
    const two = after(["support", "rabbit"]);
    const three = after(["support", "rabbit", "deer"]);
    expect(one).toBeLessThan(none);
    expect(two).toBeLessThan(one);
    expect(three).toBeLessThan(two);
  });

  it("the deer's effect builds the longer it is followed", () => {
    const m = new StateModel(INTENSITY_PRESETS.standard);
    expect(m.deerFactor).toBeCloseTo(0.3);
    run(m, 30, { following: new Set<GuideId>(["deer"]) });
    expect(m.deerFactor).toBe(1);
    expect(m.voiceReduction).toBe(1);
    run(m, 30, {});
    expect(m.deerFactor).toBeCloseTo(0.3);
  });

  it("the deer does not push Distress up when it is already below the floor", () => {
    const m = new StateModel(INTENSITY_PRESETS.standard);
    m.distress = 10;
    run(m, 5, { following: new Set<GuideId>(["deer"]) });
    expect(m.distress).toBeGreaterThanOrEqual(10);
  });
});

describe("StateModel: build-up and settling", () => {
  it("each guide builds up the longer it is followed", () => {
    const m = new StateModel(INTENSITY_PRESETS.standard);
    run(m, 10, { following: new Set<GuideId>(["rabbit", "support"]) });
    expect(m.rabbitFactor).toBeCloseTo(0.5);
    expect(m.supportFactor).toBeCloseTo(10 / 15);
    run(m, 30, {});
    expect(m.rabbitFactor).toBe(0);
  });

  it("settling glides Distress to the target and ignores stillness and chases", () => {
    const m = new StateModel(INTENSITY_PRESETS.full);
    m.distress = 80;
    m.settleTarget = 15;
    run(m, 5, { moving: false, chases: 1 });
    expect(m.distress).toBeCloseTo(65, 0); // 3 per second
    run(m, 60, { moving: false });
    expect(m.distress).toBeCloseTo(15, 0);
  });

  it("once locked, Light climbs to full and never drains", () => {
    const m = new StateModel(INTENSITY_PRESETS.standard);
    m.light = 86;
    m.lightLocked = true;
    run(m, 60, {});
    expect(m.light).toBe(100);
  });
});
