import { describe, expect, it } from "vitest";
import { VoiceDirector, wrapAngle, type Listener } from "./VoiceDirector";
import { GazeChecker } from "../player/gaze";
import { createRng } from "./rng";
import { INTENSITY_PRESETS, capForPlatform } from "../state/intensity";
import tuning from "../state/tuning.json";
import { VOICE_LINES } from "./voiceLines";

const here: Listener = { x: 0, z: 0, yaw: 0 };
const make = (intensity = INTENSITY_PRESETS.standard, seed = 1) =>
  new VoiceDirector(intensity, tuning, createRng(seed), () => 3);

it("only selects fully prepared voices while the later bank loads", () => {
  const lines = VOICE_LINES.filter(line => line.level === 1).slice(0, 2);
  const ready = new Set([lines[0].id]);
  const director = new VoiceDirector(INTENSITY_PRESETS.full, tuning, createRng(1), () => 2, lines, line => ready.has(line.id));
  const early: string[] = [];
  for (let i = 0; i < 1200; i++) early.push(...director.update(.1, here, 100).spawned.map(e => e.line.id));
  expect(early.length).toBeGreaterThan(0);
  expect(new Set(early)).toEqual(ready);
  ready.add(lines[1].id);
  const later: string[] = [];
  for (let i = 0; i < 1200; i++) later.push(...director.update(.1, here, 100).spawned.map(e => e.line.id));
  expect(later).toContain(lines[1].id);
});

/** Run the director for a while, collecting everything it spawns. */
function simulate(d: VoiceDirector, seconds: number, distress: number) {
  const all: ReturnType<VoiceDirector["update"]>["spawned"] = [];
  let maxActive = 0;
  for (let t = 0; t < seconds; t += 0.1) {
    all.push(...d.update(0.1, here, distress).spawned);
    maxActive = Math.max(maxActive, d.emitters.length);
  }
  return { all, maxActive };
}

describe("VoiceDirector", () => {
  it("introduces sparse whispers below distress 30 without a continuous stream", () => {
    const { all, maxActive } = simulate(make(), 60, 25);
    expect(all.length).toBeGreaterThan(0);
    expect(all.length).toBeLessThanOrEqual(8);
    expect(maxActive).toBe(1);
  });
  it("stays silent below the start Distress", () => {
    expect(simulate(make(), 60, 0).all).toHaveLength(0);
  });

  it("places voices behind the player or at the shoulder, never in front", () => {
    const { all } = simulate(make(), 300, 60);
    expect(all.length).toBeGreaterThan(10);
    for (const e of all) {
      const rel = Math.abs(wrapAngle(e.angle - here.yaw));
      expect(rel).toBeGreaterThan((60 * Math.PI) / 180); // never in the front 120°
    }
    expect(all.some((e) => e.shoulder)).toBe(true);
  });

  it("voices get closer and gaps get shorter as Distress rises", () => {
    const calm = make();
    const peak = make();
    const a = simulate(calm, 600, 15).all.filter((e) => !e.shoulder);
    const b = simulate(peak, 600, 95).all.filter((e) => !e.shoulder);
    const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
    expect(mean(b.map((e) => e.distance))).toBeLessThan(mean(a.map((e) => e.distance)));
    expect(peak.gapSeconds(100)).toBeLessThan(calm.gapSeconds(0) / 4);
  });

  it("never exceeds the intensity voice cap, including the phone cap of 4", () => {
    for (const [name, preset] of Object.entries(INTENSITY_PRESETS)) {
      const { maxActive } = simulate(make(preset), 300, 100);
      expect(maxActive, name).toBeLessThanOrEqual(preset.maxVoices);
    }
    const phone = capForPlatform(INTENSITY_PRESETS.full, "mobile", tuning.audio.maxVoicesMobile);
    expect(simulate(make(phone), 300, 100).maxActive).toBeLessThanOrEqual(4);
  });

  it("only uses lines the intensity allows, and saves hopelessness for peak Distress", () => {
    const gentle = simulate(make(INTENSITY_PRESETS.gentle), 600, 100).all;
    expect(gentle.every((e) => ["doubt", "whatif"].includes(e.line.theme))).toBe(true);

    const full = make(INTENSITY_PRESETS.full);
    expect(simulate(full, 300, 50).all.some((e) => e.line.theme === "hopelessness")).toBe(false);
    expect(simulate(make(INTENSITY_PRESETS.full, 2), 600, 100).all.some((e) => e.line.theme === "hopelessness")).toBe(true);
  });

  it("does not repeat a line within 90 s while fresh lines remain", () => {
    const { all } = simulate(make(INTENSITY_PRESETS.full), 50, 35);
    const ids = all.map((e) => e.line.id);
    // Fewer lines are used in this window than the bank holds, so no repeats at all.
    expect(ids.length).toBeGreaterThan(3);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("falls back to the least recently played line when the bank runs dry", () => {
    const { all } = simulate(make(INTENSITY_PRESETS.full), 600, 100);
    expect(all.length).toBeGreaterThan(VOICE_LINES.length);
  });

  it("ends voices when their line finishes", () => {
    const d = make();
    const started = d.update(0.1, here, 60).spawned;
    expect(started).toHaveLength(1);
    let ended = 0;
    for (let i = 0; i < 40; i++) ended += d.update(0.1, here, 60).ended.length;
    expect(ended).toBeGreaterThanOrEqual(1);
  });
});

describe("GazeChecker", () => {
  const setup = () => {
    const d = make();
    d.update(0.1, here, 60);
    const e = d.emitters[0];
    e.angle = 0.1; // roughly in front of someone facing yaw 0
    e.driftRate = 0;
    return { d, e, gaze: new GazeChecker(tuning) };
  };

  it("does not trigger on a glance, then triggers after 0.8 s of facing", () => {
    const { e, gaze } = setup();
    expect(gaze.update(0.5, here, [e])).toHaveLength(0);
    expect(gaze.update(0.4, here, [e])).toEqual([e]);
  });

  it("resets when the player looks away", () => {
    const { e, gaze } = setup();
    gaze.update(0.7, here, [e]);
    gaze.update(0.1, { ...here, yaw: Math.PI }, [e]);
    expect(gaze.update(0.7, here, [e])).toHaveLength(0);
  });

  it("relocated voices slide to behind or beside the player over 0.4 s", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const d = make(INTENSITY_PRESETS.standard, seed);
      d.update(0.1, here, 60);
      const e = d.emitters[0];
      e.angle = 0;
      e.driftRate = 0;
      d.relocate(e, here);
      for (let i = 0; i < 5; i++) d.update(0.1, here, 60);
      const rel = Math.abs(wrapAngle(e.angle - here.yaw)) / (Math.PI / 180);
      expect(rel).toBeGreaterThanOrEqual(89);
      expect(e.slide).toBeNull();
    }
  });
});

