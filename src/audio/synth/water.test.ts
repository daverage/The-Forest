import { describe, expect, it } from "vitest";
import { createRng } from "../rng";
import { synthBrook } from "./water";

const SR = 22050;
const rms = (b: Float32Array, from = 0, to = b.length) => {
  let s = 0;
  for (let i = from; i < to; i++) s += b[i] * b[i];
  return Math.sqrt(s / (to - from));
};

describe("the brook made in code", () => {
  it("the brook is a gentle, steady, looping sound", () => {
    const b = synthBrook(SR, createRng(5));
    let peak = 0;
    for (const v of b) peak = Math.max(peak, Math.abs(v));
    expect(peak).toBeLessThanOrEqual(0.56);
    expect(rms(b)).toBeGreaterThan(0.04);
    // Never drops out or jumps: every half second is within a factor of three of the whole.
    for (let i = 0; i + SR / 2 <= b.length; i += SR / 2) expect(rms(b, i, i + SR / 2)).toBeGreaterThan(rms(b) / 3);
    // The loop point does not click: the end runs into the start.
    expect(Math.abs(b[b.length - 1] - b[0])).toBeLessThan(0.25);
  });

});
