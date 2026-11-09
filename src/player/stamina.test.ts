import { describe, expect, it } from "vitest";
import { Stamina } from "./stamina";
import tuning from "../state/tuning.json";

describe("Stamina", () => {
  it("runs for about 8 s then must recover", () => {
    const s = new Stamina(tuning);
    let ran = 0;
    for (let t = 0; t < 12; t += 0.1) {
      if (!s.update(0.1, true, true)) break;
      ran += 0.1;
    }
    expect(ran).toBeGreaterThan(7.5);
    expect(ran).toBeLessThan(9.5);
  });

  it("does not stutter: after exhaustion it stays off until recovered to 25%", () => {
    const s = new Stamina(tuning);
    for (let t = 0; t < 8.5; t += 0.1) s.update(0.1, true, true); // empty at 8 s, then 0.5 s recovering
    for (let t = 0; t < 0.8; t += 0.1) expect(s.update(0.1, true, true)).toBe(false);
    for (let t = 0; t < 0.5; t += 0.1) s.update(0.1, true, true);
    expect(s.update(0.1, true, true)).toBe(true);
  });

  it("recovers fully in about 6 s", () => {
    const s = new Stamina(tuning);
    for (let t = 0; t < 5; t += 0.1) s.update(0.1, true, true);
    for (let t = 0; t < 7; t += 0.1) s.update(0.1, false, false);
    expect(s.level).toBe(1);
  });

  it("does not drain while standing still", () => {
    const s = new Stamina(tuning);
    for (let t = 0; t < 10; t += 0.1) s.update(0.1, true, false);
    expect(s.level).toBe(1);
  });
});