describe("deer voice reduction", () => {
  it("fewer voices at once, quieter and further away", () => {
    const plain = make(INTENSITY_PRESETS.full, 3);
    const eased = make(INTENSITY_PRESETS.full, 3);
    expect(eased.targetVoices(100, 2)).toBe(plain.targetVoices(100) - 2);
    expect(eased.targetVoices(100, 99)).toBe(1); // never silent
    const run = (d: VoiceDirector, r: number) => {
      const out: ReturnType<VoiceDirector["update"]>["spawned"] = [];
      for (let t = 0; t < 300; t += 0.1) out.push(...d.update(0.1, here, 90, r).spawned);
      return out.filter((e) => !e.shoulder);
    };
    const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
    const a = run(plain, 0);
    const b = run(eased, 2);
    expect(mean(b.map((e) => e.volume))).toBeLessThan(mean(a.map((e) => e.volume)));
    expect(mean(b.map((e) => e.distance))).toBeGreaterThan(mean(a.map((e) => e.distance)));
  });
});

describe("murmur (edge and field)", () => {
  it("one distant, quiet, mild line at a time, never fully silent, even at Distress 0", () => {
    const d = make(INTENSITY_PRESETS.full, 5);
    d.setMurmur(true);
    const all: ReturnType<VoiceDirector["update"]>["spawned"] = [];
    let maxActive = 0;
    for (let t = 0; t < 120; t += 0.1) {
      all.push(...d.update(0.1, here, 0).spawned);
      maxActive = Math.max(maxActive, d.emitters.length);
    }
    expect(all.length).toBeGreaterThan(5); // still there
    expect(all.length).toBeLessThan(15); // but sparse
    expect(maxActive).toBe(1);
    for (const e of all) {
      expect(e.distance).toBeGreaterThanOrEqual(tuning.voices.murmurDistanceMin);
      expect(e.volume).toBeLessThanOrEqual(tuning.voices.murmurVolume + 1e-9);
      expect(e.line.level).toBe(1);
    }
  });
});

import { synthChirp } from "./birdsong";
import { synthChime } from "./chime";
import { synthWhisper } from "./whisper";

