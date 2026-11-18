import { describe, expect, it } from "vitest";
import tuning from "../state/tuning.json";
import { createRng } from "../audio/rng";
import { ApparitionDirector, WatcherDirector, type WatcherVisit } from "./watcherDirector";
import { PeripheralPresence, placeApparition, placeFlank, screenOffset, offCentre } from "./presence";

const DEG = Math.PI / 180;
const w = tuning.presence.watcher;
const base = { helped: 0, field: 0, escalation: 1, busy: false };

/** Visits over `seconds` at a fixed Distress; each is taken to last its stay. */
function run(distress: number, seconds: number, extra: Partial<typeof base> = {}, seed = 3): WatcherVisit[] {
  const d = new WatcherDirector(tuning, createRng(seed));
  const out: WatcherVisit[] = [];
  let busyFor = 0;
  for (let t = 0; t < seconds; t += 0.1) {
    busyFor = Math.max(0, busyFor - 0.1);
    const v = d.update(0.1, { ...base, ...extra, distress, busy: busyFor > 0 });
    if (v) { out.push(v); busyFor = v.stay; }
  }
  return out;
}

describe("the watcher's visits grow with Distress", () => {
  it("come more often, stay longer and keep nearer as Distress rises, but never nearer than the peak distance", () => {
    const calm = run(30, 1200);
    const peak = run(95, 1200);
    expect(peak.length).toBeGreaterThan(calm.length);
    const company = (xs: WatcherVisit[]) => xs.reduce((a, v) => a + v.stay, 0);
    expect(company(peak)).toBeGreaterThan(company(calm) * 1.5); // with the player far more of the time
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(mean(peak.map((v) => v.distance))).toBeLessThan(mean(calm.map((v) => v.distance)) - 3);
    expect(mean(peak.map((v) => v.stay))).toBeGreaterThan(mean(calm.map((v) => v.stay)));
    expect(Math.min(...peak.map((v) => v.distance))).toBeGreaterThanOrEqual(w.distancePeak[0]);
  });

  it("is always just off to the side and behind: never in front, never straight behind", () => {
    for (const v of [...run(40, 1200), ...run(95, 1200)]) {
      expect(Math.abs(v.relDeg)).toBeGreaterThanOrEqual(w.flankDeg[0]);
      expect(Math.abs(v.relDeg)).toBeLessThanOrEqual(w.flankDeg[1]);
      expect(Math.abs(v.relDeg)).toBeLessThan(170);
    }
  });

  it("is gone with all three guides followed, in the meadow and below its Distress; guides and Gentle space it out", () => {
    expect(run(95, 600, { helped: 3 })).toHaveLength(0);
    expect(run(95, 600, { field: 1 })).toHaveLength(0);
    expect(run(w.fromDistress - 1, 600)).toHaveLength(0);
    expect(run(80, 1200, { helped: 2 }).length).toBeLessThan(run(80, 1200).length / 1.5);
    expect(run(80, 1200, { escalation: 0.5 }).length).toBeLessThan(run(80, 1200).length * 0.8);
  });
});

describe("what is heard of it", () => {
  it("its steps come only sometimes, in short runs, falling in with the player's (not answering a beat later)", () => {
    const d = new WatcherDirector(tuning, createRng(9));
    let heard = 0;
    const lags: number[] = [];
    let lastPlayer = 0;
    for (let t = 0, step = 0; t < 120; t += 0.01) {
      if (t >= step) { d.playerStep(80, 1); lastPlayer = t; step += 0.55; }
      d.update(0.01, { ...base, distress: 0, busy: true }); // advances the clock only
      const n = d.dueSteps();
      if (n) { heard += n; lags.push(t - lastPlayer); }
    }
    const playerSteps = 120 / 0.55;
    expect(heard).toBeGreaterThan(0);
    expect(heard).toBeLessThan(playerSteps * 0.8); // sometimes, not always
    expect(Math.max(...lags)).toBeLessThanOrEqual(w.footstepLagSeconds[1] + 0.02);
  });

  it("breathes now and then, more often as Distress rises", () => {
    const count = (distress: number) => {
      const d = new WatcherDirector(tuning, createRng(5));
      let n = 0;
      for (let t = 0; t < 600; t += 0.1) if (d.breathe(0.1, distress, 1)) n++;
      return n;
    };
    expect(count(95)).toBeGreaterThan(count(30) * 1.5);
    expect(count(30)).toBeGreaterThan(10);
  });

  it("no steps below their Distress, and never louder than the player's own", () => {
    const d = new WatcherDirector(tuning, createRng(9));
    for (let i = 0; i < 50; i++) d.playerStep(w.footstepsFromDistress - 1, 1);
    d.update(5, { ...base, distress: 0, busy: true });
    expect(d.dueSteps()).toBe(0);
    expect(d.stepVolume(100)).toBeLessThanOrEqual(1);
  });
});

