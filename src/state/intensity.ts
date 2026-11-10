/**
 * Intensity presets (GDD: Responsible design → Intensity settings).
 * These are caps: they limit what the directors may output, they never add.
 * "custom" starts from a preset and lets every field be overridden.
 */

export type PresetName = "gentle" | "standard" | "full";
/** The three presets, or the player's own mix of the same dials ("custom"). */
export type IntensityName = PresetName | "custom";

export type VoiceTheme = "worth" | "rejection" | "guilt" | "doubt" | "whatif" | "hopelessness" | "panic";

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
  /** Distress at which voices begin to overlap (one phrase at a time below it): later on Gentle, early on Full. */
  voiceOverlapFromDistress: number;
  /** Seconds before the first guide appears (or earlier if Distress passes the threshold in tuning). */
  guideFirstAppearSeconds: number;
  /** Seconds a guide waits after first appearing, before it moves off. */
  guideWaitSeconds: number;
  autoEase: boolean;
}

export const INTENSITY_PRESETS: Readonly<Record<PresetName, IntensitySettings>> = {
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
    voiceOverlapFromDistress: 60,
    guideFirstAppearSeconds: 45,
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
    voiceOverlapFromDistress: 42,
    guideFirstAppearSeconds: 45,
    guideWaitSeconds: 5,
    autoEase: false,
  },
  full: {
    voiceThemes: ["doubt", "whatif", "worth", "rejection", "guilt", "hopelessness", "panic"],
    maxVoices: 6,
    voiceCeilingDb: 0,
    maxHeartbeatBpm: 140,
    maxBlur: 0.6,
    maxStatic: 0.4,
    rhymeDistortion: 1,
    showWorstFearCard: true,
    escalationSpeed: 1.25,
    voiceOverlapFromDistress: 25,
    guideFirstAppearSeconds: 45,
    guideWaitSeconds: 5,
    autoEase: false,
  },
};

/** The player's own dials (GDD: Custom). Every value is limited to the range between "nothing" and Full, so Custom can never be harsher than Full. */
export interface CustomIntensity {
  /** 1 = the mildest voice lines (doubt, "what if"), 2 = adds worth, rejection and guilt, 3 = all. */
  voiceLevel: 1 | 2 | 3;
  maxVoices: number;
  voiceCeilingDb: number;
  maxHeartbeatBpm: number;
  maxBlur: number;
  maxStatic: number;
  rhymeDistortion: number;
  escalationSpeed: number;
}

/** The sliders: label, bounds and step, in the order they are shown. Bounds are the hard caps. */
export const CUSTOM_RANGES: Readonly<Record<Exclude<keyof CustomIntensity, "voiceLevel">, { min: number; max: number; step: number }>> = {
  maxVoices: { min: 1, max: 6, step: 1 },
  voiceCeilingDb: { min: -24, max: 0, step: 1 },
  maxHeartbeatBpm: { min: 70, max: 140, step: 5 },
  maxBlur: { min: 0, max: 0.6, step: 0.05 },
  maxStatic: { min: 0, max: 0.4, step: 0.05 },
  rhymeDistortion: { min: 0, max: 1, step: 0.05 },
  escalationSpeed: { min: 0.5, max: 1.25, step: 0.05 },
};

/** Where Custom starts from: Gentle's dials, so a first look at it is never rougher than the gentlest preset. */
export const DEFAULT_CUSTOM: CustomIntensity = {
  voiceLevel: 1,
  maxVoices: INTENSITY_PRESETS.gentle.maxVoices,
  voiceCeilingDb: INTENSITY_PRESETS.gentle.voiceCeilingDb,
  maxHeartbeatBpm: INTENSITY_PRESETS.gentle.maxHeartbeatBpm,
  maxBlur: INTENSITY_PRESETS.gentle.maxBlur,
  maxStatic: INTENSITY_PRESETS.gentle.maxStatic,
  rhymeDistortion: INTENSITY_PRESETS.gentle.rhymeDistortion,
  escalationSpeed: INTENSITY_PRESETS.gentle.escalationSpeed,
};

/** Anything stored or typed is clamped into range; missing or odd values fall back to the default. */
export function sanitizeCustom(raw: unknown): CustomIntensity {
  const r = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const out: CustomIntensity = { ...DEFAULT_CUSTOM };
  for (const key of Object.keys(CUSTOM_RANGES) as Array<keyof typeof CUSTOM_RANGES>) {
    const v = r[key];
    const { min, max } = CUSTOM_RANGES[key];
    if (typeof v === "number" && Number.isFinite(v)) out[key] = Math.min(max, Math.max(min, v));
  }
  if (r.voiceLevel === 1 || r.voiceLevel === 2 || r.voiceLevel === 3) out.voiceLevel = r.voiceLevel;
  return out;
}

/** Custom as the settings the directors read. Auto-ease stays on, and the worst-fear card follows the voice level. */
export function customToSettings(c: CustomIntensity): IntensitySettings {
  const themes = c.voiceLevel === 1 ? INTENSITY_PRESETS.gentle.voiceThemes : c.voiceLevel === 2 ? INTENSITY_PRESETS.standard.voiceThemes : INTENSITY_PRESETS.full.voiceThemes;
  return {
    voiceThemes: themes,
    maxVoices: c.maxVoices,
    voiceCeilingDb: c.voiceCeilingDb,
    maxHeartbeatBpm: c.maxHeartbeatBpm,
    maxBlur: c.maxBlur,
    maxStatic: c.maxStatic,
    rhymeDistortion: c.rhymeDistortion,
    showWorstFearCard: c.voiceLevel >= 2,
    escalationSpeed: c.escalationSpeed,
    voiceOverlapFromDistress: Math.round(60 - (c.escalationSpeed - 0.5) * (35 / 0.75)),
    guideFirstAppearSeconds: INTENSITY_PRESETS.gentle.guideFirstAppearSeconds,
    guideWaitSeconds: INTENSITY_PRESETS.gentle.guideWaitSeconds,
    autoEase: true,
  };
}

/** The settings for a named intensity; `custom` is the player's own dials. */
export function settingsFor(name: IntensityName, custom: CustomIntensity): IntensitySettings {
  return name === "custom" ? customToSettings(custom) : INTENSITY_PRESETS[name];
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
