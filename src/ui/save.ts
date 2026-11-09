/**
 * Progress through the phases, so someone who stops can come back (GDD: Accessibility, auto-save). Pure logic:
 * what is saved, how it is checked, and when it expires. It stores only how far the experience got, never anything
 * about the person. After an unfinished session the player returns to aftercare first, with "Continue" as a
 * secondary option (CLAUDE.md, non-negotiable 1).
 */
import type { IntensityName } from "../state/intensity";
import type { KeyValueStore } from "./settings";

export interface Progress {
  intensity: IntensityName;
  /** Guides that have arrived (0–3). */
  guides: number;
  /** 0–100. */
  light: number;
  /** 0–1. */
  harmony: number;
  /** "ended" once the person finished or ejected (so Continue is only offered for an unfinished session). */
  phase: "forest" | "edge" | "field";
  /** When it was saved (ms since 1970). */
  savedAt: number;
  /** True once the session finished or was ended on purpose in the meadow. */
  finished: boolean;
}

const KEY = "the-forest.progress.v1";
/** A saved session older than this is forgotten, and it is not offered. */
export const SAVE_LIFETIME_MS = 24 * 60 * 60 * 1000;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const INTENSITIES: IntensityName[] = ["gentle", "standard", "full", "custom"];

/** Validate anything read back (or built) into a Progress, or null if it can't be one. */
export function parseProgress(raw: unknown): Progress | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!INTENSITIES.includes(r.intensity as IntensityName)) return null;
  if (r.phase !== "forest" && r.phase !== "edge" && r.phase !== "field") return null;
  if (typeof r.savedAt !== "number" || !Number.isFinite(r.savedAt)) return null;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  return {
    intensity: r.intensity as IntensityName,
    guides: Math.round(clamp(n(r.guides), 0, 3)),
    light: clamp(n(r.light), 0, 100),
    harmony: clamp(n(r.harmony), 0, 1),
    phase: r.phase,
    savedAt: r.savedAt,
    finished: r.finished === true,
  };
}

export function saveProgress(store: KeyValueStore | null, p: Progress): void {
  try {
    store?.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage blocked: the visit just can't be resumed */
  }
}

export function loadProgress(store: KeyValueStore | null): Progress | null {
  try {
    const text = store?.getItem(KEY);
    return text ? parseProgress(JSON.parse(text)) : null;
  } catch {
    return null;
  }
}

/** Forget the save (used after finishing, and when the person says "start fresh"). */
export function clearProgress(store: (KeyValueStore & { removeItem?: (key: string) => void }) | null): void {
  try {
    if (store?.removeItem) store.removeItem(KEY);
    else store?.setItem(KEY, "");
  } catch {
    /* nothing to do */
  }
}

/** Only an unfinished, recent session is offered for Continue, and one that never got anywhere is not worth resuming. */
export function resumable(p: Progress | null, now: number): boolean {
  if (!p || p.finished) return false;
  if (now - p.savedAt > SAVE_LIFETIME_MS || now < p.savedAt) return false;
  return p.guides > 0 || p.light >= 5;
}
