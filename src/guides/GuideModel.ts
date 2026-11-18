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
import { FresnelParameters } from "@babylonjs/core/Materials/fresnelParameters";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Scene } from "@babylonjs/core/scene";
import type { GuideId } from "../state/StateModel";

const MAX_ALPHA = 0.8;

/** Premade, animated models (the Khronos fox, kelgar.org's rabbit and CDmir's deer: see CREDITS.md). Any guide without one, or whose file fails to load, keeps its built animal. */
const MODELS: Partial<Record<GuideId, { file: string; walk: string; idle: string; faceBack: boolean; /** How fast the walk clip carries the body, in model units a second (so the pace in metres follows the scale). */ unitsPerSecond?: number }>> = {
  support: { file: "models/fox.glb", walk: "Walk", idle: "Idle", faceBack: false },
  rabbit: { file: "models/rabbit.glb", walk: "Walk", idle: "Idle", faceBack: false },
  deer: { file: "models/deer.glb", walk: "Walk", idle: "Idle", faceBack: false, unitsPerSecond: 3.33 }, // tools/make-models.py: a 3 unit stride, stance 60% of a 1.5 s cycle
};

/** What a shape hands back so the model can animate it: legs swing, the tail sways, the ears flick, the head nods. */
interface Rig {
  legs: Array<{ node: TransformNode; phase: number }>;
  tail?: TransformNode;
  ears: TransformNode[];
  head?: TransformNode;
}
type Shape = (b: Builder, scene: Scene) => Rig;

interface Builder {
  /** A mesh at a place on the body (natural-size metres, rescaled by the model). */
  add(m: Mesh, x: number, y: number, z: number, parent?: TransformNode): Mesh;
  /** An empty pivot at a place, to hang a limb on. */
  pivot(name: string, x: number, y: number, z: number, parent?: TransformNode): TransformNode;
  /** A leg that can swing: a thicker upper part, a bend, a slimmer lower part and a small foot, hanging from the hip. */
  leg(x: number, y: number, z: number, upper: number, lower: number, thickness: number, phase: number): { node: TransformNode; phase: number };
  /** An ellipsoid (a body part). */
  blob(name: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, parent?: TransformNode): Mesh;
}

interface Look {
  /** Emissive glow colour. */
  color: [number, number, number];
  halo: string;
  haloSize: number;
  haloY: number;
  shape: Shape;
}

const deer: Shape = (b, scene) => {
  b.blob("deer-torso", 0, 0.88, 0, 0.4, 0.44, 1.0);
  b.blob("deer-chest", 0, 0.93, 0.36, 0.34, 0.4, 0.5);
  // The neck leans forward and up from the shoulders to the head.
  const neckBase = b.pivot("deer-neck", 0, 1.05, 0.45);
  neckBase.rotation.x = 0.7;
  b.add(CreateCylinder("deer-neck-m", { height: 0.5, diameterTop: 0.11, diameterBottom: 0.2, tessellation: 8 }, scene), 0, 0.25, 0, neckBase);
  const head = b.pivot("deer-head", 0, 1.38, 0.7);
  b.blob("deer-skull", 0, 0, 0, 0.17, 0.17, 0.3, head).rotation.x = 0.3;
  b.blob("deer-muzzle", 0, -0.05, 0.16, 0.1, 0.09, 0.16, head);
  const ears: TransformNode[] = [];
  for (const x of [-1, 1]) {
    const ear = b.pivot("deer-ear", 0.07 * x, 0.1, -0.04, head);
    ear.rotation.z = -0.5 * x;
    b.blob("deer-ear-m", 0, 0.08, 0, 0.05, 0.16, 0.03, ear);
    ears.push(ear);
    // Small, gentle antlers: a branching stick on each side.
    const antler = b.pivot("deer-antler", 0.05 * x, 0.14, -0.06, head);
    antler.rotation.z = -0.35 * x;
    b.add(CreateCylinder("deer-antler-m", { height: 0.3, diameterTop: 0.012, diameterBottom: 0.03, tessellation: 4 }, scene), 0, 0.15, 0, antler);
    const tine = b.pivot("deer-tine", 0, 0.18, 0, antler);
    tine.rotation.z = -0.7 * x;
    b.add(CreateCylinder("deer-tine-m", { height: 0.14, diameterTop: 0.01, diameterBottom: 0.02, tessellation: 4 }, scene), 0, 0.07, 0, tine);
  }
  const tail = b.pivot("deer-tail", 0, 1.0, -0.5);
  b.blob("deer-tail-m", 0, 0.03, -0.03, 0.06, 0.1, 0.07, tail);
  const legs = [b.leg(-0.13, 0.78, 0.38, 0.4, 0.42, 0.075, 0), b.leg(0.13, 0.78, 0.38, 0.4, 0.42, 0.075, Math.PI), b.leg(-0.13, 0.78, -0.36, 0.4, 0.42, 0.08, Math.PI), b.leg(0.13, 0.78, -0.36, 0.4, 0.42, 0.08, 0)];
  return { legs, tail, ears, head };
};

