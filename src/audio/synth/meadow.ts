/**
 * The meadow's sound (GDD: Audio design, the field): calm and beautiful, and never the same twice running.
 * Pure DSP, tested in Node, like the rest of src/audio/synth.
 *
 *  - Guitar phrases: slow fingerpicked arpeggios over chord progressions in D major, with a few notes of
 *    a pentatonic tune on top, rendered with a plucked string and a soft room reverb.
 *  - Birdsong: several kinds of bird (warbler, thrush-like whistler, cuckoo-like two notes, a wren's trill,
 *    a dove's coo, a plain tweet), so the meadow does not sound like one bird repeating.
 */
import type { Rng } from "../rng";
import { startMelody, type Note } from "./melody";

const TWO_PI = Math.PI * 2;

// --- Chords -----------------------------------------------------------------------------------------
/** Chord tones as MIDI notes: [low root, low fifth, root, third, fifth, high root]. */
export const CHORDS: Record<string, readonly number[]> = {
  D: [50, 57, 62, 66, 69, 74],
  A: [45, 52, 57, 61, 64, 69],
  Bm: [47, 54, 59, 62, 66, 71],
  G: [43, 50, 55, 59, 62, 67],
  Em: [40, 47, 52, 55, 59, 64],
  "F#m": [42, 49, 54, 57, 61, 66],
};

/** Progressions (four chords each, one bar a chord). All stay in D major, so any can follow any. */
export const PROGRESSIONS: readonly (readonly string[])[] = [
  ["D", "A", "Bm", "G"],
  ["G", "D", "A", "D"],
  ["D", "Bm", "G", "A"],
  ["Bm", "G", "D", "A"],
  ["D", "F#m", "G", "A"],
  ["G", "A", "Bm", "D"],
];

/** Fingerpicking patterns: indices into a chord's tones, one eighth note each, eight to a bar. */
const PICKING: readonly (readonly number[])[] = [
  [0, 2, 3, 4, 3, 2, 3, 1],
  [0, 3, 4, 3, 2, 3, 4, 5],
  [0, 1, 2, 3, 4, 3, 2, 1],
  [0, 2, 4, 3, 5, 3, 4, 2],
];

/** Notes of the D major pentatonic (D E F# A B) over two octaves, for the tune on top. */
const PENTATONIC = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83];

/** The accompaniment: eight eighth notes a chord, four chords a phrase. */
export function accompaniment(progression: readonly string[], picking: readonly number[]): Note[] {
  const notes: Note[] = [];
  for (const name of progression) {
    const tones = CHORDS[name];
    for (const idx of picking) notes.push({ midi: tones[idx], beats: 0.5 });
  }
  return notes;
}

/** A gentle tune on top: a few pentatonic notes of one to three beats with rests between, filling the same sixteen beats. */
export function tune(rng: Rng, totalBeats = 16): Note[] {
  const notes: Note[] = [];
  let left = totalBeats;
  let at = 5 + Math.floor(rng() * 3);
  while (left > 0) {
    if (rng() < 0.28) {
      const rest = Math.min(left, 1 + Math.floor(rng() * 2));
      notes.push({ midi: -1, beats: rest });
      left -= rest;
      continue;
    }
    at = Math.max(1, Math.min(PENTATONIC.length - 1, at + Math.floor(rng() * 5) - 2)); // a small step either way
    const beats = Math.min(left, [1, 1.5, 2, 3][Math.floor(rng() * 4)]);
    notes.push({ midi: PENTATONIC[at], beats });
    left -= beats;
  }
  return notes;
}

