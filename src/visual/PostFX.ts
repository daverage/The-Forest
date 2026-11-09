/**
 * Applies blur and vignette to the camera (adapter; maths is in blur.ts).
 * Blur is two small Babylon blur passes, attached only while there is blur to show.
 */
import { BlurPostProcess } from "@babylonjs/core/PostProcesses/blurPostProcess";
import { DefaultRenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline";
import { ColorCurves } from "@babylonjs/core/Materials/colorCurves";
import { Vector2 } from "@babylonjs/core/Maths/math.vector";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { Scene } from "@babylonjs/core/scene";
import type { Tuning } from "../state/StateModel";
import { blurKernel } from "./blur";

export class PostFX {
  private h: BlurPostProcess | null = null;
  private v: BlurPostProcess | null = null;
  private kernel = 0;
  private attached = false;

  private readonly pipeline: DefaultRenderingPipeline;
  /** Reduce motion: no blur and no grain (GDD: Accessibility). */
  reduceMotion = false;
  private readonly curves = new ColorCurves();

  constructor(
    scene: Scene,
    private readonly camera: Camera,
    private readonly tuning: Tuning,
  ) {
    // The rendering pipeline: anti-aliasing, a soft bloom (so the guides' glow bleeds a little), tone mapping,
    // colour grade, vignette and film grain, all in one place. Distress and Light set the grade (VisualDirector).
    const g = tuning.visual.grade;
    const pipeline = new DefaultRenderingPipeline("forest-fx", false, scene, [camera]);
    this.pipeline = pipeline;
    pipeline.fxaaEnabled = true;
    pipeline.bloomEnabled = true;
    pipeline.bloomThreshold = g.bloomThreshold;
    pipeline.bloomWeight = g.bloomWeight;
    pipeline.bloomKernel = g.bloomKernel;
    pipeline.bloomScale = 0.5;
    pipeline.grainEnabled = true;
    pipeline.grain.animated = true;
    pipeline.grain.intensity = g.grainCalm;
    pipeline.imageProcessingEnabled = true;
    const ip = pipeline.imageProcessing;
    // No tone mapping: ACES crushed the dark forest, and the brightness was set by playtesting (the GDD's Brightness note).
    ip.toneMappingEnabled = false;
    ip.exposure = g.exposure;
    ip.contrast = 1;
    ip.colorCurvesEnabled = true;
    ip.colorCurves = this.curves;
    ip.vignetteEnabled = true;
    ip.vignetteColor = new Color4(0, 0, 0, 0);
    ip.vignetteWeight = 0;
    ip.vignetteStretch = 0;
  }

  /** Colour grade and grain from the VisualDirector (already smoothed). */
  grade(grade: { saturation: number; contrast: number; exposure: number; grain: number; warmth: number }, quality: number): void {
    const ip = this.pipeline.imageProcessing;
    this.curves.globalSaturation = grade.saturation;
    // The meadow's warmth: a golden tint (hue 40 degrees, orange-yellow) over the whole picture and a little more in the highlights.
    this.curves.globalHue = 48;
    this.curves.globalDensity = 9 * grade.warmth;
    this.curves.highlightsHue = 45;
    this.curves.highlightsDensity = 14 * grade.warmth;
    ip.contrast = grade.contrast;
    ip.exposure = grade.exposure;
    this.pipeline.grain.intensity = this.reduceMotion ? 0 : grade.grain;
    // Slow devices: drop the costly extras first (bloom and anti-aliasing at level 1, grain at level 2).
    this.pipeline.bloomEnabled = quality < 1;
    this.pipeline.fxaaEnabled = quality < 1;
    this.pipeline.grainEnabled = quality < 2 && !this.reduceMotion && grade.grain > 0.05;
  }

  /**
   * Colour fringing at the edges of the picture (chromatic aberration), from Distress: a still, soft smear of the colours, not
   * a flicker. `amount` is 0–1 of the intensity's cap; it is off for reduce motion's calmer picture and on slow devices.
   */
  fringe(amount: number, allowed: boolean): void {
    const on = allowed && !this.reduceMotion && amount > 0.02;
    this.pipeline.chromaticAberrationEnabled = on;
    if (on) {
      this.pipeline.chromaticAberration.aberrationAmount = amount * this.tuning.visual.fringeMax;
      this.pipeline.chromaticAberration.radialIntensity = 1;
    }
  }

  /** `blur` 0–0.6, `vignette` 0–0.6 (both already smoothed). `allowBlur` is off on slow devices. */
  apply(blur: number, vignette: number, allowBlur: boolean): void {
    this.pipeline.imageProcessing.vignetteWeight = vignette * this.tuning.visual.vignetteWeightScale;
    const kernel = allowBlur && !this.reduceMotion ? blurKernel(blur, this.tuning) : 0;
    if (kernel === this.kernel) return;
    this.kernel = kernel;
    if (kernel === 0) {
      this.detach();
      return;
    }
    if (!this.h || !this.v) {
      // Created with the camera, so both passes are attached immediately.
      this.h = new BlurPostProcess("blur-h", new Vector2(1, 0), kernel, 1.0, this.camera);
      this.v = new BlurPostProcess("blur-v", new Vector2(0, 1), kernel, 1.0, this.camera);
      this.attached = true;
      return;
    }
    this.h.kernel = kernel;
    this.v.kernel = kernel;
    this.attach();
  }

  private attach(): void {
    if (this.attached || !this.h || !this.v) return;
    this.camera.attachPostProcess(this.h);
    this.camera.attachPostProcess(this.v);
    this.attached = true;
  }

  private detach(): void {
    if (!this.attached || !this.h || !this.v) return;
    this.camera.detachPostProcess(this.h);
    this.camera.detachPostProcess(this.v);
    this.attached = false;
  }
}