describe("keeping its place", () => {
  const t = tuning.presence.peripheral;
  const halfWide = 50 * DEG;
  it("stays beside and behind at the same distance as the player walks and turns slowly, never nearer, and never seen moving", () => {
    const rel = 125 * DEG;
    const p = new PeripheralPresence(t.fadeInSeconds, t.fadeOutSeconds, t.vanishSeconds);
    p.show(placeFlank(0, 0, 0, 125, 9), 60, { rel, distance: 9 });
    let z = 0;
    let yaw = 0;
    for (let i = 0; i < 500; i++) {
      z += 1.2 * 0.02;
      yaw += 8 * DEG * 0.02; // a slow, steady turn while walking
      p.watch(Math.sin(yaw) * 0, z, yaw, 0.02, halfWide, t);
      p.update(0.02);
      expect(Math.hypot(p.spot.x, p.spot.z - z)).toBeCloseTo(9, 5);
      expect(screenOffset(offCentre(0, z, yaw, p.spot), halfWide)).toBeGreaterThan(0.5); // out of sight throughout
    }
    expect(p.follow).not.toBeNull();
  });

  it("a quick turn catches it at the edge: it stands still, then vanishes as the turn reaches it", () => {
    const p = new PeripheralPresence(t.fadeInSeconds, t.fadeOutSeconds, t.vanishSeconds);
    p.show(placeFlank(0, 0, 0, 120, 9), 60, { rel: 120 * DEG, distance: 9 });
    p.update(3);
    let yaw = 0;
    let seenAt: { x: number; z: number } | null = null;
    let glimpsed = 0;
    while (yaw < Math.PI && !(p.fled && !p.visible)) {
      yaw += 120 * DEG * 0.02;
      p.watch(0, 0, yaw, 0.02, halfWide, t);
      p.update(0.02);
      if (!p.follow && !seenAt) seenAt = { ...p.spot };
      if (seenAt) {
        expect(p.spot).toEqual(seenAt);
        if (p.shown > 0.3) glimpsed++;
      }
    }
    expect(seenAt).not.toBeNull();
    expect(p.fled).toBe(true);
    expect(glimpsed).toBeGreaterThan(0); // there was something to see, briefly
  });
});


describe("the apparition", () => {
  const a = tuning.presence.apparition;
  const halfWide = 50 * DEG;
  const seen = (distress: number, seconds: number, extra: Partial<typeof base> = {}) => {
    const d = new ApparitionDirector(tuning, createRng(7));
    const out: number[] = [];
    let busy = 0;
    for (let t = 0; t < seconds; t += 0.1) {
      busy = Math.max(0, busy - 0.1);
      const r = d.update(0.1, { ...base, ...extra, distress, busy: busy > 0 });
      if (r !== null) { out.push(r); busy = a.staySeconds; }
    }
    return out;
  };

  it("stands in the distance ahead, off to one side, outside the middle of the view", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const spot = placeApparition(0, 0, 0, halfWide, 15, [], createRng(seed), a);
      expect(Math.hypot(spot.x, spot.z)).toBeCloseTo(15, 5);
      const ang = offCentre(0, 0, 0, spot);
      expect(ang).toBeGreaterThanOrEqual(a.minOffCentreDeg * DEG - 1e-9);
      expect(ang).toBeLessThanOrEqual(halfWide * a.edgeFraction + 1e-9);
      expect(screenOffset(ang, halfWide)).toBeGreaterThan(tuning.presence.peripheral.vanishScreenFraction);
    }
  });

  it("stands just beyond a trunk when there is one near where it would be", () => {
    const b = 35 * DEG;
    const tree = { x: Math.sin(b) * 18, z: Math.cos(b) * 18, scale: 1, r: 0.5 };
    let behind = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const spot = placeApparition(0, 0, 0, halfWide, 18, [tree], createRng(seed), a);
      if (Math.hypot(spot.x - tree.x, spot.z - tree.z) < 1.6) {
        behind++;
        expect(Math.hypot(spot.x, spot.z)).toBeGreaterThan(18);
      }
    }
    expect(behind).toBeGreaterThan(20);
  });

  it("comes more often and nearer as Distress rises; gone with all three guides, in the meadow and below its Distress", () => {
    const calm = seen(30, 1200);
    const peak = seen(95, 1200);
    expect(peak.length).toBeGreaterThan(calm.length * 1.8);
    const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
    expect(mean(peak)).toBeLessThan(mean(calm) - 4);
    expect(seen(95, 600, { helped: 3 })).toHaveLength(0);
    expect(seen(95, 600, { field: 1 })).toHaveLength(0);
    expect(seen(a.fromDistress - 1, 600)).toHaveLength(0);
  });
});
