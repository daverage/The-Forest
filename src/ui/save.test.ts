import { describe, expect, it } from "vitest";
import { SAVE_LIFETIME_MS, clearProgress, loadProgress, parseProgress, resumable, saveProgress, type Progress } from "./save";
import type { KeyValueStore } from "./settings";

const memory = (): KeyValueStore & { data: Record<string, string>; removeItem: (k: string) => void } => {
  const data: Record<string, string> = {};
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
};
const base: Progress = { intensity: "standard", guides: 2, light: 40, harmony: 0.3, phase: "forest", savedAt: 1_000_000, finished: false };

describe("saved progress", () => {
  it("round-trips, and holds nothing about the person", () => {
    const store = memory();
    saveProgress(store, base);
    expect(loadProgress(store)).toEqual(base);
    expect(Object.keys(JSON.parse(Object.values(store.data)[0])).sort()).toEqual(["finished", "guides", "harmony", "intensity", "light", "phase", "savedAt"]);
  });

  it("rejects anything that is not a valid save, and clamps what it keeps", () => {
    expect(parseProgress(null)).toBeNull();
    expect(parseProgress({ ...base, intensity: "brutal" })).toBeNull();
    expect(parseProgress({ ...base, phase: "later" })).toBeNull();
    expect(parseProgress({ ...base, savedAt: "yesterday" })).toBeNull();
    const p = parseProgress({ ...base, guides: 9, light: 400, harmony: -3 })!;
    expect(p.guides).toBe(3);
    expect(p.light).toBe(100);
    expect(p.harmony).toBe(0);
  });

  it("survives blocked or corrupt storage", () => {
    const blocked: KeyValueStore = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); } };
    expect(loadProgress(blocked)).toBeNull();
    expect(() => saveProgress(blocked, base)).not.toThrow();
    const store = memory();
    store.data["the-forest.progress.v1"] = "{oops";
    expect(loadProgress(store)).toBeNull();
    expect(loadProgress(null)).toBeNull();
  });

  it("clearing forgets the save", () => {
    const store = memory();
    saveProgress(store, base);
    clearProgress(store);
    expect(loadProgress(store)).toBeNull();
  });

  it("Continue is offered only for an unfinished, recent session that got somewhere", () => {
    const now = base.savedAt + 60_000;
    expect(resumable(base, now)).toBe(true);
    expect(resumable(null, now)).toBe(false);
    expect(resumable({ ...base, finished: true }, now)).toBe(false);
    expect(resumable(base, base.savedAt + SAVE_LIFETIME_MS + 1)).toBe(false);
    expect(resumable({ ...base, guides: 0, light: 0 }, now)).toBe(false);
    expect(resumable(base, base.savedAt - 1000)).toBe(false); // a clock that went backwards
  });
});