// Rabbit: small and round with two long upright ears and a tail.
const rabbit: Shape = (b, scene) => {
  b.blob("rabbit-body", 0, 0.22, 0, 0.3, 0.3, 0.46);
  b.blob("rabbit-haunch", 0, 0.2, -0.12, 0.34, 0.32, 0.3);
  const head = b.pivot("rabbit-head", 0, 0.34, 0.26);
  b.blob("rabbit-skull", 0, 0, 0, 0.19, 0.18, 0.24, head);
  b.blob("rabbit-nose", 0, -0.02, 0.12, 0.07, 0.06, 0.07, head);
  const ears: TransformNode[] = [];
  for (const x of [-1, 1]) {
    const ear = b.pivot("rabbit-ear", 0.04 * x, 0.08, -0.02, head);
    ear.rotation.z = -0.18 * x;
    b.blob("rabbit-ear-m", 0, 0.14, 0, 0.05, 0.26, 0.025, ear);
    ears.push(ear);
  }
  const tail = b.pivot("rabbit-tail", 0, 0.24, -0.27);
  b.blob("rabbit-tail-m", 0, 0, 0, 0.12, 0.12, 0.12, tail);
  const legs = [b.leg(-0.07, 0.15, 0.17, 0.08, 0.08, 0.05, 0), b.leg(0.07, 0.15, 0.17, 0.08, 0.08, 0.05, 0), b.leg(-0.1, 0.17, -0.14, 0.1, 0.07, 0.07, Math.PI), b.leg(0.1, 0.17, -0.14, 0.1, 0.07, 0.07, Math.PI)];
  void scene;
  return { legs, tail, ears, head };
};

// Fox: low and long, pointed ears, a big brush of a tail.
const fox: Shape = (b, scene) => {
  b.blob("fox-body", 0, 0.42, 0, 0.26, 0.28, 0.72);
  b.blob("fox-chest", 0, 0.45, 0.22, 0.27, 0.3, 0.3);
  const head = b.pivot("fox-head", 0, 0.56, 0.44);
  b.blob("fox-skull", 0, 0, 0, 0.19, 0.17, 0.24, head);
  const snout = b.add(CreateCylinder("fox-snout", { height: 0.18, diameterTop: 0.02, diameterBottom: 0.09, tessellation: 6 }, scene), 0, -0.03, 0.18, head);
  snout.rotation.x = Math.PI / 2;
  const ears: TransformNode[] = [];
  for (const x of [-1, 1]) {
    const ear = b.pivot("fox-ear", 0.06 * x, 0.08, -0.03, head);
    ear.rotation.z = -0.15 * x;
    b.add(CreateCylinder("fox-ear-m", { height: 0.15, diameterTop: 0, diameterBottom: 0.09, tessellation: 4 }, scene), 0, 0.07, 0, ear);
    ears.push(ear);
  }
  const tail = b.pivot("fox-tail", 0, 0.46, -0.38);
  tail.rotation.x = -0.45;
  b.blob("fox-tail-m", 0, 0, -0.26, 0.16, 0.16, 0.6, tail);
  b.blob("fox-tail-tip", 0, 0, -0.52, 0.1, 0.1, 0.18, tail);
  const legs = [b.leg(-0.09, 0.3, 0.26, 0.15, 0.16, 0.055, 0), b.leg(0.09, 0.3, 0.26, 0.15, 0.16, 0.055, Math.PI), b.leg(-0.09, 0.3, -0.26, 0.15, 0.16, 0.06, Math.PI), b.leg(0.09, 0.3, -0.26, 0.15, 0.16, 0.06, 0)];
  return { legs, tail, ears, head };
};

