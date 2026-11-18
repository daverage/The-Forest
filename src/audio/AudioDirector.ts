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
import { synthHeartbeat } from "./synth/beds";
import { synthChirp } from "./birdsong";
import { synthFootstep, type Surface } from "./synth/footsteps";
import { synthBrook } from "./synth/water";
import { EventPacer } from "./pacer";
import { BIRD_KINDS, pickBird, synthBird, type BirdKind } from "./synth/meadow";
import { MusicDirector, DEFAULT_GAINS, type MixGains } from "./MusicDirector";
import { loadAmbience } from "./ambienceFiles";
import { loadRealVoices } from "./realVoices";
import { reliefOf, type MixInput } from "./mix";
import { prepareVoiceBuffer } from "./voiceBuffer";
import { echoLevels } from "./echo";
import { suppliedForMode, type AudioMode, type AudioProgress } from "./loading";
import { createRng } from "./rng";
import { VOICE_LINES, type VoiceLine } from "./voiceLines";
import type { IntensitySettings } from "../state/intensity";
import type { GuideId, Tuning } from "../state/StateModel";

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
  /** The guides that are visible, by id, so each chimes from its own place. */
  guides?: Partial<Record<GuideId, GuideAudio>>;
  /** Seconds between bird chirps (fragments near the third guide, steady in the field); null for none. */
  birdEverySeconds?: number | null;
  /** True in and near the meadow: then the birds are the full, varied chorus rather than a few fragments. */
  birdChorus?: boolean;
  /** 0–1: how in step the guides are. Out of step their chimes are detuned and ragged; in step they ring as a chord. */
  harmony?: number;
  /** 0–1: when the player isn't following, chimes get louder, more frequent and carry further. */
  beacon?: number;
  /** How many guides are being followed (the pacer spaces the effects further apart for a helped player). */
  helped?: number;
  /** What the atmosphere needs to know (Distress, Light, the rabbit, harmony, the meadow). */
  atmosphere?: MixInput;
  /** Mix multipliers from the tuning panel. */
  gains?: Partial<MixGains>;
}

export class AudioDirector {
  readonly voices: VoiceDirector;
  private engine!: AudioEngineV2;
  private ctx!: AudioContext;
  private voicesBus!: AudioBus;
  /** How many voice files were loaded (the rest are synthesised). For the tuning panel. */
  realVoiceFiles = 0;
  private readonly previewBuffers: Partial<Record<'voices' | 'music' | 'ambience' | 'heartbeat', AudioBuffer>> = {};
  private previewSource: AudioBufferSourceNode | null = null;
  private previewGain: GainNode | null = null;
  private introClock = 0;
  private readonly sounds = new Map<string, StaticSound>();
  private readonly durations = new Map<string, number>();
  private readonly playing = new Map<number, StaticSound[]>();
  private paused = false;
  private mode: AudioMode = "journey";
  private stopped = false;
  private released = false;
  private readonly loads = new AbortController();
  private readonly chimes = new Map<GuideId, { sound: StaticSound; timer: number }>();
  private birds: StaticSound[] = [];
  /** The meadow's birds, one or two of each kind, so it sounds like many different birds. */
  private meadowBirds = new Map<BirdKind, StaticSound[]>();
  private lastBird: BirdKind | null = null;
  private guidesBus!: AudioBus;
  private ambienceBus!: AudioBus;
  /** Explore's brook: a looping sound placed each frame at the nearest bit of water (recorded; made in code if that fails). */
  private water: { brook: StaticSound } | null = null;
  /** The brook's volume now (for the tuning panel's "playing now"). */
  waterLevels = { brook: 0 };
  private readonly steps: Record<Surface, StaticSound[]> = { leaves: [], grass: [] };
  /** Steps in shallow water (explore's brook; supplied, two takes). None: wading sounds like walking on leaves. */
  private readonly waterSteps: StaticSound[] = [];
  /** The watcher's footsteps (the same leaf steps, placed in the world where it is) and its breathing. */
  private readonly followerSteps: StaticSound[] = [];
  private readonly breaths: StaticSound[] = [];
  private stepIndex = 0;
  private birdTimer = 0;
  private chimeClock = 0;
  /** The atmosphere: drone, strings, pad, wind, heartbeat, rhymes, creaks, guitar. */
  readonly music: MusicDirector;
  /** Restraint: every one-off effect (rhymes, creaks, the feeling of being watched) asks this first. */
  readonly pacer: EventPacer;
  private readonly birdRng = createRng(99);
  private busGain = 1;
  private ceilingGain = 1;

