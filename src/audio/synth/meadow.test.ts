import { describe, expect, it } from "vitest";
import { BIRD_KINDS, CHORDS, PROGRESSIONS, accompaniment, guitarPhrase, pickBird, reverb, synthBird, tune } from "./meadow";
import { createRng } from "../rng";

const SR = 12000;
const peak = (a: Float32Array) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

describe("meadow music", () => {
  it("every progression uses known chords, all in D major", () => {
    const inD = new Set([2, 4, 6, 7, 9, 11, 1]); // pitch classes of D major
    for (const p of PROGRESSIONS) {
      expect(p).toHaveLength(4);
      for (const name of p) {
        expect(CHORDS[name]).toBeDefined();
        for (const midi of CHORDS[name]) expect(inD.has(midi % 12)).toBe(true);
      }
    }
  });

  it("builds a four-bar accompaniment and a tune that fills the same sixteen beats", () => {
    const a = accompaniment(PROGRESSIONS[0], [0, 2, 3, 4, 3, 2, 3, 1]);
    expect(a).toHaveLength(32);
    expect(a.reduce((s, n) => s + n.beats, 0)).toBe(16);
    for (const seed of [1, 2, 3, 4, 5]) {
      const t = tune(createRng(seed));
      expect(t.reduce((s, n) => s + n.beats, 0)).toBeCloseTo(16, 6);
      for (const n of t) if (n.midi >= 0) expect([62, 64, 66, 69, 71, 74, 76, 78, 81, 83]).toContain(n.midi);
    }
  });

  it("gives different tunes from different seeds, so the phrases differ", () => {
    expect(JSON.stringify(tune(createRng(1)))).not.toBe(JSON.stringify(tune(createRng(2))));
  });

  it("renders audible, finite phrases that fade at both ends", () => {
    const p = guitarPhrase(SR, createRng(3), 1);
    for (const v of p) expect(Number.isFinite(v)).toBe(true);
    expect(peak(p)).toBeGreaterThan(0.3);
    expect(peak(p)).toBeLessThanOrEqual(0.61);
    expect(Math.abs(p[0])).toBeLessThan(0.01);
    expect(Math.abs(p[p.length - 1])).toBeLessThan(0.01);
    expect(p.length / SR).toBeGreaterThan(10);
  });

  it("reverb adds a tail and stays bounded", () => {
    const click = new Float32Array(SR);
    click[100] = 1;
    const out = reverb(click, SR, 0.4, 1.5);
    expect(out.length).toBeGreaterThan(click.length);
    expect(peak(out)).toBeLessThan(2);
    let tail = 0;
    for (let i = SR; i < out.length; i++) tail += Math.abs(out[i]);
    expect(tail).toBeGreaterThan(0.01);
  });
});

describe("meadow birds", () => {
  it("every kind renders something audible and finite", () => {
    for (const kind of BIRD_KINDS) {
      const b = synthBird(kind, SR, createRng(7));
      for (const v of b) expect(Number.isFinite(v)).toBe(true);
      expect(peak(b), kind).toBeGreaterThan(0.2);
      expect(peak(b), kind).toBeLessThanOrEqual(0.51);
    }
  });

  it("never picks the same kind twice running, and uses every kind over time", () => {
    const seen = new Set<string>();
    let last: (typeof BIRD_KINDS)[number] | null = null;
    const rng = createRng(11);
    for (let i = 0; i < 400; i++) {
      const k = pickBird(rng(), last);
      expect(k).not.toBe(last);
      seen.add(k);
      last = k;
    }
    expect(seen.size).toBe(BIRD_KINDS.length);
  });
});
