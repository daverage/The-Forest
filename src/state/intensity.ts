/**
 * Intensity presets (GDD: Responsible design → Intensity settings).
 * These are caps: they limit what the directors may output, they never add.
 * "custom" starts from a preset and lets every field be overridden.
 */

export type IntensityName = "gentle" | "standard" | "full";

export type VoiceTheme = "worth" | "rejection" | "guilt" | "doubt" | "whatif" | "hopelessness";

export interface IntensitySettings {
  voiceThemes: readonly VoiceTheme[];
  maxVoices: number;
  /** Voice bus ceiling in dB (0 = full). */
  voiceCeilingDb: number;
  maxHeartbeatBpm: number;
  /** 0–1 fraction of full effect. */
  maxBlur: number;
  maxStatic: number;
  /** 0 = in tune, 1 = full distortion. */
  rhymeDistortion: number;
  showWorstFearCard: boolean;
  escalationSpeed: number;
  guidesEarly: boolean;
  autoEase: boolean;
}

export const INTENSITY_PRESETS: Readonly<Record<IntensityName, IntensitySettings>> = {
  gentle: {
    voiceThemes: ["doubt", "whatif"],
    maxVoices: 2,
    voiceCeilingDb: -12,
    maxHeartbeatBpm: 100,
    maxBlur: 0.2,
    maxStatic: 0,
    rhymeDistortion: 0.33,
    showWorstFearCard: false,
    escalationSpeed: 0.5,
    guidesEarly: true,
    autoEase: true,
  },
  standard: {
    voiceThemes: ["doubt", "whatif", "worth", "rejection", "guilt"],
    maxVoices: 4,
    voiceCeilingDb: -6,
    maxHeartbeatBpm: 120,
    maxBlur: 0.4,
    maxStatic: 0.2,
    rhymeDistortion: 0.66,
    showWorstFearCard: true,
    escalationSpeed: 1,
    guidesEarly: false,
    autoEase: false,
  },
  full: {
    voiceThemes: ["doubt", "whatif", "worth", "rejection", "guilt", "hopelessness"],
    maxVoices: 6,
    voiceCeilingDb: 0,
    maxHeartbeatBpm: 140,
    maxBlur: 0.6,
    maxStatic: 0.4,
    rhymeDistortion: 1,
    showWorstFearCard: true,
    escalationSpeed: 1.25,
    guidesEarly: false,
    autoEase: false,
  },
};

export function customIntensity(
  base: IntensityName,
  overrides: Partial<IntensitySettings>,
): IntensitySettings {
  return { ...INTENSITY_PRESETS[base], ...overrides };
}
