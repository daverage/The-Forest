/**
 * Placeholder whisper synthesiser. Pure DSP on Float32Arrays, no Web Audio, so
 * it runs (and is tested) in Node. It is NOT speech: shaped noise with
 * syllable-like bursts and a moving formant, whisper-like and genderless
 * because noise has no pitch. Real recordings replace it in M5.
 *
 * `wet` returns only the echo (a slapback of 80–120 ms and a dark 3 s reverb tail, as in the
 * GDD's "echoey" voice character), with no direct sound in it: the game plays it under the dry
 * take and sets how much of it you hear (see audio/echo.ts).
 */
import type { Rng } from "./rng";

export function syllableCount(text: string): number {
  const groups = text.toLowerCase().match(/[aeiouy]+/g);
  return Math.max(1, groups ? groups.length : 1);
}

export function synthWhisper(text: string, sampleRate: number, rng: Rng, wet: boolean): Float32Array {
  const syllables = syllableCount(text);
  const syllableLen = 0.17; // seconds
  const speechLen = syllables * syllableLen;
  const tail = wet ? 3 : 0.25;
  const total = Math.ceil((speechLen + tail + 0.5) * sampleRate);
  const out = new Float32Array(total);
  const lead = Math.floor(0.25 * sampleRate);

  // State-variable band-pass (two formants), noise driven.
  let lp1 = 0, bp1 = 0, lp2 = 0, bp2 = 0;
  const q = 0.18;
  for (let s = 0; s < syllables; s++) {
    const f1 = 350 + rng() * 450;
    const f2 = 1400 + rng() * 1400;
    const w1 = 2 * Math.sin((Math.PI * f1) / sampleRate);
    const w2 = 2 * Math.sin((Math.PI * f2) / sampleRate);
    const start = lead + Math.floor(s * syllableLen * sampleRate);
    const len = Math.floor(syllableLen * 0.8 * sampleRate);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((Math.PI * i) / len) ** 1.5;
      const n = rng() * 2 - 1;
      lp1 += w1 * bp1; const hp1 = n - lp1 - q * bp1; bp1 += w1 * hp1;
      lp2 += w2 * bp2; const hp2 = n - lp2 - q * bp2; bp2 += w2 * hp2;
      out[start + i] += (bp1 * 0.7 + bp2 * 0.5) * env * 0.5;
    }
  }

  if (wet) {
    const dry = Float32Array.from(out);
    const slap = Math.floor((0.08 + rng() * 0.04) * sampleRate);
    let lowpass = 0;
    out.fill(0); // the echo return has no direct sound in it
    for (let i = slap; i < total; i++) out[i] += dry[i - slap] * 0.45;
    // Dark reverb tail: sparse decaying comb taps through a one-pole low-pass.
    const taps = [0.19, 0.31, 0.47, 0.71, 1.03, 1.41, 1.87].map((t) => Math.floor(t * sampleRate));
    const tailBuf = new Float32Array(total);
    taps.forEach((d, k) => {
      const g = 0.4 * Math.exp(-k * 0.45);
      for (let i = d; i < total; i++) tailBuf[i] += dry[i - d] * g * (k % 2 ? -1 : 1);
    });
    for (let i = 0; i < total; i++) {
      lowpass += 0.12 * (tailBuf[i] - lowpass);
      out[i] += lowpass;
    }
  }

  // Fade the ends and normalise to a safe peak.
  let peak = 0;
  for (let i = 0; i < total; i++) peak = Math.max(peak, Math.abs(out[i]));
  const gain = peak > 0 ? 0.6 / peak : 1;
  const fade = Math.floor(0.05 * sampleRate);
  for (let i = 0; i < total; i++) {
    const edge = Math.min(1, i / fade, (total - i) / fade);
    out[i] *= gain * edge;
  }
  return out;
}
