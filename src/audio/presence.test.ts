import { describe, expect, it } from "vitest";
import { EventPacer } from "./pacer";
import { PresenceDirector, type PresenceKind } from "./presence";
import { createRng } from "./rng";
import tuning from "../state/tuning.json";

function run(seconds: number, input: { distress: number; helped: number; field: number }, seed = 3) {
  const pacer = new EventPacer(tuning);
  const d = new PresenceDirector(tuning, pacer, createRng(seed));
  const events: Array<{ t: number; kind: PresenceKind }> = [];
  for (let t = 0; t < seconds; t += 0.5) {
    pacer.update(0.5);
    pacer.setContext(input.distress, input.helped, 1);
    const e = d.update(0.5, input);
    if (e) events.push({ t, kind: e });
  }
  return events;
}

describe("the feeling of being watched", () => {
  it("is rare: only a few times in ten minutes at the worst of it", () => {
    const e = run(600, { distress: 90, helped: 0, field: 0 });
    expect(e.length).toBeGreaterThan(2);
    expect(e.length).toBeLessThanOrEqual(10);
  });

  it("is rarer still, and gone, when Distress is low", () => {
    expect(run(600, { distress: 10, helped: 0, field: 0 }).length).toBe(0);
    expect(run(600, { distress: 30, helped: 0, field: 0 }).length).toBeLessThan(run(600, { distress: 90, helped: 0, field: 0 }).length);
  });

  it("never happens in the meadow, or when all three guides are followed", () => {
    expect(run(600, { distress: 95, helped: 0, field: 1 }).length).toBe(0);
    expect(run(600, { distress: 95, helped: 3, field: 0 }).length).toBe(0);
  });

  it("thins out when two guides are followed", () => {
    const alone = run(1200, { distress: 90, helped: 0, field: 0 }, 5).length;
    const helped = run(1200, { distress: 90, helped: 2, field: 0 }, 5).length;
    expect(helped).toBeLessThan(alone);
  });

  it("uses all three kinds over a long visit, never the same one twice in a row", () => {
    const e = run(3000, { distress: 90, helped: 0, field: 0 }, 9);
    expect(new Set(e.map((x) => x.kind)).size).toBe(3);
    for (let i = 1; i < e.length; i++) expect(e[i].kind).not.toBe(e[i - 1].kind);
  });

  it("is spaced at least as far apart as the pacer's global gap", () => {
    const e = run(1800, { distress: 90, helped: 0, field: 0 });
    for (let i = 1; i < e.length; i++) expect(e[i].t - e[i - 1].t).toBeGreaterThanOrEqual(tuning.pacing.globalGapPeak - 0.6);
  });
});
