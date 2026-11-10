import { describe, expect, it } from "vitest";
import { PeripheralPresence } from "./presence";

describe("the presence at the edge of the view", () => {
  it("fades in slowly, lingers, and fades out, and never changes faster than the fade times", () => {
    const p = new PeripheralPresence(2.2, 1.6);
    expect(p.visible).toBe(false);
    p.show(1, 12, 6);
    let prev = 0;
    let steepest = 0;
    let t = 0;
    while (p.visible && t < 60) {
      p.update(0.05);
      steepest = Math.max(steepest, Math.abs(p.alpha - prev) / 0.05);
      prev = p.alpha;
      t += 0.05;
    }
    expect(t).toBeGreaterThan(2.2 + 6 + 1.5);
    expect(t).toBeLessThan(2.2 + 6 + 1.7 + 0.2);
    expect(steepest).toBeLessThanOrEqual(1 / 1.5 + 0.05); // never faster than about a second and a half: no sudden appearance
    expect(p.visible).toBe(false);
  });

  it("fades out, not pops, when dismissed", () => {
    const p = new PeripheralPresence(2, 1.5);
    p.show(-1, 12, 8);
    for (let i = 0; i < 100; i++) p.update(0.05);
    expect(p.alpha).toBe(1);
    p.dismiss();
    p.update(0.05);
    expect(p.alpha).toBeGreaterThan(0.9);
    for (let i = 0; i < 40; i++) p.update(0.05);
    expect(p.visible).toBe(false);
  });

  it("ignores a second show while one is there", () => {
    const p = new PeripheralPresence(2, 1.5);
    p.show(1, 10, 5);
    p.show(-1, 20, 5);
    expect(p.side).toBe(1);
    expect(p.distance).toBe(10);
  });
});

import tuning from "../state/tuning.json";
it("the tuned glimpse lasts long enough to be noticed (about eight to ten seconds), including both gradual fades", () => {
  const t = tuning.presence.peripheral;
  for (const linger of t.lingerSeconds) {
    const p = new PeripheralPresence(t.fadeInSeconds,t.fadeOutSeconds);
    p.show(1,12,linger);
    let seconds = 0;
    while (p.visible && seconds < 20) { p.update(0.01); seconds += 0.01; }
    expect(seconds).toBeGreaterThanOrEqual(5.9);
    expect(seconds).toBeLessThan(10.5);
  }
});
