import { RecordedPlaylist } from "./RecordedPlaylist";
/**
 * The atmosphere (GDD: Audio design → Music stems, Heartbeat, Discordant nursery rhymes,
 * Ambience). Babylon adapter: it plays the placeholder beds and one-shots from `audio/synth`
 * and sets their levels from the pure mix (`audio/mix.ts`). All decisions about what is
 * audible live in the mix; this file only plays and schedules.
 *
 * Beds loop and glide to their targets (never faster than about 1.5 s). The heartbeat is a
 * scheduler, not a loop, so its rate can change beat by beat. Rhymes, creaks and the
 * meadow's guitar are spatial one-shots.
 */
import type { AudioEngineV2 } from "@babylonjs/core/AudioV2/abstractAudio/audioEngineV2";
import type { AudioBus } from "@babylonjs/core/AudioV2/abstractAudio/audioBus";
import type { StaticSound } from "@babylonjs/core/AudioV2/abstractAudio/staticSound";

import { atmosphereMix, type Mix, type MixInput } from "./mix";
import { loadAmbience } from "./ambienceFiles";
import { decodeAudioFile } from "./realVoices";
import { ambienceForMode, type AudioMode, type AudioProgress } from "./loading";
import { recordingGain } from "./levels";
import { createRng, type Rng } from "./rng";
import { synthRustle, synthTwig } from "./synth/presence";
import type { EventPacer } from "./pacer";
import { synthCreak, synthDrone, synthHeartbeat, synthPad, synthStrings, synthWind } from "./synth/beds";
import { guitarPhrase } from "./synth/meadow";
import { RHYME_RECIPES, RHYME_TUNES, pickTune, rhymeVariantFor, startMelody, variantFor, type RhymeTune, type RhymeVariant } from "./synth/melody";
import type { Tuning } from "../state/StateModel";
import type { Listener } from "./VoiceDirector";

/** Master mix multipliers (the tuning panel's "by ear" sliders; 1 = as designed). */
export interface MixGains {
  master: number;
  drone: number;
  strings: number;
  pad: number;
  wind: number;
  night: number;
  heartbeat: number;
  rhymes: number;
  creaks: number;
  /** The whispers (handled by AudioDirector). */
  whispers: number;
  /** How much echo the whispers get (AudioDirector). */
  echo: number;
}

export const DEFAULT_GAINS: MixGains = { master: 1, drone: 1, strings: 1, pad: 1, wind: 1, night: 1, heartbeat: 1, rhymes: 1, creaks: 1, whispers: 1, echo: 1 };

const tick = () => new Promise<void>((r) => setTimeout(r, 0));
const DEG = Math.PI / 180;
const between = (rng: Rng, [lo, hi]: readonly number[]) => lo + (hi - lo) * rng();

interface Bed {
  sound: StaticSound;
  current: number;
}

export class MusicDirector {
  private readonly rng = createRng(2024);
  private beds: Partial<Record<"drone" | "deep" | "strings" | "pad" | "wind" | "night" | "meadow", Bed>> = {};
  /** The meadow track (a recording of guitar), loaded when the way out opens. */
  private playlist: RecordedPlaylist | null = null;
  private stopped = false;
  private meadowRequested = false;
  private suppliedEnabled = false;
  private ctx!: AudioContext;
  private hopeLevel = 0;
  private voiceBedGain = 1;
  private meadowFallbackRequested = false;
  private readonly loads = new AbortController();
  /** How many recorded sound-effect files loaded (the rest are synthesised). */
  recordedFiles = 0;
  private beatDry!: StaticSound;
  private beatMuffled!: StaticSound;
  private beatTimer = 1;
  private skipNext = false;
  private readonly rhymes = new Map<string, StaticSound>(); // key: `${tune}/${variant}`
  private lastTune: RhymeTune | null = null;
  /** The meadow's guitar: accompanied phrases and the familiar tunes, with their lengths in seconds. */
  private meadowSounds: Array<{ sound: StaticSound; seconds: number; tune: boolean }> = [];
  private lastMeadow = -1;
  private creaks: StaticSound[] = [];
  /** Set by the AudioDirector: every one-off effect asks it for permission. */
  pacer: EventPacer | null = null;
  /** Small sounds for the feeling of being watched (rustles and twigs), and the ones sounding now. */
  private presenceSounds: StaticSound[] = [];
  private watched: Array<{ sound: StaticSound; bearing: number; until: number; stopping: boolean }> = [];
  /** The forest holding its breath: seconds into it (null when not), and the level the beds are held at. */
  private hushT: number | null = null;
  private hushLevel = 1;
  /** Cues for the subtitles: what just happened, and where (a bearing in radians). */
  readonly cues: Array<{ text: string; bearing: number | null }> = [];
  private rhymeTimer = 12;
  private creakTimer = 14;
  private guitarTimer = 2;
  private playing: Array<{ sound: StaticSound; angle: number; distance: number; drift: number; until: number; relative: boolean }> = [];
  private clock = 0;
  private musicBus!: AudioBus;
  private heartbeatBus!: AudioBus;
  private engine!: AudioEngineV2;
  /** The latest mix, for the tuning panel. */
  last: Mix | null = null;

