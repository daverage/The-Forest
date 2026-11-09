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
  private touch: { id: number; startX: number; x: number } | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly tuning: Tuning,
  ) {
    window.addEventListener("keydown", (e) => {
      const t = e.target as HTMLElement | null;
      if (t && ["INPUT", "SELECT", "TEXTAREA"].includes(t.tagName)) return;
      this.keys.add(e.key);
      if (e.key.startsWith("Arrow")) e.preventDefault();
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.key));
    window.addEventListener("blur", () => this.reset());

    // One thumb: hold anywhere to walk, slide sideways to turn.
    canvas.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "touch" || this.touch) return;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* capture is a nicety; the touch still works without it */
      }
      this.touch = { id: e.pointerId, startX: e.clientX, x: e.clientX };
    });
    canvas.addEventListener("pointermove", (e) => {
      if (this.touch && e.pointerId === this.touch.id) this.touch.x = e.clientX;
    });
    const end = (e: PointerEvent) => {
      if (this.touch && e.pointerId === this.touch.id) this.touch = null;
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
  }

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
    if (this.touch) {
      const turn = touchTurn(this.touch.x - this.touch.startX, window.innerWidth, this.tuning);
      return { input: { forward: 1, turn }, turnDegPerSecond: c.touchTurnMaxDegPerSecond };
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
