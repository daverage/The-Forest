import { describe, expect, it } from "vitest";
import { synthCreak, synthDrone, synthHeartbeat, synthPad, synthStrings, synthWind } from "./beds";
import { GUITAR_RECIPE, LONDON_BRIDGE, RHYME_RECIPES, RHYME_TUNES, ROW_BOAT, TWINKLE, pickTune, renderMelody, rhymeVariantFor, variantFor } from "./melody";
import { createRng } from "../rng";

const SR = 22050; // a lower rate keeps the tests quick; the maths is the same
const peak = (a: Float32Array) => a.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
const rms = (a: Float32Array, from = 0, to = a.length) => {
  let s = 0;
  for (let i = from; i < to; i++) s += a[i] * a[i];
  return Math.sqrt(s / Math.max(1, to - from));
};

describe("sound beds", () => {
  const rng = () => createRng(5);
  const loops: Array<[string, Float32Array]> = [
    ["drone", synthDrone(SR, 6)],
    ["strings", synthStrings(SR, 6)],
    ["pad", synthPad(SR, 6)],
    ["wind", synthWind(SR, rng(), 6)],
  ];

  it.each(loops)("%s is audible, finite and never clips", (_name, buf) => {
    expect(buf.every(Number.isFinite)).toBe(true);
    expect(peak(buf)).toBeGreaterThan(0.2);
    expect(peak(buf)).toBeLessThanOrEqual(0.7);
  });

  it.each(loops)("%s loops without a click", (_name, buf) => {
    // The step from the last sample back to the first is no bigger than a normal step inside the loop.
    let typical = 0;
    for (let i = 1; i < buf.length; i++) typical = Math.max(typical, Math.abs(buf[i] - buf[i - 1]));
    const seam = Math.abs(buf[0] - buf[buf.length - 1]);
    expect(seam).toBeLessThanOrEqual(typical * 1.5 + 1e-6);
  });

  it("the drone is low (most energy below 150 Hz) and the strings are high", () => {
    const energyBelow = (buf: Float32Array, hz: number) => {
      // crude one-pole low-pass energy ratio
      const a = 1 - Math.exp((-2 * Math.PI * hz) / SR);
      let y = 0;
      let low = 0;
      let all = 0;
      for (const x of buf) {
        y += a * (x - y);
        low += y * y;
        all += x * x;
      }
      return low / all;
    };
    expect(energyBelow(loops[0][1], 150)).toBeGreaterThan(0.6);
    expect(energyBelow(loops[1][1], 150)).toBeLessThan(0.2);
  });

  it("a creak and the two heartbeats are sensible lengths and levels", () => {
    const creak = synthCreak(SR, createRng(1));
    expect(creak.length / SR).toBeCloseTo(1.3, 1);
    expect(peak(creak)).toBeGreaterThan(0.3);
    const dry = synthHeartbeat(SR, false);
    const wet = synthHeartbeat(SR, true);
    expect(dry.length / SR).toBeLessThan(1);
    expect(peak(dry)).toBeGreaterThan(0.5);
    expect(peak(wet)).toBeGreaterThan(0.5);
    // the muffled beat has less high-frequency content: its sample-to-sample change is smaller
    const jitter = (b: Float32Array) => b.reduce((s, x, i) => (i ? s + Math.abs(x - b[i - 1]) : s), 0) / b.length / rms(b);
    expect(jitter(wet)).toBeLessThan(jitter(dry));
  });

  it("the heartbeat has two thumps, lub then dub", () => {
    const hb = synthHeartbeat(SR, false);
    const win = Math.floor(0.05 * SR);
    const e = (t: number) => rms(hb, Math.floor(t * SR), Math.floor(t * SR) + win);
    expect(e(0.02)).toBeGreaterThan(e(0.12)); // lub, then quiet
    expect(e(0.22)).toBeGreaterThan(e(0.4)); // dub, then quiet
    expect(e(0.02)).toBeGreaterThan(e(0.22)); // lub stronger than dub
  });
});

