import { describe, expect, it } from "vitest";
import { BRIGHTNESS_RANGE, DEFAULT_SETTINGS, loadSettings, mixMultipliers, motionReduced, sanitize, saveSettings, type KeyValueStore } from "./settings";

const memory = (): KeyValueStore & { data: Record<string, string> } => {
  const data: Record<string, string> = {};
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
};

describe("settings", () => {
  it("start with the safe defaults: subtitles off, assisted follow on, motion follows the device", () => {
    expect(DEFAULT_SETTINGS.subtitles).toBe(false);
    expect(DEFAULT_SETTINGS.assistedFollow).toBe(true);
    expect(DEFAULT_SETTINGS.reduceMotion).toBe("system");
    expect(DEFAULT_SETTINGS.fieldOfView).toBe(70);
  });

  it("brightness starts as designed and stays inside its range, so the picture is never black or washed out", () => {
    expect(DEFAULT_SETTINGS.brightness).toBe(1);
    expect(sanitize({ brightness: 0 }).brightness).toBe(BRIGHTNESS_RANGE.min);
    expect(sanitize({ brightness: 9 }).brightness).toBe(BRIGHTNESS_RANGE.max);
    expect(sanitize({ brightness: "bright" }).brightness).toBe(1);
    expect(sanitize({ brightness: 1.3 }).brightness).toBe(1.3);
    expect(BRIGHTNESS_RANGE.min).toBeGreaterThan(0);
  });

  it("clamp numbers and ignore wrong types, so a corrupt store never breaks anything", () => {
    const s = sanitize({ volumeVoices: 7, volumeMusic: -2, turningSpeed: 99, fieldOfView: 20, monoAudio: "yes", reduceMotion: "maybe", assistedFollow: 0 });
    expect(s.volumeVoices).toBe(1);
    expect(s.volumeMusic).toBe(0);
    expect(s.turningSpeed).toBe(2);
    expect(s.fieldOfView).toBe(60);
    expect(s.monoAudio).toBe(false);
    expect(s.reduceMotion).toBe("system");
    expect(s.assistedFollow).toBe(true);
    expect(sanitize(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitize("nonsense")).toEqual(DEFAULT_SETTINGS);
    expect(sanitize({ volumeVoices: Number.NaN }).volumeVoices).toBe(1);
  });

  it("round-trip through a store, and survive a store that throws or holds garbage", () => {
    const store = memory();
    const chosen = { ...DEFAULT_SETTINGS, subtitles: true, volumeMusic: 0.4, fieldOfView: 80, reduceMotion: "on" as const };
    saveSettings(store, chosen);
    expect(loadSettings(store)).toEqual(chosen);
    store.data["the-forest.settings.v1"] = "{not json";
    expect(loadSettings(store)).toEqual(DEFAULT_SETTINGS);
    const blocked: KeyValueStore = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(loadSettings(blocked)).toEqual(DEFAULT_SETTINGS);
    expect(() => saveSettings(blocked, chosen)).not.toThrow();
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it("reduce motion: on and off override the device, system follows it", () => {
    expect(motionReduced({ ...DEFAULT_SETTINGS, reduceMotion: "on" }, false)).toBe(true);
    expect(motionReduced({ ...DEFAULT_SETTINGS, reduceMotion: "off" }, true)).toBe(false);
    expect(motionReduced({ ...DEFAULT_SETTINGS, reduceMotion: "system" }, true)).toBe(true);
    expect(motionReduced({ ...DEFAULT_SETTINGS, reduceMotion: "system" }, false)).toBe(false);
  });

  it("the sliders map to the right mixers", () => {
    const m = mixMultipliers({ ...DEFAULT_SETTINGS, volumeVoices: 0.2, volumeMusic: 0.5, volumeAmbience: 0.7, volumeHeartbeat: 0.1 });
    expect(m.whispers).toBe(0.2);
    expect(m.echo).toBe(0.2);
    expect(m.drone).toBe(0.5);
    expect(m.rhymes).toBe(0.5);
    expect(m.wind).toBe(0.7);
    expect(m.creaks).toBe(0.7);
    expect(m.heartbeat).toBe(0.1);
  });
});