  constructor(
    private intensity: IntensitySettings,
    private readonly tuning: Tuning,
    private readonly mobile = false,
    seed = Date.now(),
  ) {
    this.music = new MusicDirector(tuning, mobile);
    this.pacer = new EventPacer(tuning);
    this.music.pacer = this.pacer;
    // A voice "lasts" as long as its words; its echo rings on after it.
    this.voices = new VoiceDirector(intensity, tuning, createRng(seed), (line) => this.durations.get(this.key(line, false)) ?? 3, VOICE_LINES, line => this.sounds.has(this.key(line, false)) && this.sounds.has(this.key(line, true)));
  }

  private key(line: VoiceLine, wet: boolean) {
    return `${line.id}:${wet ? "wet" : "dry"}`;
  }

  /** Must be called from a user gesture (the start button). */
  async init(camera: Camera, options: { mode?: AudioMode; onProgress?: AudioProgress } = {}): Promise<void> {
    this.mode = options.mode ?? "journey";
    const report = options.onProgress ?? (() => {});
    // We own the AudioContext so we can synthesise buffers with its sample rate.
    this.ctx = new AudioContext({ latencyHint: "playback" });
    this.engine = await CreateAudioEngineAsync({ audioContext: this.ctx, resumeOnInteraction: true });
    if (this.stopped) { this.releaseEngine(); return; }
    await this.engine.unlockAsync();
    this.engine.listener.attach(camera);

    const supplied = this.mode === "preview" ? new Map<string, AudioBuffer>() : await loadAmbience(this.ctx, new URL("audio/supplied/", document.baseURI).href, key => suppliedForMode(this.mode, key), (done, total) => report("Loading surrounding sounds", done, total), this.loads.signal);
    if (this.stopped) { this.releaseEngine(); return; }
    await this.music.init(this.engine, this.ctx, supplied, { mode: this.mode, onProgress: report });
    if (this.stopped) { this.releaseEngine(); return; }
    const beat = synthHeartbeat(this.ctx.sampleRate,false);
    const beatBuffer = this.ctx.createBuffer(1,beat.length,this.ctx.sampleRate);
    beatBuffer.copyToChannel(beat as Float32Array<ArrayBuffer>,0);
    this.previewBuffers.heartbeat = beatBuffer;
    this.ceilingGain = dbToGain(this.intensity.voiceCeilingDb);
    this.busGain = this.ceilingGain;
    this.voicesBus = await this.engine.createBusAsync("voices", { volume: this.busGain });
    const ctx = this.ctx;
    this.guidesBus = await this.engine.createBusAsync("guides", { volume: this.tuning.audio.chimeVolume });
    // One chime per guide, each a different pitch. On phones only the first guide's (the fox's) is
    // HRTF (the budget is shared; GDD: Mobile limits), the others use cheaper panning.
    // Together they make a D major chord (D6, A5, F#5) when the guides are in step.
    const pitches: Record<GuideId, number> = { rabbit: 1174.66, deer: 880, support: 739.99 };
    for (const id of this.mode === "journey" ? ["rabbit", "deer", "support"] as const : []) {
      const samples = synthChime(ctx.sampleRate, pitches[id]);
      const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
      if (id === 'support') this.previewBuffers.music = buffer;
      const sound = await this.engine.createSoundAsync(`chime-${id}`, buffer, {
        spatialEnabled: true,
        spatialPanningModel: this.mobile && id !== "support" ? "equalpower" : "HRTF",
        spatialDistanceModel: "inverse",
        spatialMinDistance: 2,
        spatialRolloffFactor: 0.5,
        maxInstances: 2,
        outBus: this.guidesBus,
      });
      this.chimes.set(id, { sound, timer: 0 });
    }

    // Birdsong: a handful of short chirps on an ambience bus (lowest HRTF priority: equal-power).
    const ambienceBus = (this.ambienceBus = await this.engine.createBusAsync("ambience", { volume: this.tuning.audio.birdVolume }));
    if (this.mode === "preview") { report("Sound preparation complete", 1, 1); return; }
    const birdRng = createRng(4242);
    for (let i = 0; i < 6; i++) {
      const samples = synthChirp(ctx.sampleRate, birdRng);
      const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
      if (i === 0) this.previewBuffers.ambience = buffer;
      this.birds.push(
        await this.engine.createSoundAsync(`bird-${i}`, buffer, {
          spatialEnabled: true,
          spatialPanningModel: "equalpower",
          spatialDistanceModel: "inverse",
          spatialMinDistance: 3,
          spatialRolloffFactor: 0.4,
          outBus: ambienceBus,
        }),
      );
    }
    // Recorded birds replace placeholders, without pretending to know the generated species.
    const birdBuffers = [...supplied].filter(([key]) => key.startsWith("bird-")).map(([, buffer]) => buffer);
    if (birdBuffers.length > 0) {
      this.previewBuffers.ambience = birdBuffers[0];
      for (const bird of this.birds) bird.dispose();
      this.birds = await Promise.all(birdBuffers.map((buffer, i) => this.engine.createSoundAsync(`recorded-bird-${i}`, buffer, {
        spatialEnabled: true, spatialPanningModel: "equalpower", spatialDistanceModel: "inverse", spatialMinDistance: 3, spatialRolloffFactor: 0.4, outBus: ambienceBus,
      })));
    }
    // Footsteps: separate cuts, so their rhythm always follows the player's movement.
    const stepRng = createRng(31337);
    for (const surface of ["leaves", "grass"] as const) {
      for (let i = 0; i < (supplied.has(`step-${surface}-0`) ? 8 : 4); i++) {
        const samples = synthFootstep(surface, ctx.sampleRate, stepRng);
        const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
        buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
        this.steps[surface].push(await this.engine.createSoundAsync(`step-${surface}-${i}`, supplied.get(`step-${surface}-${i}`) ?? buffer, { outBus: ambienceBus }));
        if (surface === "leaves" && i < 4) {
          this.followerSteps.push(await this.engine.createSoundAsync(`follower-step-${i}`, supplied.get(`step-${surface}-${i}`) ?? buffer, {
            spatialEnabled: true, spatialPanningModel: "equalpower", spatialDistanceModel: "inverse", spatialMinDistance: 3, spatialRolloffFactor: 0.4, outBus: ambienceBus,
          }));
        }
      }
    }
    for (let i = 0; supplied.has(`step-water-${i}`); i++) {
      this.waterSteps.push(await this.engine.createSoundAsync(`step-water-${i}`, supplied.get(`step-water-${i}`)!, { outBus: ambienceBus }));
    }
    // The watcher's breathing: a held breath and release (supplied); nothing is synthesised in its place.
    for (let i = 0; supplied.has(`breath-${i}`); i++) {
      this.breaths.push(await this.engine.createSoundAsync(`breath-${i}`, supplied.get(`breath-${i}`)!, {
        spatialEnabled: true, spatialPanningModel: "equalpower", spatialDistanceModel: "inverse", spatialMinDistance: 3, spatialRolloffFactor: 0.4, outBus: ambienceBus,
      }));
    }
    const meadowRng = createRng(909);
    for (const kind of BIRD_KINDS) {
      const list: StaticSound[] = [];
      for (let v = 0; v < 2; v++) {
        const samples = synthBird(kind, ctx.sampleRate, meadowRng);
        const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
        buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
        list.push(await this.engine.createSoundAsync(`meadow-${kind}-${v}`, buffer, { spatialEnabled: true, spatialPanningModel: "equalpower", spatialDistanceModel: "inverse", spatialMinDistance: 3, spatialRolloffFactor: 0.35, outBus: ambienceBus }));
      }
      if (birdBuffers.length > 0) {
        for (const bird of list) bird.dispose();
        this.meadowBirds.set(kind, this.birds);
      } else this.meadowBirds.set(kind, list);
    }
    // Recorded or generated voice files where there are any; the synthesised whisper otherwise.
    if (this.mode === "explore") { report("Sound preparation complete", 1, 1); return; }
    const early = VOICE_LINES.filter(line => line.level === 1);
    const earlyIds = new Set(early.map(line => line.id));
    const real = await loadRealVoices(this.ctx, new URL("audio/voices/", document.baseURI).href, (done, total) => report("Loading the first whispered voices", done, total), id => earlyIds.has(id), this.loads.signal);
    this.realVoiceFiles = real.size;
    await this.installVoices(real, early);
    report("Sound preparation complete", 1, 1);
    // The more intense phrases load during the introduction and the quiet opening. Selection only uses ready sounds.
    void this.loadLaterVoices(earlyIds).catch(() => undefined);
  }