// --- Reverb -----------------------------------------------------------------------------------------
/** A soft room: four parallel combs into two all-pass filters (Schroeder). `mix` is the wet share. */
export function reverb(input: Float32Array, sampleRate: number, mix = 0.35, seconds = 2.2): Float32Array {
  const tail = Math.floor(sampleRate * seconds);
  const n = input.length + tail;
  const dry = new Float32Array(n);
  dry.set(input);
  const wet = new Float32Array(n);
  for (const [ms, g] of [[29.7, 0.78], [37.1, 0.76], [41.1, 0.74], [43.7, 0.72]] as const) {
    const d = Math.floor((ms / 1000) * sampleRate);
    const buf = new Float32Array(d);
    let idx = 0;
    let damp = 0;
    for (let i = 0; i < n; i++) {
      const out = buf[idx];
      damp += (out - damp) * 0.35; // darkens each pass, like a soft room
      buf[idx] = dry[i] + damp * g;
      idx = (idx + 1) % d;
      wet[i] += out * 0.25;
    }
  }
  for (const [ms, g] of [[5.0, 0.7], [1.7, 0.7]] as const) {
    const d = Math.floor((ms / 1000) * sampleRate);
    const buf = new Float32Array(d);
    let idx = 0;
    for (let i = 0; i < n; i++) {
      const x = wet[i];
      const y = buf[idx];
      buf[idx] = x + y * g;
      wet[i] = y - x * g;
      idx = (idx + 1) % d;
    }
  }
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = dry[i] * (1 - mix * 0.5) + wet[i] * mix * 1.6;
  return out;
}

/** A finished phrase: accompaniment plus tune, reverberated, normalised, faded at the ends. */
export function guitarPhrase(sampleRate: number, rng: Rng, index: number): Float32Array {
  const progression = PROGRESSIONS[index % PROGRESSIONS.length];
  const picking = PICKING[Math.floor(rng() * PICKING.length)];
  const bpm = 60 + Math.floor(rng() * 10);
  const render = (notes: Note[], gain: number) => {
    const job = startMelody(notes, sampleRate, { instrument: "guitar", bpm, detuneCents: 3 }, rng);
    for (let i = 0; i < job.steps; i++) job.step(i);
    const out = job.finish();
    for (let i = 0; i < out.length; i++) out[i] *= gain;
    return out;
  };
  const a = render(accompaniment(progression, picking), 1);
  const t = render(tune(rng), 0.7);
  const mixed = new Float32Array(Math.max(a.length, t.length));
  for (let i = 0; i < a.length; i++) mixed[i] += a[i];
  for (let i = 0; i < t.length; i++) mixed[i] += t[i];
  const wet = reverb(mixed, sampleRate);
  let peak = 0;
  for (const v of wet) peak = Math.max(peak, Math.abs(v));
  const fade = Math.floor(0.4 * sampleRate);
  for (let i = 0; i < wet.length; i++) wet[i] *= (0.6 / (peak || 1)) * Math.min(1, i / (0.05 * sampleRate), (wet.length - i) / fade);
  return wet;
}

// --- Birds ------------------------------------------------------------------------------------------
export type BirdKind = "warble" | "whistle" | "cuckoo" | "trill" | "dove" | "tweet";
export const BIRD_KINDS: readonly BirdKind[] = ["warble", "whistle", "cuckoo", "trill", "dove", "tweet"];

/** How often each kind is heard (a relative weight): the easy, pretty ones most, the cuckoo and dove now and then. */
export const BIRD_WEIGHTS: Record<BirdKind, number> = { warble: 3, whistle: 3, tweet: 3, trill: 2, cuckoo: 1, dove: 1 };

/** Pick a kind by weight from a 0–1 value, never the same one twice running (`last`). */
export function pickBird(pick: number, last: BirdKind | null): BirdKind {
  const options = BIRD_KINDS.filter((k) => k !== last);
  const total = options.reduce((s, k) => s + BIRD_WEIGHTS[k], 0);
  let at = pick * total;
  for (const k of options) {
    at -= BIRD_WEIGHTS[k];
    if (at <= 0) return k;
  }
  return options[options.length - 1];
}

const env = (k: number, attack = 0.12) => (k < attack ? k / attack : 1) * Math.sin(Math.PI * Math.min(1, k)) ** 0.6;

