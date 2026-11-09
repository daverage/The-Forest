import { describe, expect, it } from "vitest";
import { describeDirection } from "./direction";

const deg = (d: number) => (d * Math.PI) / 180;

describe("voice direction in words", () => {
  it("names the eight directions", () => {
    expect(describeDirection(0).label).toBe("ahead");
    expect(describeDirection(deg(45)).label).toBe("ahead, right");
    expect(describeDirection(deg(90)).label).toBe("to your right");
    expect(describeDirection(deg(135)).label).toBe("behind, right");
    expect(describeDirection(deg(180)).label).toBe("behind you");
    expect(describeDirection(deg(-135)).label).toBe("behind, left");
    expect(describeDirection(deg(-90)).label).toBe("to your left");
    expect(describeDirection(deg(-45)).label).toBe("ahead, left");
  });

  it("treats angles around the full circle the same way", () => {
    expect(describeDirection(deg(270)).label).toBe(describeDirection(deg(-90)).label);
    expect(describeDirection(deg(540)).label).toBe("behind you");
    expect(describeDirection(deg(-360)).label).toBe("ahead");
  });

  it("gives every direction an arrow, and the same one for the same label", () => {
    const arrows = new Set<string>();
    for (let d = -180; d < 180; d += 10) {
      const x = describeDirection(deg(d));
      expect(x.arrow.length).toBe(1);
      arrows.add(x.arrow);
    }
    expect(arrows.size).toBe(8);
  });
});
