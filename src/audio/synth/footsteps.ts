/**
 * Soft footsteps (GDD: Ambience, "footsteps on leaves"). Short bursts of filtered noise: on forest leaves a dry,
 * crackly step, on meadow grass a softer, lower swish. Pure DSP, tested in Node. Quiet on purpose: they are
 * the sound of your own walking, which anchors you in the place, not an effect to notice.
 */
import type { Rng } from "../rng";

export type Surface = "leaves" | "grass";

export function synthFootstep(surface: Surface, sampleRate: number, rng: Rng): Float32Array {
  const seconds = surface === "leaves" ? 0.3 : 0.34;
  const n = Math.floor(seconds * sampleRate);
  const out = new Float32Array(n);
  const coef = (hz: number) => 1 - Math.exp((-2 * Math.PI * hz) / sampleRate);
  // A real step is a soft thud (the foot's weight, low and round), a heel and then a lighter toe a moment later, with a rustle
  // of leaves or a swish of grass around them. A hard, bright, fast-attack noise burst sounds like a snare drum, so none of
  // the parts here has a sharp edge: the attacks are rounded (8 to 25 ms) and the noise is low-passed.
  const thudHz = surface === "leaves" ? 78 : 62;
  const bodyLp = coef(surface === "leaves" ? 650 : 380); // the muffled "thump" of the ground
  const rustleHp = coef(surface === "leaves" ? 1100 : 500);
  const rustleLp = coef(surface === "leaves" ? 3600 : 1700);
  const toeAt = (surface === "leaves" ? 0.085 : 0.1) * (0.9 + 0.2 * rng());
  const heelGain = 0.85 + 0.3 * rng();
  let body = 0;
  let rl = 0;
  let rh = 0;
  const att = (t: number, over: number) => Math.min(1, t / over);
  const smoothAtt = (t: number, over: number) => {
    const k = att(t, over);
    return k * k * (3 - 2 * k);
  };
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const noise = rng() * 2 - 1;
    body += (noise - body) * bodyLp;
    rl += (noise - rl) * rustleLp;
    rh += (rl - rh) * rustleHp;
    const rustle = rl - rh;
    // Heel, then toe.
    const heel = smoothAtt(t, 0.012) * Math.exp(-t / 0.05);
    const tt = t - toeAt;
    const toe = tt > 0 ? smoothAtt(tt, 0.01) * Math.exp(-tt / 0.04) * 0.55 : 0;
    const thud = Math.sin(2 * Math.PI * thudHz * t) * (heel * heelGain * 0.9 + toe * 0.5);
    let x = thud + body * 1.6 * (heel * heelGain + toe) + rustle * (surface === "leaves" ? 0.9 : 0.55) * smoothAtt(t, 0.022) * Math.exp(-t / (surface === "leaves" ? 0.1 : 0.12));
    if (surface === "leaves" && rng() < 0.0025 && t > 0.03) x += (rng() * 2 - 1) * 0.18 * Math.exp(-(t - 0.03) / 0.05);
    out[i] = x;
  }
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  const gain = peak > 0 ? 0.5 / peak : 1;
  const fade = Math.floor(0.03 * sampleRate);
  for (let i = 0; i < n; i++) out[i] *= gain * Math.min(1, (n - i) / fade);
  return out;
}

/** The distance between steps: shorter when walking slowly, longer when running. */
export function strideMetres(base: number, running: boolean): number {
  return running ? base * 1.5 : base;
}