  private async loadLaterVoices(earlyIds: ReadonlySet<string>): Promise<void> {
    if (this.stopped) return;
    const real = await loadRealVoices(this.ctx, new URL("audio/voices/", document.baseURI).href, undefined, id => !earlyIds.has(id), this.loads.signal);
    if (this.stopped) return;
    this.realVoiceFiles += real.size;
    await this.installVoices(real, VOICE_LINES.filter(line => !earlyIds.has(line.id)));
  }

  private async installVoices(real: Map<string, AudioBuffer>, lines: readonly VoiceLine[]): Promise<void> {
    const ctx = this.ctx;
    const rng = createRng(12345);
    for (const line of lines) {
      if (this.stopped) { this.releaseEngine(); return; }
      const dry = real.get(`${line.id}:dry`);
      if (dry) {
        const ready = prepareVoiceBuffer(ctx, dry, real.get(`${line.id}:wet`), this.tuning);
        real.set(`${line.id}:dry`, ready.dry);
        if (ready.wet) real.set(`${line.id}:wet`, ready.wet);
      }
      for (const wet of [false, true]) {
        let buffer = real.get(`${line.id}:${wet ? "wet" : "dry"}`);
        if (!buffer) {
          // The synthesised whisper is the harsher of the two, so a line that has to fall back to it is made quieter.
          const samples = synthWhisper(line.text, ctx.sampleRate, rng, wet).map((v) => v * this.tuning.audio.fallbackWhisperGain);
          buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
          buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
        }
        if (!wet && line.level === 1 && !this.previewBuffers.voices) this.previewBuffers.voices = buffer;
        const sound = await this.engine.createSoundAsync(`${line.id}-${wet ? "wet" : "dry"}`, buffer, {
          spatialEnabled: true,
          // The dry take is placed precisely (HRTF); the diffuse echo does not need it (budget: GDD Mobile limits).
          spatialPanningModel: wet ? "equalpower" : "HRTF",
          spatialDistanceModel: "inverse",
          spatialMinDistance: this.tuning.voices.spatialMinDistance,
          spatialRolloffFactor: this.tuning.voices.spatialRolloff,
          outBus: this.voicesBus,
        });
        if (this.stopped) { sound.dispose(); return; }
        this.sounds.set(this.key(line, wet), sound);
        this.durations.set(this.key(line, wet), buffer.duration);
      }
    }
  }

