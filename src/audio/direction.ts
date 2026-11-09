/**
 * Where a voice is, in words (GDD: Accessibility, subtitles "with a direction indicator" and mono audio "with a visual
 * cue for voice direction"), so deaf and hard-of-hearing players, and anyone listening in mono, still get the
 * "always behind you" feeling. Pure.
 */
export interface Direction {
  /** A short phrase for the screen. */
  label: string;
  /** A single arrow character for a compact cue. */
  arrow: string;
}

/**
 * `angle` is the voice's bearing relative to where the listener faces, in radians: 0 is straight ahead, positive is
 * to the right (the same convention the voice emitters use), and ±π is directly behind.
 */
export function describeDirection(angle: number): Direction {
  const twoPi = Math.PI * 2;
  let a = ((angle % twoPi) + twoPi) % twoPi; // 0 to 2π
  if (a > Math.PI) a -= twoPi; // -π to π
  const deg = (a * 180) / Math.PI;
  const abs = Math.abs(deg);
  if (abs <= 22.5) return { label: "ahead", arrow: "↑" };
  if (abs >= 157.5) return { label: "behind you", arrow: "↓" };
  const right = deg > 0;
  if (abs < 67.5) return right ? { label: "ahead, right", arrow: "↗" } : { label: "ahead, left", arrow: "↖" };
  if (abs <= 112.5) return right ? { label: "to your right", arrow: "→" } : { label: "to your left", arrow: "←" };
  return right ? { label: "behind, right", arrow: "↘" } : { label: "behind, left", arrow: "↙" };
}
