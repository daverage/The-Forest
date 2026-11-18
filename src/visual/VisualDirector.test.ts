import { describe, expect, it } from "vitest";
import { visualParams, type VisualInputs } from "./VisualDirector";
import tuning from "../state/tuning.json";

const base: VisualInputs = { distress: 0, light: 0, rabbit: 0, sync: 0, field: 0, brightness: 1 };
const at = (o: Partial<VisualInputs>) => visualParams({ ...base, ...o }, tuning);

describe("colour grade and grain", () => {
  it("Distress drains colour, adds grain and contrast", () => {
    const calm = at({ distress: 0 }).grade;
    const peak = at({ distress: 80 }).grade;
    expect(calm.saturation).toBeLessThan(0);
    expect(peak.saturation).toBeLessThan(calm.saturation);
    expect(peak.grain).toBeGreaterThan(calm.grain);
    expect(peak.contrast).toBeGreaterThan(calm.contrast);
  });

  it("Light and harmony lift colour back and take the grain away, even while Distress is high", () => {
    const dark = at({ distress: 80 }).grade;
    for (const lifted of [at({ distress: 80, light: 100 }).grade, at({ distress: 80, sync: 1 }).grade]) {
      expect(lifted.saturation).toBeGreaterThan(dark.saturation);
      expect(lifted.grain).toBeLessThan(dark.grain);
    }
  });

  it("the meadow is the most saturated and the cleanest picture in the experience", () => {
    const meadow = at({ distress: 5, light: 100, field: 1 }).grade;
    expect(meadow.saturation).toBeGreaterThan(0);
    expect(meadow.grain).toBe(0);
    expect(meadow.contrast).toBe(1);
    for (const d of [0, 40, 80, 100]) expect(at({ distress: d }).grade.saturation).toBeLessThan(meadow.saturation);
  });

  it("stays finite and inside sensible bounds everywhere", () => {
    for (const distress of [0, 50, 100]) for (const light of [0, 50, 100]) for (const field of [0, 0.5, 1]) {
      const g = at({ distress, light, field, sync: light / 100 }).grade;
      for (const v of Object.values(g)) expect(Number.isFinite(v)).toBe(true);
      expect(g.grain).toBeGreaterThanOrEqual(0);
      expect(g.grain).toBeLessThanOrEqual(tuning.visual.grade.grainPeak);
      expect(g.saturation).toBeGreaterThanOrEqual(-100);
      expect(g.saturation).toBeLessThanOrEqual(100);
    }
  });
});

describe("brightness", () => {
  it("dims the forest but never the meadow", () => {
    const dim = (o: Partial<VisualInputs>) => visualParams({ ...base, brightness: 0.65, ...o }, tuning);
    const full = (o: Partial<VisualInputs>) => visualParams({ ...base, brightness: 1, ...o }, tuning);
    expect(dim({}).ambient).toBeLessThan(full({}).ambient);
    expect(dim({ field: 1, light: 100 }).ambient).toBeCloseTo(full({ field: 1, light: 100 }).ambient, 6);
    expect(dim({ field: 1, light: 100 }).sky[2]).toBeCloseTo(full({ field: 1, light: 100 }).sky[2], 6);
  });
});

describe("explore's daylight", () => {
  it("is brighter, clearer and more colourful than the journey's forest, with no grain, and never dimmed", () => {
    const dusk = at({});
    const day = at({ day: 1 });
    expect(day.ambient).toBeGreaterThan(dusk.ambient);
    expect(day.fogDensity).toBeLessThan(dusk.fogDensity);
    expect(day.grade.saturation).toBeGreaterThan(0);
    expect(day.grade.grain).toBe(0);
    expect(at({ day: 1, brightness: 0.6 }).ambient).toBeCloseTo(day.ambient, 6);
  });

  it("still gives way to the meadow, which is the brightest place", () => {
    const meadow = at({ day: 1, field: 1 });
    expect(meadow.ambient).toBeCloseTo(at({ field: 1 }).ambient, 6);
    expect(meadow.ambient).toBeGreaterThan(at({ day: 1 }).ambient);
  });
});
