/**
 * Gaze check (GDD: Mechanics → Chasing a voice). If the camera faces a voice
 * within the cone for the hold time, that voice relocates and Distress spikes.
 * Engaging the thought feeds it. This is the one place the player side asks the
 * audio side where things are (GDD: Architecture), through plain data.
 */
import type { Emitter, Listener } from "../audio/VoiceDirector";
import { wrapAngle } from "../audio/VoiceDirector";
import type { Tuning } from "../state/StateModel";

export class GazeChecker {
  private readonly holds = new Map<number, number>();

  constructor(private readonly tuning: Tuning) {}

  /** Returns the emitters that were chased this frame. */
  update(dt: number, listener: Listener, emitters: readonly Emitter[]): Emitter[] {
    const { coneDegrees, holdSeconds } = this.tuning.gaze;
    const cone = (coneDegrees * Math.PI) / 180;
    const chased: Emitter[] = [];
    const seen = new Set<number>();

    for (const e of emitters) {
      seen.add(e.id);
      const inCone = e.slide === null && Math.abs(wrapAngle(e.angle - listener.yaw)) <= cone;
      if (!inCone) {
        this.holds.delete(e.id);
        continue;
      }
      const held = (this.holds.get(e.id) ?? 0) + dt;
      if (held >= holdSeconds) {
        this.holds.delete(e.id);
        chased.push(e);
      } else {
        this.holds.set(e.id, held);
      }
    }
    for (const id of this.holds.keys()) if (!seen.has(id)) this.holds.delete(id);
    return chased;
  }
}