const LOOKS: Record<GuideId, Look> = {
  deer: { color: [0.6, 0.78, 0.95], halo: "rgb(190,215,255)", haloSize: 3.2, haloY: 0.9, shape: deer }, // pale blue-silver
  rabbit: { color: [1.0, 0.88, 0.55], halo: "rgb(255,236,170)", haloSize: 1.6, haloY: 0.3, shape: rabbit }, // soft white-gold
  support: { color: [1.0, 0.66, 0.28], halo: "rgb(255,190,110)", haloSize: 2.2, haloY: 0.45, shape: fox }, // warm amber
};

/**
 * Join every static part of the animal into one mesh per moving part (body, head, each ear, each leg, the tail), so
 * a guide costs about eight draw calls instead of thirty. Parts are merged while the animal is at rest, then
 * hung back under the node that moves them.
 */
function mergeStaticParts(figure: TransformNode, rig: Rig): void {
  const movers = new Set<TransformNode>([figure, ...rig.legs.map((l) => l.node), ...rig.ears]);
  if (rig.tail) movers.add(rig.tail);
  if (rig.head) movers.add(rig.head);
  const groups = new Map<TransformNode, Mesh[]>();
  for (const mesh of figure.getChildMeshes(false)) {
    let owner: TransformNode | null = mesh.parent as TransformNode | null;
    while (owner && !movers.has(owner)) owner = owner.parent as TransformNode | null;
    const key = owner ?? figure;
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(mesh as Mesh);
  }
  figure.computeWorldMatrix(true);
  for (const [owner, meshes] of groups) {
    if (meshes.length < 2) continue;
    owner.computeWorldMatrix(true);
    for (const m of meshes) m.computeWorldMatrix(true);
    const material = meshes[0].material;
    const merged = Mesh.MergeMeshes(meshes, true, true, undefined, false, false);
    if (!merged) continue;
    // The merged vertices are in rest-pose world space; make them local to the node that moves them.
    merged.bakeTransformIntoVertices(owner.getWorldMatrix().clone().invert());
    merged.parent = owner;
    merged.material = material;
    merged.isPickable = false;
  }
}

/** Where a model stands and how it shows: a guide's behaviour, or one of explore's animals. */
export interface ModelPose {
  readonly visible: boolean;
  x: number;
  z: number;
  facing: number;
  moving: boolean;
  alpha: number;
}

export class GuideModel {
  private readonly root: TransformNode;
  private readonly halo: Mesh;
  private readonly beam: Mesh;
  private readonly beamMat: StandardMaterial;
  private readonly body: StandardMaterial;
  private readonly haloMat: StandardMaterial;
  private clock = 0;
  private readonly rig: Rig;
  private swing = 0;
  private lastX = Number.NaN;
  private lastZ = Number.NaN;
  private speed = 0;
  private readonly id: GuideId;
  private readonly figure: TransformNode;
  private premade: { walk: import("@babylonjs/core/Animations/animationGroup").AnimationGroup | null; idle: import("@babylonjs/core/Animations/animationGroup").AnimationGroup | null; playing: string } | null = null;
  private readonly scene: Scene;

