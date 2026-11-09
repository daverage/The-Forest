/**
 * Applies blur and vignette to the camera (adapter; maths is in blur.ts).
 * Blur is two small Babylon blur passes, attached only while there is blur to show.
 */
import { BlurPostProcess } from "@babylonjs/core/PostProcesses/blurPostProcess";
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

  constructor(
    private readonly scene: Scene,
    private readonly camera: Camera,
    private readonly tuning: Tuning,
  ) {
    const ip = scene.imageProcessingConfiguration;
    ip.isEnabled = true;
    ip.vignetteEnabled = true;
    ip.vignetteColor = new Color4(0, 0, 0, 0);
    ip.vignetteWeight = 0;
    ip.vignetteStretch = 0;
  }

  /** `blur` 0–0.6, `vignette` 0–0.6 (both already smoothed). `allowBlur` is off on slow devices. */
  apply(blur: number, vignette: number, allowBlur: boolean): void {
    this.scene.imageProcessingConfiguration.vignetteWeight = vignette * this.tuning.visual.vignetteWeightScale;
    const kernel = allowBlur ? blurKernel(blur, this.tuning) : 0;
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
