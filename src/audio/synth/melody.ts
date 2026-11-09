/**
 * Discordant nursery rhymes (GDD: Discordant nursery rhymes). A traditional public-domain
 * tune is rendered on a music box, in tune or going wrong in the ways the GDD lists: tape
 * wobble, winding down until it stalls, a semitone off the drone, slowed and pitched down,
 * reversed. In the meadow the same tune returns, in tune, on a plucked string.
 *
 * Only tunes that are certainly traditional are used. The audio itself is made here, so
 * there is no existing recording to license. Pure DSP, tested in Node.
 */
import type { Rng } from "../rng";

const TWO_PI = Math.PI * 2;

export interface Note {
  midi: number;
  beats: number;
}

/** Twinkle, Twinkle, Little Star (traditional; the tune is Ah! vous dirai-je, maman). */
export const TWINKLE: readonly Note[] = (() => {
  const C = 60, D = 62, E = 64, F = 65, G = 67, A = 69;
  const n = (midi: number, beats = 1): Note => ({ midi, beats });
  return [
    n(C), n(C), n(G), n(G), n(A), n(A), n(G, 2),
    n(F), n(F), n(E), n(E), n(D), n(D), n(C, 2),
    n(G), n(G), n(F), n(F), n(E), n(E), n(D, 2),
    n(G), n(G), n(F), n(F), n(E), n(E), n(D, 2),
    n(C), n(C), n(G), n(G), n(A), n(A), n(G, 2),
    n(F), n(F), n(E), n(E), n(D), n(D), n(C, 2),
  ];
})();

const mk = (midis: number[], beats: number[]): Note[] => midis.map((midi, i) => ({ midi, beats: beats[i] }));

/** London Bridge Is Falling Down (traditional English nursery rhyme, in C major). */
export const LONDON_BRIDGE: readonly Note[] = (() => {
  const C = 60, D = 62, E = 64, F = 65, G = 67, A = 69;
  const first = mk([G, A, G, F, E, F, G, D, E, F, E, F, G], [1.5, 0.5, 1, 1, 1, 1, 2, 1, 1, 2, 1, 1, 2]);
  const last = mk([G, A, G, F, E, F, G, D, G, E, C], [1.5, 0.5, 1, 1, 1, 1, 2, 1, 1, 1, 2]);
  return [...first, ...last];
})();

/** Row, Row, Row Your Boat (traditional; first printed 1852, so well out of copyright). */
export const ROW_BOAT: readonly Note[] = (() => {
  const C = 60, D = 62, E = 64, F = 65, G = 67, C5 = 72;
  const t = 1 / 3;
  return mk(
    [C, C, C, D, E, E, D, E, F, G, C5, C5, C5, G, G, G, E, E, E, C, C, C, G, F, E, D, C],
    [1, 1, 0.75, 0.25, 1, 0.75, 0.25, 0.75, 0.25, 2, t, t, t, t, t, t, t, t, t, t, t, t, 0.75, 0.25, 0.75, 0.25, 2],
  );
})();

export type Instrument = "musicBox" | "guitar";