  constructor(
    scene: Scene,
    id: GuideId,
    height: number,
    private readonly beaconCfg: { haloScale: number; beamHeight: number; beamAlpha: number; beamWidth: number },
    private readonly beaconCfgWalk: Partial<Record<GuideId, number>> = {},
    /** Explore's animals: a plain, natural colour lit by the sun like everything else, in the fog, with no glow, halo or pillar of light. */
    private readonly natural: readonly number[] | null = null,
  ) {
    const look = LOOKS[id];
    this.id = id;
    this.scene = scene;
    this.root = new TransformNode(`${natural ? "wild" : "guide"}-${id}`, scene);
    this.body = new StandardMaterial(`${id}-${natural ? "coat" : "glow"}`, scene);
    if (natural) {
      this.body.diffuseColor = new Color3(natural[0], natural[1], natural[2]);
      this.body.specularColor = Color3.Black();
    } else {
      this.body.disableLighting = true;
      this.body.emissiveColor = new Color3(...look.color);
      this.body.fogEnabled = false; // guides must stay visible through fog
      // A brighter rim and a softer middle, so each guide glows like light rather than reading as a flat cut-out.
      const rim = new Color3(...look.color);
      this.body.emissiveFresnelParameters = new FresnelParameters({ bias: 0.45, power: 1.6, leftColor: rim, rightColor: rim.scale(0.45) });
    }

    // Models are authored at their natural size; `height` rescales relative to the deer's 1.2 m.
    const s = height / 1.2;
    const root = new TransformNode(`${id}-figure`, scene); // the animal, scaled; the halo and beam stay unscaled on this.root
    root.parent = this.root;
    this.figure = root;
    const body = this.body;
    const builder: Builder = {
      add(m, x, y, z, parent) {
        m.material = body;
        m.parent = parent ?? root;
        m.position.set(x, y, z);
        m.isPickable = false;
        return m;
      },
      pivot(name, x, y, z, parent) {
        const n = new TransformNode(name, scene);
        n.parent = parent ?? root;
        n.position.set(x, y, z);
        return n;
      },
      blob(name, x, y, z, sx, sy, sz, parent) {
        const m = CreateSphere(name, { diameter: 1, segments: 8 }, scene);
        m.scaling.set(sx, sy, sz);
        return builder.add(m, x, y, z, parent);
      },
      leg(x, y, z, upper, lower, thickness, phase) {
        const hip = builder.pivot("hip", x, y, z);
        builder.add(CreateCylinder("upper", { height: upper, diameterTop: thickness * 1.3, diameterBottom: thickness, tessellation: 6 }, scene), 0, -upper / 2, 0, hip);
        const knee = builder.pivot("knee", 0, -upper, 0, hip);
        knee.rotation.x = 0.35; // a slight bend, like a real leg
        builder.add(CreateCylinder("lower", { height: lower, diameterTop: thickness, diameterBottom: thickness * 0.7, tessellation: 6 }, scene), 0, -lower / 2, 0, knee);
        builder.blob("foot", 0, -lower, 0.01, thickness * 0.9, thickness * 0.6, thickness * 1.3, knee);
        return { node: hip, phase };
      },
    };
    this.rig = look.shape(builder, scene);
    root.scaling.setAll(s);
    mergeStaticParts(root, this.rig);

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
    const model = MODELS[id];
    if (model) void this.loadPremade(model, height);
  }

  /** The walk cycle's speed so that its feet match the speed over the ground (the model's own pace is in tuning.guides.premadeWalkSpeed). */
  private walkRatio(): number {
    const pace = this.pace ?? this.beaconCfgWalk[this.id] ?? 1.2;
    return Math.min(2.5, Math.max(0.3, this.speed / pace));
  }

  /** The walk clip's pace over the ground in metres a second, once a premade model with a known stride is scaled. */
  private pace: number | null = null;

  /** True once the premade animal has replaced the built one (the tuning panel shows this, so a phone can be checked). */
  get usingPremade(): boolean {
    return this.premade !== null;
  }

  /** Swap the built animal for a premade, animated one, drawn with the same glowing material. */
  private async loadPremade(model: NonNullable<(typeof MODELS)[GuideId]>, height: number): Promise<void> {
    try {
      const [{ ImportMeshAsync }] = await Promise.all([import("@babylonjs/core/Loading/sceneLoader"), import("@babylonjs/loaders/glTF/2.0/glTFLoader")]);
      // Some static hosts (including the preview host) do not serve .glb, so a base64 copy (.glb.b64.txt) is tried too.
      let result: Awaited<ReturnType<typeof ImportMeshAsync>> | null = null;
      const url = new URL(model.file, document.baseURI).href;
      try {
        result = await ImportMeshAsync(url, this.scene, { pluginExtension: ".glb" });
      } catch (first) {
        console.warn(`Premade model ${url} did not load directly:`, first);
        try {
          const text = await (await fetch(`${url}.b64.txt`)).text();
          const bytes = Uint8Array.from(atob(text.trim()), (c) => c.charCodeAt(0));
          // A File works where raw bytes are refused ("Unable to load from binary data").
          result = await ImportMeshAsync(new File([bytes], "model.glb", { type: "model/gltf-binary" }), this.scene, { pluginExtension: ".glb" });
        } catch (second) {
          console.warn(`Premade model ${url} did not load from the base64 copy either; the built animal stays:`, second);
        }
      }
      if (!result) return;
      const holder = new TransformNode(`${this.id}-premade`, this.scene);
      holder.parent = this.root;
      const top = result.meshes[0];
      top.parent = holder;
      for (const mesh of result.meshes) {
        mesh.material = this.body;
        mesh.isPickable = false;
        mesh.alwaysSelectAsActiveMesh = true; // a skinned mesh's bounds are those of its rest pose
      }
      // Scale to the guide's height and stand it on the ground.
      holder.computeWorldMatrix(true);
      const box = holder.getHierarchyBoundingVectors(true);
      const size = box.max.y - box.min.y;
      if (size > 0) {
        holder.scaling.setAll(height / size);
        holder.position.y = -box.min.y * (height / size);
      }
      if (model.unitsPerSecond) this.pace = model.unitsPerSecond * holder.scaling.x;
      if (model.faceBack) holder.rotation.y = Math.PI;
      const groups = result.animationGroups;
      for (const g of groups) {
        g.stop();
        // Cross-fade between walking and standing instead of snapping from one to the other.
        for (const ta of g.targetedAnimations) {
          ta.animation.enableBlending = true;
          ta.animation.blendingSpeed = 0.07;
        }
      }
      const find = (name: string) => groups.find((g) => g.name.toLowerCase() === name.toLowerCase()) ?? null;
      this.premade = { walk: find(model.walk), idle: find(model.idle), playing: "" };
      this.figure.setEnabled(false); // the built animal gives way
    } catch (error) {
      console.warn("Premade model failed; the built animal stays:", error);
    }
  }

