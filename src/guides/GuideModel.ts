/**
 * Grey-box glowing guides: deer, rabbit and fox (GDD: Art direction note). Simple low-poly shapes with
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
import type { GuideId } from "../state/StateModel";

const MAX_ALPHA = 0.8;

type Shape = (add: Add, scene: Scene, s: number) => void;
type Add = (m: Mesh, x: number, y: number, z: number, rx?: number) => Mesh;

interface Look {
  /** Emissive glow colour. */
  color: [number, number, number];
  halo: string;
  haloSize: number;
  haloY: number;
  shape: Shape;
}

const deer: Shape = (add, scene, s) => {
  const torso = add(CreateSphere("deer-torso", { diameter: 1, segments: 8 }, scene), 0, 0.85, 0);
  torso.scaling.set(0.38 * s, 0.42 * s, 0.95 * s);
  add(CreateCylinder("deer-neck", { height: 0.55, diameterTop: 0.1, diameterBottom: 0.16, tessellation: 8 }, scene), 0, 1.15, 0.5, 0.6);
  const head = add(CreateSphere("deer-head", { diameter: 0.26, segments: 8 }, scene), 0, 1.38, 0.68);
  head.scaling.set(0.8 * s, 0.8 * s, 1.2 * s);
  for (const [x, z] of [[-0.12, 0.35], [0.12, 0.35], [-0.12, -0.35], [0.12, -0.35]]) {
    add(CreateCylinder("deer-leg", { height: 0.65, diameter: 0.07, tessellation: 6 }, scene), x, 0.32, z);
  }
};

// Rabbit: small and round with two long upright ears and a tail.
const rabbit: Shape = (add, scene, s) => {
  const body = add(CreateSphere("rabbit-body", { diameter: 1, segments: 8 }, scene), 0, 0.2, 0);
  body.scaling.set(0.3 * s, 0.28 * s, 0.45 * s);
  const head = add(CreateSphere("rabbit-head", { diameter: 0.2, segments: 8 }, scene), 0, 0.33, 0.24);
  head.scaling.set(0.9 * s, 0.9 * s, 1.1 * s);
  for (const x of [-0.04, 0.04]) {
    const ear = add(CreateSphere("rabbit-ear", { diameter: 1, segments: 6 }, scene), x, 0.5, 0.22);
    ear.scaling.set(0.04 * s, 0.2 * s, 0.03 * s);
  }
  add(CreateSphere("rabbit-tail", { diameter: 0.1, segments: 6 }, scene), 0, 0.22, -0.24);
};

// Fox: low and long, pointed ears, a big brush of a tail.
const fox: Shape = (add, scene, s) => {
  const body = add(CreateSphere("fox-body", { diameter: 1, segments: 8 }, scene), 0, 0.4, 0);
  body.scaling.set(0.26 * s, 0.28 * s, 0.7 * s);
  const head = add(CreateSphere("fox-head", { diameter: 0.22, segments: 8 }, scene), 0, 0.55, 0.42);
  head.scaling.set(0.8 * s, 0.8 * s, 1.3 * s);
  for (const x of [-0.05, 0.05]) {
    add(CreateCylinder("fox-ear", { height: 0.12, diameterTop: 0, diameterBottom: 0.07, tessellation: 4 }, scene), x, 0.7, 0.4);
  }
  const tail = add(CreateSphere("fox-tail", { diameter: 1, segments: 8 }, scene), 0, 0.42, -0.55, -0.5);
  tail.scaling.set(0.14 * s, 0.14 * s, 0.5 * s);
  for (const [x, z] of [[-0.08, 0.25], [0.08, 0.25], [-0.08, -0.25], [0.08, -0.25]]) {
    add(CreateCylinder("fox-leg", { height: 0.3, diameter: 0.05, tessellation: 6 }, scene), x, 0.15, z);
  }
};

const LOOKS: Record<GuideId, Look> = {
  deer: { color: [0.6, 0.78, 0.95], halo: "rgb(190,215,255)", haloSize: 3.2, haloY: 0.9, shape: deer }, // pale blue-silver
  rabbit: { color: [1.0, 0.88, 0.55], halo: "rgb(255,236,170)", haloSize: 1.6, haloY: 0.3, shape: rabbit }, // soft white-gold
  support: { color: [1.0, 0.66, 0.28], halo: "rgb(255,190,110)", haloSize: 2.2, haloY: 0.45, shape: fox }, // warm amber
};

