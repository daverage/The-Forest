import { describe, expect, it } from "vitest";
import { controlsText, introCards } from "./intro";

describe("the cards before the forest", () => {
  it("always show headphones first and the controls last; the worst-fear card only on Standard and Full", () => {
    for (const name of ["gentle", "standard", "full"] as const) {
      const c = introCards(name);
      expect(c[0]).toBe("headphones");
      expect(c[c.length - 1]).toBe("controls");
    }
    expect(introCards("gentle")).not.toContain("worstFear");
    expect(introCards("standard")).toContain("worstFear");
    expect(introCards("full")).toContain("worstFear");
    expect(introCards("custom", false)).not.toContain("worstFear");
    expect(introCards("custom", true)).toContain("worstFear");
  });

  it("describe the controls for the device, in plain words with no gaming jargon", () => {
    const touch = controlsText(true);
    const keys = controlsText(false);
    expect(touch.how).toMatch(/thumb/i);
    expect(keys.how).toMatch(/arrow/i);
    for (const t of [touch, keys]) expect(`${t.how} ${t.hint}`).not.toMatch(/\b(sensitivity|FOV|HUD|joystick|respawn|level)\b/i);
  });
});
