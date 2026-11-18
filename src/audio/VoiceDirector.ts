/**
 * Decides which voices exist, where they are and when they end (GDD: Audio
 * design → Voice behaviour). Pure TypeScript, no Web Audio or Babylon, so it is
 * unit-tested in Node. The audio adapter (AudioDirector) plays what this says.
 *
 * Angles use the Babylon yaw convention: direction = (sin a, cos a) on the
 * ground plane, and a positive relative angle is to the player's right.
 * Emitters are placed relative to the listener when they spawn, then keep that
 * world offset (they follow the player's position but not their turning),
 * drifting slowly, so a player CAN turn to face one, which is the gaze check.
 */
import type { IntensitySettings } from "../state/intensity";
import type { Tuning } from "../state/StateModel";
import type { Rng } from "./rng";
import { VOICE_LINES, type VoiceLine } from "./voiceLines";

export interface Listener {
  x: number;
  z: number;
  /** Facing, radians. */
  yaw: number;
}

export interface Emitter {
  id: number;
  line: VoiceLine;
  wet: boolean;
  /** World angle from the player, radians. */
  angle: number;
  distance: number;
  height: number;
  /** 0–1, before the intensity ceiling. */
  volume: number;
  age: number;
  duration: number;
  /** Radians per second. */
  driftRate: number;
  slide: { from: number; to: number; t: number; duration: number } | null;
  shoulder: boolean;
}

export interface DirectorUpdate {
  spawned: Emitter[];
  ended: Emitter[];
}

