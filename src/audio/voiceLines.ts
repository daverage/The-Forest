/**
 * Placeholder voice line bank (GDD: Audio design → Line bank).
 * The text is used only to give each synthetic whisper a speech-like rhythm
 * (and, later, for subtitles). Real recordings replace the audio in M5.
 *
 * Content rules (GDD: Voice script rules): nothing about suicide, self-harm,
 * methods, sexual content or violence towards named people. New lines must go
 * through clinical and lived-experience review before release.
 */
import type { VoiceTheme } from "../state/intensity";
import lines from "./voiceLines.json";

export interface VoiceLine {
  id: string;
  theme: VoiceTheme;
  /** 1 = mild, 2 = harsher, 3 = only at the highest Distress. */
  level: 1 | 2 | 3;
  text: string;
}

/** The line bank lives in voiceLines.json so the code and tools/make-whispers.py share one source of truth. */
export const VOICE_LINES: readonly VoiceLine[] = lines as VoiceLine[];