  /** Which track of the playlist plays first (explore starts somewhere different each visit). */
  playlistStart = 0;

  constructor(
    private readonly tuning: Tuning,
    _mobile: boolean,
  ) {}

  /** Builds the beds and the heartbeat (a second or so); rhymes and the guitar build in the background. */
  async init(engine: AudioEngineV2, ctx: AudioContext, supplied: ReadonlyMap<string, AudioBuffer> = new Map(), options: { mode?: AudioMode; onProgress?: AudioProgress } = {}): Promise<void> {
    this.engine = engine;
    this.ctx = ctx;
    this.suppliedEnabled = supplied.size > 0;
    const a = this.tuning.atmosphere;
    this.musicBus = await engine.createBusAsync("music", { volume: a.musicVolume });
    this.heartbeatBus = await engine.createBusAsync("heartbeat", { volume: a.heartbeatVolume });
    const mode = options.mode ?? "journey";
    if (mode === "preview") return;

    // Beds and tunes are made at a lower rate (the browser resamples on playback): they hold no
    // detail above about 6 kHz, and it halves the work of building them on a phone.
    const sr = a.synthRate;
    const toBuffer = (samples: Float32Array, rate = sr) => {
      const buf = ctx.createBuffer(1, samples.length, rate);
      buf.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
      return buf;
    };
    // Recorded (CC0) sound effects where there are any; the synthesised ones otherwise.
    const amb = await loadAmbience(ctx, new URL("audio/amb/", document.baseURI).href, key => ambienceForMode(mode, key) && (key !== "wind" || !supplied.has("wind")), (done, total) => options.onProgress?.("Loading the atmosphere", done, total), this.loads.signal);
    if (this.stopped) return;
    this.recordedFiles = amb.size;
    const seconds = a.loopSeconds;
    // A recorded loop rarely ends where it starts (the night bed is louder at its tail than its head, and lossy files have edge noise),
    // which is heard as a soft thump every time it comes round. The tail is crossfaded onto the head so the loop is continuous.
    const looped = (b: AudioBuffer | undefined, fadeSeconds = 1.5): AudioBuffer | undefined => {
      if (!b) return b;
      return this.loopBuffer(b, fadeSeconds);
    };
    const loops: Array<["drone" | "strings" | "pad" | "wind", () => AudioBuffer]> = [
      ["drone", () => looped(amb.get("woodland-1"), 3) ?? toBuffer(synthDrone(sr, seconds))],
      ["strings", () => looped(supplied.get("dark-strings"), 3) ?? toBuffer(synthStrings(sr, seconds))],
      ["pad", () => toBuffer(synthPad(sr, seconds))],
      ["wind", () => looped(supplied.get("wind") ?? amb.get("wind")) ?? toBuffer(synthWind(sr, createRng(7), seconds))],
    ];
    for (const [name, make] of loops) {
      if (this.stopped) return;
      if (mode === "explore" && name !== "wind") continue;
      const sound = await engine.createSoundAsync(`bed-${name}`, make(), { loop: true, volume: 0, outBus: this.musicBus });
      sound.play();
      this.beds[name] = { sound, current: 0 };
      await tick(); // keep the page alive while the beds are built
    }
    if (mode === "explore") return;
    const deepBuf = looped(amb.get("woodland-2"), 3);
    if (deepBuf) {
      const sound = await engine.createSoundAsync("bed-deep", deepBuf, { loop: true, volume: 0, outBus: this.musicBus });
      sound.play();
      this.beds.deep = { sound, current: 0 };
    }
    const night = looped(amb.get("forest-night"), 3);
    if (night) {
      const sound = await engine.createSoundAsync("bed-night", night, { loop: true, volume: 0, outBus: this.musicBus });
      sound.play();
      this.beds.night = { sound, current: 0 };
    }

    this.beatDry = await engine.createSoundAsync("beat-dry", amb.get("heartbeat-dry") ?? toBuffer(synthHeartbeat(sr, false)), { outBus: this.heartbeatBus });
    this.beatMuffled = await engine.createSoundAsync("beat-muffled", amb.get("heartbeat-muffled") ?? toBuffer(synthHeartbeat(sr, true)), { outBus: this.heartbeatBus });
    const realCreak = amb.get("creak");
    if (realCreak) this.creaks.push(await engine.createSoundAsync("creak-real", realCreak, { ...this.spatial(), outBus: this.musicBus }));
    for (let i = 0; i < (realCreak ? 1 : 3); i++) {
      this.creaks.push(await engine.createSoundAsync(`creak-${i}`, toBuffer(synthCreak(sr, createRng(100 + i))), { ...this.spatial(), outBus: this.musicBus }));
    }
    // Small sounds for the feeling of being watched.
    const mk = async (name: string, samples: Float32Array) => engine.createSoundAsync(name, toBuffer(samples), { ...this.spatial(), outBus: this.musicBus });
    this.presenceSounds = [
      await mk("rustle-a", synthRustle(sr, createRng(301))),
      await mk("rustle-b", synthRustle(sr, createRng(302))),
      await mk("twig-a", synthTwig(sr, createRng(303))),
      await mk("twig-b", synthTwig(sr, createRng(304))),
    ];
    void this.buildRhymesInBackground(toBuffer).catch(() => undefined);
  }

