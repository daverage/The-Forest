/**
 * Soft footsteps (GDD: Ambience, "footsteps on leaves"). Short bursts of filtered noise: on forest leaves a dry,
 * crackly step, on meadow grass a softer, lower swish. Pure DSP, tested in Node. Quiet on purpose: they are
 * the sound of your own walking, which anchors you in the place, not an effect to notice.
 */
import type { Rng } from "../rng";

export type Surface = "leaves" | "grass";

export function synthFootstep(surface: Surface, sampleRate: number, rng: Rng): Float32Array {
  const seconds = surface === "leaves" ? 0.22 : 0.26;
  const n = Math.floor(seconds * sampleRate);
  const out = new Float32Array(n);
  // One-pole filters shape the noise: leaves are brighter and crackle; grass is a low swish.
  const lowCut = surface === "leaves" ? 0.12 : 0.04; // smaller = lower high-pass corner
  const highCut = surface === "leaves" ? 0.62 : 0.2; // bigger = brighter
  let lp = 0;
  let hp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const noise = rng() * 2 - 1;
    lp += (noise - lp) * highCut;
    hp += (lp - hp) * lowCut;
    let x = lp - hp;
    // The weight of the foot: a quick attack and a decay, and for leaves a few tiny crackles after it.
    const env = Math.min(1, t / 0.008) * Math.exp(-t / (surface === "leaves" ? 0.045 : 0.08));
    x *= env;
    if (surface === "leaves" && rng() < 0.004 && t > 0.02) x += (rng() * 2 - 1) * 0.5 * Math.exp(-(t - 0.02) / 0.04);
    out[i] = x;
  }
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  const gain = peak > 0 ? 0.5 / peak : 1;
  const fade = Math.floor(0.02 * sampleRate);
  for (let i = 0; i < n; i++) out[i] *= gain * Math.min(1, (n - i) / fade);
  return out;
}

/** The distance between steps: shorter when walking slowly, longer when running. */
export function strideMetres(base: number, running: boolean): number {
  return running ? base * 1.5 : base;
}
