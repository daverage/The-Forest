/**
 * The watcher (adapter for visual/presence.ts): a soft, shadowy human shape just off to the side and behind the player. It has a
 * head and shoulders but no face, no eyes and no hands. It is drawn a shade darker than the mist around it, so it reads as a shadow
 * among the trees; trunks in front of it hide it as they would a person. Caught at the edge of the view it stands still, and as soon
 * as the player turns towards it, it vanishes. Drawn only while it is visible, so it costs nothing the rest of the time.
 */
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Scene } from "@babylonjs/core/scene";
import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { Tuning } from "../state/StateModel";
import { PeripheralPresence, placeApparition, placeFlank } from "./presence";
import type { Tree } from "../world/tiles";
import type { WatcherVisit } from "./watcherDirector";

const smoothstep = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** Half-width of the body (in texture units, -1..1 across) at height v (0 top, 1 bottom). */
function bodyHalfWidth(v: number): number {
  if (v < 0.17) return 0;
  if (v < 0.25) return 0.1 + ((v - 0.17) / 0.08) * 0.32; // neck into shoulders
  if (v < 0.6) return 0.42 - ((v - 0.25) / 0.35) * 0.08;
  return 0.34 - ((v - 0.6) / 0.4) * 0.12; // a long dark shape to the ground, legs not drawn
}

export class PresenceFigure {
  readonly state: PeripheralPresence;
  private readonly mesh: Mesh;
  private readonly mat: StandardMaterial;

  constructor(
    private readonly scene: Scene,
    private readonly camera: Camera,
    private readonly tuning: Tuning,
    name = "presence",
  ) {
    const p = tuning.presence.peripheral;
    this.state = new PeripheralPresence(p.fadeInSeconds, p.fadeOutSeconds, p.vanishSeconds);
    const W = 128;
    const H = 256;
    const tex = new DynamicTexture(`${name}Tex`, { width: W, height: H }, scene, true);
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    const img = ctx.createImageData(W, H);
    const soft = 0.09; // soft edges: a shape in the mist, never crisp
    for (let y = 0; y < H; y++) {
      const v = y / (H - 1);
      for (let x = 0; x < W; x++) {
        const u = (x / (W - 1)) * 2 - 1;
        const head = 1 - Math.hypot(u / 0.17, (v - 0.1) / 0.085);
        const body = bodyHalfWidth(v) - Math.abs(u);
        const shape = Math.max(smoothstep(-0.25, 0.35, head), smoothstep(-soft, soft, body));
        const feet = 1 - smoothstep(0.86, 1, v); // melts into the ground
        const o = (y * W + x) * 4;
        img.data[o] = img.data[o + 1] = img.data[o + 2] = 255;
        img.data[o + 3] = Math.round(255 * shape * feet);
      }
    }
    ctx.putImageData(img, 0, 0);
    tex.hasAlpha = true;
    tex.update();
    this.mat = new StandardMaterial(`${name}Mat`, scene);
    this.mat.disableLighting = true;
    this.mat.diffuseColor = Color3.Black();
    this.mat.emissiveColor = Color3.Black();
    this.mat.opacityTexture = tex;
    this.mat.backFaceCulling = false;
    this.mat.fogEnabled = false; // its colour is set from the fog by hand below
    this.mat.alpha = 0;
    this.mesh = CreatePlane(name, { width: p.width, height: p.height }, scene);
    this.mesh.material = this.mat;
    this.mesh.billboardMode = 2; // faces the player about the vertical axis
    this.mesh.isPickable = false;
    this.mesh.setEnabled(false);
  }

  /** Begin an apparition: among the trees near where the player is looking, off to one side, `distance` away. */
  showApparition(trees: readonly Tree[], rng: () => number, distance: number): { x: number; z: number } {
    const pos = this.camera.position;
    const yaw = (this.camera as unknown as { rotation: { y: number } }).rotation.y;
    const a = this.tuning.presence.apparition;
    const spot = placeApparition(pos.x, pos.z, yaw, this.halfWide(), distance, trees, rng, a);
    this.state.show(spot, a.staySeconds);
    return spot;
  }

  /** Begin a visit: it fades in just off to the side and behind the player, and keeps that place while out of sight. */
  show(visit: WatcherVisit): { x: number; z: number } {
    const pos = this.camera.position;
    const yaw = (this.camera as unknown as { rotation: { y: number } }).rotation.y;
    const spot = placeFlank(pos.x, pos.z, yaw, visit.relDeg, visit.distance);
    this.state.show(spot, visit.stay, { rel: (visit.relDeg * Math.PI) / 180, distance: visit.distance });
    return spot;
  }

  /** Half the width of the view, as an angle (radians). */
  private halfWide(): number {
    const cam = this.camera as unknown as { fov: number; getEngine: () => { getAspectRatio: (c: Camera) => number } };
    return Math.atan(Math.tan(cam.fov / 2) * cam.getEngine().getAspectRatio(this.camera));
  }

  /** Every frame: it stays where it stands, and goes the moment the player's view closes in on it. */
  update(dt: number, yaw: number, reducedMotion: boolean, allowed: boolean, strength = 1): void {
    const p = this.tuning.presence.peripheral;
    const pos = this.camera.position;
    if (!allowed || reducedMotion) this.state.dismiss();
    this.state.watch(pos.x, pos.z, yaw, dt, this.halfWide(), p);
    this.state.update(dt);
    const visible = this.state.visible && this.state.shown > 0.002;
    this.mesh.setEnabled(visible);
    if (!visible) return;
    const { x, z } = this.state.spot;
    this.mesh.position.set(x, p.height / 2, z);
    // A shade darker than the mist at that distance: the further away, the more the mist takes it.
    const d = Math.hypot(x - pos.x, z - pos.z);
    const shade = 1 - p.darkness * Math.exp(-this.scene.fogDensity * d * p.fogKeep);
    const fog = this.scene.fogColor;
    this.mat.emissiveColor.set(fog.r * shade, fog.g * shade, fog.b * shade);
    this.mat.alpha = p.alpha * this.state.shown * Math.max(0, Math.min(1, strength));
  }
}
