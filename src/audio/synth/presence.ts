/**
 * Small sounds for the feeling of being watched (pure DSP): a dry rustle of leaves and the snap of a twig. Quiet and short on
 * purpose; they are heard rather than noticed, and each stops the instant the player turns towards it.
 */
import type { Rng } from "../rng";

/** A soft rustle: low-passed noise that swells and dies away over about half a second. */
export function synthRustle(sampleRate: number, rng: Rng): Float32Array {
  const seconds = 0.55;
  const n = Math.floor(seconds * sampleRate);
  const out = new Float32Array(n);
  const coef = (hz: number) => 1 - Math.exp((-2 * Math.PI * hz) / sampleRate);
  const lo = coef(2600);
  const hi = coef(700);
  let a = 0;
  let b = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const noise = rng() * 2 - 1;
    a += (noise - a) * lo;
    b += (a - b) * hi;
    // Two or three little scuffs rather than one smooth swell.
    const env = (Math.sin((t / seconds) * Math.PI) ** 1.5) * (0.55 + 0.45 * Math.sin(t * 38 + rng() * 0.6));
    out[i] = (a - b) * env;
  }
  return normalise(out, 0.5, Math.floor(0.04 * sampleRate));
}

/** A dry twig: a short click with a wooden ring, and a smaller click just after. */
export function synthTwig(sampleRate: number, rng: Rng): Float32Array {
  const n = Math.floor(0.3 * sampleRate);
  const out = new Float32Array(n);
  const ring = 900 + rng() * 500;
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const click = Math.exp(-t / 0.004) * (rng() * 2 - 1);
    const wood = Math.sin(2 * Math.PI * ring * t) * Math.exp(-t / 0.03) * 0.5;
    const t2 = t - 0.07;
    const second = t2 > 0 ? Math.exp(-t2 / 0.003) * (rng() * 2 - 1) * 0.4 : 0;
    out[i] = click + wood + second;
  }
  return normalise(out, 0.45, Math.floor(0.03 * sampleRate));
}

function normalise(x: Float32Array, peakTo: number, fade: number): Float32Array {
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  const g = peak > 0 ? peakTo / peak : 1;
  for (let i = 0; i < x.length; i++) x[i] *= g * Math.min(1, (x.length - i) / Math.max(1, fade));
  return x;
}
