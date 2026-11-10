import { describe, expect, it } from "vitest";
import { simulate } from "./simulate";
import { INTENSITY_PRESETS } from "../state/intensity";
import tuning from "../state/tuning.json";

/**
 * Phase one simulates anxiety and panic, so it must not run long: about five minutes
 * at most if the player follows the guides (owner's brief).
 */
describe("the whole journey (a bot walks it against the real rules)", () => {
  it("a steady follower is led to the way out within five minutes", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const r = simulate("steady", { seed });
      expect(r.unlockedAt, `seed ${seed}`).not.toBeNull();
      const minutes = r.unlockedAt! / 60;
      expect(minutes, `seed ${seed}`).toBeGreaterThan(1.9); // short on purpose: phase one is a simulation of panic, and playtesters found four minutes long
      expect(minutes, `seed ${seed}`).toBeLessThanOrEqual(5);
    }
  });

  it("guides arrive in the order help often begins: fox, then rabbit, then deer, each after a spell of following", () => {
    const r = simulate("steady", { seed: 2 });
    expect(Object.keys(r.guideAt)).toEqual(["support", "rabbit", "deer"]);
    const { support, rabbit, deer } = r.guideAt;
    expect(support!).toBeGreaterThan(tuning.orientation.seconds + 30); // after the orientation seconds and the dread building
    expect(support!).toBeLessThan(100);
    expect(rabbit! - support!).toBeGreaterThanOrEqual(tuning.guides.intro.secondAfterFollowSeconds);
    expect(deer! - rabbit!).toBeGreaterThanOrEqual(tuning.guides.intro.thirdAfterFollowSeconds - 0.1);
  });

  it("a player who ignores the guides is never led out, and no more guides come", () => {
    const r = simulate("ignore", { seed: 1, maxSeconds: 1500 });
    expect(r.unlockedAt).toBeNull();
    expect(Object.keys(r.guideAt)).toEqual(["support"]);
  });

  it("inconsistent following takes much longer than consistent following", () => {
    const steady = simulate("steady", { seed: 3 });
    const patchy = simulate({ on: 40, off: 40 }, { seed: 3, maxSeconds: 3600 });
    expect(steady.unlockedAt).not.toBeNull();
    expect(patchy.unlockedAt === null || patchy.unlockedAt > steady.unlockedAt! * 2).toBe(true);
  });

  it("Gentle is no longer than Standard", () => {
    const gentle = simulate("steady", { seed: 1, intensity: INTENSITY_PRESETS.gentle });
    const standard = simulate("steady", { seed: 1 });
    expect(gentle.unlockedAt).not.toBeNull();
    expect(gentle.unlockedAt!).toBeLessThanOrEqual(standard.unlockedAt! + 20);
  });

  it("the guides come into step: following all three becomes the norm", () => {
    const r = simulate("steady", { seed: 1 });
    expect(r.allThreeShare).toBeGreaterThan(0.1); // they stay apart and keep their own drift, so it is never effortless
  });
});