  /** The player's volume sliders for the music (the guides' chimes) and the ambience (birds and footsteps). Voices and the rest go through the mix gains. */
  setVolumes(music: number, ambience: number): void {
    this.guidesBus?.setVolume(this.tuning.audio.chimeVolume * music);
    this.ambienceBus?.setVolume(this.tuning.audio.birdVolume * ambience);
  }

  /** Mono audio: one channel instead of two. Where a voice is can then be seen on screen instead (subtitles and direction). */
  setMono(on: boolean): void {
    try {
      this.ctx.destination.channelCount = on ? 1 : Math.min(2, this.ctx.destination.maxChannelCount || 2);
    } catch {
      /* some browsers keep the destination fixed; mono is then simply not applied */
    }
  }

  setIntensity(settings: IntensitySettings): void {
    this.intensity = settings;
    const removed = this.voices.setIntensity(settings);
    const retire = new Set(removed.map(e => e.line.id));
    for (const line of VOICE_LINES) if (!settings.voiceThemes.includes(line.theme)) retire.add(line.id);
    // Include echo tails whose dry emitter already ended. Schedule stops on the audio clock,
    // so the two-second promise also holds while the render loop is paused.
    const duration = this.tuning.safety.pauseFadeMs / 1000;
    for (const line of VOICE_LINES) if (retire.has(line.id)) {
      for (const wet of [false, true]) {
        const sound = this.sounds.get(this.key(line, wet));
        sound?.setVolume(0, { duration });
        sound?.stop({ waitTime: duration });
      }
    }
    for (const e of removed) this.playing.delete(e.id);
    // update() glides the bus to the new ceiling within a second or so (GDD: within 2 s).
    this.ceilingGain = dbToGain(settings.voiceCeilingDb);
    this.busGain = Math.min(this.busGain, this.ceilingGain);
    this.voicesBus?.setVolume(this.busGain, { duration: this.tuning.safety.pauseFadeMs / 1000 });
  }

