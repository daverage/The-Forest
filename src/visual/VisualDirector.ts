/**
 * Maps Distress and Light to what the player sees (GDD: Visual responses).
 * `visualParams` is pure and tested; `VisualDirector` applies it to a Babylon scene.
 * Light is not used yet (guides arrive in later milestones).
 */
import type { Tuning } from "../state/StateModel";

export interface VisualParams {
  fogDensity: number;
  sky: [number, number, number];
  ambient: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function visualParams(distress: number, tuning: Tuning, brightness: number): VisualParams {
  const v = tuning.visual;
  const t = Math.min(1, Math.max(0, distress / 100));
  const visibility = lerp(v.visibilityCalm, v.visibilityPeak, t);
  const sky = v.skyCalm.map((c, i) => lerp(c, v.skyPeak[i], t) * brightness) as [number, number, number];
  return {
    fogDensity: 2 / visibility,
    sky: sky.map((c) => Math.min(1, c)) as [number, number, number],
    ambient: Math.min(2, lerp(v.ambientCalm, v.ambientPeak, t) * brightness),
  };
}
