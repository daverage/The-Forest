import { describe, expect, it } from "vitest";
import { CUSTOM_RANGES, DEFAULT_CUSTOM, INTENSITY_PRESETS, customToSettings, sanitizeCustom, settingsFor } from "./intensity";

describe("custom intensity", () => {
  it("starts no rougher than Gentle", () => {
    const s = customToSettings(DEFAULT_CUSTOM);
    expect(s.maxVoices).toBeLessThanOrEqual(INTENSITY_PRESETS.gentle.maxVoices);
    expect(s.maxBlur).toBeLessThanOrEqual(INTENSITY_PRESETS.gentle.maxBlur);
    expect(s.voiceThemes).toEqual(INTENSITY_PRESETS.gentle.voiceThemes);
  });

  it("clamps everything into the allowed range, so it is never harsher than Full", () => {
    const c = sanitizeCustom({ maxVoices: 99, voiceCeilingDb: 12, maxHeartbeatBpm: 400, maxBlur: 5, maxStatic: 5, rhymeDistortion: 9, escalationSpeed: 9, voiceLevel: 3 });
    const full = INTENSITY_PRESETS.full;
    expect(c.maxVoices).toBe(full.maxVoices);
    expect(c.voiceCeilingDb).toBe(full.voiceCeilingDb);
    expect(c.maxHeartbeatBpm).toBe(full.maxHeartbeatBpm);
    expect(c.maxBlur).toBe(full.maxBlur);
    expect(c.maxStatic).toBe(full.maxStatic);
    expect(c.rhymeDistortion).toBe(full.rhymeDistortion);
    expect(c.escalationSpeed).toBe(full.escalationSpeed);
    expect(c.maxVoices).toBe(CUSTOM_RANGES.maxVoices.max);
  });

  it("ignores junk and falls back to the default", () => {
    expect(sanitizeCustom(null)).toEqual(DEFAULT_CUSTOM);
    expect(sanitizeCustom({ maxVoices: "lots", voiceLevel: 7 })).toEqual(DEFAULT_CUSTOM);
    expect(sanitizeCustom({ maxVoices: NaN })).toEqual(DEFAULT_CUSTOM);
  });

  it("lets someone keep the voices and turn the heartbeat right down", () => {
    const s = customToSettings(sanitizeCustom({ voiceLevel: 3, maxVoices: 6, maxHeartbeatBpm: 70 }));
    expect(s.voiceThemes).toContain("hopelessness");
    expect(s.maxHeartbeatBpm).toBe(70);
    expect(s.showWorstFearCard).toBe(true);
  });

  it("settingsFor picks the preset or the custom dials", () => {
    expect(settingsFor("full", DEFAULT_CUSTOM)).toBe(INTENSITY_PRESETS.full);
    expect(settingsFor("custom", DEFAULT_CUSTOM).maxVoices).toBe(DEFAULT_CUSTOM.maxVoices);
  });
});