  /**
   * A small sound a few metres away outside the field of view (a leaf, a twig), fixed in the world. If the player turns to face
   * it, it stops at once (see `update`), as if whatever made it had gone still. `bearing` is a world direction in radians.
   */
  presenceBehind(listener: Listener, relativeDeg: number, volume: number, distance: number): void {
    if (this.presenceSounds.length === 0) return;
    const sound = this.presenceSounds[Math.floor(this.rng() * this.presenceSounds.length)];
    const bearing = listener.yaw + relativeDeg * DEG;
    this.watched = this.watched.filter((w) => w.sound !== sound);
    this.playSpatial(sound, volume, distance, bearing / DEG, 0, false, 1);
    this.watched.push({ sound, bearing, until: this.clock + 1.4, stopping: false });
    this.cues.push({ text: sound === this.presenceSounds[2] || sound === this.presenceSounds[3] ? "a twig snaps" : "leaves rustle", bearing });
  }

  /** The forest holds its breath: the beds fall away, wait, and come back. */
  hush(): void {
    if (this.hushT === null) {
      this.hushT = 0;
      this.cues.push({ text: "the forest goes silent", bearing: null });
    }
  }

  private spatial() {
    // Atmosphere sits at the bottom of the 3D-sound budget (GDD: Mobile limits): simple panning.
    return {
      spatialEnabled: true,
      spatialPanningModel: "equalpower" as const,
      spatialDistanceModel: "inverse" as const,
      spatialMinDistance: 4,
      spatialRolloffFactor: 0.5,
    };
  }