const DEG = Math.PI / 180;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function wrapAngle(a: number): number {
  const twoPi = Math.PI * 2;
  return ((((a + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI;
}

export function emitterPosition(e: Emitter, l: Listener): { x: number; y: number; z: number } {
  return { x: l.x + Math.sin(e.angle) * e.distance, y: e.height, z: l.z + Math.cos(e.angle) * e.distance };
}

export class VoiceDirector {
  readonly emitters: Emitter[] = [];
  private clock = 0;
  private nextId = 1;
  private spawnTimer = 0;
  private readonly lastPlayed = new Map<string, number>();
  private murmur = false;
  private silent = false;

  constructor(
    private intensity: IntensitySettings,
    private readonly tuning: Tuning,
    private readonly rng: Rng,
    /** Length in seconds of a line's audio (from the real buffer, or an estimate). */
    private readonly lineDuration: (line: VoiceLine, wet: boolean) => number,
    private readonly lines: readonly VoiceLine[] = VOICE_LINES,
    private readonly lineReady: (line: VoiceLine) => boolean = () => true,
  ) {}

  setIntensity(settings: IntensitySettings): Emitter[] {
    this.intensity = settings;
    const removed: Emitter[] = [];
    let kept = 0;
    for (let i = 0; i < this.emitters.length;) {
      const e = this.emitters[i];
      if (!settings.voiceThemes.includes(e.line.theme) || kept >= settings.maxVoices) {
        removed.push(...this.emitters.splice(i, 1));
      } else { kept++; i++; }
    }
    return removed;
  }

  /**
   * At the forest edge and in the field the voices shrink to a distant murmur:
   * one far-off line every so often, never fully silent (GDD: Core loop).
   */
  setMurmur(on: boolean): void {
    this.murmur = on;
  }

  /**
   * Once the way out opens the voices stop for good: no new line starts, and the ones sounding are allowed
   * to finish. (They used to shrink to a far-off murmur, but playtesting found even that frightening in the
   * meadow; the meadow is calm and has no voices.)
   */
  setSilent(on: boolean): void {
    this.silent = on;
  }

  get isSilent(): boolean {
    return this.silent;
  }

  /** How many voices may be active at this Distress (1 → intensity cap). */
  targetVoices(distress: number, reduction = 0): number {
    const from = this.intensity.voiceOverlapFromDistress ?? this.tuning.voices.overlapFromDistress;
    const t = clamp01((distress - from) / (100 - from));
    return Math.max(1, Math.round(lerp(1, this.intensity.maxVoices, t)) - reduction);
  }

  /** Base spacing between starts; early phrases also reserve silence after their words. */
  gapSeconds(distress: number): number {
    const v = this.tuning.voices;
    // Eased: the gap stays long through the early, milder Distress and closes mostly towards the peak.
    return lerp(v.gapMaxSeconds, v.gapMinSeconds, clamp01(distress / 100) ** v.gapCurve);
  }

  /**
   * `reduction` is how many voices the deer has quietened: fewer at once, and
   * the rest quieter and further away (GDD: The guides → Deer).
   */
  update(dt: number, listener: Listener, distress: number, reduction = 0): DirectorUpdate {
    this.clock += dt;
    const spawned: Emitter[] = [];
    const ended: Emitter[] = [];

    for (let i = this.emitters.length - 1; i >= 0; i--) {
      const e = this.emitters[i];
      e.age += dt;
      if (e.slide) {
        e.slide.t += dt;
        const k = clamp01(e.slide.t / e.slide.duration);
        const eased = k * k * (3 - 2 * k);
        e.angle = e.slide.from + wrapAngle(e.slide.to - e.slide.from) * eased;
        if (k >= 1) e.slide = null;
      } else {
        // Drift slowly, but turn back at the edge of the arc behind: a voice never wanders into view by itself.
        const rel = wrapAngle(e.angle - listener.yaw);
        if (Math.abs(rel) < this.tuning.voices.behindMinDeg * DEG && Math.sign(rel) * e.driftRate < 0) e.driftRate = -e.driftRate;
        e.angle += e.driftRate * dt;
      }
      if (e.age >= e.duration) {
        this.emitters.splice(i, 1);
        ended.push(e);
      }
    }

    this.spawnTimer -= dt;
    if (
      !this.silent &&
      (this.murmur || distress >= this.tuning.voices.startDistress) &&
      this.spawnTimer <= 0 &&
      this.emitters.length < (this.murmur ? 1 : this.targetVoices(distress, reduction))
    ) {
      const e = this.spawn(listener, distress, reduction);
      if (e) {
        spawned.push(e);
        const wanted = this.targetVoices(distress, reduction);
        const overlapFrom = this.intensity.voiceOverlapFromDistress ?? this.tuning.voices.overlapFromDistress;
        const ordinary = (this.gapSeconds(distress) / wanted) * (0.85 + 0.3 * this.rng());
        // Short real phrases must overlap too. Counting long padded buffers in tests hid serial playback.
        const packed = e.duration / wanted * this.tuning.voices.overlapFillRatio;
        this.spawnTimer = this.murmur
          ? lerp(this.tuning.voices.murmurGapMin, this.tuning.voices.murmurGapMax, this.rng())
          : wanted > 1 && distress >= overlapFrom
            ? // Overlap eases in: spacing closes from the ordinary gap to the packed one over overlapRampDistress, never all at once.
              Math.max(this.tuning.voices.minStartGapSeconds, lerp(ordinary, Math.min(ordinary, packed), clamp01((distress - overlapFrom) / this.tuning.voices.overlapRampDistress)))
            : Math.max(ordinary, e.duration + this.tuning.voices.quietBetweenSeconds);
      }
    }
    return { spawned, ended };
  }

  /** The player looked at this voice: it slides to the far side (GDD: Chasing a voice). */
  relocate(e: Emitter, listener: Listener): void {
    const v = this.tuning.voices;
    const g = this.tuning.gaze;
    const side = this.rng() < 0.5 ? -1 : 1;
    let rel: number;
    if (this.rng() < v.relocateBehindChance) {
      rel = lerp(g.relocateBehindMinDeg, g.relocateBehindMaxDeg, this.rng()) * DEG;
    } else {
      rel = side * g.relocateSideDeg * DEG;
    }
    e.slide = { from: e.angle, to: listener.yaw + rel, t: 0, duration: g.slideSeconds };
  }

  private spawn(listener: Listener, distress: number, reduction: number): Emitter | null {
    const line = this.pickLine(this.murmur ? 0 : distress); // murmur: only the mildest lines
    if (!line) return null;
    const v = this.tuning.voices;
    const t = clamp01(distress / 100);
    // Never right at the ear while the dread is still building.
    const shoulder = distress >= v.shoulderFromDistress && this.rng() < v.shoulderChance;

    let rel: number;
    let distance: number;
    if (shoulder) {
      rel = (this.rng() < 0.5 ? -1 : 1) * (90 + (this.rng() - 0.5) * 30) * DEG;
      distance = lerp(v.shoulderDistanceMin, v.shoulderDistanceMax, this.rng());
    } else {
      rel = lerp(v.behindMinDeg, v.behindMaxDeg, this.rng()) * DEG;
      distance = lerp(v.distanceFar, v.distanceNear, t) * (0.8 + 0.4 * this.rng()) * 1.12 ** reduction;
    }
    const wet = !shoulder && (distance > v.wetDistance || this.rng() < 0.2);
    if (this.murmur) return this.spawnMurmur(line, listener);
    const drift = lerp(v.driftMinDegPerSec, v.driftMaxDegPerSec, this.rng()) * DEG * (this.rng() < 0.5 ? -1 : 1);

    const emitter: Emitter = {
      id: this.nextId++,
      line,
      wet,
      angle: listener.yaw + rel,
      distance,
      height: shoulder ? v.shoulderHeight : 1.7,
      volume: lerp(v.volumeAtCalm, v.volumeAtPeak, t) * (0.85 + 0.15 * this.rng()) * 0.85 ** reduction,
      age: 0,
      duration: this.lineDuration(line, wet),
      driftRate: drift,
      slide: null,
      shoulder,
    };
    this.emitters.push(emitter);
    this.lastPlayed.set(line.id, this.clock);
    return emitter;
  }

  /** A far-off, quiet, echoey line from behind. */
  private spawnMurmur(line: VoiceLine, listener: Listener): Emitter {
    const v = this.tuning.voices;
    const emitter: Emitter = {
      id: this.nextId++,
      line,
      wet: true,
      angle: listener.yaw + lerp(v.behindMinDeg, v.behindMaxDeg, this.rng()) * DEG,
      distance: lerp(v.murmurDistanceMin, v.murmurDistanceMax, this.rng()),
      height: 1.7,
      volume: v.murmurVolume,
      age: 0,
      duration: this.lineDuration(line, true),
      driftRate: (this.rng() < 0.5 ? -1 : 1) * lerp(v.driftMinDegPerSec, v.driftMaxDegPerSec, this.rng()) * DEG,
      slide: null,
      shoulder: false,
    };
    this.emitters.push(emitter);
    this.lastPlayed.set(line.id, this.clock);
    return emitter;
  }

  private pickLine(distress: number): VoiceLine | null {
    const v = this.tuning.voices;
    const maxLevel = distress >= v.level3Distress ? 3 : distress >= v.level2Distress ? 2 : 1;
    const active = new Set(this.emitters.map((e) => e.line.id));
    const allowed = this.lines.filter(
      (l) => l.level <= maxLevel && this.intensity.voiceThemes.includes(l.theme) && !active.has(l.id) && this.lineReady(l),
    );
    if (allowed.length === 0) return null;

    const fresh = allowed.filter((l) => {
      const last = this.lastPlayed.get(l.id);
      return last === undefined || this.clock - last >= v.noRepeatSeconds;
    });
    if (fresh.length > 0) return fresh[Math.floor(this.rng() * fresh.length)];

    // Pool exhausted (small placeholder bank): fall back to the least recently played.
    return allowed.reduce((a, b) => ((this.lastPlayed.get(a.id) ?? 0) <= (this.lastPlayed.get(b.id) ?? 0) ? a : b));
  }
}
