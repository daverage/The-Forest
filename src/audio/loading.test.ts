import { expect, it } from "vitest";
import { suppliedForMode, ambienceForMode } from "./loading";
import supplied from "../../public/audio/supplied/manifest.json";
import ambience from "../../public/audio/amb/manifest.json";

it("Explore only requests calm sounds, including its water footsteps", () => {
  const keys = Object.keys(supplied.files).filter(k => suppliedForMode("explore", k));
  expect(keys).toContain("step-water-0");
  expect(keys).toContain("wind");
  expect(keys.some(k => /breath|dark|water-brook/.test(k))).toBe(false);
  expect(Object.keys(ambience.files).filter(k => ambienceForMode("explore", k))).toEqual(["wind"]);
});

it("the silent preview requests no recordings, and anxiety does not fetch meadow footsteps", () => {
  for (const k of Object.keys(supplied.files)) expect(suppliedForMode("preview", k)).toBe(false);
  for (const k of Object.keys(ambience.files)) expect(ambienceForMode("preview", k)).toBe(false);
  expect(suppliedForMode("anxiety", "step-grass-0")).toBe(false);
  expect(suppliedForMode("journey", "step-grass-0")).toBe(true);
});
