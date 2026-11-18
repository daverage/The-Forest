import { describe, expect, it } from "vitest";
import tuning from "../state/tuning.json";
import { createRng } from "../audio/rng";
import { Wildlife, WILD_KINDS, type Pose } from "./wildlife";

const w = tuning.explore.wildlife;
const DEG = Math.PI / 180;
const open = { push: () => {}, steer: (_x: number, _z: number, dx: number, dz: number) => ({ x: dx, z: dz }) };
const offCentre = (p: Pose, x: number, z: number) => Math.abs(Math.atan2(Math.sin(Math.atan2(x - p.x, z - p.z) - p.yaw), Math.cos(Math.atan2(x - p.x, z - p.z) - p.yaw)));

describe("explore's animals", () => {
  it("are sparse: never more than maxAtOnce, one of each kind, only a handful in ten minutes", () => {
    const life = new Wildlife(tuning, createRng(4));
    const p = { x: 0, z: 0, yaw: 0 };
    for (let t = 0; t < 600; t += 0.1) {
      p.z += 1.2 * 0.1; // walking on
      life.update(0.1, p, open);
      expect(life.animals.filter((a) => a.visible).length).toBeLessThanOrEqual(w.maxAtOnce);
    }
    expect(life.animals.map((a) => a.kind).sort()).toEqual([...WILD_KINDS].sort());
    expect(life.appeared).toBeGreaterThanOrEqual(4);
    expect(life.appeared).toBeLessThanOrEqual(20);
  });

  it("come in ahead, where the player is looking, some way off in the haze, and slowly", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const life = new Wildlife(tuning, createRng(seed));
      const p = { x: 3, z: -2, yaw: 0.7 };
      let t = 0;
      while (!life.animals.some((a) => a.visible) && t < 200) { life.update(0.1, p, open); t += 0.1; }
      expect(t).toBeLessThanOrEqual(w.firstAfterSeconds[1] + 0.2);
      const a = life.animals.find((x) => x.visible)!;
      expect(a.alpha).toBeLessThanOrEqual(0.1 / w.fadeSeconds + 1e-9);
      expect(offCentre(p, a.x, a.z)).toBeLessThanOrEqual(w.appearWithinDeg * DEG + 1e-9);
      const d = Math.hypot(a.x - p.x, a.z - p.z);
      const range = w.kinds[a.kind].appearDistance;
      expect(d).toBeGreaterThanOrEqual(range[0] - 1e-9);
      expect(d).toBeLessThanOrEqual(range[1] + 1e-9);
    }
  });

  it("would rather graze in a glade ahead", () => {
    const glade = { x: 0, z: 30, r: 12 };
    let inGlade = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const life = new Wildlife(tuning, createRng(seed));
      const p = { x: 0, z: 0, yaw: 0 };
      const kind = life.summon(p, { ...open, glades: [glade] });
      const a = life.animals.find((x) => x.kind === kind)!;
      if (Math.hypot(a.x - glade.x, a.z - glade.z) < glade.r) inGlade++;
      if (kind !== "rabbit") expect(Math.hypot(a.x - glade.x, a.z - glade.z)).toBeLessThan(glade.r);
    }
    expect(inGlade).toBeGreaterThan(10);
  });

  it("take turns: the first three to come are three different kinds", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const life = new Wildlife(tuning, createRng(seed));
      const p = { x: 0, z: 0, yaw: 0 };
      const kinds = [life.summon(p, open)];
      kinds.push(life.summon(p, open));
      kinds.push(life.summon(p, open));
      expect(new Set(kinds).size).toBe(3);
    }
  });

  it("a fox or a rabbit comes out onto a footpath ahead, where the undergrowth does not hide it", () => {
    const path = Array.from({ length: 40 }, (_, i) => ({ x: Math.sin(i / 6) * 2, z: i }));
    for (let seed = 1; seed <= 20; seed++) {
      const life = new Wildlife(tuning, createRng(seed));
      const p = { x: 0, z: 0, yaw: 0 };
      for (let i = 0; i < 3; i++) {
        const kind = life.summon(p, { ...open, paths: [path] });
        const a = life.animals.find((x) => x.kind === kind)!;
        if (kind === "deer") continue;
        expect(Math.min(...path.map((q) => Math.hypot(q.x - a.x, q.z - a.z)))).toBeLessThan(1e-6);
        expect(offCentre(p, a.x, a.z)).toBeLessThanOrEqual(w.appearWithinDeg * DEG + 1e-9);
      }
    }
  });

  it("never come towards the player, and move off when the player comes close", () => {
    const life = new Wildlife(tuning, createRng(11));
    const p = { x: 0, z: 0, yaw: 0 };
    let t = 0;
    while (!life.animals.some((a) => a.visible) && t < 200) { life.update(0.1, p, open); t += 0.1; }
    const a = life.animals.find((x) => x.visible)!;
    // The player walks straight at it.
    let closest = Infinity;
    for (let i = 0; i < 400 && a.visible; i++) {
      const h = Math.atan2(a.x - p.x, a.z - p.z);
      p.yaw = h;
      p.x += Math.sin(h) * tuning.controls.walkSpeed * 0.1;
      p.z += Math.cos(h) * tuning.controls.walkSpeed * 0.1;
      const mid = Math.hypot(a.x - p.x, a.z - p.z);
      life.update(0.1, p, open);
      const after = Math.hypot(a.x - p.x, a.z - p.z);
      expect(after).toBeGreaterThanOrEqual(mid - 1e-9); // its own step never closes the gap
      closest = Math.min(closest, after);
    }
    expect(closest).toBeGreaterThan(w.kinds[a.kind].shyDistance * 0.5);
  });

  it("left behind, they go: walking away and fading, never faster than fadeSeconds", () => {
    const life = new Wildlife(tuning, createRng(21));
    const p = { x: 0, z: 0, yaw: 0 };
    let t = 0;
    while (!life.animals.some((a) => a.visible) && t < 200) { life.update(0.1, p, open); t += 0.1; }
    const a = life.animals.find((x) => x.visible)!;
    let prev = a.alpha;
    let steepest = 0;
    for (let i = 0; i < 3000 && a.visible; i++) {
      p.x -= Math.sin(Math.atan2(a.x - p.x, a.z - p.z)) * 2 * 0.1; // the player walks the other way
      life.update(0.1, p, open);
      steepest = Math.max(steepest, Math.abs(a.alpha - prev) / 0.1);
      prev = a.alpha;
    }
    expect(a.visible).toBe(false);
    expect(steepest).toBeLessThanOrEqual(1 / w.fadeSeconds + 1e-6);
  });

  it("no new ones when not allowed", () => {
    const life = new Wildlife(tuning, createRng(2));
    for (let t = 0; t < 300; t += 0.1) life.update(0.1, { x: 0, z: 0, yaw: 0 }, open, false);
    expect(life.appeared).toBe(0);
  });
});