export interface RenderOptions {
  instrument: Instrument;
  bpm: number;
  /** Semitones (the music box is also lifted an octave to sound like a music box). */
  transpose?: number;
  /** Random per-note detune, in cents (+/-). */
  detuneCents?: number;
  /** Tape wobble depth in cents, and its rate in Hz. */
  wobbleCents?: number;
  wobbleHz?: number;
  /** 0–1: tempo slows and pitch sags across the phrase, like a winding-down mechanism. */
  sag?: number;
  /** 0–1: the fraction of the tune after which the mechanism stalls and goes silent. */
  stallAt?: number;
  reverse?: boolean;
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** A step-wise renderer, so the app can build it a few notes at a time without freezing a phone. */
export interface MelodyRender {
  steps: number;
  step(i: number): void;
  finish(): Float32Array;
}

export function startMelody(tune: readonly Note[], sampleRate: number, opts: RenderOptions, rng: Rng): MelodyRender {
  const beat = 60 / opts.bpm;
  const sag = opts.sag ?? 0;
  const stall = opts.stallAt ?? 1;
  const lift = opts.instrument === "musicBox" ? 12 : 0;

  // Note start times, with the tempo stretching as the mechanism winds down.
  const starts: number[] = [];
  let t = 0.1;
  tune.forEach((note, i) => {
    starts.push(t);
    const progress = i / tune.length;
    t += note.beats * beat * (1 + sag * progress * 1.6);
  });
  const total = Math.ceil((t + 3.2) * sampleRate);
  const out = new Float32Array(total);

  const noteLimit = Math.max(1, Math.floor(tune.length * stall));
  const renderNote = (i: number) => {
    const note = tune[i];
    if (note.midi < 0) return; // a rest
    const progress = i / tune.length;
    const cents =
      (opts.detuneCents ? (rng() * 2 - 1) * opts.detuneCents : 0) - sag * progress * 320;
    const base = hz(note.midi + lift + (opts.transpose ?? 0) + cents / 100);
    const s0 = Math.floor(starts[i] * sampleRate);
    const ring = opts.instrument === "musicBox" ? 1.2 : 2.6;
    const len = Math.min(total - s0, Math.floor(ring * sampleRate));
    const wobble = opts.wobbleCents ?? 0;
    const wobbleHz = opts.wobbleHz ?? 0.7;

    if (opts.instrument === "musicBox") {
      // A struck metal comb tooth: two inharmonic partials with a quick, bell-like decay. (The pitch
      // wobble is updated every 64 samples, which is plenty and keeps this cheap on a phone.)
      const partials: Array<[number, number]> = [[1, 1], [2.43, 0.4]];
      for (const [ratio, amp] of partials) {
        let phase = 0;
        let mul = 1;
        const decay = 0.55 / Math.sqrt(ratio);
        for (let k = 0; k < len; k++) {
          const tt = k / sampleRate;
          if ((k & 63) === 0 && wobble) mul = 2 ** ((wobble * Math.sin(TWO_PI * wobbleHz * (starts[i] + tt))) / 1200);
          phase += (TWO_PI * base * ratio * mul) / sampleRate;
          out[s0 + k] += Math.sin(phase) * amp * Math.exp(-tt / decay) * Math.min(1, tt / 0.002) * 0.3;
        }
      }
    } else {
      // A plucked string (Karplus–Strong): noise burst into a damped delay line.
      const f = base * 2 ** ((wobble * Math.sin(TWO_PI * wobbleHz * starts[i])) / 1200);
      const period = Math.max(2, Math.round(sampleRate / f));
      const line = new Float32Array(period);
      for (let k = 0; k < period; k++) line[k] = (rng() * 2 - 1) * (1 - k / period) ** 0.5;
      let idx = 0;
      let prev = 0;
      for (let k = 0; k < len; k++) {
        const cur = line[idx];
        const next = 0.5 * (cur + prev) * 0.9965;
        line[idx] = next;
        prev = cur;
        idx = (idx + 1) % period;
        out[s0 + k] += next * 0.55 * Math.min(1, k / 40) * Math.exp(-k / (sampleRate * 3));
      }
    }
  };

  return {
    steps: noteLimit,
    step: renderNote,
    finish() {
      // Stalled mechanisms just stop; everything else gets a short fade at the end.
      let peak = 0;
      for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]));
      const gain = peak > 0 ? 0.55 / peak : 1;
      const fade = Math.floor(0.08 * sampleRate);
      for (let i = 0; i < out.length; i++) out[i] *= gain * Math.min(1, i / fade, (out.length - i) / fade);
      if (opts.reverse) out.reverse();
      return out;
    },
  };
}

/** Render a whole tune at once (tests and small jobs). */
export function renderMelody(tune: readonly Note[], sampleRate: number, opts: RenderOptions, rng: Rng): Float32Array {
  const r = startMelody(tune, sampleRate, opts, rng);
  for (let i = 0; i < r.steps; i++) r.step(i);
  return r.finish();
}