  /** Pause fades everything out within 300 ms, not a hard cut (GDD: Safety features). */
  setPaused(paused: boolean): void {
    this.paused = paused;
    const seconds = this.tuning.safety.pauseFadeMs / 1000;
    (this.engine?.defaultMainBus ?? this.voicesBus)?.setVolume(paused ? 0 : 1, { duration: seconds });
  }

  /**
   * A short sample for the Settings screen, which is open while the experience is paused (and so silent): lets the sound
   * come back for about two seconds so the player can hear what a slider does. Uses the volumes already applied.
   */
  preview(kind: "voices" | "music" | "ambience" | "heartbeat", level: number): void {
    this.stopPreview();
    const buffer = this.previewBuffers[kind];
    if (!buffer || level <= 0) return;
    // Isolated from the paused experience: a sample must never unmute the forest.
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    const p = this.tuning.audio.preview;
    const volume = kind === 'voices' ? Math.min(this.ceilingGain,p.voiceGain * level)
      : kind === 'music' ? this.tuning.audio.chimeVolume * level
      : kind === 'ambience' ? this.tuning.audio.birdVolume * level : this.tuning.atmosphere.heartbeatVolume * level;
    source.buffer = buffer;
    source.connect(gain); gain.connect(this.ctx.destination);
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(volume,now+p.fadeSeconds);
    gain.gain.setValueAtTime(volume,now+p.seconds-p.fadeSeconds);
    gain.gain.linearRampToValueAtTime(0,now+p.seconds);
    source.onended = () => { source.disconnect(); gain.disconnect(); if (this.previewSource === source) { this.previewSource = null; this.previewGain = null; } };
    this.previewSource = source; this.previewGain = gain;
    source.start(); source.stop(now+p.seconds);
  }

  stopPreview(): void {
    if (!this.previewSource) return;
    const source = this.previewSource, gain = this.previewGain;
    this.previewSource = null; this.previewGain = null;
    const now = this.ctx.currentTime;
    gain?.gain.cancelScheduledValues(now);
    gain?.gain.setValueAtTime(gain.gain.value,now);
    gain?.gain.linearRampToValueAtTime(0,now+this.tuning.audio.preview.fadeSeconds);
    source.stop(now+this.tuning.audio.preview.fadeSeconds);
  }