  /** Render the rhyme variants a few notes at a time, so a phone never freezes. */
  private async buildRhymesInBackground(toBuffer: (s: Float32Array) => AudioBuffer): Promise<void> {
    const sr = this.tuning.atmosphere.synthRate;
    for (const tune of Object.keys(RHYME_TUNES) as RhymeTune[]) {
      for (const variant of RHYME_TUNES[tune].variants) {
        if (this.stopped) return;
        const job = startMelody(RHYME_TUNES[tune].notes, sr, RHYME_RECIPES[variant], createRng(31 + variant.length + tune.length));
        for (let i = 0; i < job.steps; i++) {
          if (this.stopped) return;
          job.step(i);
          if (i % 2 === 1) await tick();
        }
        this.rhymes.set(`${tune}/${variant}`, await this.engine.createSoundAsync(`rhyme-${tune}-${variant}`, toBuffer(job.finish()), { ...this.spatial(), outBus: this.musicBus }));
        await tick();
      }
    }
  }

  /** Only build the fallback guitar if every recording has failed, rather than competing with startup decoding. */
  private async buildMeadowFallback(): Promise<void> {
    const sr = this.tuning.atmosphere.synthRate;
    const m = this.tuning.atmosphere.meadow;
    for (let i = 0; i < m.phraseCount; i++) {
      if (this.stopped) return;
      const samples = guitarPhrase(sr, createRng(500 + i * 17), i);
      const buffer = this.ctx.createBuffer(1, samples.length, sr);
      buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
      const sound = await this.engine.createSoundAsync(`meadow-phrase-${i}`, buffer, { ...this.spatial(), outBus: this.musicBus });
      if (this.stopped) { sound.dispose(); return; }
      this.meadowSounds.push({ sound, seconds: samples.length / sr, tune: false });
      await tick();
    }
  }

  /** Fetch and decode the meadow track (a long recording, so only when the way out opens), then loop it with a crossfade. */
  private async loadTrack(index: number): Promise<{ sound: StaticSound; duration: number; gain: number } | null> {
    const canOgg = document.createElement("audio").canPlayType('audio/ogg; codecs="opus"') !== "";
    const stem = this.tuning.atmosphere.recordedPlaylist[index];
    const base = new URL(stem, document.baseURI).href;
    const formats = canOgg ? ["ogg", "mp4"] : ["mp4", "ogg"];
    let buffer: AudioBuffer | null = null;
    for (const format of formats) {
      const url = new URL(`${base}.${format}`);
      // An offline replay can start with a different random track. Skip uncached recordings quietly, then use an available one.
      if (navigator.onLine === false && typeof caches !== "undefined" && !(await caches.match(url.href))) continue;
      buffer = await decodeAudioFile(this.ctx, url, this.loads.signal);
      if (buffer || this.stopped) break;
    }
    if (!buffer) return null;
    if (this.stopped) return null;
    const sound = await this.engine.createSoundAsync(`meadow-track-${index}`, buffer, { volume: 0, outBus: this.musicBus });
    if (this.stopped) { sound.dispose(); return null; }
    return { sound, duration: buffer.duration, gain: recordingGain(stem, this.tuning.atmosphere.trackGainDb) };
  }

  private loopBuffer(b: AudioBuffer, seconds: number): AudioBuffer {
    const fade = Math.min(Math.floor(seconds * b.sampleRate), Math.floor(b.length / 3));
    const out = this.ctx.createBuffer(b.numberOfChannels, b.length - fade, b.sampleRate);
    for (let c = 0; c < b.numberOfChannels; c++) {
      const src = b.getChannelData(c), dst = out.getChannelData(c);
      dst.set(src.subarray(0, b.length - fade));
      for (let i = 0; i < fade; i++) {
        const t = (i / fade) * Math.PI / 2;
        dst[i] = src[i] * Math.sin(t) + src[b.length - fade + i] * Math.cos(t);
      }
    }
    return out;
  }

  private async loadMeadowBed(): Promise<void> {
    const base = new URL("audio/supplied/meadow-bed", document.baseURI).href;
    const buffer = (await decodeAudioFile(this.ctx, new URL(`${base}.ogg`), this.loads.signal)) ?? (await decodeAudioFile(this.ctx, new URL(`${base}.mp4`), this.loads.signal));
    if (!buffer || this.stopped) return;
    const sound = await this.engine.createSoundAsync("bed-meadow", this.loopBuffer(buffer, this.tuning.atmosphere.trackCrossfadeSeconds), { loop: true, volume: 0, outBus: this.musicBus });
    if (this.stopped) { sound.dispose(); return; }
    sound.play();
    this.beds.meadow = { sound, current: 0 };
  }