export function synthBird(kind: BirdKind, sampleRate: number, rng: Rng): Float32Array {
  const seconds = { warble: 1.6, whistle: 2.4, cuckoo: 1.0, trill: 1.2, dove: 2.4, tweet: 0.9 }[kind];
  const out = new Float32Array(Math.ceil(seconds * sampleRate));
  const note = (start: number, len: number, f0: number, f1: number, amp: number, opts: { vibrato?: number; vibratoHz?: number; harmonic?: number; fm?: number } = {}) => {
    const s0 = Math.floor(start * sampleRate);
    const n = Math.floor(len * sampleRate);
    let phase = 0;
    for (let i = 0; i < n && s0 + i < out.length; i++) {
      const k = i / n;
      let f = f0 + (f1 - f0) * k;
      if (opts.vibrato) f *= 1 + opts.vibrato * Math.sin(TWO_PI * (opts.vibratoHz ?? 6) * (i / sampleRate));
      if (opts.fm) f *= 1 + opts.fm * Math.sin(TWO_PI * 90 * (i / sampleRate));
      phase += (TWO_PI * f) / sampleRate;
      const tone = Math.sin(phase) + (opts.harmonic ?? 0) * Math.sin(2 * phase);
      out[s0 + i] += tone * env(k) * amp;
    }
  };
  if (kind === "warble") {
    // A run of quick notes that wander, the way a warbler or robin sings.
    let t = 0.05;
    let f = 3000 + rng() * 1200;
    for (let i = 0; i < 14 + Math.floor(rng() * 6); i++) {
      f = Math.max(2200, Math.min(5200, f * (0.82 + rng() * 0.38)));
      const len = 0.05 + rng() * 0.05;
      note(t, len, f, f * (0.85 + rng() * 0.3), 0.3, { fm: 0.03 });
      t += len + 0.02 + rng() * 0.03;
    }
  } else if (kind === "whistle") {
    // A few slow, round, flute-like notes (a thrush or blackbird).
    let t = 0.1;
    let f = 1400 + rng() * 500;
    for (let i = 0; i < 3 + Math.floor(rng() * 2); i++) {
      const len = 0.3 + rng() * 0.25;
      const to = f * (0.8 + rng() * 0.5);
      note(t, len, f, to, 0.4, { vibrato: 0.012, vibratoHz: 5 + rng() * 2, harmonic: 0.15 });
      t += len + 0.12 + rng() * 0.15;
      f = Math.max(1100, Math.min(2300, to));
    }
  } else if (kind === "cuckoo") {
    note(0.05, 0.3, 700, 640, 0.45, { harmonic: 0.25 });
    note(0.45, 0.4, 560, 520, 0.45, { harmonic: 0.25 });
  } else if (kind === "trill") {
    // A rapid, bright, repeated note, like a wren.
    const f = 3300 + rng() * 700;
    for (let i = 0; i < 26; i++) note(0.05 + i * 0.038, 0.03, f, f * 1.03, 0.3 * (1 - i / 60));
  } else if (kind === "dove") {
    // Three or four low, soft coos.
    let t = 0.1;
    for (let i = 0; i < 3 + Math.floor(rng() * 2); i++) {
      note(t, 0.42, 420, 380, 0.4, { vibrato: 0.01, vibratoHz: 4, harmonic: 0.1 });
      t += 0.5;
    }
  } else {
    // A plain tweet or two.
    let t = 0.05;
    for (let i = 0; i < 2 + Math.floor(rng() * 2); i++) {
      const f = 3200 + rng() * 1800;
      note(t, 0.1, f, f * (rng() < 0.5 ? 1.3 : 0.75), 0.35);
      t += 0.19;
    }
  }
  // A little air round each bird, so it sounds like it is out in the open.
  const wet = reverb(out, sampleRate, 0.3, 0.9);
  let peak = 0;
  for (const v of wet) peak = Math.max(peak, Math.abs(v));
  const fade = Math.floor(0.05 * sampleRate);
  for (let i = 0; i < wet.length; i++) wet[i] *= (0.5 / (peak || 1)) * Math.min(1, i / fade, (wet.length - i) / (fade * 4));
  return wet;
}
