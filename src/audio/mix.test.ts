import { describe, expect, it } from "vitest";
import { atmosphereMix, heartbeatBpm, reliefOf, type MixInput } from "./mix";
import tuning from "../state/tuning.json";

const base: MixInput = { distress: 0, light: 0, rabbit: 0, harmony: 0, field: 0, maxBpm: 140 };
const mix = (over: Partial<MixInput>) => atmosphereMix({ ...base, ...over }, tuning);

describe("atmosphere mix", () => {
  it("the drone is always there in the forest and darkens with Distress", () => {
    expect(mix({ distress: 0 }).drone).toBeGreaterThan(0.2);
    expect(mix({ distress: 100 }).drone).toBeGreaterThan(mix({ distress: 0 }).drone);
  });

  it("dissonant strings only come in near the top, and the rabbit takes them away", () => {
    expect(mix({ distress: 30 }).strings).toBe(0);
    expect(mix({ distress: 100 }).strings).toBeGreaterThan(0.3);
    expect(mix({ distress: 100, rabbit: 1 }).strings).toBe(0);
    expect(mix({ distress: 100, light: 60 }).strings).toBeLessThan(mix({ distress: 100 }).strings);
  });

  it("the night-forest bed is part of the forest, softer with Light, and gone in the meadow", () => {
    expect(mix({}).night).toBeGreaterThan(0.2);
    expect(mix({ light: 100 }).night).toBeLessThan(mix({}).night);
    expect(mix({ field: 1 }).night).toBe(0);
  });

  it("the warm pad comes in with Light and with the guides coming into step", () => {
    expect(mix({}).pad).toBe(0);
    expect(mix({ light: 80 }).pad).toBeGreaterThan(0.2);
    expect(mix({ harmony: 1 }).pad).toBeGreaterThan(0.1);
  });

  it("the meadow: drone, strings and heartbeat fall away, the pad and the guitar come up", () => {
    const m = mix({ distress: 5, light: 100, harmony: 1, field: 1 });
    expect(m.drone).toBe(0);
    expect(m.strings).toBe(0);
    expect(m.heartbeat).toBe(0);
    expect(m.pad).toBeGreaterThan(0.4);
    expect(m.guitarAllowed).toBe(true);
    expect(m.rhymesAllowed).toBe(false);
    expect(m.creaksAllowed).toBe(false);
    expect(mix({ distress: 100 }).guitarAllowed).toBe(false);
  });

  it("rhymes and creaks belong to the forest; rhymes wait until Distress is a little up", () => {
    expect(mix({ distress: 5 }).rhymesAllowed).toBe(false);
    expect(mix({ distress: 40 }).rhymesAllowed).toBe(true);
    expect(mix({ distress: 5 }).creaksAllowed).toBe(true);
  });
});

describe("heartbeat", () => {
  it("is about 62 bpm at rest, 90 at 50 and 140 at 100", () => {
    expect(heartbeatBpm(0, 0, 140, tuning)).toBeCloseTo(62);
    expect(heartbeatBpm(50, 0, 140, tuning)).toBeCloseTo(90);
    expect(heartbeatBpm(100, 0, 140, tuning)).toBeCloseTo(140);
  });

  it("never beats faster than the chosen intensity allows (Gentle 100, Standard 120)", () => {
    expect(heartbeatBpm(100, 0, 100, tuning)).toBe(100);
    expect(heartbeatBpm(100, 0, 120, tuning)).toBe(120);
  });

  it("slows as Light rises, so the player hears help working", () => {
    expect(heartbeatBpm(80, 100, 140, tuning)).toBeLessThan(heartbeatBpm(80, 0, 140, tuning) - 20);
  });

  it("gets louder and more muffled as Distress rises, and is irregular only above 80", () => {
    expect(mix({ distress: 90 }).heartbeat).toBeGreaterThan(mix({ distress: 20 }).heartbeat);
    expect(mix({ distress: 90 }).heartbeatMuffle).toBeGreaterThan(mix({ distress: 20 }).heartbeatMuffle);
    expect(mix({ distress: 79 }).irregular).toBe(false);
    expect(mix({ distress: 85 }).irregular).toBe(true);
  });
});

describe("the oppressive sounds fade as Light and harmony rise", () => {
  // The same Distress throughout, so only Light and harmony change what is heard.
  const at = (light: number, harmony: number) => mix({ distress: 70, light, harmony });
  const steps: Array<[number, number]> = [[0, 0], [25, 0.2], [50, 0.5], [75, 0.8], [100, 1]];

  it("relief is the further on of Light and (weighted) harmony", () => {
    expect(reliefOf(0, 0, tuning)).toBe(0);
    expect(reliefOf(50, 0, tuning)).toBeCloseTo(0.5);
    expect(reliefOf(10, 1, tuning)).toBeCloseTo(tuning.harmony.visualWeight);
    expect(reliefOf(100, 1, tuning)).toBe(1);
  });

  it.each(["drone", "strings", "heartbeat", "wind", "night", "rhymeLevel", "creakLevel"] as const)("%s only ever gets quieter as relief grows", (layer) => {
    const levels = steps.map(([l, h]) => at(l, h)[layer]);
    for (let i = 1; i < levels.length; i++) expect(levels[i], `${layer} step ${i}`).toBeLessThanOrEqual(levels[i - 1] + 1e-9);
    expect(levels[levels.length - 1]).toBeLessThan(levels[0]);
  });

  it("by the time Light and harmony are well on, the dark layers are mostly gone", () => {
    const start = at(0, 0);
    const late = at(80, 0.85);
    expect(late.drone).toBeLessThan(start.drone * 0.45);
    expect(late.strings).toBeLessThan(start.strings * 0.15);
    expect(late.heartbeat).toBeLessThan(start.heartbeat * 0.5);
    expect(late.night).toBeLessThan(start.night * 0.45);
    expect(late.rhymeLevel).toBeLessThan(0.3);
  });

  it("rhymes and creaks stop coming altogether once relief is high", () => {
    expect(at(0, 0).rhymesAllowed).toBe(true);
    expect(at(90, 1).rhymesAllowed).toBe(false);
    expect(at(95, 1).creaksAllowed).toBe(false);
  });

  it("the warm pad rises as the dark layers fall", () => {
    expect(at(80, 0.85).pad).toBeGreaterThan(at(0, 0).pad + 0.3);
  });
});

describe("explore's daylight", () => {
  it("has nothing dark or droning in it at any Distress: no drone, held pad, strings, heartbeat, night bed, rhymes or creaks", () => {
    for (const distress of [0, 50, 100]) {
      const m = mix({ distress, day: 1, light: 100, harmony: 1, hope: 1 });
      expect(m.drone).toBe(0);
      expect(m.deep).toBe(0);
      expect(m.strings).toBe(0);
      expect(m.heartbeat).toBe(0);
      expect(m.night).toBe(0);
      expect(m.pad).toBe(0);
      expect(mix({ distress, day: 1, light: 100, harmony: 1, hope: 1, field: 1 }).pad).toBe(0);
      expect(m.rhymesAllowed).toBe(false);
      expect(m.creaksAllowed).toBe(false);
      expect(m.wind).toBeGreaterThan(0);
    }
  });
});