  /** Stops every voice and fades out (Eject). */
  /** Explore: start the brook (silent until `setWater` places it and gives it a volume). */
  async enableWater(): Promise<void> {
    if (this.water || !this.engine) return;
    const rng = createRng(4711);
    // The brook: the supplied recording (four takes of gentle water, one long seamless loop) when it loads; otherwise made in code.
    const recorded = await loadAmbience(this.ctx, new URL("audio/supplied/", document.baseURI).href, (key) => key === "water-brook", undefined, this.loads.signal).catch(() => new Map<string, AudioBuffer>());
    if (this.stopped) return;
    const make = async (name: string, samples: Float32Array | AudioBuffer) => {
      let buffer: AudioBuffer;
      if (samples instanceof Float32Array) {
        buffer = this.ctx.createBuffer(1, samples.length, this.ctx.sampleRate);
        buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
      } else buffer = samples;
      const sound = await this.engine.createSoundAsync(name, buffer, {
        loop: true, volume: 0, spatialEnabled: true, spatialPanningModel: "equalpower", spatialDistanceModel: "inverse", spatialMinDistance: 4, spatialRolloffFactor: 0.5, outBus: this.ambienceBus,
      });
      sound.play();
      return sound;
    };
    this.water = { brook: await make("brook", recorded.get("water-brook") ?? synthBrook(this.ctx.sampleRate, rng)) };
  }

  /** Every frame in explore: where the nearest bit of brook is, and how loud it should be (0 when out of hearing). */
  setWater(brook: { x: number; z: number; volume: number }): void {
    // Gentle at the start: it waits, then fades in slowly, so the brook never arrives before the music.
    const st = this.tuning.explore.stream;
    const k = Math.min(1, Math.max(0, (this.introClock - st.brookDelaySeconds) / st.brookFadeInSeconds));
    const volume = brook.volume * k * k * (3 - 2 * k);
    this.waterLevels = { brook: volume };
    if (!this.water) return;
    this.water.brook.spatial.position.set(brook.x, 0, brook.z);
    this.water.brook.volume = volume;
  }

  stopAll(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.loads.abort();
    this.stopPreview();
    this.water?.brook.stop();
    this.setPaused(true);
    this.music.stopAll();
    for (const s of this.sounds.values()) s.stop(); // including any echo still ringing
    this.playing.clear();
    window.setTimeout(() => this.releaseEngine(), this.tuning.safety.pauseFadeMs);
  }

  private releaseEngine(): void {
    if (!this.engine || this.released) return;
    this.released = true;
    this.engine?.dispose?.();
    const closing = this.ctx?.close?.();
    void closing?.catch(() => undefined);
  }

  update(dt: number, listener: Listener, distress: number, extras: AudioFrame = {}): void {
    if (this.paused) return;
    this.pacer.update(dt);
    this.pacer.setContext(distress, extras.helped ?? 0, this.intensity.escalationSpeed);
    // Voices drop to about half volume while running, and glide rather than jump.
    // A little headroom when many whispers layer up, so they stay intense without clipping.
    const crowd = 1 / Math.sqrt(Math.max(1, this.voices.emitters.length / 2));
    // Nature comes in first, over a few seconds. The fear elements (drone, strings, heartbeat, voices, rhymes, creaks) wait out the
    // orientation seconds and then build slowly (the heartbeat later and slower still).
    this.introClock += dt;
    const o = this.tuning.orientation;
    const intro = Math.min(1, this.introClock / this.tuning.atmosphere.introSeconds);
    const introEase = intro * intro * (3 - 2 * intro);
    const dreadT = Math.min(1, Math.max(0, (this.introClock - o.seconds) / o.dreadRampSeconds));
    const dread = dreadT * dreadT * (3 - 2 * dreadT);
    const gains = { ...DEFAULT_GAINS, ...extras.gains };
    gains.master *= introEase;
    for (const k of ["drone", "strings", "echo", "rhymes", "creaks"] as const) gains[k] *= dread;
    // A short phrase cannot fade in over the 25-second atmosphere ramp: its words
    // would finish before becoming audible. The bus glides up after orientation,
    // ahead of the first phrase; distance, intensity and the slider still apply.
    gains.whispers *= this.introClock > o.seconds ? 1 : 0;
    gains.heartbeat *= dread * dread;
    // The whispers lose their grip as Light and harmony rise (the deer also quietens them separately).
    const relief = extras.atmosphere ? reliefOf(extras.atmosphere.light, extras.atmosphere.harmony, this.tuning) : 0;
    const target = Math.min(this.ceilingGain, this.ceilingGain * crowd * gains.whispers * gains.master * (1 - this.tuning.atmosphere.whisperRelief * relief) * this.tuning.audio.voiceMakeup * (extras.running ? this.tuning.audio.runVoiceFactor : 1));
    this.busGain += (target - this.busGain) * (1 - Math.exp(-dt / this.tuning.audio.busSmoothSeconds));
    this.voicesBus.volume = Math.min(this.ceilingGain, this.busGain);

    // No chimes in the meadow: the guides are resting there and the birds and guitar carry the sound.
    this.updateGuideChimes(dt, extras.birdChorus ? {} : extras.guides ?? {}, extras.harmony ?? 0, extras.beacon ?? 0);
    this.updateBirds(dt, listener, extras.birdEverySeconds ?? null, extras.birdChorus ?? false);
    const { spawned, ended } = this.voices.update(dt, listener, dread > 0.02 ? distress : 0, (extras.voiceReduction ?? 0) + Math.floor(relief * 2));
    for (const e of ended) this.playing.delete(e.id);
    for (const e of spawned) this.start(e, listener, distress, gains.echo);
    if (extras.atmosphere) this.music.update(dt, extras.atmosphere, listener, this.intensity.rhymeDistortion, gains, gains.whispers > 0 && this.voices.emitters.length > 0);
    for (const e of this.voices.emitters) {
      const layers = this.playing.get(e.id);
      if (!layers) continue;
      const p = emitterPosition(e, listener);
      for (const sound of layers) sound.spatial.position.set(p.x, p.y, p.z);
    }
  }

