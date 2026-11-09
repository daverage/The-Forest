import { describe, expect, it } from "vitest";
import { GuideDirector, GUIDE_ORDER } from "./GuideDirector";
import { createRng } from "../audio/rng";
import { INTENSITY_PRESETS } from "../state/intensity";
import tuning from "../state/tuning.json";
import type { Pose } from "./GuideBehaviour";

const player: Pose = { x: 0, z: 0, yaw: 0 };
const make = (preset = INTENSITY_PRESETS.standard, seed = 4) => new GuideDirector(tuning, preset, createRng(seed));

describe("GuideDirector", () => {
  it("brings in the rabbit first, then the deer a minute later, then the third guide", () => {
    const d = make();
    let t = 0;
    const times: Record<string, number> = {};
    while (t < 600) {
      d.update(0.5, t, 10, player);
      for (const id of GUIDE_ORDER) if (d.guides[id].visible && !(id in times)) times[id] = t;
      t += 0.5;
    }
    expect(Object.keys(times)).toEqual(["rabbit", "deer", "support"]);
    expect(times.rabbit).toBeGreaterThanOrEqual(INTENSITY_PRESETS.standard.guideFirstAppearSeconds - 0.5);
    expect(times.deer - times.rabbit).toBeCloseTo(60, 0);
    expect(times.support - times.deer).toBeCloseTo(60, 0);
  });

  it("the first guide comes sooner at Gentle, or once Distress passes 60", () => {
    const gentle = make(INTENSITY_PRESETS.gentle);
    gentle.update(0.5, 120, 10, player);
    expect(gentle.guides.rabbit.visible).toBe(true);

    const stressed = make();
    stressed.update(0.5, 10, 61, player);
    expect(stressed.guides.rabbit.visible).toBe(true);
  });

  it("later guides appear near the guides already there", () => {
    const d = make();
    d.summonNext(player, 0);
    for (let t = 0; t < 12; t += 0.1) d.update(0.1, t, 10, { x: 0, z: 0, yaw: 0 });
    const rabbit = d.guides.rabbit;
    d.summonNext(player, 12);
    const deer = d.guides.deer;
    const gap = Math.hypot(deer.x - rabbit.x, deer.z - rabbit.z);
    expect(gap).toBeGreaterThanOrEqual(tuning.guides.spawnNearAnchorMin - 1e-6);
    expect(gap).toBeLessThanOrEqual(tuning.guides.spawnNearAnchorMax + 1e-6);
  });

  it("the guides' routes converge: they end up walking together", () => {
    const d = make();
    d.summonNext(player, 0);
    d.summonNext(player, 0);
    d.summonNext(player, 0);
    // The player keeps up with the group: stand 6 m behind the centre of the guides.
    let t = 0;
    let followSum = 0;
    let samples = 0;
    while (t < 150) {
      const gs = GUIDE_ORDER.map((id) => d.guides[id]);
      const cx = gs.reduce((s, g) => s + g.x, 0) / 3;
      const cz = gs.reduce((s, g) => s + g.z, 0) / 3;
      const h = gs[1].heading;
      const following = d.update(0.1, t, 10, { x: cx - 6 * Math.sin(h), z: cz - 6 * Math.cos(h), yaw: h });
      if (t > 60) {
        followSum += following.size;
        samples++;
      }
      t += 0.1;
    }
    const gs = GUIDE_ORDER.map((id) => d.guides[id]);
    const spread = Math.max(...gs.map((a) => Math.max(...gs.map((b) => Math.hypot(a.x - b.x, a.z - b.z)))));
    expect(spread).toBeLessThan(12);
    // After a minute of following, a player keeping up with the group follows about two or three at once.
    expect(followSum / samples).toBeGreaterThan(1.5);
  });

  it("the rabbit darts: it moves in bursts with pauses", () => {
    const d = make();
    d.summonNext(player, 0);
    const r = d.guides.rabbit;
    const near = () => ({ x: r.x - 6 * Math.sin(r.heading), z: r.z - 6 * Math.cos(r.heading), yaw: r.heading });
    for (let t = 0; t < 10; t += 0.1) d.update(0.1, t, 10, near());
    let moving = 0;
    let still = 0;
    for (let t = 10; t < 40; t += 0.1) {
      d.update(0.1, t, 10, near());
      if (r.state === "leading") r.moving ? moving++ : still++;
    }
    expect(moving).toBeGreaterThan(0);
    expect(still).toBeGreaterThan(0);
  });

  it("in the field the guides rest close to the player and never leave", () => {
    const d = make();
    d.restAll({ x: 100, z: 100 });
    for (let t = 0; t < 120; t += 0.1) d.update(0.1, t, 5, { x: 100, z: 100, yaw: 0 });
    for (const id of GUIDE_ORDER) {
      const g = d.guides[id];
      expect(g.state).toBe("resting");
      expect(g.alpha).toBe(1);
      expect(Math.hypot(g.x - 100, g.z - 100)).toBeLessThanOrEqual(tuning.guides.restRadiusMax + 1e-6);
    }
  });
});
