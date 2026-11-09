/**
 * Babylon AudioV2 adapter for VoiceDirector (GDD: Audio design). Owns the
 * Voices bus, creates HRTF spatial sounds for each placeholder line (a dry and
 * an echoey "wet" take) and keeps them positioned around the listener.
 * Everything that decides WHAT plays lives in VoiceDirector.
 */
import { CreateAudioEngineAsync } from "@babylonjs/core/AudioV2/webAudio/webAudioEngine";
import type { AudioEngineV2 } from "@babylonjs/core/AudioV2/abstractAudio/audioEngineV2";
import type { AudioBus } from "@babylonjs/core/AudioV2/abstractAudio/audioBus";
import type { StaticSound } from "@babylonjs/core/AudioV2/abstractAudio/staticSound";
import type { Camera } from "@babylonjs/core/Cameras/camera";

import { VoiceDirector, emitterPosition, type Emitter, type Listener } from "./VoiceDirector";
import { synthWhisper } from "./whisper";
import { synthChime } from "./chime";
import { createRng } from "./rng";
import { VOICE_LINES, type VoiceLine } from "./voiceLines";
import type { IntensitySettings } from "../state/intensity";
import type { Tuning } from "../state/StateModel";

const dbToGain = (db: number) => 10 ** (db / 20);

export interface GuideAudio {
  x: number;
  y: number;
  z: number;
  alpha: number;
}

/** Per-frame inputs from the rest of the game. */
export interface AudioFrame {
  running?: boolean;
  /** Voices the deer has quietened. */
  voiceReduction?: number;
  guide?: GuideAudio | null;
}

export class AudioDirector {
  readonly voices: VoiceDirector;
  private engine!: AudioEngineV2;
  private ctx!: AudioContext;
  private voicesBus!: AudioBus;
  private readonly sounds = new Map<string, StaticSound>();
  private readonly durations = new Map<string, number>();
  private readonly playing = new Map<number, StaticSound>();
  private paused = false;
  private chime!: StaticSound;
  private chimeTimer = 0;
  private busGain = 1;
  private ceilingGain = 1;

  constructor(
    private intensity: IntensitySettings,
    private readonly tuning: Tuning,
    seed = Date.now(),
  ) {
    this.voices = new VoiceDirector(intensity, tuning, createRng(seed), (line, wet) =>
      this.durations.get(this.key(line, wet)) ?? 3,
    );
  }

  private key(line: VoiceLine, wet: boolean) {
    return `${line.id}:${wet ? "wet" : "dry"}`;
  }

  /** Must be called from a user gesture (the start button). */
  async init(camera: Camera): Promise<void> {
    // We own the AudioContext so we can synthesise buffers with its sample rate.
    this.ctx = new AudioContext({ latencyHint: "interactive" });
    this.engine = await CreateAudioEngineAsync({ audioContext: this.ctx, resumeOnInteraction: true });
    await this.engine.unlockAsync();
    this.engine.listener.attach(camera);

    this.ceilingGain = dbToGain(this.intensity.voiceCeilingDb);
    this.busGain = this.ceilingGain;
    this.voicesBus = await this.engine.createBusAsync("voices", { volume: this.busGain });
    const ctx = this.ctx;
    const guidesBus = await this.engine.createBusAsync("guides", { volume: this.tuning.audio.chimeVolume });
    const chimeSamples = synthChime(ctx.sampleRate);
    const chimeBuffer = ctx.createBuffer(1, chimeSamples.length, ctx.sampleRate);
    chimeBuffer.copyToChannel(chimeSamples as Float32Array<ArrayBuffer>, 0);
    this.chime = await this.engine.createSoundAsync("guide-chime", chimeBuffer, {
      spatialEnabled: true,
      spatialPanningModel: "HRTF",
      spatialDistanceModel: "inverse",
      spatialMinDistance: 2,
      spatialRolloffFactor: 0.5,
      maxInstances: 2,
      outBus: guidesBus,
    });
    const rng = createRng(12345);
    for (const line of VOICE_LINES) {
      for (const wet of [false, true]) {
        const samples = synthWhisper(line.text, ctx.sampleRate, rng, wet);
        const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
        buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
        const sound = await this.engine.createSoundAsync(`${line.id}-${wet ? "wet" : "dry"}`, buffer, {
          spatialEnabled: true,
          spatialPanningModel: "HRTF",
          spatialDistanceModel: "inverse",
          spatialMinDistance: 1,
          spatialRolloffFactor: 0.6,
          outBus: this.voicesBus,
        });
        this.sounds.set(this.key(line, wet), sound);
        this.durations.set(this.key(line, wet), buffer.duration);
      }
    }
  }

  setIntensity(settings: IntensitySettings): void {
    this.intensity = settings;
    this.voices.setIntensity(settings);
    // update() glides the bus to the new ceiling within a second or so (GDD: within 2 s).
    this.ceilingGain = dbToGain(settings.voiceCeilingDb);
  }

  /** Pause fades everything out within 300 ms, not a hard cut (GDD: Safety features). */
  setPaused(paused: boolean): void {
    this.paused = paused;
    const seconds = this.tuning.safety.pauseFadeMs / 1000;
    (this.engine.defaultMainBus ?? this.voicesBus).setVolume(paused ? 0 : 1, { duration: seconds });
  }

  /** Stops every voice and fades out (Eject). */
  stopAll(): void {
    this.setPaused(true);
    for (const s of this.playing.values()) s.stop();
    this.playing.clear();
  }

  update(dt: number, listener: Listener, distress: number, extras: AudioFrame = {}): void {
    if (this.paused) return;
    // Voices drop to about half volume while running, and glide rather than jump.
    const target = this.ceilingGain * (extras.running ? this.tuning.audio.runVoiceFactor : 1);
    this.busGain += (target - this.busGain) * (1 - Math.exp(-dt / this.tuning.audio.busSmoothSeconds));
    this.voicesBus.volume = this.busGain;

    this.updateGuideChime(dt, extras.guide ?? null);
    const { spawned, ended } = this.voices.update(dt, listener, distress, extras.voiceReduction ?? 0);
    for (const e of ended) this.playing.delete(e.id);
    for (const e of spawned) this.start(e, listener);
    for (const e of this.voices.emitters) {
      const sound = this.playing.get(e.id);
      if (!sound) continue;
      const p = emitterPosition(e, listener);
      sound.spatial.position.set(p.x, p.y, p.z);
    }
  }

  /** A soft chime from the guide, so players can find it by ear (spatial). */
  private updateGuideChime(dt: number, guide: GuideAudio | null): void {
    if (!guide || guide.alpha < 0.3) {
      this.chimeTimer = 0;
      return;
    }
    this.chime.spatial.position.set(guide.x, guide.y, guide.z);
    this.chimeTimer -= dt;
    if (this.chimeTimer <= 0) {
      this.chime.volume = guide.alpha;
      this.chime.play();
      this.chimeTimer = this.tuning.audio.chimeEverySeconds;
    }
  }

  private start(e: Emitter, listener: Listener): void {
    const sound = this.sounds.get(this.key(e.line, e.wet));
    if (!sound) return;
    const p = emitterPosition(e, listener);
    sound.spatial.position.set(p.x, p.y, p.z);
    sound.volume = e.volume;
    sound.play();
    this.playing.set(e.id, sound);
  }
}