  /**
   * Soft chimes from each visible guide, so players can find them by ear (spatial).
   * Out of step they are slightly detuned and ring at their own times; as harmony
   * rises they come into tune, and past a threshold they ring together as an arpeggio.
   */
  private updateGuideChimes(dt: number, guides: Partial<Record<GuideId, GuideAudio>>, harmony: number, beacon: number): void {
    const a = this.tuning.audio;
    const detune: Record<GuideId, number> = { rabbit: 1, deer: -1, support: 0.6 };
    const order: GuideId[] = ["rabbit", "deer", "support"];
    const arpeggio = harmony >= a.chimeArpeggioHarmony;
    const prev = this.chimeClock % a.chimeCycleSeconds;
    this.chimeClock += dt;
    const now = this.chimeClock % a.chimeCycleSeconds;

    for (const [id, c] of this.chimes) {
      const g = guides[id];
      if (!g || g.alpha < 0.3) {
        c.timer = 0;
        continue;
      }
      c.sound.spatial.position.set(g.x, g.y, g.z);
      // The beacon makes them carry further, so they can be heard (and located) from afar.
      c.sound.spatial.rolloffFactor = 0.5 + (this.tuning.beacon.rolloffAtFull - 0.5) * beacon;
      c.sound.pitch = detune[id] * a.chimeDetuneCents * (1 - harmony);
      let ring = false;
      if (arpeggio) {
        const offset = order.indexOf(id) * a.chimeArpeggioGap;
        ring = prev <= now ? prev < offset && offset <= now : offset > prev || offset <= now; // crossed this frame
      } else {
        c.timer -= dt;
        if (c.timer <= 0) {
          ring = true;
          c.timer = a.chimeEverySeconds * (1 + 2 * harmony) * (id === "rabbit" ? 0.7 : 1) * (1 - (1 - this.tuning.beacon.chimeEveryScale) * beacon);
        }
      }
      if (ring) {
        c.sound.volume = g.alpha * (1 + this.tuning.beacon.chimeVolumeBoost * beacon);
        c.sound.play();
      }
    }
  }

  /** One footstep on the given surface, a little different each time (running is a bit louder and sharper). */
  /** `scale`: explore's footsteps are softer (a calm walk, not the journey's loud, close steps). */
  footstep(surface: Surface | "water", running: boolean, scale = 1): void {
    const list = surface === "water" ? (this.waterSteps.length > 0 ? this.waterSteps : this.steps.leaves) : this.steps[surface];
    if (list.length === 0 || this.paused) return;
    this.stepIndex = (this.stepIndex + 1 + Math.floor(this.birdRng() * (list.length - 1))) % list.length;
    const sound = list[this.stepIndex];
    sound.volume = this.tuning.audio.footstepVolume * scale * (running ? 1.4 : 1) * (0.75 + 0.5 * this.birdRng());
    sound.playbackRate = 0.9 + 0.2 * this.birdRng();
    sound.play();
  }