  /** Follow the behaviour's position, facing and fade. */
  /** `pulse` (0–1) is this guide's glow pulse; the guides pulse together as harmony rises. `beacon` (0–1) makes the guide easier to spot. */
  update(dt: number, g: ModelPose, pulse = 1, beacon = 0): void {
    this.root.setEnabled(g.visible);
    if (!g.visible) return;
    this.clock += dt;
    // How fast it is really moving, so the walk cycle matches the ground it covers (a cycle at the wrong speed looks like gliding).
    if (!Number.isNaN(this.lastX) && dt > 0) this.speed += (Math.min(6, Math.hypot(g.x - this.lastX, g.z - this.lastZ) / dt) - this.speed) * Math.min(1, dt * 8);
    this.lastX = g.x;
    this.lastZ = g.z;
    const moving = g.moving ? 1 : 0;
    this.swing += (moving - this.swing) * Math.min(1, dt * 5); // the legs ease in and out of walking
    const rabbitHop = this.id === "rabbit";
    const stride = this.clock * (rabbitHop ? 9 : 6.5);
    const bob = rabbitHop ? Math.abs(Math.sin(stride)) * 0.1 * this.swing : Math.abs(Math.sin(stride * 2)) * 0.025 * this.swing;
    this.root.position.set(g.x, bob, g.z);
    this.root.rotation.y = g.facing;
    if (this.premade) {
      const want = this.speed > 0.2 ? "walk" : "idle";
      if (this.premade.playing !== want) {
        this.premade.walk?.stop();
        this.premade.idle?.stop();
        (want === "walk" ? this.premade.walk : this.premade.idle)?.start(true, want === "walk" ? this.walkRatio() : 0.7);
        this.premade.playing = want;
      }
      if (want === "walk" && this.premade.walk) this.premade.walk.speedRatio = this.walkRatio();
      this.root.position.y = 0; // the premade animal does its own bobbing
    }
    for (const leg of this.rig.legs) leg.node.rotation.x = Math.sin(stride + leg.phase) * (rabbitHop ? 0.7 : 0.5) * this.swing;
    if (this.rig.tail) this.rig.tail.rotation.z = Math.sin(this.clock * 2.2) * (0.25 + 0.2 * this.swing);
    this.rig.ears.forEach((ear, i) => {
      // An occasional flick, otherwise still.
      const flick = Math.max(0, Math.sin(this.clock * 0.7 + i * 2.1) - 0.93) * 6;
      ear.rotation.x = -flick * 0.6;
    });
    if (this.rig.head) this.rig.head.rotation.x = Math.sin(this.clock * 1.3) * 0.05 + this.swing * Math.sin(stride) * 0.06;
    if (this.natural) {
      // Solid once it has faded in (see-through only while it comes and goes), and never a halo or a pillar.
      this.body.alpha = g.alpha >= 0.995 ? 1 : g.alpha;
      this.halo.setEnabled(false);
      this.beam.setEnabled(false);
      return;
    }
    this.body.alpha = MAX_ALPHA * g.alpha;
    this.haloMat.alpha = Math.min(1, (0.3 + 0.35 * pulse) * g.alpha * (1 + beacon * 0.8));
    // The glow swells as the beacon rises, so the guide is easy to pick out in the fog.
    const swell = 1 + (this.beaconCfg.haloScale - 1) * beacon;
    this.halo.scaling.set(swell, swell, swell);
    this.beamMat.alpha = this.beaconCfg.beamAlpha * beacon * g.alpha;
    this.beam.setEnabled(beacon > 0.01);
  }
}
