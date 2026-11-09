import { describe, expect, it } from "vitest";
import { capForPlatform, INTENSITY_PRESETS } from "./intensity";
import tuning from "./tuning.json";

describe("capForPlatform", () => {
  const cap = tuning.audio.maxVoicesMobile;

  it("caps voices at 4 on phones at Full intensity", () => {
    expect(capForPlatform(INTENSITY_PRESETS.full, "mobile", cap).maxVoices).toBe(4);
  });

  it("never raises a lower intensity's voice count", () => {
    expect(capForPlatform(INTENSITY_PRESETS.gentle, "mobile", cap).maxVoices).toBe(2);
  });

  it("leaves desktop unchanged", () => {
    expect(capForPlatform(INTENSITY_PRESETS.full, "desktop", cap).maxVoices).toBe(6);
  });
});