describe("placeholder audio synthesis", () => {
  const peak = (a: Float32Array) => a.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  it("produces audible, finite, non-clipping samples", () => {
    const rng = createRng(1);
    for (const buf of [synthChirp(44100, rng), synthChime(44100), synthWhisper("You're making it all up.", 44100, rng, true)]) {
      expect(buf.length).toBeGreaterThan(1000);
      expect(Number.isFinite(peak(buf))).toBe(true);
      expect(peak(buf)).toBeGreaterThan(0.05);
      expect(peak(buf)).toBeLessThanOrEqual(1);
    }
  });
});

describe("voices really do overlap as Distress rises", () => {
  /** Average number of voices sounding at once, after the first 20 s. */
  function averageActive(preset: (typeof INTENSITY_PRESETS)["standard"], distress: number) {
    const d = make(preset, 1);
    let sum = 0;
    let n = 0;
    for (let t = 0; t < 120; t += 0.1) {
      d.update(0.1, here, distress);
      if (t > 20) {
        sum += d.emitters.length;
        n++;
      }
    }
    return sum / n;
  }

  it("reserves overlapping voices for high distress and limits the start rate", () => {
    expect(averageActive(INTENSITY_PRESETS.gentle, 55)).toBeLessThan(1); // Gentle stays single until Distress 60; Standard and Full overlap sooner
    expect(averageActive(INTENSITY_PRESETS.standard, 100)).toBeGreaterThan(1.5);
    expect(averageActive(INTENSITY_PRESETS.full, 100)).toBeGreaterThan(1.5);
    const d=make(INTENSITY_PRESETS.full);
    let sinceLast=Infinity;
    for (let t=0;t<120;t+=0.05) {
      sinceLast+=0.05;
      if (d.update(0.05,here,100).spawned.length) {
        expect(sinceLast).toBeGreaterThanOrEqual(tuning.voices.minStartGapSeconds-0.001);
        sinceLast=0;
      }
    }
  });

  it("Gentle layers at most two, and does reach two when Distress is high", () => {
    expect(averageActive(INTENSITY_PRESETS.gentle, 80)).toBeGreaterThan(1.4);
  });

  it("early on it is still sparse: single whispers far apart", () => {
    expect(averageActive(INTENSITY_PRESETS.standard, 15)).toBeLessThan(1);
  });
});

describe("silence (the way out and the meadow)", () => {
  it("starts no new line once silent, and lets the ones sounding finish", () => {
    const d = new VoiceDirector(INTENSITY_PRESETS.full, tuning, createRng(5), () => 3);
    const at = { x: 0, z: 0, yaw: 0 };
    for (let t = 0; t < 20; t += 0.1) d.update(0.1, at, 90);
    expect(d.emitters.length).toBeGreaterThan(0);
    d.setSilent(true);
    let spawned = 0;
    for (let t = 0; t < 60; t += 0.1) spawned += d.update(0.1, at, 90).spawned.length;
    expect(spawned).toBe(0);
    expect(d.emitters).toHaveLength(0);
  });
});

describe("lowering intensity during a line", () => {
  it("retires forbidden themes and excess long-running voices immediately", () => {
    const d = new VoiceDirector(INTENSITY_PRESETS.full, tuning, createRng(2), () => 30);
    simulate(d, 12, 100);
    expect(d.emitters.length).toBeGreaterThan(2);
    d.setIntensity(INTENSITY_PRESETS.gentle);
    expect(d.emitters.length).toBeLessThanOrEqual(2);
    expect(d.emitters.every(e => INTENSITY_PRESETS.gentle.voiceThemes.includes(e.line.theme))).toBe(true);
  });
});

it("leaves breathing room between short Gentle phrases at moderate distress", () => {
  const d = new VoiceDirector(INTENSITY_PRESETS.gentle, tuning, createRng(7), () => 1.1);
  let samples = 0, overlapping = 0;
  for (let t=0;t<60;t+=0.05) {
    d.update(0.05,here,65);
    if (t>10) { samples++; if (d.emitters.length === 2) overlapping++; }
  }
  expect(overlapping/samples).toBe(0);
});

it("uses the expanded bank while keeping panic lines exclusive to Full at peak distress", () => {
  expect(VOICE_LINES).toHaveLength(75);
  expect(new Set(VOICE_LINES.map(line => line.id)).size).toBe(75);
  expect(new Set(VOICE_LINES.map(line => line.text)).size).toBe(75);
  for (const preset of [INTENSITY_PRESETS.gentle,INTENSITY_PRESETS.standard]) {
    expect(simulate(make(preset),600,100).all.some(e => e.line.theme === 'panic')).toBe(false);
  }
  expect(simulate(make(INTENSITY_PRESETS.full),600,60).all.some(e => e.line.theme === 'panic')).toBe(false);
  expect(simulate(make(INTENSITY_PRESETS.full),600,100).all.some(e => e.line.theme === 'panic')).toBe(true);
});
