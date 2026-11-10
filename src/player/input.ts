/**
 * Keyboard and touch input for Simple controls (GDD: Controls). Produces a
 * normalised MoveInput each frame; movement itself is in controller.ts.
 * Mouse drag-to-look is left to the camera's own mouse input.
 */
import type { Tuning } from "../state/StateModel";
import { touchTurn, type MoveInput } from "./controller";

const UP = ["ArrowUp", "w", "W"];
const DOWN = ["ArrowDown", "s", "S"];
const LEFT = ["ArrowLeft", "a", "A"];
const RIGHT = ["ArrowRight", "d", "D"];

export class InputSources {
  private readonly keys = new Set<string>();
  private readonly abort = new AbortController();
  private enabled = true;
  /** The silent preview walks by itself (nobody is at the controls). */
  autoWalk = false;
  private touch: { id: number; startX: number; startY: number; x: number; y: number } | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly tuning: Tuning,
  ) {
    window.addEventListener("keydown", (e) => {
      if (!this.enabled || (document.getElementById('ui')?.dataset.view && document.getElementById('ui')!.dataset.view !== 'experience')) return;
      const t = e.target as HTMLElement | null;
      if (t && ["INPUT", "SELECT", "TEXTAREA"].includes(t.tagName)) return;
      this.keys.add(e.key);
      if (e.key.startsWith("Arrow")) e.preventDefault();
    }, { signal: this.abort.signal });
    window.addEventListener("keyup", (e) => this.keys.delete(e.key), { signal: this.abort.signal });
    window.addEventListener("blur", () => this.reset(), { signal: this.abort.signal });

    // One thumb: hold anywhere to walk, slide sideways to turn.
    canvas.addEventListener("pointerdown", (e) => {
      if (!this.enabled || e.pointerType !== "touch" || this.touch) return;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* capture is a nicety; the touch still works without it */
      }
      this.touch = { id: e.pointerId, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY };
    }, { signal: this.abort.signal });
    canvas.addEventListener("pointermove", (e) => {
      if (this.touch && e.pointerId === this.touch.id) {
        this.touch.x = e.clientX;
        this.touch.y = e.clientY;
      }
    }, { signal: this.abort.signal });
    const end = (e: PointerEvent) => {
      if (this.touch && e.pointerId === this.touch.id) this.touch = null;
    };
    canvas.addEventListener("pointerup", end, { signal: this.abort.signal });
    canvas.addEventListener("pointercancel", end, { signal: this.abort.signal });
  }

  setEnabled(enabled: boolean): void { this.enabled = enabled; if (!enabled) this.reset(); }
  dispose(): void { this.abort.abort(); this.setEnabled(false); }

  /** Forget held keys and touches (used on pause). */
  reset(): void {
    this.keys.clear();
    this.touch = null;
  }

  get touching(): boolean {
    return this.touch !== null;
  }

  read(): { input: MoveInput; turnDegPerSecond: number } {
    const c = this.tuning.controls;
    const any = (names: string[]) => names.some((n) => this.keys.has(n));
    if (!this.enabled) return { input: { forward: 0, turn: 0, run: false }, turnDegPerSecond: c.turnDegreesPerSecond };
    if (this.autoWalk) return { input: { forward: 1, turn: 0, run: false }, turnDegPerSecond: c.turnDegreesPerSecond };
    if (this.touch) {
      const turn = touchTurn(this.touch.x - this.touch.startX, window.innerWidth, this.tuning);
      // Slide up (towards the top of the screen) to run.
      const run = this.touch.startY - this.touch.y > window.innerHeight * c.touchRunFraction;
      return { input: { forward: 1, turn, run }, turnDegPerSecond: c.touchTurnMaxDegPerSecond };
    }
    return {
      input: {
        forward: (any(UP) ? 1 : 0) - (any(DOWN) ? 1 : 0),
        turn: (any(RIGHT) ? 1 : 0) - (any(LEFT) ? 1 : 0),
        run: this.keys.has("Shift"),
      },
      turnDegPerSecond: c.turnDegreesPerSecond,
    };
  }
}
