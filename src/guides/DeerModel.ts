/**
 * Grey-box glowing deer (GDD: Art direction note). Simple low-poly shapes with
 * an emissive, slightly transparent material that ignores fog (guides must stay
 * visible), plus a soft billboard halo. Real models replace this in the art
 * pass (M4); GuideBehaviour is unaffected.
 */
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Scene } from "@babylonjs/core/scene";
import type { GuideBehaviour } from "./GuideBehaviour";

const MAX_ALPHA = 0.8;

export class DeerModel {
  private readonly root: TransformNode;
  private readonly body: StandardMaterial;
  private readonly haloMat: StandardMaterial;
  private readonly meshes: Mesh[] = [];
  private clock = 0;

  constructor(scene: Scene, height: number) {
    this.root = new TransformNode("deer", scene);
    this.body = new StandardMaterial("deer-glow", scene);
    this.body.disableLighting = true;
    this.body.emissiveColor = new Color3(0.6, 0.78, 0.95); // pale blue-silver
    this.body.fogEnabled = false;

    const s = height / 1.2;
    const add = (m: Mesh, x: number, y: number, z: number, rx = 0) => {
      m.material = this.body;
      m.parent = this.root;
      m.position.set(x * s, y * s, z * s);
      m.rotation.x = rx;
      m.scaling.scaleInPlace(s);
      this.meshes.push(m);
      return m;
    };
    const torso = add(CreateSphere("deer-torso", { diameter: 1, segments: 8 }, scene), 0, 0.85, 0);
    torso.scaling.set(0.38 * s, 0.42 * s, 0.95 * s);
    add(CreateCylinder("deer-neck", { height: 0.55, diameterTop: 0.1, diameterBottom: 0.16, tessellation: 8 }, scene), 0, 1.15, 0.5, 0.6);
    const head = add(CreateSphere("deer-head", { diameter: 0.26, segments: 8 }, scene), 0, 1.38, 0.68);
    head.scaling.set(0.8 * s, 0.8 * s, 1.2 * s);
    for (const [x, z] of [[-0.12, 0.35], [0.12, 0.35], [-0.12, -0.35], [0.12, -0.35]]) {
      add(CreateCylinder("deer-leg", { height: 0.65, diameter: 0.07, tessellation: 6 }, scene), x, 0.32, z);
    }

    // Soft halo: a radial gradient on a camera-facing plane.
    const tex = new DynamicTexture("deer-halo-tex", 128, scene, true);
    const ctx = tex.getContext();
    const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "rgb(190,215,255)");
    grad.addColorStop(1, "rgb(0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    tex.update();
    tex.getAlphaFromRGB = true;
    this.haloMat = new StandardMaterial("deer-halo", scene);
    this.haloMat.disableLighting = true;
    this.haloMat.emissiveTexture = tex;
    this.haloMat.opacityTexture = tex;
    this.haloMat.fogEnabled = false;
    const halo = CreatePlane("deer-halo", { size: 3.2 * s }, scene);
    halo.material = this.haloMat;
    halo.parent = this.root;
    halo.position.y = 0.9 * s;
    halo.billboardMode = Mesh.BILLBOARDMODE_ALL;
    halo.isPickable = false;
    this.meshes.push(halo);

    this.root.setEnabled(false);
  }

  /** Follow the behaviour's position, facing and fade. */
  update(dt: number, g: GuideBehaviour): void {
    this.root.setEnabled(g.visible);
    if (!g.visible) return;
    this.clock += dt;
    const bob = g.moving ? Math.sin(this.clock * 6) * 0.03 : 0;
    this.root.position.set(g.x, bob, g.z);
    this.root.rotation.y = g.facing;
    this.body.alpha = MAX_ALPHA * g.alpha;
    this.haloMat.alpha = 0.55 * g.alpha;
  }
}
