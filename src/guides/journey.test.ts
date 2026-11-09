import { describe, expect, it } from "vitest";
import { simulate } from "./simulate";
import { INTENSITY_PRESETS } from "../state/intensity";

describe("the whole journey (a bot walks it against the real rules)", () => {
  it("a steady follower is led to the way out in a sensible time", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const r = simulate("steady", { seed, trace: true });
      expect(r.unlockedAt, `seed ${seed}`).not.toBeNull();
      // First guide at about 4 min; the whole journey inside the 10–15 minute target.
      const minutes = r.unlockedAt! / 60;
      expect(minutes, `seed ${seed}`).toBeGreaterThan(7);
      expect(minutes, `seed ${seed}`).toBeLessThan(15);
      expect(Object.keys(r.guideAt)).toEqual(["rabbit", "deer", "support"]);
    }
  });

  it("guides arrive one after another, each after a spell of following", () => {
    const r = simulate("steady", { seed: 2 });
    const { rabbit, deer, support } = r.guideAt;
    expect(deer! - rabbit!).toBeGreaterThan(45);
    expect(support! - deer!).toBeGreaterThanOrEqual(59.9);
  });

  it("a player who ignores the guides is never led out, and no more guides come", () => {
    const r = simulate("ignore", { seed: 1, maxSeconds: 1500 });
    expect(r.unlockedAt).toBeNull();
    expect(Object.keys(r.guideAt)).toEqual(["rabbit"]);
  });

  it("inconsistent following takes much longer than consistent following", () => {
    const steady = simulate("steady", { seed: 3 });
    const patchy = simulate({ on: 40, off: 40 }, { seed: 3, maxSeconds: 2400 });
    expect(steady.unlockedAt).not.toBeNull();
    // Half the time following: slower, or not there at all within 40 minutes.
    expect(patchy.unlockedAt === null || patchy.unlockedAt > steady.unlockedAt! * 1.3).toBe(true);
  });

  it("a steady follower reaches the way out at Gentle too", () => {
    const r = simulate("steady", { seed: 1, intensity: INTENSITY_PRESETS.gentle });
    expect(r.unlockedAt).not.toBeNull();
  });
});