  /** One of the watcher's footsteps, at a place in the world (falling in with the player's own; a little heavier, never louder than theirs). */
  followerStep(x: number, z: number, volume: number): void {
    if (this.followerSteps.length === 0 || this.paused) return;
    const sound = this.followerSteps[Math.floor(this.birdRng() * this.followerSteps.length)];
    sound.spatial.position.set(x, 0.2, z);
    sound.volume = Math.min(this.tuning.audio.footstepVolume, this.tuning.audio.footstepVolume * volume * (0.85 + 0.3 * this.birdRng()));
    sound.playbackRate = 0.84 + 0.1 * this.birdRng();
    sound.play();
  }

  /** The watcher breathes, at a place in the world. Returns false if there is no breath sound to play. */
  presenceBreath(x: number, z: number, volume: number): boolean {
    if (this.breaths.length === 0 || this.paused) return false;
    const sound = this.breaths[Math.floor(this.birdRng() * this.breaths.length)];
    sound.spatial.position.set(x, 1.6, z);
    sound.volume = volume * (0.85 + 0.3 * this.birdRng());
    sound.playbackRate = 0.92 + 0.12 * this.birdRng();
    sound.play();
    return true;
  }

  /** Birdsong returns in fragments near the third guide, and in the meadow as a varied chorus. */
  private updateBirds(dt: number, l: Listener, every: number | null, chorus: boolean): void {
    if (every === null || this.birds.length === 0) {
      this.birdTimer = 0;
      return;
    }
    this.birdTimer -= dt;
    if (this.birdTimer > 0) return;
    this.birdTimer = every * (0.6 + 0.8 * this.birdRng());
    const place = (bird: StaticSound, volume: number) => {
      const angle = this.birdRng() * Math.PI * 2;
      const dist = 8 + this.birdRng() * 16;
      bird.spatial.position.set(l.x + Math.sin(angle) * dist, 3 + this.birdRng() * 5, l.z + Math.cos(angle) * dist);
      bird.volume = volume * (0.6 + 0.4 * this.birdRng());
      bird.play();
    };
    if (!chorus) {
      place(this.birds[Math.floor(this.birdRng() * this.birds.length)], 1);
      return;
    }
    const m = this.tuning.atmosphere.meadow;
    const kind = pickBird(this.birdRng(), this.lastBird);
    this.lastBird = kind;
    const list = this.meadowBirds.get(kind) ?? [];
    if (list.length > 0) place(list[Math.floor(this.birdRng() * list.length)], 1);
    // Sometimes a second, different bird answers from elsewhere.
    if (this.birdRng() < m.birdPairChance) {
      const other = this.meadowBirds.get(pickBird(this.birdRng(), kind)) ?? [];
      if (other.length > 0) place(other[Math.floor(this.birdRng() * other.length)], 0.7);
    }
  }

  /**
   * Play a whisper as two layers at the same place: the dry take (the words) and underneath it an
   * echo-and-reverb take. The echo keeps ringing after the words end, so a voice is never abrupt and
   * gone, and how much of it you hear depends on the voice's distance and the player's Distress.
   */
  private start(e: Emitter, listener: Listener, distress: number, echoGain: number): void {
    const dry = this.sounds.get(this.key(e.line, false));
    const wet = this.sounds.get(this.key(e.line, true));
    if (!dry || !wet) return;
    const p = emitterPosition(e, listener);
    const echo = echoLevels(e.distance, distress, this.tuning);
    dry.spatial.position.set(p.x, p.y, p.z);
    wet.spatial.position.set(p.x, p.y, p.z);
    dry.volume = e.volume * echo.dry;
    wet.volume = e.volume * echo.wet * echoGain;
    dry.play();
    wet.play();
    this.playing.set(e.id, [dry, wet]);
  }
}