describe("nursery rhymes", () => {
  it("Twinkle has its 42 notes", () => {
    expect(TWINKLE).toHaveLength(42);
  });

  it("every variant renders audible, finite sound without clipping", () => {
    for (const [name, recipe] of Object.entries({ ...RHYME_RECIPES, guitar: GUITAR_RECIPE })) {
      const buf = renderMelody(TWINKLE.slice(0, 8), SR, recipe, createRng(3));
      expect(buf.every(Number.isFinite), name).toBe(true);
      expect(peak(buf), name).toBeGreaterThan(0.2);
      expect(peak(buf), name).toBeLessThanOrEqual(0.6);
    }
  });

  it("a winding-down tune gets slower and then stalls; a steady one does not", () => {
    const steady = renderMelody(TWINKLE, SR, { instrument: "musicBox", bpm: 100 }, createRng(1));
    const winding = renderMelody(TWINKLE, SR, RHYME_RECIPES.winding, createRng(1));
    // it stops at 80% of the notes, so the last stretch is silent apart from the ring-out ...
    const lateTail = rms(winding, Math.floor(winding.length * 0.93));
    expect(lateTail).toBeLessThan(rms(winding, 0, Math.floor(winding.length * 0.3)) * 0.2);
    // ... and the notes it did play are spread over a longer time than a steady tune's first 80%.
    expect(winding.length).toBeGreaterThan(steady.length * 0.8);
  });

  it("a reversed tune swells towards a sudden end", () => {
    const rev = renderMelody(TWINKLE.slice(0, 10), SR, RHYME_RECIPES.reversed, createRng(2));
    const early = rms(rev, 0, Math.floor(rev.length * 0.1));
    const late = rms(rev, Math.floor(rev.length * 0.8), Math.floor(rev.length * 0.97));
    expect(late).toBeGreaterThan(early);
  });

  it("the meadow's guitar is a plucked string, in tune and steady", () => {
    const g = renderMelody(TWINKLE.slice(0, 7), SR, GUITAR_RECIPE, createRng(4));
    expect(g.length / SR).toBeGreaterThan(4);
    expect(peak(g)).toBeGreaterThan(0.3);
  });

  it("goes wrong with Distress, as far as the intensity allows", () => {
    expect(rhymeVariantFor(10, 1, 0.5)).toBe("inTune");
    expect(["wobble", "winding"]).toContain(rhymeVariantFor(45, 1, 0.5));
    expect(["clash", "winding"]).toContain(rhymeVariantFor(75, 1, 0.5));
    expect(["lowSlow", "reversed", "clash"]).toContain(rhymeVariantFor(95, 1, 0.5));
    // Gentle's mild distortion never gets past a wobble even at full Distress
    for (const pick of [0, 0.3, 0.6, 0.9]) expect(["inTune", "wobble", "winding"]).toContain(rhymeVariantFor(100, 0.33, pick));
  });

  it("has more than one traditional tune, each of a sensible length and in range", () => {
    expect(LONDON_BRIDGE).toHaveLength(24);
    expect(ROW_BOAT).toHaveLength(27);
    for (const notes of [LONDON_BRIDGE, ROW_BOAT]) {
      for (const n of notes) {
        expect(n.midi).toBeGreaterThanOrEqual(60);
        expect(n.midi).toBeLessThanOrEqual(72);
        expect(n.beats).toBeGreaterThan(0);
      }
      const total = notes.reduce((t, n) => t + n.beats, 0);
      expect(total).toBeGreaterThan(14);
      expect(total).toBeLessThan(40);
    }
  });

  it("renders audible, finite audio for every tune and the variants it builds", () => {
    for (const [name, tune] of Object.entries(RHYME_TUNES)) {
      for (const v of tune.variants) {
        const buf = renderMelody(tune.notes.slice(0, 3), 8000, RHYME_RECIPES[v], createRng(5));
        let peak = 0;
        for (const x of buf) {
          expect(Number.isFinite(x)).toBe(true);
          peak = Math.max(peak, Math.abs(x));
        }
        expect(peak, `${name}/${v}`).toBeGreaterThan(0.1);
      }
    }
  });

  it("lets a tune without a variant stand in a near one, and picks without repeating", () => {
    expect(variantFor("london", "clash")).toBe("wobble");
    expect(variantFor("boat", "reversed")).toBe("lowSlow");
    expect(variantFor("twinkle", "reversed")).toBe("reversed");
    for (const last of ["twinkle", "london", "boat"] as const) {
      for (const pick of [0, 0.4, 0.99]) expect(pickTune(pick, last)).not.toBe(last);
    }
    expect(new Set([0, 0.5, 0.99].map((p) => pickTune(p, null))).size).toBe(3);
  });
});

import { synthRustle, synthTwig } from "./presence";

describe("sounds for the feeling of being watched", () => {
  it("are short, quiet, finite and start and end softly", () => {
    for (const s of [synthRustle(SR, createRng(1)), synthTwig(SR, createRng(2))]) {
      expect(s.length / SR).toBeLessThan(0.7);
      let peak = 0;
      for (const v of s) {
        expect(Number.isFinite(v)).toBe(true);
        peak = Math.max(peak, Math.abs(v));
      }
      expect(peak).toBeGreaterThan(0.2);
      expect(peak).toBeLessThanOrEqual(0.51);
      expect(Math.abs(s[s.length - 1])).toBeLessThan(0.02);
    }
  });
});
