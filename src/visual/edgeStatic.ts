/**
 * Static at the edges of the screen at high Distress (GDD: Visual responses). The riskiest effect for people
 * who are sensitive to flicker, so every limit here is deliberate and lives in `tuning.json`:
 * it only ever shows round the edges (never the middle of the picture), it is at most a set share of the
 * screen, it changes only about 8 times a second, its contrast is low, it comes and goes over seconds,
 * and it is switched off entirely for people who ask their device to reduce motion.
 */
import type { Tuning } from "../state/StateModel";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** 0 to the intensity's cap (`maxStatic`), rising smoothly between two Distress levels. Gentle has none. */
export function staticAmount(distress: number, maxStatic: number, tuning: Tuning): number {
  const v = tuning.visual;
  const k = clamp01((distress - v.staticFromDistress) / (v.staticFullDistress - v.staticFromDistress));
  return Math.min(maxStatic, maxStatic * k * k * (3 - 2 * k));
}

/**
 * Where the static starts, as a fraction of the way from the centre to the edge, for an amount (0–maxStatic):
 * an amount at the intensity's cap leaves the clear middle at `staticClearInner` (so the static covers at most the
 * outer part of the screen) and a smaller amount leaves more.
 */
export function clearInner(amount: number, maxStatic: number, tuning: Tuning): number {
  const full = tuning.visual.staticClearInner;
  const share = maxStatic > 0 ? clamp01(amount / maxStatic) : 0;
  return 1 - (1 - full) * share;
}

/** The share of the screen the static can cover, for the tests: 1 − the clear middle's area (an ellipse). */
export function coveredShare(inner: number): number {
  return 1 - inner * inner;
}

export class EdgeStatic {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private acc = 0;
  private readonly onResize = () => this.fitToScreen();
  private amount = 0;
  /** Set from the player's setting (and the device's): none at all when motion is reduced. */
  reduced = false;

  constructor(private readonly tuning: Tuning, host: HTMLElement = document.body) {
    this.canvas = document.createElement("canvas");
    this.fitToScreen();
    // The noise canvas is small and stretched over the screen, so it must have the screen's shape or its grains become long bars
    // (they did, when a phone was held upright).
    window.addEventListener("resize", this.onResize);
    // Under the buttons (which sit above it), never blocking touches.
    this.canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;image-rendering:pixelated;opacity:0;z-index:1;";
    this.canvas.setAttribute("aria-hidden", "true");
    host.appendChild(this.canvas);
    this.ctx = this.canvas.getContext("2d");
  }

  dispose(): void { window.removeEventListener("resize", this.onResize); this.canvas.remove(); }

  /** A 192 by 108 grain in landscape, 108 by 192 upright, so the grains stay square. */
  private fitToScreen(): void {
    const portrait = window.innerHeight > window.innerWidth;
    const w = portrait ? 108 : 192;
    const h = portrait ? 192 : 108;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  /** `amount` is 0 to `maxStatic` (already smoothed by the caller). */
  update(dt: number, amount: number, maxStatic: number): void {
    this.amount = this.reduced ? 0 : amount;
    const on = this.amount > 0.003 && !!this.ctx;
    this.canvas.style.opacity = on ? "1" : "0";
    if (!on) return;
    const v = this.tuning.visual;
    // The edge mask: clear in the middle, static towards the edges.
    const inner = clearInner(this.amount, maxStatic, this.tuning);
    const mask = `radial-gradient(ellipse at center, transparent ${Math.round(inner * 70)}%, black ${Math.round(Math.min(100, inner * 70 + 30))}%)`;
    this.canvas.style.maskImage = mask;
    this.canvas.style.webkitMaskImage = mask;
    // Redraw only about eight times a second.
    this.acc += dt;
    if (this.acc < 1 / v.staticUpdateHz) return;
    this.acc = 0;
    const ctx = this.ctx!;
    const img = ctx.createImageData(this.canvas.width, this.canvas.height);
    const contrast = v.staticMaxContrast;
    for (let i = 0; i < img.data.length; i += 4) {
      const grey = 128 + (Math.random() - 0.5) * 255 * contrast * 2;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = grey;
      img.data[i + 3] = 255 * Math.min(1, 0.35 + this.amount * 1.2) * contrast * 4;
    }
    ctx.putImageData(img, 0, 0);
  }
}
