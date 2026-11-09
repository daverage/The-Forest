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

export interface VoiceLine {
  id: string;
  theme: VoiceTheme;
  /** 1 = mild, 2 = harsher, 3 = only at the highest Distress. */
  level: 1 | 2 | 3;
  text: string;
}

const bank: Array<[VoiceTheme, 1 | 2 | 3, string[]]> = [
  ["doubt", 1, ["You're making it all up.", "Are you sure?", "Check again.", "You're a liar."]],
  ["whatif", 1, ["What if you did it wrong?", "What if it happens again?", "What if they find out?"]],
  ["worth", 2, ["You're worthless.", "You don't deserve nice things.", "You can't do anything right."]],
  ["rejection", 2, ["Everyone hates you.", "Nobody wants you here.", "They're only pretending to like you."]],
  ["guilt", 2, ["You are a terrible person.", "It's your fault.", "You ruin everything."]],
  ["hopelessness", 3, ["You'll never get out.", "It will always be like this."]],
];

export const VOICE_LINES: readonly VoiceLine[] = bank.flatMap(([theme, level, texts]) =>
  texts.map((text, i) => ({ id: `${theme}-${level}-${String(i + 1).padStart(2, "0")}`, theme, level, text })),
);