export type RhymeVariant = "inTune" | "wobble" | "winding" | "clash" | "lowSlow" | "reversed";

/** How each variant is rendered (music box unless the key is "guitar"). */
export const RHYME_RECIPES: Record<RhymeVariant, RenderOptions> = {
  inTune: { instrument: "musicBox", bpm: 96, detuneCents: 6 },
  wobble: { instrument: "musicBox", bpm: 92, detuneCents: 18, wobbleCents: 45, wobbleHz: 0.8 },
  winding: { instrument: "musicBox", bpm: 100, detuneCents: 14, sag: 0.9, stallAt: 0.8 },
  clash: { instrument: "musicBox", bpm: 96, transpose: 1, detuneCents: 25, wobbleCents: 25, wobbleHz: 1.1 },
  lowSlow: { instrument: "musicBox", bpm: 58, transpose: -7, detuneCents: 30, wobbleCents: 60, wobbleHz: 0.5, sag: 0.4 },
  reversed: { instrument: "musicBox", bpm: 90, detuneCents: 20, wobbleCents: 30, reverse: true },
};

/** The meadow's version: in tune, steady, on a plucked string. */
export const GUITAR_RECIPE: RenderOptions = { instrument: "guitar", bpm: 72, transpose: -12 };

/**
 * Which variant to play at this Distress (GDD table): in tune and faint when calm, then
 * wobbling and stalling, two keys at once, and finally slowed, low and reversed. The
 * intensity's distortion setting (0–1) scales how far it goes.
 */
export function rhymeVariantFor(distress: number, distortion: number, pick: number): RhymeVariant {
  const level = Math.min(100, Math.max(0, distress)) * Math.min(1, Math.max(0, distortion));
  if (level < 30) return "inTune";
  if (level < 60) return pick < 0.5 ? "wobble" : "winding";
  if (level < 85) return pick < 0.5 ? "clash" : "winding";
  return pick < 0.4 ? "lowSlow" : pick < 0.8 ? "reversed" : "clash";
}

export type RhymeTune = "twinkle" | "london" | "boat";

/**
 * The tunes that drift past, and which variants of each are built. Twinkle has all six; the
 * others have the four that matter most, to keep memory down on a phone (each variant is
 * 1.5 to 3 MB of audio). A variant a tune lacks falls back through `FALLBACKS`, then to Twinkle.
 */
export const RHYME_TUNES: Record<RhymeTune, { notes: readonly Note[]; variants: readonly RhymeVariant[] }> = {
  twinkle: { notes: TWINKLE, variants: ["inTune", "wobble", "winding", "clash", "lowSlow", "reversed"] },
  london: { notes: LONDON_BRIDGE, variants: ["inTune", "wobble", "winding", "lowSlow"] },
  boat: { notes: ROW_BOAT, variants: ["inTune", "wobble", "winding", "lowSlow"] },
};

const FALLBACKS: Record<RhymeVariant, readonly RhymeVariant[]> = {
  inTune: [],
  wobble: ["winding"],
  winding: ["wobble"],
  clash: ["wobble", "winding"],
  lowSlow: ["winding"],
  reversed: ["lowSlow", "winding"],
};

/** The variant this tune can actually play for a wanted one, or null if it can't stand in. */
export function variantFor(tune: RhymeTune, wanted: RhymeVariant): RhymeVariant | null {
  const have = RHYME_TUNES[tune].variants;
  if (have.includes(wanted)) return wanted;
  return FALLBACKS[wanted].find((v) => have.includes(v)) ?? null;
}

/** Pick which tune to play (0–1 pick), avoiding an immediate repeat of `last`. */
export function pickTune(pick: number, last: RhymeTune | null): RhymeTune {
  const all = Object.keys(RHYME_TUNES) as RhymeTune[];
  const options = all.filter((t) => t !== last);
  return options[Math.min(options.length - 1, Math.floor(pick * options.length))];
}
