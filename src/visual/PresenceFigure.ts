/**
 * The dark presence at the edge of the view (adapter for visual/presence.ts): a tall, soft, near-black smudge on a plane that always
 * faces the player, kept at the edge of what they can see wherever they turn, so it can never be looked at. Not a figure: it has
 * no head, no limbs and no eyes. Drawn only while it is visible, so it costs nothing the rest of the time.
 */
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Scene } from "@babylonjs/core/scene";
import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { Tuning } from "../state/StateModel";
import { PeripheralPresence } from "./presence";

export class PresenceFigure {
  readonly state: PeripheralPresence;
  private readonly mesh: Mesh;
  private readonly mat: StandardMaterial;

  constructor(
    scene: Scene,
    private readonly camera: Camera,
    private readonly tuning: Tuning,
  ) {
    const p = tuning.presence.peripheral;
    this.state = new PeripheralPresence(p.fadeInSeconds, p.fadeOutSeconds);
    // A tall soft shape: dark in the middle of a narrow column, melting away at the sides, the top and the foot.
    const tex = new DynamicTexture("presenceTex", { width: 64, height: 256 }, scene, true);
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    const img = ctx.createImageData(64, 256);
    for (let y = 0; y < 256; y++) {
      const v = y / 255;
      const along = Math.sin(Math.PI * Math.min(1, v * 1.05)) ** 0.8;
      for (let x = 0; x < 64; x++) {
        const dx = (x / 63) * 2 - 1;
        const a = Math.exp(-dx * dx * 4.5) * along;
        const o = (y * 64 + x) * 4;
        img.data[o] = img.data[o + 1] = img.data[o + 2] = 255;
        img.data[o + 3] = Math.round(255 * a);
      }
    }
    ctx.putImageData(img, 0, 0);
    tex.hasAlpha = true;
    tex.update();
    this.mat = new StandardMaterial("presenceMat", scene);
    this.mat.disableLighting = true;
    // A cold pale grey, not black: a black shape disappears into a dark forest, and it was never noticed.
    this.mat.emissiveColor = new Color3(p.colour[0], p.colour[1], p.colour[2]);
    this.mat.diffuseColor = Color3.Black();
    this.mat.opacityTexture = tex;
    this.mat.backFaceCulling = false;
    this.mat.fogEnabled = false; // a silhouette against the fog, not swallowed by it
    this.mat.alpha = 0;
    this.mesh = CreatePlane("presence", { width: p.width, height: p.height }, scene);
    this.mesh.material = this.mat;
    this.mesh.billboardMode = 2; // faces the player about the vertical axis
    this.mesh.isPickable = false;
    this.mesh.setEnabled(false);
  }

  /** Begin one (a side is picked at random by the caller). */
  show(side: number, distance: number, lingerSeconds: number): void {
    this.state.show(side, distance, lingerSeconds);
  }

  /** Every frame: keep it at the edge of the view, wherever the player turns. */
  update(dt: number, yaw: number, reducedMotion: boolean, allowed: boolean, strength = 1): void {
    if (!allowed || reducedMotion) this.state.dismiss();
    this.state.update(dt);
    const visible = this.state.visible && this.state.alpha > 0.002;
    this.mesh.setEnabled(visible);
    if (!visible) return;
    const p = this.tuning.presence.peripheral;
    const cam = this.camera as unknown as { fov: number; getEngine: () => { getAspectRatio: (c: Camera) => number } };
    const aspect = cam.getEngine().getAspectRatio(this.camera);
    // Half the width of the view, as an angle: the presence stands just inside that edge.
    const halfWide = Math.atan(Math.tan(cam.fov / 2) * aspect);
    const bearing = yaw + this.state.side * halfWide * p.edgeFraction;
    const pos = this.camera.position;
    this.mesh.position.set(pos.x + Math.sin(bearing) * this.state.distance, p.height / 2, pos.z + Math.cos(bearing) * this.state.distance);
    this.mat.alpha = p.alpha * this.state.alpha * Math.max(0, Math.min(1, strength));
  }
}
