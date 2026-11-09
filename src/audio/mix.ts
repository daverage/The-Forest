/**
 * What is audible at each moment (GDD: Music stems). A pure function of Distress, Light,
 * harmony, the guides' effects and the meadow, so the whole atmosphere follows the same
 * numbers as everything else and can be tested without a sound card.
 *
 * Forest: a low drone is always there and darkens with Distress; dissonant strings come in
 * near the top and the rabbit takes them away; a heartbeat tells the player how anxious they
 * are; wind and creaks fill the space; nursery rhymes drift past and go wrong. Light, and
 * the guides coming into step, bring in a warm pad. In the meadow the drone, strings and
 * heartbeat fall away, the pad and birdsong come up, and the rhyme returns in tune.
 */
import type { Tuning } from "../state/StateModel";

export interface MixInput {
  distress: number;
  /** 0–100. */
  light: number;
  /** 0–1 build-up of the rabbit (it removes the harshest layer). */
  rabbit: number;
  /** 0–1 how in step the guides are. */
  harmony: number;
  /** 0–1: forest (0) to meadow (1). */
  field: number;
  /** Highest heartbeat the chosen intensity allows. */
  maxBpm: number;
}

export interface Mix {
  drone: number;
  strings: number;
  pad: number;
  wind: number;
  /** A night-forest bed (recorded): only in the forest, softer as Light rises. */
  night: number;
  /** Overall heartbeat loudness; the muffled share is `heartbeatMuffle`. */
  heartbeat: number;
  heartbeatMuffle: number;
  bpm: number;
  /** Above Distress 80 an occasional beat comes early or is skipped. */
  irregular: boolean;
  rhymesAllowed: boolean;
  creaksAllowed: boolean;
  /** The meadow's in-tune guitar tune may play. */
  guitarAllowed: boolean;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => {
  const k = clamp01((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};

/** 62 bpm at 0, 90 at 50, 140 at 100 (GDD), capped by intensity, easing to resting as Light rises. */
export function heartbeatBpm(distress: number, light: number, maxBpm: number, tuning: Tuning): number {
  const h = tuning.heartbeat;
  const d = Math.min(100, Math.max(0, distress));
  const raw = d <= 50 ? lerp(h.bpmAt0, h.bpmAt50, d / 50) : lerp(h.bpmAt50, h.bpmAt100, (d - 50) / 50);
  const capped = Math.min(raw, maxBpm);
  return lerp(capped, h.bpmAt0, clamp01(light / 100) * tuning.atmosphere.heartbeatRestingEase);
}

export function atmosphereMix(i: MixInput, tuning: Tuning): Mix {
  const a = tuning.atmosphere;
  const d = clamp01(i.distress / 100);
  const l = clamp01(i.light / 100);
  const forest = 1 - clamp01(i.field);

  const drone = forest * lerp(a.droneCalm, a.dronePeak, d) * (1 - 0.5 * l);
  const strings =
    forest * smooth(a.stringsFromDistress / 100, a.stringsFullDistress / 100, d) * a.stringsLevel * (1 - clamp01(i.rabbit)) * (1 - l);
  const pad = clamp01(forest * (l * a.padWithLight + clamp01(i.harmony) * a.padWithHarmony) + clamp01(i.field) * a.padField);
  const wind = lerp(a.windForest, a.windField, clamp01(i.field));
  const night = forest * a.nightLevel * (1 - 0.6 * l);

  const muffle = smooth(a.heartbeatMuffleFrom / 100, 1, d);
  // Louder and closer as Distress rises; it fades almost to silence in the meadow.
  const heartbeat = forest ** 2 * lerp(a.heartbeatCalm, a.heartbeatPeak, d) * (1 - 0.5 * l);

  return {
    drone,
    strings,
    pad,
    wind,
    night,
    heartbeat,
    heartbeatMuffle: muffle,
    bpm: heartbeatBpm(i.distress, i.light, i.maxBpm, tuning),
    irregular: i.distress > tuning.heartbeat.irregularAbove,
    rhymesAllowed: forest > 0.2 && i.distress >= a.rhymeFromDistress,
    creaksAllowed: forest > 0.2,
    guitarAllowed: i.field > 0.7,
  };
}
