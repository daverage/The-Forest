/**
 * Player settings (GDD: Controls, platforms and accessibility). Pure logic: defaults, clamping, loading and
 * saving through a small storage interface, so it is tested in Node and the page passes localStorage.
 * Nothing here is personal data: it stays on the device.
 */
export interface Settings {
  /** 0–1 each. Separate sliders for the voices, the music and the ambience (GDD: Accessibility). */
  volumeVoices: number;
  volumeMusic: number;
  volumeAmbience: number;
  volumeHeartbeat: number;
  /** One channel instead of two; voice direction is then shown on screen. */
  monoAudio: boolean;
  /** Voice subtitles with a direction indicator (off by default: they break the effect). */
  subtitles: boolean;
  /** "system" follows the device's reduce-motion setting; "on" and "off" override it. */
  reduceMotion: "system" | "on" | "off";
  /** Multiplier on how fast the view turns (0.5–2). Called "turning speed", never "sensitivity". */
  turningSpeed: number;
  /** Field of view in degrees (60–90). */
  fieldOfView: number;
  /** Guides wait longer and stay closer (on by default). */
  assistedFollow: boolean;
  /** Picture brightness multiplier (0.6–1.8), set with "adjust until this is only just visible". */
  brightness: number;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  volumeVoices: 1,
  volumeMusic: 1,
  volumeAmbience: 1,
  volumeHeartbeat: 1,
  monoAudio: false,
  subtitles: false,
  reduceMotion: "system",
  turningSpeed: 1,
  fieldOfView: 70,
  assistedFollow: true,
  brightness: 1,
};

/** Limits of the brightness setting (also the slider's range). */
export const BRIGHTNESS_RANGE = { min: 0.6, max: 1.8 } as const;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const num = (v: unknown, fallback: number, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? clamp(v, lo, hi) : fallback);
const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);

/** Make any value (from storage or a form) into valid settings: wrong types and out-of-range numbers fall back or are clamped. */
export function sanitize(raw: unknown): Settings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_SETTINGS;
  const reduce = r.reduceMotion;
  return {
    volumeVoices: num(r.volumeVoices, d.volumeVoices, 0, 1),
    volumeMusic: num(r.volumeMusic, d.volumeMusic, 0, 1),
    volumeAmbience: num(r.volumeAmbience, d.volumeAmbience, 0, 1),
    volumeHeartbeat: num(r.volumeHeartbeat, d.volumeHeartbeat, 0, 1),
    monoAudio: bool(r.monoAudio, d.monoAudio),
    subtitles: bool(r.subtitles, d.subtitles),
    reduceMotion: reduce === "on" || reduce === "off" || reduce === "system" ? reduce : d.reduceMotion,
    turningSpeed: num(r.turningSpeed, d.turningSpeed, 0.5, 2),
    fieldOfView: Math.round(num(r.fieldOfView, d.fieldOfView, 60, 90)),
    assistedFollow: bool(r.assistedFollow, d.assistedFollow),
    brightness: num(r.brightness, d.brightness, BRIGHTNESS_RANGE.min, BRIGHTNESS_RANGE.max),
  };
}

/** The part of the browser's storage that is used (so tests can pass a fake, and a blocked store never breaks the page). */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const KEY = "the-forest.settings.v1";

export function loadSettings(store: KeyValueStore | null): Settings {
  try {
    const text = store?.getItem(KEY);
    return sanitize(text ? JSON.parse(text) : null);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(store: KeyValueStore | null, settings: Settings): void {
  try {
    store?.setItem(KEY, JSON.stringify(sanitize(settings)));
  } catch {
    /* private mode or blocked storage: the settings simply last for this visit */
  }
}

/** Whether motion effects (blur, grain, sway, static, light shafts) should be off. */
export function motionReduced(settings: Settings, systemPrefersReduced: boolean): boolean {
  return settings.reduceMotion === "on" || (settings.reduceMotion === "system" && systemPrefersReduced);
}

/**
 * The multipliers the mixers use, from the sliders: voices scale the whispers and their echo; music scales the
 * drone, strings, pad and rhymes; ambience scales wind, the night bed and creaks; the heartbeat has its own.
 */
export function mixMultipliers(s: Settings) {
  return {
    whispers: s.volumeVoices,
    echo: s.volumeVoices,
    drone: s.volumeMusic,
    strings: s.volumeMusic,
    pad: s.volumeMusic,
    rhymes: s.volumeMusic,
    wind: s.volumeAmbience,
    night: s.volumeAmbience,
    creaks: s.volumeAmbience,
    heartbeat: s.volumeHeartbeat,
  };
}
