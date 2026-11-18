/**
 * Maps Distress, Light and the meadow to what the player sees (GDD: Visual
 * responses). Pure and tested; main.ts applies the result to the scene.
 */
import type { Tuning } from "../state/StateModel";

export interface VisualParams {
  fogDensity: number;
  sky: [number, number, number];
  ambient: number;
  ground: [number, number, number];
  /** Colour grade and grain, all smoothed upstream. saturation is -100..100 (0 = unchanged). */
  grade: { saturation: number; contrast: number; exposure: number; grain: number; /** 0-1: a golden tint over everything, only in the meadow. */ warmth: number };
}

export interface VisualInputs {
  distress: number;
  /** 0–100. Pushes visibility out and warms the sky towards dawn gold. */
  light: number;
  /** 0–1 build-up of the rabbit: thins the fog and lifts the ambient light. */
  rabbit: number;
  /** 0–1 harmony: guides in step lighten the atmosphere, as Light does. */
  sync: number;
  /** 0–1: forest (0) to sunlit meadow (1). */
  field: number;
  brightness: number;
  /** 0–1: explore's daylight forest (bright, clear, gently coloured). Optional (0 when absent: the journey's dusk). */
  day?: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix3 = (a: number[], b: number[], t: number): [number, number, number] => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Distress darkens and closes in; Light pushes the fog back and warms the sky
 * (GDD: Visual responses); the rabbit thins the fog further; the meadow is the
 * brightest and most saturated place in the experience.
 */
export function visualParams(i: VisualInputs, tuning: Tuning): VisualParams {
  const v = tuning.visual;
  const d = clamp01(i.distress / 100);
  // The atmosphere lightens with Light, and also as the guides come into step.
  const l = Math.max(clamp01(i.light / 100), tuning.harmony.visualWeight * clamp01(i.sync));
  const f = clamp01(i.field);
  const day = clamp01(i.day ?? 0);
  const e = tuning.explore.visual;
  // The brightness setting is for the dark forest; the meadow and the daylit forest are never dimmed below full.
  const brightness = lerp(i.brightness, Math.max(1, i.brightness), Math.max(f, day));

  let visibility = lerp(v.visibilityCalm, v.visibilityPeak, d);
  visibility = lerp(visibility, v.lightVisibility, l);
  visibility = lerp(visibility, e.visibility, day);
  visibility = lerp(visibility, v.fieldVisibility, f);
  const fogScale = 1 - tuning.guides.rabbit.fogReduction * clamp01(i.rabbit);

  // Dusk colour by Distress, warmed towards dawn by Light, then to a bright sky in the meadow.
  let sky = mix3(v.skyCalm, v.skyPeak, d);
  sky = mix3(sky, v.skyDawn, l * 0.8 * (1 - day));
  sky = mix3(sky, e.sky, day);
  sky = mix3(sky, v.skyField, f);
  const sky3 = sky.map((c) => Math.min(1, c * brightness)) as [number, number, number];

  let ambient = lerp(v.ambientCalm, v.ambientPeak, d);
  ambient = lerp(ambient, v.ambientCalm + 0.2, l);
  ambient += tuning.guides.rabbit.ambientBoost * clamp01(i.rabbit);
  ambient = lerp(ambient, e.ambient, day);
  ambient = lerp(ambient, v.ambientField, f);

  return {
    fogDensity: 2 / (visibility / fogScale),
    sky: sky3,
    ambient: Math.min(2, ambient * brightness),
    ground: mix3(mix3(v.groundColor, e.ground, day), v.groundField, f),
    grade: {
      saturation: lerp(lerp(-lerp(v.grade.desaturationCalm, v.grade.desaturationPeak, d) * (1 - l), e.saturation, day), v.grade.saturationField, f),
      contrast: lerp(lerp(lerp(v.grade.contrastCalm, v.grade.contrastPeak, d), e.contrast, day), 1, Math.max(l * 0.7, f)),
      exposure: v.grade.exposure,
      grain: lerp(lerp(v.grade.grainCalm, v.grade.grainPeak, d) * (1 - 0.8 * l) * (1 - day), 0, f),
      warmth: lerp(day * e.warmth, v.grade.warmthField, f),
    },
  };
}
