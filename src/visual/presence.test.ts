import { describe, expect, it } from "vitest";
import tuning from "../state/tuning.json";
import { offCentre, PeripheralPresence, screenOffset } from "./presence";

const t = tuning.presence.peripheral;
const DEG = Math.PI / 180;
const halfWide = 50 * DEG;

describe("the watcher", () => {
  it("fades in slowly, lingers, and fades out, and never appears faster than the fade-in", () => {
    const p = new PeripheralPresence(2.2, 1.6, 0.4);
    expect(p.visible).toBe(false);
    p.show({ x: 0, z: 20 }, 6);
    let prev = 0;
    let steepestRise = 0;
    let time = 0;
    while (p.visible && time < 60) {
      p.update(0.05);
      steepestRise = Math.max(steepestRise, (p.alpha - prev) / 0.05);
      prev = p.alpha;
      time += 0.05;
    }
    expect(time).toBeGreaterThan(6 + 1.5); // the stay counts from when it starts to appear
    expect(time).toBeLessThan(6 + 1.6 + 0.2);
    expect(steepestRise).toBeLessThanOrEqual(1 / 1.5 + 0.05); // no sudden appearance
  });

  it("vanishes, over half a second, when the player turns towards it while it is near the middle, and never comes back", () => {
    const spot = { x: Math.sin(35 * DEG) * 14, z: Math.cos(35 * DEG) * 14 };
    for (const speed of [30, 60, 180]) {
      const q = new PeripheralPresence(t.fadeInSeconds, t.fadeOutSeconds, t.vanishSeconds);
      q.show(spot, 60);
      q.update(3);
      let yaw = 0;
      let shownNearCentre = 1;
      let fledAt = -1;
      while (yaw < 35 * DEG) {
        yaw = Math.min(35 * DEG, yaw + speed * DEG * 0.02);
        q.watch(0, 0, yaw, 0.02, halfWide, t);
        q.update(0.02);
        const across = screenOffset(offCentre(0, 0, yaw, spot), halfWide);
        if (q.fled && fledAt < 0) fledAt = across;
        if (across < 0.06) shownNearCentre = Math.min(shownNearCentre, q.shown);
      }
      expect(q.fled, `${speed} deg/s`).toBe(true);
      expect(fledAt, `${speed} deg/s`).toBeLessThanOrEqual(t.vanishScreenFraction); // not before it is in the middle band
      expect(fledAt, `${speed} deg/s`).toBeGreaterThan(t.vanishScreenFraction - 0.05);
      expect(shownNearCentre, `${speed} deg/s`).toBe(0); // gone before it is ever near the centre
    }
    // Held still in the band, not turning: the vanish then takes vanishSeconds.
    const q = new PeripheralPresence(t.fadeInSeconds, t.fadeOutSeconds, t.vanishSeconds);
    q.show(spot, 60);
    q.update(3);
    q.vanish();
    let seconds = 0;
    while (q.visible) { q.update(0.01); seconds += 0.01; }
    expect(seconds).toBeCloseTo(t.vanishSeconds, 1);
    q.watch(0, 0, 0, 0.02, halfWide, t);
    q.update(1);
    expect(q.visible).toBe(false);
  });

  it("goes fast however it is brought to the middle: a very slow turn, or walking", () => {
    const spot = { x: Math.sin(35 * DEG) * 14, z: Math.cos(35 * DEG) * 14 };
    const slow = new PeripheralPresence(t.fadeInSeconds, t.fadeOutSeconds, t.vanishSeconds);
    slow.show(spot, 60);
    slow.update(3);
    let yaw = 0;
    let shownNearCentre = 1;
    while (yaw < 35 * DEG) {
      yaw += 1.5 * DEG * 0.02; // barely turning
      slow.watch(0, 0, yaw, 0.02, halfWide, t);
      slow.update(0.02);
      if (screenOffset(offCentre(0, 0, yaw, spot), halfWide) < 0.03) shownNearCentre = Math.min(shownNearCentre, slow.shown);
    }
    expect(slow.fled).toBe(true);
    expect(shownNearCentre).toBe(0);
    // Not turning at all; walking sideways brings it towards the centre.
    const walk = new PeripheralPresence(t.fadeInSeconds, t.fadeOutSeconds, t.vanishSeconds);
    walk.show(spot, 60);
    walk.update(3);
    let x = 0;
    while (!walk.fled && x < spot.x) {
      x += 1.2 * 0.02;
      walk.watch(x, 0, 0, 0.02, halfWide, t);
      walk.update(0.02);
    }
    expect(walk.fled).toBe(true);
    expect(screenOffset(offCentre(x, 0, 0, spot), halfWide)).toBeGreaterThan(t.vanishScreenFraction * 0.5 - 0.02);
  });

  it("does not vanish when walking brings it only into the outer part of the band, nor when the player turns away from it", () => {
    const spot = { x: Math.sin(13 * DEG) * 14, z: Math.cos(13 * DEG) * 14 }; // in the band, outside its inner half
    const p = new PeripheralPresence(t.fadeInSeconds, t.fadeOutSeconds, t.vanishSeconds);
    p.show(spot, 60);
    let yaw = 0;
    for (let i = 0; i < 50; i++) { p.watch(0, 0, yaw, 0.02, halfWide, t); p.update(0.02); }
    for (let i = 0; i < 50; i++) { yaw -= 60 * DEG * 0.02; p.watch(0, 0, yaw, 0.02, halfWide, t); p.update(0.02); }
    expect(p.fled).toBe(false);
  });

  it("goes by itself when its stay is over, if it is not spotted", () => {
    const p = new PeripheralPresence(t.fadeInSeconds, t.fadeOutSeconds, t.vanishSeconds);
    p.show({ x: 10, z: 15 }, 5);
    let seconds = 0;
    while (p.phase !== "out") { p.update(0.01); seconds += 0.01; }
    expect(seconds).toBeCloseTo(5, 1);
    expect(p.fled).toBe(false);
  });

  it("vanishes if the player walks up to it, and never moves", () => {
    const p = new PeripheralPresence(1, 1, 0.4);
    const spot = { x: 10, z: 10 };
    p.show(spot, 20);
    p.update(2);
    p.watch(10, 10 - t.vanishDistance + 0.5, Math.PI / 2, 0.02, halfWide, t); // close by, looking away
    p.update(0.05);
    expect(p.fled).toBe(true);
    expect(p.spot).toEqual(spot);
  });

  it("fades out, not pops, when dismissed", () => {
    const p = new PeripheralPresence(2, 1.5);
    p.show({ x: 5, z: 15 }, 8);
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
    p.show({ x: 1, z: 10 }, 5);
    p.show({ x: -1, z: 20 }, 5);
    expect(p.spot).toEqual({ x: 1, z: 10 });
  });

});
