/**
 * Placeholder sound beds, made in code so the experience has atmosphere before any
 * recordings exist (GDD: Music stems, Ambience). Pure DSP on Float32Arrays, no Web Audio,
 * so it runs and is tested in Node. Real recordings replace these in the art and audio
 * pass (see docs/audio-plan.md); the mix rules and the names stay the same.
 *
 * Every loop is built from tones whose frequencies are snapped to a whole number of
 * cycles over the loop length, so it repeats with no click.
 */
import type { Rng } from "../rng";

const TWO_PI = Math.PI * 2;

/** Snap a frequency to a whole number of cycles over `seconds`, so the loop is seamless. */
export const snap = (f: number, seconds: number) => Math.max(1, Math.round(f * seconds)) / seconds;

function normalise(buf: Float32Array, peak: number): Float32Array {
  let m = 0;
  for (let i = 0; i < buf.length; i++) m = Math.max(m, Math.abs(buf[i]));
  if (m > 0) for (let i = 0; i < buf.length; i++) buf[i] *= peak / m;
  return buf;
}

/**
 * Stem 1: a low, dark drone that is always there in the forest. Sub-bass D with a fifth, and a
 * semitone clash (D# against D) that makes it quietly wrong, slowly beating.
 */
export function synthDrone(sampleRate: number, seconds = 12): Float32Array {
  const n = Math.floor(sampleRate * seconds);
  const out = new Float32Array(n);
  const partials: Array<[number, number, number]> = [
    [36.71, 1.0, 1], // D1
    [55.0, 0.55, 2], // A1
    [73.42, 0.5, 1], // D2
    [77.78, 0.38, 3], // D#2: the clash
    [110.0, 0.14, 2],
  ];
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    let v = 0;
    for (const [f, a, lfo] of partials) {
      const swell = 1 + 0.3 * Math.sin((TWO_PI * lfo * t) / seconds + f);
      v += Math.sin(TWO_PI * snap(f, seconds) * t) * a * swell;
    }
    out[i] = Math.tanh(v * 1.2); // a little saturation: darker, fuller
  }
  return normalise(out, 0.6);
}

/**
 * Stem 3: dissonant high strings, a bowed cluster a semitone apart (F, F#, G, G#), each a
 * slightly detuned pair with vibrato. It is the top of Distress; the rabbit removes it.
 */
export function synthStrings(sampleRate: number, seconds = 12): Float32Array {
  const n = Math.floor(sampleRate * seconds);
  const out = new Float32Array(n);
  const notes = [698.46, 739.99, 783.99, 830.61];
  const voices: Array<{ f: number; lfo: number; phase: number }> = [];
  notes.forEach((f, i) => {
    voices.push({ f: snap(f, seconds), lfo: 3 + i, phase: i * 1.3 });
    voices.push({ f: snap(f + 1.7, seconds), lfo: 4 + i, phase: i * 0.7 + 2 });
  });
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    let v = 0;
    for (const { f, lfo, phase } of voices) {
      const vib = 1 + 0.004 * Math.sin((TWO_PI * lfo * 2 * t) / seconds + phase);
      const swell = 0.6 + 0.4 * Math.sin((TWO_PI * lfo * t) / seconds + phase);
      // bowed: fundamental plus 2nd and 3rd harmonics falling away
      const ph = TWO_PI * f * vib * t;
      v += (Math.sin(ph) + 0.5 * Math.sin(2 * ph) + 0.25 * Math.sin(3 * ph)) * swell;
    }
    out[i] = v;
  }
  // Soften (one-pole low-pass), running the loop twice so the seam is continuous.
  const a = 1 - Math.exp((-TWO_PI * 2800) / sampleRate);
  let y = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      y += a * (out[i] - y);
      if (pass === 1) out[i] = y;
    }
  }
  return normalise(out, 0.5);
}

/**
 * Stem 4 and the meadow: a warm pad in D major (D, A, D, F#, A, D) with slow swell and a
 * gentle chorus. It comes in with Light and is the bed of the meadow.
 */
export function synthPad(sampleRate: number, seconds = 12): Float32Array {
  const n = Math.floor(sampleRate * seconds);
  const out = new Float32Array(n);
  const notes: Array<[number, number]> = [
    [146.83, 0.9], // D3
    [220.0, 0.7], // A3
    [293.66, 0.8], // D4
    [369.99, 0.55], // F#4
    [440.0, 0.4], // A4
    [587.33, 0.3], // D5
  ];
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    let v = 0;
    notes.forEach(([f, a], k) => {
      const swell = 0.7 + 0.3 * Math.sin((TWO_PI * (1 + (k % 3)) * t) / seconds + k);
      for (const detune of [-0.45, 0.45]) {
        const ph = TWO_PI * snap(f + detune, seconds) * t;
        v += (Math.sin(ph) + 0.18 * Math.sin(2 * ph)) * a * swell * 0.5;
      }
    });
    out[i] = v;
  }
  return normalise(out, 0.5);
}

