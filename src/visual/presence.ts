/**
 * A presence at the edge of the view that cannot be turned to (pure state machine). It stays at the edge of what the player can
 * see, wherever they turn (so it is always just out of reach), fades in slowly, lingers a few seconds, and fades away. It is a dark
 * soft shape, never a figure or a face, and it never comes closer. Fades are never shorter than a second.
 */
export type PresencePhase = "idle" | "in" | "here" | "out";

export class PeripheralPresence {
  phase: PresencePhase = "idle";
  /** 0 to 1, the share of the full strength. */
  alpha = 0;
  /** Which side of the view: -1 left, 1 right. */
  side = 1;
  /** Metres from the player. */
  distance = 12;
  private time = 0;
  private lingerFor = 7;

  constructor(
    private readonly fadeIn: number,
    private readonly fadeOut: number,
  ) {}

  show(side: number, distance: number, lingerSeconds: number): void {
    if (this.phase !== "idle") return;
    this.side = side < 0 ? -1 : 1;
    this.distance = distance;
    this.lingerFor = lingerSeconds;
    this.phase = "in";
    this.time = 0;
  }

  /** Make it go (the player is helped, or the meadow begins). It still fades out, never pops. */
  dismiss(): void {
    if (this.phase === "in" || this.phase === "here") {
      this.phase = "out";
      this.time = 0;
    }
  }

  update(dt: number): void {
    this.time += dt;
    const smooth = (k: number) => k * k * (3 - 2 * k);
    switch (this.phase) {
      case "in":
        this.alpha = smooth(Math.min(1, this.time / this.fadeIn));
        if (this.time >= this.fadeIn) {
          this.phase = "here";
          this.time = 0;
        }
        break;
      case "here":
        this.alpha = 1;
        if (this.time >= this.lingerFor) {
          this.phase = "out";
          this.time = 0;
        }
        break;
      case "out": {
        const start = this.alpha;
        // A fade out from wherever it was (a dismissed one starts part way up).
        this.alpha = Math.max(0, start - dt / this.fadeOut);
        if (this.alpha <= 0) this.phase = "idle";
        break;
      }
      default:
        this.alpha = 0;
    }
  }

  get visible(): boolean {
    return this.phase !== "idle";
  }
}
