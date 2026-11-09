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
  /** Seconds before the first guide appears (or earlier if Distress passes the threshold in tuning). */
  guideFirstAppearSeconds: number;
  /** Seconds a guide waits after first appearing, before it moves off. */
  guideWaitSeconds: number;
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
    guideFirstAppearSeconds: 120,
    guideWaitSeconds: 10,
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
    guideFirstAppearSeconds: 240,
    guideWaitSeconds: 5,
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
    guideFirstAppearSeconds: 240,
    guideWaitSeconds: 5,
    autoEase: false,
  },
};

export function customIntensity(
  base: IntensityName,
  overrides: Partial<IntensitySettings>,
): IntensitySettings {
  return { ...INTENSITY_PRESETS[base], ...overrides };
}

export type Platform = "mobile" | "desktop";

/**
 * Device limits on top of the chosen intensity. Phones cap simultaneous voices
 * (tuning `audio.maxVoicesMobile`) so the heartbeat, guides and rhymes keep room
 * in the mix and the HRTF budget. Never raises a value, only lowers it.
 */
export function capForPlatform(
  settings: IntensitySettings,
  platform: Platform,
  maxVoicesMobile: number,
): IntensitySettings {
  if (platform === "desktop") return settings;
  return { ...settings, maxVoices: Math.min(settings.maxVoices, maxVoicesMobile) };
}