  /** A built rhyme for this tune and variant, standing in a near variant, or Twinkle's, if it isn't built yet. */
  private findRhyme(tune: RhymeTune, want: RhymeVariant): StaticSound | undefined {
    const v = variantFor(tune, want);
    return (v && this.rhymes.get(`${tune}/${v}`)) || this.rhymes.get(`twinkle/${variantFor("twinkle", want) ?? "inTune"}`) || this.rhymes.get("twinkle/inTune");
  }

  update(dt: number, input: MixInput, listener: Listener, distortion: number, gains: MixGains, voiceActive = false): void {
    const a = this.tuning.atmosphere;
    this.clock += dt;
    const mix = atmosphereMix(input, this.tuning);
    this.last = mix;

    // The forest holding its breath: the beds are held down for a few seconds, then let up again.
    const h = this.tuning.presence.hush;
    let hushTarget = 1;
    if (this.hushT !== null) {
      this.hushT += dt;
      if (this.hushT < h.downSeconds + h.holdSeconds) hushTarget = h.level;
      else if (this.hushT > h.downSeconds + h.holdSeconds + h.upSeconds) this.hushT = null;
    }
    const hushSeconds = hushTarget < 1 ? h.downSeconds : h.upSeconds;
    this.hushLevel += (hushTarget - this.hushLevel) * (1 - Math.exp(-dt / (hushSeconds / 3)));
    // A sound that was heard behind the player stops the moment they turn to face it.
    const turnedAt = this.tuning.presence.behind.turnedDeg * DEG;
    this.watched = this.watched.filter((w) => w.until > this.clock);
    for (const w of this.watched) {
      if (w.stopping) continue;
      const diff = Math.abs(Math.atan2(Math.sin(w.bearing - listener.yaw), Math.cos(w.bearing - listener.yaw)));
      if (diff < turnedAt) {
        w.stopping = true;
        const snd = w.sound as unknown as { setVolume?: (v: number, o?: { duration: number }) => void; stop: () => void };
        if (snd.setVolume) snd.setVolume(0, { duration: this.tuning.presence.behind.stopSeconds });
        window.setTimeout(() => snd.stop(), this.tuning.presence.behind.stopSeconds * 1000 + 60);
      }
    }
    // Happier sound blends in from the edge of the forest: the recorded guitar track is loaded the first time it is wanted.
    const hope = input.hope ?? 0;
    this.hopeLevel += (hope - this.hopeLevel) * (1 - Math.exp(-dt / (a.hopeTrackFadeSeconds / 3)));
    if (hope > 0.02) {
      this.playlist ??= new RecordedPlaylist(a.recordedPlaylist.length, a.trackCrossfadeSeconds, index => this.loadTrack(index), this.playlistStart, a.trackPreloadSeconds, () => this.ctx.currentTime);
      if (input.field > 0.02 && this.suppliedEnabled && !this.meadowRequested) {
        this.meadowRequested = true;
        void this.loadMeadowBed().catch(() => undefined);
      }
    }
    this.playlist?.update(dt, this.hopeLevel ** 1.5 * a.hopeTrackVolume * gains.pad * gains.master);
    if (this.playlist?.fallback && !this.meadowFallbackRequested) {
      this.meadowFallbackRequested = true;
      void this.buildMeadowFallback().catch(() => undefined);
    }
    // Make room for the words rather than defeating the voice-intensity ceiling with extra gain.
    const voiceTarget = voiceActive ? a.voiceBedDuck : 1;
    const voiceSeconds = voiceTarget < this.voiceBedGain ? a.voiceDuckAttackSeconds : a.voiceDuckReleaseSeconds;
    this.voiceBedGain += (voiceTarget - this.voiceBedGain) * (1 - Math.exp(-dt / voiceSeconds));
    // Beds glide to their targets.
    const k = 1 - Math.exp(-dt / a.stemSmoothSeconds);
    for (const name of ["drone", "deep", "strings", "pad", "wind", "night", "meadow"] as const) {
      const bed = this.beds[name];
      if (!bed) continue;
      // In the meadow the wind and the pad slowly swell and ease, so the bed never sits still.
      const m = a.meadow;
      // The wind and the pad never sit still: the pad swells and almost goes (deeply in the meadow, less in the forest).
      const padDepth = m.padSwellForest + (m.padSwell - m.padSwellForest) * input.field;
      const swell = name === "wind" ? 1 + m.windSwell * input.field * Math.sin((this.clock / m.windSwellSeconds) * 2 * Math.PI) : name === "pad" ? 1 - padDepth * (0.5 + 0.5 * Math.sin((this.clock / m.padSwellSeconds) * 2 * Math.PI)) : 1;
      const duck = name === "pad" ? 1 - a.hopePadDuck * this.hopeLevel : 1;
      const woods = name === "drone" || name === "deep" ? a.woodlandGain : 1;
      bed.current += ((name === "meadow" ? input.field * a.meadowBedVolume : mix[name]) * swell * duck * woods * (name === "meadow" ? 1 : this.voiceBedGain) * this.hushLevel * gains[name === "deep" ? "drone" : name === "meadow" ? "night" : name] * gains.master - bed.current) * k;
      bed.sound.volume = Math.max(0, bed.current);
    }

    this.updateHeartbeat(dt, mix, gains);
    this.updateOneShots(dt, mix, input, listener, distortion, gains);

    // Spatial one-shots drift slowly around the listener while they sound.
    this.playing = this.playing.filter((p) => p.until > this.clock);
    for (const p of this.playing) {
      p.angle += p.drift * dt;
      const base = p.relative ? listener.yaw : 0;
      p.sound.spatial.position.set(listener.x + Math.sin(base + p.angle) * p.distance, 1.6, listener.z + Math.cos(base + p.angle) * p.distance);
    }
  }

