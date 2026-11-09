/**
 * Stillness blur and tunnel vision (GDD: World and visual design). Pure maths:
 * standing still while distressed blurs and narrows the view; moving clears it.
 * Always smoothed so nothing changes faster than about a second (photosensitivity).
 */
import type { IntensitySettings } from "../state/intensity";
import type { Tuning } from "../state/StateModel";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Target blur 0–1: Stillness × Distress, capped by the intensity setting. */
export function blurTarget(distress: number, stillSeconds: number, intensity: IntensitySettings, tuning: Tuning): number {
  const delay = tuning.distress.stillDelaySeconds;
  const stillness = clamp01((stillSeconds - delay) / 2); // eases in over 2 s after the delay
  // Standing still blurs the picture fully; a little of the blur is there even while walking, so a rising Distress is seen
  // as well as heard (it was only ever seen when standing still). Always capped by the intensity.
  const felt = tuning.visual.blurWhileMoving + (1 - tuning.visual.blurWhileMoving) * stillness;
  return Math.min(intensity.maxBlur, tuning.visual.blurMax * clamp01(distress / 100) * felt);
}

/** Tunnel vision strength from Distress alone. */
export function vignetteTarget(distress: number, tuning: Tuning): number {
  return tuning.visual.vignetteMax * clamp01(distress / 100);
}

/** Exponential smoothing toward a target with the given time constant. */
export function smooth(current: number, target: number, dt: number, seconds: number): number {
  return current + (target - current) * (1 - Math.exp(-dt / seconds));
}

/** Quantised kernel size, so the blur shader is compiled for only a few sizes. */
export function blurKernel(amount: number, tuning: Tuning): number {
  const v = tuning.visual;
  const raw = (amount / v.blurMax) * v.blurKernelMax;
  return Math.round(raw / v.blurKernelStep) * v.blurKernelStep;
}
