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
  /** 0–1: from the moment the way out opens (the edge of the forest) to the meadow, happier sound blends in. Optional (0 when absent). */
  hope?: number;
  /** Highest heartbeat the chosen intensity allows. */
  maxBpm: number;
  /** 0–1: explore's calm daytime forest. Takes away everything dark (drone, deep, strings, heartbeat, the night bed, rhymes, creaks) and the held pad. Optional (0 when absent). */
  day?: number;
}

export interface Mix {
  drone: number;
  /** A deeper layer under the drone that rises with Distress. */
  deep: number;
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
  /** 0–1 how far Light and harmony have come; the whispers' level also falls with it. */
  relief: number;
  /** Levels (0–1) for the one-shots, which fall as relief rises. */
  rhymeLevel: number;
  creakLevel: number;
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

/**
 * How far the player has come, 0–1: Light, or the guides coming into step, whichever is further
 * on (the same measure the visuals use). The oppressive sounds fade as it rises.
 */
export function reliefOf(light: number, harmony: number, tuning: Tuning): number {
  return Math.max(clamp01(light / 100), tuning.harmony.visualWeight * clamp01(harmony));
}

export function atmosphereMix(i: MixInput, tuning: Tuning): Mix {
  const a = tuning.atmosphere;
  const d = clamp01(i.distress / 100);
  const l = clamp01(i.light / 100);
  const forest = 1 - clamp01(i.field);
  /** What is left of the dark layers: none at all in explore's daylight. */
  const dark = forest * (1 - clamp01(i.day ?? 0));

  const relief = reliefOf(i.light, i.harmony, tuning);
  const fade = (amount: number) => 1 - clamp01(amount) * relief;

  const drone = dark * lerp(a.droneCalm, a.dronePeak, d) * fade(a.droneRelief);
  const deep = drone * smooth(a.deepFromDistress / 100, a.deepFullDistress / 100, d);
  const strings =
    dark * smooth(a.stringsFromDistress / 100, a.stringsFullDistress / 100, d) * a.stringsLevel * (1 - clamp01(i.rabbit)) * fade(a.stringsRelief) ** 2;
  // The pad is a long held chord: in explore's daylight the music carries the sound instead (a held chord under it reads as a drone).
  const day = clamp01(i.day ?? 0);
  const pad = clamp01(forest * (l * a.padWithLight + clamp01(i.harmony) * a.padWithHarmony) + clamp01(i.field) * a.padField) * (1 - day);
  const wind = lerp(a.windForest, a.windField, clamp01(i.field)) * fade(a.windRelief);
  const night = dark * a.nightLevel * fade(a.nightRelief);

  const muffle = smooth(a.heartbeatMuffleFrom / 100, 1, d);
  // Louder and closer as Distress rises; it fades almost to silence as relief grows and in the meadow.
  // The intensity sets how present the heartbeat is: 100 bpm (Gentle) to 140 bpm (Full) scales it from heartbeatScaleAtGentle to heartbeatScaleAtFull.
  const beatScale = lerp(a.heartbeatScaleAtGentle, a.heartbeatScaleAtFull, clamp01((i.maxBpm - 100) / 40));
  const heartbeat = forest * dark * lerp(a.heartbeatCalm, a.heartbeatPeak, d) * beatScale * fade(a.heartbeatRelief);

  return {
    drone,
    deep,
    strings,
    pad,
    wind,
    night,
    heartbeat,
    heartbeatMuffle: muffle,
    bpm: heartbeatBpm(i.distress, i.light, i.maxBpm, tuning),
    irregular: i.distress > tuning.heartbeat.irregularAbove,
    rhymesAllowed: dark > 0.2 && i.distress >= a.rhymeFromDistress && relief < a.reliefRhymeCutoff,
    creaksAllowed: dark > 0.2 && relief < a.reliefCreakCutoff,
    relief,
    rhymeLevel: fade(a.rhymeRelief),
    creakLevel: fade(a.creakRelief),
    guitarAllowed: i.field > 0.7,
  };
}
