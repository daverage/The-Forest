/**
 * Privacy-friendly analytics (owner's decision): counts only, no personal data. There are three events: someone began,
 * someone ejected, someone finished. Each carries only the intensity, how far they got and a rough time in minutes.
 * No cookies, no identifiers, no IP address handling on our side, nothing from the player's device. It is off unless a
 * collecting address is configured (`VITE_ANALYTICS_URL`), and it never runs if the browser says Do Not Track.
 */
import type { IntensityName } from "../state/intensity";

export type AnalyticsEvent =
  | { event: "started"; intensity: IntensityName }
  | { event: "ejected"; intensity: IntensityName; phase: "forest" | "edge" | "field"; minutes: number }
  | { event: "finished"; intensity: IntensityName; minutes: number };

/** Time is rounded to whole minutes and capped, so it is a rough count and never a fingerprint. */
export function bucketMinutes(seconds: number): number {
  if (!Number.isFinite(seconds) || seconds < 0) return 0;
  return Math.min(30, Math.round(seconds / 60));
}

/** Exactly the allowed fields and nothing else (so a stray property can never leak). */
export function toPayload(e: AnalyticsEvent): string {
  const clean: Record<string, unknown> = { event: e.event, intensity: e.intensity };
  if (e.event === "ejected") {
    clean.phase = e.phase;
    clean.minutes = bucketMinutes(e.minutes * 60);
  }
  if (e.event === "finished") clean.minutes = bucketMinutes(e.minutes * 60);
  return JSON.stringify(clean);
}

export interface AnalyticsEnv {
  endpoint: string | undefined;
  doNotTrack: string | null | undefined;
  send: (url: string, body: string) => void;
}

/** True only when a collecting address is set and the person has not asked not to be tracked. */
export function analyticsAllowed(env: Pick<AnalyticsEnv, "endpoint" | "doNotTrack">): boolean {
  if (!env.endpoint || !/^https:\/\//.test(env.endpoint)) return false;
  return env.doNotTrack !== "1" && env.doNotTrack !== "yes";
}

export function track(env: AnalyticsEnv, e: AnalyticsEvent): boolean {
  if (!analyticsAllowed(env)) return false;
  try {
    env.send(env.endpoint!, toPayload(e));
    return true;
  } catch {
    return false;
  }
}
