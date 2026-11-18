/** Apply measured loudness corrections without changing the listener's music slider or increasing peaks. */
export function recordingGain(stem: string, corrections: Readonly<Record<string, number>>): number {
  const db = corrections[stem];
  return Number.isFinite(db) ? Math.min(1, 10 ** (db / 20)) : 1;
}
