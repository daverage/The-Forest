import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { StateModel, type FrameInput, type GuideId } from "./StateModel";
import { INTENSITY_PRESETS } from "./intensity";
import tuning from "./tuning.json";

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

// Most of these tests are about the rules once the experience is under way, so the orientation seconds (Distress held at its start) are
// switched off here and tested on their own at the end.
const orientationSeconds = tuning.orientation.seconds;
beforeAll(() => {
  (tuning.orientation as { seconds: number }).seconds = 0;
});
afterAll(() => {
  (tuning.orientation as { seconds: number }).seconds = orientationSeconds;
});

describe("StateModel", () => {
  it("the dread is already there at the start, and builds as you walk alone", () => {
    const m = new StateModel(INTENSITY_PRESETS.standard);
    expect(m.distress).toBe(tuning.distress.start);
    expect(m.distress).toBeGreaterThan(5);
    run(m, 10);
    expect(m.distress).toBeCloseTo(tuning.distress.start + 10 * tuning.distress.walkRise);
  });

  it("walking after a guide holds the dread off and then eases it", () => {
    const alone = new StateModel(INTENSITY_PRESETS.standard);
    const guided = new StateModel(INTENSITY_PRESETS.standard);
    alone.distress = guided.distress = 80;
    run(alone, 20);
    run(guided, 20, { following: new Set<GuideId>(["support"]) });
    expect(guided.distress).toBeLessThan(80); // it falls, not just stops rising
    expect(guided.distress).toBeLessThan(alone.distress - 25);
  });

  it("more guides ease it faster", () => {
    const one = new StateModel(INTENSITY_PRESETS.standard);
    const three = new StateModel(INTENSITY_PRESETS.standard);
    one.distress = three.distress = 60;
    run(one, 10, { following: new Set<GuideId>(["support"]) });
    run(three, 10, { following: new Set<GuideId>(["support", "rabbit", "deer"]) });
    expect(three.distress).toBeLessThan(one.distress);
  });

  it("walking alone builds Distress into the spiral within about three minutes (the forest is short)", () => {
    const m = new StateModel(INTENSITY_PRESETS.standard);
    run(m, 30);
    expect(m.distress).toBeGreaterThan(35); // the fox arrives at 30 s to find a player already well into the dread
    expect(m.distress).toBeLessThan(55);
    run(m, 120);
    expect(m.distress).toBeGreaterThan(80);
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
    expect(m.distress).toBeLessThanOrEqual(tuning.guides.support.distressFloor);
  });

  it("gentle intensity escalates at half speed", () => {
    const gentle = new StateModel(INTENSITY_PRESETS.gentle);
    const standard = new StateModel(INTENSITY_PRESETS.standard);
    run(gentle, 10);
    run(standard, 10);
    expect(gentle.distress - tuning.distress.start).toBeCloseTo((standard.distress - tuning.distress.start) / 2);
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

  it("from the worst of it, all three guides bring Distress down to the exit threshold in about a minute; one guide takes much longer", () => {
    const secondsToExit = (ids: GuideId[]) => {
      const m = new StateModel(INTENSITY_PRESETS.standard);
      m.distress = 70;
      for (let t = 1; t <= 600; t++) {
        m.update(frame({ following: new Set<GuideId>(ids) }));
        if (m.distress <= tuning.exit.distressBelow) return t;
      }
      return Infinity;
    };
    const three = secondsToExit(["rabbit", "deer", "support"]);
    const one = secondsToExit(["rabbit"]);
    expect(three).toBeLessThan(75);
    expect(one).toBeGreaterThan(three * 1.8);
  });

  it("harmony grows with consistent following, faster with more guides, and fades slowly", () => {
    const all = new Set<GuideId>(["rabbit", "deer", "support"]);
    const one = new StateModel(INTENSITY_PRESETS.standard);
    const three = new StateModel(INTENSITY_PRESETS.standard);
    run(one, 10, { following: new Set<GuideId>(["rabbit"]) });
    run(three, 10, { following: all });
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

  it("the way out opens when Distress itself has come down, and has stayed down", () => {
    const m = new StateModel(INTENSITY_PRESETS.standard);
    const all = new Set<GuideId>(["rabbit", "deer", "support"]);
    m.distress = 70;
    for (const id of all) m.everFollowed.add(id);
    run(m, 5, { following: all });
    expect(m.distress).toBeGreaterThan(tuning.exit.distressBelow);
    expect(m.exitUnlocked).toBe(false);
    run(m, 200, { following: all });
    expect(m.distress).toBeLessThanOrEqual(tuning.exit.distressBelow);
    expect(m.exitUnlocked).toBe(true);
  });

  it("exit needs every guide followed at least once, not just Distress brought down", () => {
    const m = new StateModel(INTENSITY_PRESETS.standard);
    m.guidesArrived = 3;
    m.distress = 3;
    run(m, 30, { following: new Set<GuideId>(["rabbit", "deer"]) });
    expect(m.exitUnlocked).toBe(false); // the fox has never been followed
    run(m, 2, { following: new Set<GuideId>(["support"]) });
    run(m, 30, { following: new Set<GuideId>(["rabbit", "deer", "support"]) });
    expect(m.exitUnlocked).toBe(true);
  });

  it("no one guide can cure it: one only goes so far, two further, only all three take it to nothing", () => {
    const rel = tuning.guides.relief;
    const settle = (ids: GuideId[]) => {
      const m = new StateModel(INTENSITY_PRESETS.standard);
      m.guidesArrived = 3;
      m.distress = 90;
      run(m, 400, { following: new Set<GuideId>(ids) });
      return m.distress;
    };
    expect(settle(["support"])).toBeCloseTo(rel.floorByCount[1], 0);
    expect(settle(["support", "rabbit"])).toBeCloseTo(rel.floorByCount[2], 0);
    expect(settle(["support", "rabbit", "deer"])).toBeLessThan(1);
    expect(settle(["support"])).toBeGreaterThan(settle(["support", "rabbit"]));
  });

  it("losing a guide lets it creep back; losing them all brings it back at the walking rate", () => {
    const all = new Set<GuideId>(["rabbit", "deer", "support"]);
    const m = new StateModel(INTENSITY_PRESETS.standard);
    m.guidesArrived = 3;
    m.distress = 90;
    run(m, 300, { following: all });
    expect(m.distress).toBeLessThan(1);
    run(m, 120, { following: new Set<GuideId>(["rabbit", "deer"]) }); // the fox is lost
    expect(m.distress).toBeCloseTo(tuning.guides.relief.floorByCount[2], 0);
    run(m, 120, { following: new Set<GuideId>(["deer"]) });
    expect(m.distress).toBeCloseTo(tuning.guides.relief.floorByCount[1], 0);
    const before = m.distress;
    run(m, 20, {}); // all lost
    expect(m.distress).toBeGreaterThan(before + 15);
  });

  it("a guide followed a few seconds ago still counts, so weaving between spread-out guides works", () => {
    const m = new StateModel(INTENSITY_PRESETS.standard);
    m.guidesArrived = 3;
    m.distress = 80;
    const ids: GuideId[] = ["support", "rabbit", "deer"];
    // Follow one guide at a time for 4 s each, round and round: never all three at once.
    for (let round = 0; round < 40; round++) for (const id of ids) run(m, 4, { following: new Set<GuideId>([id]) });
    expect(m.distress).toBeLessThan(2);
    // The same weaving with a gap longer than the grace period counts only one at a time.
    const slow = new StateModel(INTENSITY_PRESETS.standard);
    slow.guidesArrived = 3;
    slow.distress = 80;
    for (let round = 0; round < 6; round++) for (const id of ids) run(slow, 40, { following: new Set<GuideId>([id]) });
    expect(slow.distress).toBeGreaterThan(tuning.guides.relief.floorByCount[2] + 8); // held at about the one-guide level, never cured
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

describe("the orientation seconds", () => {
  it("Distress holds at its start while the player finds their feet, then begins to climb", () => {
    (tuning.orientation as { seconds: number }).seconds = 20;
    const m = new StateModel(INTENSITY_PRESETS.standard);
    run(m, 19);
    expect(m.distress).toBe(tuning.distress.start);
    run(m, 10);
    expect(m.distress).toBeGreaterThan(tuning.distress.start + 5);
    (tuning.orientation as { seconds: number }).seconds = 0;
  });
});
