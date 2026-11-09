import { describe, expect, it } from "vitest";
import { DEFAULT_CUSTOM } from "../state/intensity";
import { loadCustom, saveCustom } from "./customStore";

const mem = () => {
  const data: Record<string, string> = {};
  return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) };
};

describe("custom intensity storage", () => {
  it("round-trips and clamps", () => {
    const store = mem();
    saveCustom(store, { ...DEFAULT_CUSTOM, maxVoices: 3, maxBlur: 9 });
    const back = loadCustom(store);
    expect(back.maxVoices).toBe(3);
    expect(back.maxBlur).toBeLessThanOrEqual(0.6);
  });
  it("copes with no storage or bad text", () => {
    expect(loadCustom(null)).toEqual(DEFAULT_CUSTOM);
    const store = mem();
    store.setItem("the-forest.custom.v1", "{not json");
    expect(loadCustom(store)).toEqual(DEFAULT_CUSTOM);
  });
});
