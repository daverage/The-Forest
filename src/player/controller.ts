/**
 * Simple controls movement (GDD: Controls). Pure maths, no DOM or Babylon:
 * forward/back walks, left/right TURNS (no side-stepping). Input sources
 * (keyboard, touch) just produce a MoveInput.
 */
import type { Tuning } from "../state/StateModel";

export interface MoveInput {
  /** -1 (back) .. 1 (forward). */
  forward: number;
  /** -1 (left) .. 1 (right). */
  turn: number;
  run?: boolean;
}

export interface PlayerPose {
  x: number;
  z: number;
  /** Radians; direction = (sin yaw, cos yaw). */
  yaw: number;
}

const DEG = Math.PI / 180;

export function stepPlayer(p: PlayerPose, input: MoveInput, dt: number, turnDegPerSec: number, tuning: Tuning): void {
  p.yaw += input.turn * turnDegPerSec * DEG * dt;
  const c = tuning.controls;
  const speed = (input.run ? c.runSpeed : c.walkSpeed) * input.forward;
  p.x += Math.sin(p.yaw) * speed * dt;
  p.z += Math.cos(p.yaw) * speed * dt;
}

/**
 * One-thumb touch: hold anywhere to walk, slide sideways from where the thumb
 * landed to turn. The further the slide, the faster the turn, up to a maximum.
 */
export function touchTurn(dxPx: number, screenWidthPx: number, tuning: Tuning): number {
  const c = tuning.controls;
  const abs = Math.abs(dxPx);
  if (abs <= c.touchDeadzonePx) return 0;
  const full = Math.max(1, screenWidthPx * c.touchFullDeflectionFraction - c.touchDeadzonePx);
  const k = Math.min(1, (abs - c.touchDeadzonePx) / full);
  return Math.sign(dxPx) * k;
}
