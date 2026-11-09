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
import { createRng, type Rng } from "./rng";
import { synthCreak, synthDrone, synthHeartbeat, synthPad, synthStrings, synthWind } from "./synth/beds";
import { GUITAR_RECIPE, RHYME_RECIPES, RHYME_TUNES, TWINKLE, pickTune, rhymeVariantFor, startMelody, variantFor, type RhymeTune, type RhymeVariant } from "./synth/melody";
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
  private beds: Partial<Record<"drone" | "strings" | "pad" | "wind" | "night", Bed>> = {};
  /** How many recorded sound-effect files loaded (the rest are synthesised). */
  recordedFiles = 0;
  private beatDry!: StaticSound;
  private beatMuffled!: StaticSound;
  private beatTimer = 1;
  private skipNext = false;
  private readonly rhymes = new Map<string, StaticSound>(); // key: `${tune}/${variant}`
  private lastTune: RhymeTune | null = null;
  private guitar: StaticSound | null = null;
  private creaks: StaticSound[] = [];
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

  constructor(
    private readonly tuning: Tuning,
    _mobile: boolean,
  ) {}

  /** Builds the beds and the heartbeat (a second or so); rhymes and the guitar build in the background. */
  async init(engine: AudioEngineV2, ctx: AudioContext): Promise<void> {
    this.engine = engine;
    const a = this.tuning.atmosphere;
    this.musicBus = await engine.createBusAsync("music", { volume: a.musicVolume });
    this.heartbeatBus = await engine.createBusAsync("heartbeat", { volume: a.heartbeatVolume });

    // Beds and tunes are made at a lower rate (the browser resamples on playback): they hold no
    // detail above about 6 kHz, and it halves the work of building them on a phone.
    const sr = a.synthRate;
    const toBuffer = (samples: Float32Array, rate = sr) => {
      const buf = ctx.createBuffer(1, samples.length, rate);
      buf.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
      return buf;
    };
    // Recorded (CC0) sound effects where there are any; the synthesised ones otherwise.
    const amb = await loadAmbience(ctx, new URL("audio/amb/", document.baseURI).href);
    this.recordedFiles = amb.size;
    const seconds = a.loopSeconds;
    const loops: Array<["drone" | "strings" | "pad" | "wind", () => AudioBuffer]> = [
      ["drone", () => toBuffer(synthDrone(sr, seconds))],
      ["strings", () => toBuffer(synthStrings(sr, seconds))],
      ["pad", () => toBuffer(synthPad(sr, seconds))],
      ["wind", () => amb.get("wind") ?? toBuffer(synthWind(sr, createRng(7), seconds))],
    ];
    for (const [name, make] of loops) {
      const sound = await engine.createSoundAsync(`bed-${name}`, make(), { loop: true, volume: 0, outBus: this.musicBus });
      sound.play();
      this.beds[name] = { sound, current: 0 };
      await tick(); // keep the page alive while the beds are built
    }
    const night = amb.get("forest-night");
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
    void this.buildRhymesInBackground(toBuffer);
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
        const job = startMelody(RHYME_TUNES[tune].notes, sr, RHYME_RECIPES[variant], createRng(31 + variant.length + tune.length));
        for (let i = 0; i < job.steps; i++) {
          job.step(i);
          if (i % 2 === 1) await tick();
        }
        this.rhymes.set(`${tune}/${variant}`, await this.engine.createSoundAsync(`rhyme-${tune}-${variant}`, toBuffer(job.finish()), { ...this.spatial(), outBus: this.musicBus }));
        await tick();
      }
    }
    const g = startMelody(TWINKLE, sr, GUITAR_RECIPE, createRng(77));
    for (let i = 0; i < g.steps; i++) {
      g.step(i);
      if (i % 3 === 2) await tick();
    }
    this.guitar = await this.engine.createSoundAsync("guitar", toBuffer(g.finish()), { ...this.spatial(), outBus: this.musicBus });
  }

  /** A built rhyme for this tune and variant, standing in a near variant, or Twinkle's, if it isn't built yet. */
  private findRhyme(tune: RhymeTune, want: RhymeVariant): StaticSound | undefined {
    const v = variantFor(tune, want);
    return (v && this.rhymes.get(`${tune}/${v}`)) || this.rhymes.get(`twinkle/${variantFor("twinkle", want) ?? "inTune"}`) || this.rhymes.get("twinkle/inTune");
  }

  update(dt: number, input: MixInput, listener: Listener, distortion: number, gains: MixGains): void {
    const a = this.tuning.atmosphere;
    this.clock += dt;
    const mix = atmosphereMix(input, this.tuning);
    this.last = mix;

    // Beds glide to their targets.
    const k = 1 - Math.exp(-dt / a.stemSmoothSeconds);
    for (const name of ["drone", "strings", "pad", "wind", "night"] as const) {
      const bed = this.beds[name];
      if (!bed) continue;
      bed.current += (mix[name] * gains[name] * gains.master - bed.current) * k;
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

  /** The heartbeat is scheduled beat by beat so its rate can follow Distress smoothly. */
  private updateHeartbeat(dt: number, mix: Mix, gains: MixGains): void {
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
    if (mix.rhymesAllowed && this.rhymeTimer <= 0 && this.rhymes.size > 0) {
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
    if (mix.creaksAllowed && this.creakTimer <= 0 && this.creaks.length > 0) {
      this.creakTimer = between(this.rng, a.creakEverySeconds);
      const s = this.creaks[Math.floor(this.rng() * this.creaks.length)];
      this.playSpatial(s, a.creakVolume * mix.creakLevel * gains.creaks * gains.master, 10 + this.rng() * 8, this.rng() * 360, 0, false);
    }

    // The payoff: in the meadow the same tune returns, in tune, on a plucked string.
    this.guitarTimer -= dt;
    if (mix.guitarAllowed && this.guitarTimer <= 0 && this.guitar) {
      this.guitarTimer = a.guitarEverySeconds;
      this.playSpatial(this.guitar, a.guitarVolume * gains.master, 5, -20 + this.rng() * 40, 0, true, 3);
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
    for (const bed of Object.values(this.beds)) bed?.sound.stop();
    for (const s of [...this.rhymes.values(), ...this.creaks, this.guitar]) s?.stop();
    this.playing = [];
  }
}