  /** What each bed is playing at now, and the music track (for the tuning panel: what is making that sound?). */
  levels(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [name, bed] of Object.entries(this.beds)) if (bed) out[name] = bed.current;
    out.music = this.hopeLevel;
    return out;
  }

  /** The heartbeat is scheduled beat by beat so its rate can follow Distress smoothly. */
  /** One soft heartbeat at the given level (0–1), for the Settings sample. */
  previewBeat(level: number): void {
    if (!this.beatDry || !this.beatMuffled) return;
    this.beatDry.volume = level * 0.6;
    this.beatMuffled.volume = level * 0.3;
    this.beatDry.play();
    this.beatMuffled.play();
  }

  private updateHeartbeat(dt: number, mix: Mix, gains: MixGains): void {
    if (!this.beatDry || !this.beatMuffled) return;
    this.beatTimer -= dt;
    if (this.beatTimer > 0) return;
    const gap = 60 / Math.max(40, mix.bpm);
    this.beatTimer = gap;
    if (mix.irregular) {
      // An occasional early or skipped beat (GDD: above Distress 80).
      const r = this.rng();
      if (this.skipNext) this.skipNext = false;
      else if (r < 0.1) this.beatTimer = gap * 0.55;
      else if (r < 0.18) {
        this.beatTimer = gap * 1.7;
        this.skipNext = false;
      }
    }
    const level = mix.heartbeat * gains.heartbeat * gains.master;
    if (level < 0.02) return;
    this.beatDry.volume = level * (1 - mix.heartbeatMuffle * 0.8);
    this.beatMuffled.volume = level * (0.35 + 0.65 * mix.heartbeatMuffle);
    this.beatDry.play();
    this.beatMuffled.play();
  }

  private updateOneShots(dt: number, mix: Mix, input: MixInput, listener: Listener, distortion: number, gains: MixGains): void {
    const a = this.tuning.atmosphere;
    const d = Math.min(1, input.distress / 100);

    // Nursery rhymes drift past, wrong in the ways the GDD lists (more wrong as Distress rises).
    this.rhymeTimer -= dt;
    if (mix.rhymesAllowed && this.rhymeTimer <= 0 && this.rhymes.size > 0 && this.pacer && !this.pacer.request("rhyme")) this.rhymeTimer = 4; // not yet: the pacer spaces the effects out
    else if (mix.rhymesAllowed && this.rhymeTimer <= 0 && this.rhymes.size > 0) {
      this.rhymeTimer = between(this.rng, a.rhymeEverySeconds) * (1 - 0.5 * d);
      const want = rhymeVariantFor(input.distress, distortion, this.rng());
      const tune = pickTune(this.rng(), this.lastTune);
      this.lastTune = tune;
      const sound = this.findRhyme(tune, want);
      if (sound) this.playSpatial(sound, a.rhymeVolume * mix.rhymeLevel * gains.rhymes * gains.master, between(this.rng, a.rhymeDistance), 120 + this.rng() * 120, 14, true);
      // At the top, a second rhyme in a different key plays over the first.
      if (input.distress >= 60 && this.rng() < 0.4) {
        const other = this.findRhyme(pickTune(this.rng(), tune), rhymeVariantFor(input.distress, distortion, this.rng() < 0.5 ? 0.9 : 0.1));
        if (other && other !== sound) this.playSpatial(other, a.rhymeVolume * 0.7 * mix.rhymeLevel * gains.rhymes * gains.master, between(this.rng, a.rhymeDistance), 100 + this.rng() * 160, 14, true);
      }
    }

    // Creaks and settling wood.
    this.creakTimer -= dt;
    if (mix.creaksAllowed && this.creakTimer <= 0 && this.creaks.length > 0 && this.pacer && !this.pacer.request("creak")) this.creakTimer = 4;
    else if (mix.creaksAllowed && this.creakTimer <= 0 && this.creaks.length > 0) {
      this.creakTimer = between(this.rng, a.creakEverySeconds);
      const s = this.creaks[Math.floor(this.rng() * this.creaks.length)];
      this.playSpatial(s, a.creakVolume * mix.creakLevel * gains.creaks * gains.master, 10 + this.rng() * 8, this.rng() * 360, 0, false);
    }

    // The payoff: in the meadow it is calm. Guitar phrases play one after another with rests between, and now and then a familiar tune
    // returns in tune. Never the same one twice running.
    this.guitarTimer -= dt;
    if (mix.guitarAllowed && (!this.playlist || this.playlist.fallback) && this.guitarTimer <= 0 && this.meadowSounds.length > 0) {
      const m = a.meadow;
      const wantTune = false; // no familiar tunes in the meadow: nothing that could sound like the anxious rhymes
      const pool = this.meadowSounds.map((x, i) => ({ x, i })).filter(({ x, i }) => x.tune === wantTune && i !== this.lastMeadow);
      const options = pool.length > 0 ? pool : this.meadowSounds.map((x, i) => ({ x, i })).filter(({ i }) => i !== this.lastMeadow);
      const choice = options[Math.floor(this.rng() * options.length)];
      this.lastMeadow = choice.i;
      this.guitarTimer = choice.x.seconds + between(this.rng, m.gapSeconds);
      this.playSpatial(choice.x.sound, m.phraseVolume * a.guitarVolume * 1.8 * gains.master, 4, -25 + this.rng() * 50, 0, true, choice.x.seconds);
      void listener;
    }
  }

  private playSpatial(sound: StaticSound, volume: number, distance: number, angleDeg: number, driftDeg: number, relative: boolean, seconds = 14): void {
    sound.volume = volume;
    sound.play();
    this.playing = this.playing.filter((p) => p.sound !== sound);
    this.playing.push({ sound, angle: angleDeg * DEG, distance, drift: (this.rng() < 0.5 ? -1 : 1) * driftDeg * DEG * 0.5, until: this.clock + (relative ? seconds : 2), relative });
  }

  /** Stop everything (Eject). */
  stopAll(): void {
    this.stopped = true;
    this.loads.abort();
    this.playlist?.dispose();
    for (const bed of Object.values(this.beds)) bed?.sound.stop();
    for (const s of [...this.rhymes.values(), ...this.creaks, ...this.presenceSounds, ...this.meadowSounds.map((m) => m.sound)]) s?.stop();
    this.playing = [];
  }
}