export class GuideModel {
  private readonly root: TransformNode;
  private readonly halo: Mesh;
  private readonly beam: Mesh;
  private readonly beamMat: StandardMaterial;
  private readonly body: StandardMaterial;
  private readonly haloMat: StandardMaterial;
  private clock = 0;

  constructor(
    scene: Scene,
    id: GuideId,
    height: number,
    private readonly beaconCfg: { haloScale: number; beamHeight: number; beamAlpha: number; beamWidth: number },
  ) {
    const look = LOOKS[id];
    this.root = new TransformNode(`guide-${id}`, scene);
    this.body = new StandardMaterial(`${id}-glow`, scene);
    this.body.disableLighting = true;
    this.body.emissiveColor = new Color3(...look.color);
    this.body.fogEnabled = false; // guides must stay visible through fog

    // Models are authored at their natural size; `height` rescales relative to the deer's 1.2 m.
    const s = height / 1.2;
    const add: Add = (m, x, y, z, rx = 0) => {
      m.material = this.body;
      m.parent = this.root;
      m.position.set(x * s, y * s, z * s);
      m.rotation.x = rx;
      m.scaling.scaleInPlace(s);
      return m;
    };
    look.shape(add, scene, s);

    // Soft halo: a radial gradient on a camera-facing plane.
    const tex = new DynamicTexture(`${id}-halo-tex`, 128, scene, true);
    const ctx = tex.getContext();
    const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, look.halo);
    grad.addColorStop(1, "rgb(0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    tex.update();
    tex.getAlphaFromRGB = true;
    this.haloMat = new StandardMaterial(`${id}-halo`, scene);
    this.haloMat.disableLighting = true;
    this.haloMat.emissiveTexture = tex;
    this.haloMat.opacityTexture = tex;
    this.haloMat.fogEnabled = false;
    const halo = CreatePlane(`${id}-halo`, { size: look.haloSize * s }, scene);
    halo.material = this.haloMat;
    halo.parent = this.root;
    halo.position.y = look.haloY * s;
    halo.billboardMode = Mesh.BILLBOARDMODE_ALL;
    halo.isPickable = false;
    this.halo = halo;

    // A tall, faint pillar of light: when the player isn't following, it shows above the trees
    // and through the fog from far away, so help is easy to spot (GDD: Choosing).
    this.beamMat = new StandardMaterial(`${id}-beam`, scene);
    this.beamMat.disableLighting = true;
    this.beamMat.emissiveColor = new Color3(...look.color);
    this.beamMat.fogEnabled = false;
    this.beamMat.alpha = 0;
    const beam = CreateCylinder(`${id}-beam`, { height: beaconCfg.beamHeight, diameter: beaconCfg.beamWidth, tessellation: 8, cap: 0 }, scene);
    beam.material = this.beamMat;
    beam.parent = this.root;
    beam.position.y = beaconCfg.beamHeight / 2;
    beam.isPickable = false;
    this.beam = beam;

    this.root.setEnabled(false);
  }

  /** Follow the behaviour's position, facing and fade. */
  /** `pulse` (0–1) is this guide's glow pulse; the guides pulse together as harmony rises. `beacon` (0–1) makes the guide easier to spot. */
  update(dt: number, g: GuideBehaviour, pulse = 1, beacon = 0): void {
    this.root.setEnabled(g.visible);
    if (!g.visible) return;
    this.clock += dt;
    const bob = g.moving ? Math.abs(Math.sin(this.clock * 6)) * 0.04 : 0;
    this.root.position.set(g.x, bob, g.z);
    this.root.rotation.y = g.facing;
    this.body.alpha = MAX_ALPHA * g.alpha;
    this.haloMat.alpha = Math.min(1, (0.3 + 0.35 * pulse) * g.alpha * (1 + beacon * 0.8));
    // The glow swells as the beacon rises, so the guide is easy to pick out in the fog.
    const swell = 1 + (this.beaconCfg.haloScale - 1) * beacon;
    this.halo.scaling.set(swell, swell, swell);
    this.beamMat.alpha = this.beaconCfg.beamAlpha * beacon * g.alpha;
    this.beam.setEnabled(beacon > 0.01);
  }
}
