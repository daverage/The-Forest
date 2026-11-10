import { describe, expect, it } from "vitest";
import { EventPacer } from "./pacer";
import tuning from "../state/tuning.json";

const make = () => new EventPacer(tuning);
const advance = (p: EventPacer, seconds: number) => {
  for (let i = 0; i < seconds; i++) p.update(1);
};

describe("EventPacer: effects are used, not overused", () => {
  it("lets nothing happen in the first seconds", () => {
    const p = make();
    p.setContext(90, 0, 1);
    advance(p, tuning.pacing.startQuietSeconds - 1);
    expect(p.request("behind")).toBe(false);
    advance(p, 2);
    expect(p.request("behind")).toBe(true);
  });

  it("never lets two effects follow each other too closely, even of different kinds", () => {
    const p = make();
    p.setContext(100, 0, 1);
    advance(p, 60);
    expect(p.request("behind")).toBe(true);
    advance(p, tuning.pacing.globalGapPeak - 2);
    expect(p.request("rhyme")).toBe(false);
    advance(p, 3);
    // The background effects (rhyme, creak) wait half as long again, so a presence effect gets the first call at the free slot.
    expect(p.request("rhyme")).toBe(false);
    advance(p, Math.max(tuning.pacing.globalGapPeak * 0.5, tuning.pacing.quietAfter.behind) + 1); // and a watcher protects its own moment for quietAfter seconds
    expect(p.request("rhyme")).toBe(true);
  });

  it("waits longer between effects when Distress is low", () => {
    const calm = make();
    const peak = make();
    calm.setContext(10, 0, 1);
    peak.setContext(95, 0, 1);
    expect(calm.globalGap()).toBeGreaterThan(peak.globalGap() * 1.8);
  });

  it("does not repeat the same kind straight away, and spaces each kind out", () => {
    const p = make();
    p.setContext(95, 0, 1);
    advance(p, 60);
    expect(p.request("hush")).toBe(true);
    advance(p, tuning.pacing.globalGapPeak + 1);
    expect(p.request("hush")).toBe(false); // the same kind, and well inside its own gap
    advance(p, tuning.pacing.kindGap.hush);
    expect(p.request("hush")).toBe(false); // the same kind twice running needs a much longer wait
    advance(p, tuning.pacing.kindGap.hush * 3);
    expect(p.request("hush")).toBe(true);
  });

  it("spaces everything further apart for a player who is being helped, and for gentler intensities", () => {
    const alone = make();
    const helped = make();
    const gentle = make();
    const full = make();
    alone.setContext(80, 0, 1);
    helped.setContext(80, 2, 1);
    gentle.setContext(80, 0, 0.5);
    full.setContext(80, 0, 1.25);
    expect(helped.globalGap()).toBeGreaterThan(alone.globalGap() * 2);
    expect(gentle.globalGap()).toBeGreaterThan(alone.globalGap() * 1.8);
    expect(full.globalGap()).toBeLessThan(alone.globalGap());
  });

  it("over ten minutes at the worst of it, an unhelped player gets a handful of effects, not a stream", () => {
    const p = make();
    p.setContext(95, 0, 1);
    let count = 0;
    const kinds = ["rhyme", "creak", "behind", "hush", "peripheral"] as const;
    for (let t = 0; t < 600; t++) {
      p.update(1);
      for (const k of kinds) if (p.request(k)) count++;
    }
    expect(count).toBeLessThanOrEqual(600 / tuning.pacing.globalGapPeak);
    expect(count).toBeGreaterThan(8); // still enough to matter
  });
});

it("protects the quiet after a visual glimpse from a competing rhyme or creak", () => {
  const p = make();
  p.setContext(100, 0, 1);
  advance(p, 60);
  expect(p.request("peripheral")).toBe(true);
  advance(p, 54);
  expect(p.request("rhyme")).toBe(false);
  expect(p.request("creak")).toBe(false);
  advance(p, 2);
  expect(p.request("rhyme")).toBe(true);
});
