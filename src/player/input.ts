/**
 * Keyboard and touch input for Simple controls (GDD: Controls). Produces a
 * normalised MoveInput each frame; movement itself is in controller.ts.
 * Mouse drag-to-look is left to the camera's own mouse input.
 */
import type { Tuning } from "../state/StateModel";
import { touchTurn, type MoveInput } from "./controller";

/**
 * Held keys, by physical key (KeyboardEvent.code), never by the character typed: with the character, Shift+W gave "W" down and,
 * if Shift was let go first, "w" up, so "W" stayed held and the player walked on for ever (owner playtest: "very often they get
 * stuck"). Pure, so it is tested in Node.
 * Also cleared whenever keyups can go missing: the window loses focus or is hidden, a menu opens, and on a Mac whenever Cmd is
 * held (macOS sends no keyup for other keys while Cmd is down, so Cmd+Tab or a shortcut left the key held).
 */
export class HeldKeys {
  private readonly held = new Set<string>();

  /** The physical key: `code` when the browser gives it, otherwise worked out from `key` (synthetic events, old browsers). */
  static codeOf(e: { code?: string; key: string }): string {
    if (e.code) return e.code;
    if (e.key.length === 1 && /[a-z]/i.test(e.key)) return `Key${e.key.toUpperCase()}`;
    if (e.key === "Shift") return "ShiftLeft";
    return e.key;
  }

  down(e: { code?: string; key: string; metaKey?: boolean }): void {
    // Cmd is down: its keyups will not come, so hold nothing until it is let go.
    if (e.metaKey || e.key === "Meta") {
      this.held.clear();
      return;
    }
    this.held.add(HeldKeys.codeOf(e));
  }

  up(e: { code?: string; key: string; shiftKey?: boolean }): void {
    if (e.key === "Meta") {
      this.held.clear();
      return;
    }
    this.held.delete(HeldKeys.codeOf(e));
    // A keyup for any key reports whether Shift is still down: put that right if Shift's own keyup went missing.
    if (e.shiftKey === false) {
      this.held.delete("ShiftLeft");
      this.held.delete("ShiftRight");
    }
  }

  clear(): void {
    this.held.clear();
  }

  any(codes: readonly string[]): boolean {
    return codes.some((c) => this.held.has(c));
  }

  get size(): number {
    return this.held.size;
  }
}

const UP = ["ArrowUp", "KeyW"];
const DOWN = ["ArrowDown", "KeyS"];
const LEFT = ["ArrowLeft", "KeyA"];
const RIGHT = ["ArrowRight", "KeyD"];
const RUN = ["ShiftLeft", "ShiftRight"];

/** What the held keys ask for. */
export function keysToMove(keys: HeldKeys): MoveInput {
  return {
    forward: (keys.any(UP) ? 1 : 0) - (keys.any(DOWN) ? 1 : 0),
    turn: (keys.any(RIGHT) ? 1 : 0) - (keys.any(LEFT) ? 1 : 0),
    run: keys.any(RUN),
  };
}

export class InputSources {
  private readonly keys = new HeldKeys();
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
      this.keys.down(e);
      if (e.key.startsWith("Arrow")) e.preventDefault();
    }, { signal: this.abort.signal });
    window.addEventListener("keyup", (e) => this.keys.up(e), { signal: this.abort.signal });
    // Anything that can swallow a keyup lets go of every key.
    window.addEventListener("blur", () => this.reset(), { signal: this.abort.signal });
    window.addEventListener("pagehide", () => this.reset(), { signal: this.abort.signal });
    window.addEventListener("contextmenu", () => this.reset(), { signal: this.abort.signal });
    document.addEventListener("visibilitychange", () => { if (document.hidden) this.reset(); }, { signal: this.abort.signal });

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
    if (!this.enabled) return { input: { forward: 0, turn: 0, run: false }, turnDegPerSecond: c.turnDegreesPerSecond };
    if (this.autoWalk) return { input: { forward: 1, turn: 0, run: false }, turnDegPerSecond: c.turnDegreesPerSecond };
    if (this.touch) {
      const turn = touchTurn(this.touch.x - this.touch.startX, window.innerWidth, this.tuning);
      // Slide up (towards the top of the screen) to run.
      const run = this.touch.startY - this.touch.y > window.innerHeight * c.touchRunFraction;
      return { input: { forward: 1, turn, run }, turnDegPerSecond: c.touchTurnMaxDegPerSecond };
    }
    // Keys are only read while the experience itself is showing: a menu or page over it lets go of them.
    const view = document.getElementById("ui")?.dataset.view;
    if (view && view !== "experience") {
      this.keys.clear();
      return { input: { forward: 0, turn: 0, run: false }, turnDegPerSecond: c.turnDegreesPerSecond };
    }
    return { input: keysToMove(this.keys), turnDegPerSecond: c.turnDegreesPerSecond };
  }
}
