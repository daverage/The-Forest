import { describe, expect, it } from "vitest";
import { GuideBehaviour, type GuideParams, type Pose } from "./GuideBehaviour";
import { createRng } from "../audio/rng";
import tuning from "../state/tuning.json";
import { Stamina } from "../player/stamina";

const params: GuideParams = {
  speed: tuning.guides.deer.speed,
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
/** A pose 6 m behind the guide, so the player is within the follow radius and behind it. */
const behind = (g: GuideBehaviour, d = 6): Pose => ({
  x: g.x - d * Math.sin(g.heading),
  z: g.z - d * Math.cos(g.heading),
  yaw: g.heading,
});
const run = (g: GuideBehaviour, seconds: number, p: Pose = player, dt = 0.1) => {
  let following = false;
  for (let t = 0; t < seconds; t += dt) following = g.update(dt, p);
  return following;
};

describe("GuideBehaviour", () => {
  it("appears ahead of the player at the edge of vision and fades in", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const g = make(seed);
      g.summon(player);
      const d = Math.hypot(g.x, g.z);
      expect(d).toBeGreaterThanOrEqual(params.spawnDistanceMin - 1e-9);
      expect(d).toBeLessThanOrEqual(params.spawnDistanceMax + 1e-9);
      expect(g.z).toBeGreaterThan(0); // in front
      expect(g.alpha).toBe(0);
    }
  });

  it("waits before moving, then walks away from the player", () => {
    const g = make();
    g.summon(player);
    const p = behind(g);
    run(g, params.fadeSeconds + 4, p);
    const waitingAt = { x: g.x, z: g.z };
    expect(g.state).toBe("waiting");
    run(g, 2, p);
    expect(g.state === "leading" || g.state === "looking").toBe(true);
    run(g, 5, p);
    expect(Math.hypot(g.x - waitingAt.x, g.z - waitingAt.z)).toBeGreaterThan(1);
  });

  it("counts as followed when near and behind, not when far away", () => {
    const g = make();
    g.summon(player);
    expect(run(g, 8, behind(g))).toBe(true);
    expect(run(g, 1, { x: 0, z: -50, yaw: 0 })).toBe(false);
  });

  it("stays put at the edge of vision until the player comes close, never moving towards them", () => {
    const g = make();
    g.summon(player); // 12–16 m away: outside the 10 m follow radius
    const start = { x: g.x, z: g.z };
    run(g, 30);
    expect(Math.hypot(g.x - start.x, g.z - start.z)).toBeLessThan(0.01);
    expect(g.update(0.1, player)).toBe(false);
  });

  it("pauses while the player is beyond the follow radius", () => {
    const g = make();
    g.summon(player);
    run(g, 8, behind(g));
    const far: Pose = { x: -30 * Math.sin(g.heading), z: -30 * Math.cos(g.heading), yaw: 0 };
    // Place the guide so the player is 15 m behind it: beyond the follow radius, within the lose distance.
    far.x = g.x - 15 * Math.sin(g.heading);
    far.z = g.z - 15 * Math.cos(g.heading);
    const before = { x: g.x, z: g.z };
    run(g, 3, far);
    expect(Math.hypot(g.x - before.x, g.z - before.z)).toBeLessThan(0.01);
  });

  it("does not count as followed when the player has walked past it", () => {
    const g = make();
    g.summon(player);
    run(g, 8, behind(g));
    const ahead: Pose = { x: g.x + 4 * Math.sin(g.heading), z: g.z + 4 * Math.cos(g.heading), yaw: 0 };
    expect(g.update(0.1, ahead)).toBe(false);
  });

  it("looks back at the player now and then", () => {
    const g = make();
    g.summon(player);
    const states = new Set<string>();
    for (let t = 0; t < 60; t += 0.1) {
      g.update(0.1, { x: g.x - 5 * Math.sin(g.heading), z: g.z - 5 * Math.cos(g.heading), yaw: 0 });
      states.add(g.state);
    }
    expect(states.has("looking")).toBe(true);
  });

  it("fades away if the player strays beyond 25 m for 10 s, then returns 20–40 s later", () => {
    const g = make();
    g.summon(player);
    run(g, 8, behind(g));
    const away: Pose = { x: 0, z: -100, yaw: 0 };
    run(g, 11, away);
    expect(["fadingOut", "hidden"]).toContain(g.state);
    run(g, 3, away);
    expect(g.state).toBe("hidden");
    run(g, 41, away);
    expect(g.visible).toBe(true);
  });
});

describe("Stamina", () => {
  it("runs for about 8 s then must recover", () => {
    const s = new Stamina(tuning);
    let ran = 0;
    for (let t = 0; t < 12; t += 0.1) {
      if (!s.update(0.1, true, true)) break;
      ran += 0.1;
    }
    expect(ran).toBeGreaterThan(7.5);
    expect(ran).toBeLessThan(9.5);
  });

  it("does not stutter: after exhaustion it stays off until recovered to 25%", () => {
    const s = new Stamina(tuning);
    for (let t = 0; t < 8.5; t += 0.1) s.update(0.1, true, true); // empty at 8 s, then 0.5 s recovering
    // Still holding run while recovering: stays off until 25% (1.5 s after empty).
    for (let t = 0; t < 0.8; t += 0.1) expect(s.update(0.1, true, true)).toBe(false);
    for (let t = 0; t < 0.5; t += 0.1) s.update(0.1, true, true);
    expect(s.update(0.1, true, true)).toBe(true);
  });

  it("recovers fully in about 6 s", () => {
    const s = new Stamina(tuning);
    for (let t = 0; t < 5; t += 0.1) s.update(0.1, true, true);
    for (let t = 0; t < 7; t += 0.1) s.update(0.1, false, false);
    expect(s.level).toBe(1);
  });

  it("does not drain while standing still", () => {
    const s = new Stamina(tuning);
    for (let t = 0; t < 10; t += 0.1) s.update(0.1, true, false);
    expect(s.level).toBe(1);
  });
});
