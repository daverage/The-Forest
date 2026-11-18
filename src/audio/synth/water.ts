/**
 * Explore's brook, made in code (pure DSP, tested in Node; GDD: Explore): the fallback if the owner's recording does not load. Running water is
 * band-limited noise that swells and eases, with many tiny bubbles on top (each a short rising tone, the "babble"; a bubble that pops
 * rings at a pitch that rises as it closes). It loops seamlessly
 * (the overhang is blended into the start).
 */
import type { Rng } from "../rng";

const TWO_PI = Math.PI * 2;

function bandNoise(sampleRate: number, rng: Rng, total: number, bands: Array<{ f: number; q: number; g: number }>, swell: (t: number) => number): Float32Array {
  const out = new Float32Array(total);
  const state = bands.map((b) => ({ w: 2 * Math.sin((Math.PI * b.f) / sampleRate), q: b.q, g: b.g, lp: 0, bp: 0 }));
  for (let i = 0; i < total; i++) {
    const noise = rng() * 2 - 1;
    let v = 0;
    for (const b of state) {
      b.lp += b.w * b.bp;
      const hp = noise - b.lp - b.q * b.bp;
      b.bp += b.w * hp;
      v += b.bp * b.g;
    }
    out[i] = v * swell(i / sampleRate);
  }
  return out;
}

/** Add `count` bubbles: short sine chirps rising from `f` to about 1.5 × `f`, dying away in 15 to 60 ms. */
function addBubbles(buf: Float32Array, sampleRate: number, rng: Rng, count: number, f: [number, number], level: number): void {
  for (let k = 0; k < count; k++) {
    const start = Math.floor(rng() * buf.length);
    const f0 = f[0] + rng() * (f[1] - f[0]);
    const life = 0.015 + rng() * 0.045;
    const amp = level * (0.3 + 0.7 * rng() * rng());
    const n = Math.floor(life * sampleRate * 3);
    let phase = 0;
    for (let i = 0; i < n && start + i < buf.length; i++) {
      const t = i / sampleRate;
      const freq = f0 * (1 + 0.5 * Math.min(1, t / life));
      phase += (TWO_PI * freq) / sampleRate;
      buf[start + i] += amp * Math.sin(phase) * Math.exp(-t / life) * Math.min(1, i / 24);
    }
  }
}

function loopAndNormalise(raw: Float32Array, n: number, fade: number, peak: number): Float32Array {
  const out = raw.slice(0, n);
  for (let i = 0; i < fade; i++) {
    const k = i / fade;
    out[i] = out[i] * Math.sin((k * Math.PI) / 2) + raw[n + i] * Math.cos((k * Math.PI) / 2);
  }
  let m = 0;
  for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(out[i]));
  if (m > 0) for (let i = 0; i < n; i++) out[i] *= peak / m;
  return out;
}

/** A babbling brook: a soft rush of water with bubbling over it, about `seconds` long, looping. */
export function synthBrook(sampleRate: number, rng: Rng, seconds = 9): Float32Array {
  const fade = Math.floor(sampleRate * 1.2);
  const n = Math.floor(sampleRate * seconds);
  const total = n + fade;
  const swell = (t: number) => 0.7 + 0.3 * Math.sin((TWO_PI * t) / 3.1) * Math.sin((TWO_PI * t) / 4.7 + 1);
  const raw = bandNoise(sampleRate, rng, total, [{ f: 700, q: 0.5, g: 0.5 }, { f: 2200, q: 0.6, g: 0.35 }, { f: 4800, q: 0.8, g: 0.12 }], swell);
  addBubbles(raw, sampleRate, rng, Math.floor(seconds * 38), [380, 1500], 0.55);
  return loopAndNormalise(raw, n, fade, 0.5);
}
