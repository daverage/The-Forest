import { describe, expect, it } from "vitest";
import { GuideBehaviour, type GuideContext, type GuideParams, type Pose } from "./GuideBehaviour";
import { createRng } from "../audio/rng";
import tuning from "../state/tuning.json";

const params: GuideParams = {
  waitSeconds: 5,
  fadeSeconds: tuning.guides.deer.fadeSeconds,
  spawnDistanceMin: tuning.guides.deer.spawnDistanceMin,
  spawnDistanceMax: tuning.guides.deer.spawnDistanceMax,
  spawnConeDeg: tuning.guides.deer.spawnConeDeg,
  lookBackEverySeconds: tuning.guides.deer.lookBackEverySeconds,
  lookBackSeconds: tuning.guides.deer.lookBackSeconds,
};
const player: Pose = { x: 0, z: 0, yaw: 0 };
const make = (seed = 1) => new GuideBehaviour(params, tuning, createRng(seed));
const ctx = (over: Partial<GuideContext> = {}): GuideContext => ({ target: null, pathHeading: 0, chaseSpeed: 2, groupNear: true, ...over });
const run = (g: GuideBehaviour, seconds: number, p: Pose = player, c: GuideContext = ctx(), dt = 0.1) => {
  let following = false;
  for (let t = 0; t < seconds; t += dt) following = g.update(dt, p, c);
  return following;
};
/** A pose `d` metres behind the guide along the way (heading 0 = +z). */
const behind = (g: GuideBehaviour, d = 6): Pose => ({ x: g.x, z: g.z - d, yaw: 0 });

describe("GuideBehaviour", () => {
  it("appears ahead of the player at the edge of vision and fades in", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const g = make(seed);
      g.summon(player);
      const d = Math.hypot(g.x, g.z);
      expect(d).toBeGreaterThanOrEqual(params.spawnDistanceMin - 1e-9);
      expect(d).toBeLessThanOrEqual(params.spawnDistanceMax + 1e-9);
      expect(g.z).toBeGreaterThan(0);
      expect(g.alpha).toBe(0);
    }
  });

  it("does not move while it waits, then walks to its slot", () => {
    const g = make();
    g.summon(player);
    const start = { x: g.x, z: g.z };
    const target = { x: g.x + 8, z: g.z + 8 };
    run(g, params.fadeSeconds + 4, behind(g), ctx({ target }));
    expect(g.state).toBe("waiting");
    expect(Math.hypot(g.x - start.x, g.z - start.z)).toBeLessThan(0.01);
    run(g, 8, behind(g), ctx({ target }));
    expect(Math.hypot(g.x - target.x, g.z - target.z)).toBeLessThan(0.5);
  });

  it("counts as followed when near and behind, not when far away", () => {
    const g = make();
    g.summon(player);
    expect(run(g, 8, behind(g))).toBe(true);
    expect(run(g, 1, { x: 0, z: -50, yaw: 0 })).toBe(false);
  });

  it("does not count as followed once the player has walked past it", () => {
    const g = make();
    g.summon(player);
    run(g, 8, behind(g));
    expect(g.update(0.1, { x: g.x, z: g.z + 4, yaw: 0 }, ctx())).toBe(false);
  });

  it("keeps following a little beyond the radius once started, but won't start there", () => {
    const g = make();
    g.summon(player);
    run(g, 8, behind(g, 6));
    const edge = tuning.guides.followRadiusMax + 1;
    expect(g.update(0.1, behind(g, edge), ctx())).toBe(true); // already following: relaxed
    const fresh = make(2);
    fresh.summon(player);
    run(fresh, 8, { x: fresh.x, z: fresh.z - 30, yaw: 0 }); // far: not following
    expect(fresh.update(0.1, behind(fresh, edge), ctx())).toBe(false); // starting: strict
  });

  it("looks back at the player now and then", () => {
    const g = make();
    g.summon(player);
    const states = new Set<string>();
    for (let t = 0; t < 60; t += 0.1) {
      g.update(0.1, behind(g, 5), ctx());
      states.add(g.state);
    }
    expect(states.has("looking")).toBe(true);
  });

  it("fades away only if the player has strayed from the whole group for 20 s, and asks to be brought back", () => {
    const g = make();
    g.summon(player);
    run(g, 8, behind(g));
    const away: Pose = { x: 0, z: -100, yaw: 0 };
    const strayed = ctx({ groupNear: false });
    run(g, 15, away, strayed);
    expect(g.state).toBe("leading"); // not yet: guides wait for a wanderer rather than vanishing
    run(g, 6, away, strayed);
    expect(["fadingOut", "hidden"]).toContain(g.state);
    run(g, 3, away, strayed);
    expect(g.state).toBe("hidden");
    expect(g.needsRespawn).toBe(true);
  });

  it("does not fade while the player is still near another guide in the group", () => {
    const g = make();
    g.summon(player);
    run(g, 8, behind(g));
    run(g, 60, { x: 0, z: -100, yaw: 0 }, ctx({ groupNear: true }));
    expect(g.state).not.toBe("hidden");
    expect(g.state).not.toBe("fadingOut");
  });

  it("never walks towards the player on its own", () => {
    const g = make();
    g.summon(player);
    const before = Math.hypot(g.x - player.x, g.z - player.z);
    run(g, 60, player, ctx({ target: null }));
    expect(Math.hypot(g.x - player.x, g.z - player.z)).toBeCloseTo(before, 1);
  });
});
