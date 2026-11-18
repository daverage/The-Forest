/** Which recordings each mode needs. The silent preview fetches no audio. */
export type AudioMode = "journey" | "anxiety" | "explore" | "preview";
export type AudioProgress = (stage: string, completed: number, total: number) => void;

export function suppliedForMode(mode: AudioMode, key: string): boolean {
  if (mode === "preview" || key.startsWith("water-")) return false; // brook loads separately in Explore
  if (key.startsWith("step-water-")) return mode === "explore";
  if (mode === "explore") return key === "wind" || key.startsWith("step-") || key.startsWith("bird-");
  return !key.startsWith("step-grass-") || mode === "journey";
}

export function ambienceForMode(mode: AudioMode, key: string): boolean {
  if (mode === "preview") return false;
  return mode !== "explore" || key === "wind";
}