/** A wind bed: band-passed noise that rises and falls, looped seamlessly by crossfading its tail onto its head. */
export function synthWind(sampleRate: number, rng: Rng, seconds = 12): Float32Array {
  const fade = Math.floor(sampleRate * 1.5);
  const n = Math.floor(sampleRate * seconds);
  const total = n + fade;
  const raw = new Float32Array(total);
  // Two state-variable band-pass filters (low rumble and a thinner whistle).
  const bands = [
    { w: 2 * Math.sin((Math.PI * 260) / sampleRate), q: 0.35, g: 1.0, lp: 0, bp: 0 },
    { w: 2 * Math.sin((Math.PI * 820) / sampleRate), q: 0.25, g: 0.6, lp: 0, bp: 0 },
  ];
  for (let i = 0; i < total; i++) {
    const t = i / sampleRate;
    const noise = rng() * 2 - 1;
    const gust = 0.55 + 0.45 * Math.sin((TWO_PI * 2 * t) / seconds) * Math.sin((TWO_PI * 3 * t) / seconds + 1);
    let v = 0;
    for (const b of bands) {
      b.lp += b.w * b.bp;
      const hp = noise - b.lp - b.q * b.bp;
      b.bp += b.w * hp;
      v += b.bp * b.g;
    }
    raw[i] = v * (0.4 + gust);
  }
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = raw[i];
  // Blend the overhang into the start so the end flows into the beginning.
  for (let i = 0; i < fade; i++) {
    const k = i / fade;
    out[i] = out[i] * Math.sin((k * Math.PI) / 2) + raw[n + i] * Math.cos((k * Math.PI) / 2);
  }
  return normalise(out, 0.5);
}

/** A single wooden creak: stick-slip on a falling tone through a narrow band, about a second long. */
export function synthCreak(sampleRate: number, rng: Rng): Float32Array {
  const seconds = 1.3;
  const n = Math.floor(sampleRate * seconds);
  const out = new Float32Array(n);
  let phase = 0;
  const w = 2 * Math.sin((Math.PI * (500 + rng() * 300)) / sampleRate);
  let lp = 0;
  let bp = 0;
  const slipHz = 22 + rng() * 14;
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const k = t / seconds;
    const f = 175 - 70 * k + 6 * Math.sin(TWO_PI * 7 * t); // falling, wavering
    phase += (TWO_PI * f) / sampleRate;
    const slip = Math.sin(TWO_PI * slipHz * t) > -0.2 ? 1 : 0.15; // stick-slip gating
    const saw = ((phase / TWO_PI) % 1) * 2 - 1;
    const src = saw * slip + (rng() * 2 - 1) * 0.15;
    lp += w * bp;
    const hp = src - lp - 0.3 * bp;
    bp += w * hp;
    const env = Math.sin(Math.PI * k) ** 1.4;
    out[i] = bp * env;
  }
  return normalise(out, 0.6);
}

/**
 * One heartbeat, "lub-dub" (GDD: Heartbeat). The muffled version is the same beat heard from
 * inside the head: only low frequencies, more sub-bass. The two are blended by Distress.
 */
export function synthHeartbeat(sampleRate: number, muffled: boolean): Float32Array {
  const seconds = 0.7;
  const n = Math.floor(sampleRate * seconds);
  const out = new Float32Array(n);
  const thump = (start: number, f0: number, f1: number, decay: number, amp: number) => {
    const s0 = Math.floor(start * sampleRate);
    let phase = 0;
    for (let i = 0; s0 + i < n; i++) {
      const t = i / sampleRate;
      const f = f1 + (f0 - f1) * Math.exp(-t / 0.05);
      phase += (TWO_PI * f) / sampleRate;
      const click = muffled ? 0 : Math.exp(-t / 0.004) * 0.35;
      out[s0 + i] += (Math.sin(phase) * Math.exp(-t / decay) + click * Math.sin(phase * 5)) * amp;
    }
  };
  thump(0, 78, 44, 0.07, 1.0); // lub
  thump(0.2, 66, 40, 0.06, 0.65); // dub
  if (muffled) {
    const a = 1 - Math.exp((-TWO_PI * 110) / sampleRate);
    let y = 0;
    for (let i = 0; i < n; i++) {
      y += a * (out[i] - y);
      out[i] = y * 1.6;
    }
  }
  return normalise(out, 0.85);
}
