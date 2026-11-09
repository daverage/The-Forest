/**
 * Placeholder bird chirps: short rising and falling sine sweeps, a few in a
 * row, like a robin at a distance. Pure DSP, tested in Node. Real birdsong
 * recordings (CC0 from Freesound) replace this in the art and audio pass.
 */
import type { Rng } from "./rng";

export function synthChirp(sampleRate: number, rng: Rng): Float32Array {
  const notes = 2 + Math.floor(rng() * 3);
  const noteLen = 0.11;
  const gap = 0.07;
  const total = Math.ceil((notes * (noteLen + gap) + 0.1) * sampleRate);
  const out = new Float32Array(total);
  let start = 0.03;
  for (let n = 0; n < notes; n++) {
    const f0 = 2200 + rng() * 1800;
    const f1 = f0 * (rng() < 0.5 ? 1.35 : 0.7);
    const len = Math.floor(noteLen * sampleRate);
    let phase = 0;
    const s0 = Math.floor(start * sampleRate);
    for (let i = 0; i < len && s0 + i < total; i++) {
      const k = i / len;
      const f = f0 + (f1 - f0) * k;
      phase += (2 * Math.PI * f) / sampleRate;
      out[s0 + i] = Math.sin(phase) * Math.sin(Math.PI * k) ** 0.8 * 0.35;
    }
    start += noteLen + gap;
  }
  return out;
}
