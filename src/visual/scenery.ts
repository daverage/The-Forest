/**
 * What the world looks like (GDD: World and visual design): low-poly conifers with layered crowns and pale
 * birches, a mottled ground that stays still as the player walks, ferns, rocks and logs on the forest floor,
 * a sky dome and sun that only show in the meadow, long grass, and a far tree line. Every kind is one thin-
 * instanced mesh, so the whole world is a handful of draw calls. All of it is decoration: only trunks collide.
 */
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { Tuning } from "../state/StateModel";
import { speciesAt, type Cover, type Tuft } from "../world/scatter";
import type { Flower, Tree } from "../world/tiles";

type Rgb = readonly number[];
const tint = (c: Rgb, k: number, v: number): number[] => {
  const f = 1 + (k - 0.5) * 2 * v;
  return [c[0] * f, c[1] * f, c[2] * f];
};

/** A thin-instanced mesh whose instances each carry a matrix and a colour. */
class Instanced {
  readonly mesh: Mesh;
  constructor(mesh: Mesh) {
    this.mesh = mesh;
    mesh.alwaysSelectAsActiveMesh = true; // instances are spread far from the base mesh
    mesh.isPickable = false;
  }
  set(items: ReadonlyArray<{ m: Matrix; c: Rgb }>): void {
    this.mesh.setEnabled(items.length > 0);
    if (items.length === 0) return;
    const matrices = new Float32Array(items.length * 16);
    const colors = new Float32Array(items.length * 4);
    items.forEach((it, i) => {
      it.m.copyToArray(matrices, i * 16);
      colors.set([it.c[0], it.c[1], it.c[2], 1], i * 4);
    });
    this.mesh.thinInstanceSetBuffer("matrix", matrices, 16, true);
    this.mesh.thinInstanceSetBuffer("color", colors, 4, true);
  }
}

const Q = Quaternion.Identity();
const at = (x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rotY = 0): Matrix =>
  Matrix.Compose(new Vector3(sx, sy, sz), rotY === 0 ? Q : Quaternion.RotationAxis(Vector3.Up(), rotY), new Vector3(x, y, z));

function litMaterial(scene: Scene, name: string): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.White(); // the colour comes from each instance
  m.specularColor = Color3.Black();
  return m;
}

/** A soft, greyscale mottling of soil and leaf litter. It only varies the brightness, so the ground colour still sets the mood. */
function groundTexture(scene: Scene, size: number): DynamicTexture {
  const tex = new DynamicTexture("groundTex", { width: size, height: size }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  // A tiny deterministic generator so the ground looks the same every run.
  let s = 1234567;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  ctx.fillStyle = "rgb(150,150,150)";
  ctx.fillRect(0, 0, size, size);
  const blot = (x: number, y: number, rx: number, ry: number, rot: number, light: number, a: number) => {
    // Draw at all nine wrapped positions so the texture tiles without a seam.
    for (const ox of [-size, 0, size])
      for (const oy of [-size, 0, size]) {
        ctx.save();
        ctx.translate(x + ox, y + oy);
        ctx.rotate(rot);
        ctx.fillStyle = `rgba(${light},${light},${light},${a})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
  };
  for (let i = 0; i < 90; i++) blot(rnd() * size, rnd() * size, 14 + rnd() * 34, 10 + rnd() * 26, rnd() * 3, rnd() < 0.5 ? 95 : 205, 0.1 + rnd() * 0.12); // broad patches
  for (let i = 0; i < 900; i++) blot(rnd() * size, rnd() * size, 1.5 + rnd() * 4, 0.8 + rnd() * 1.8, rnd() * 3.14, rnd() < 0.55 ? 70 : 225, 0.22 + rnd() * 0.3); // leaves and twigs
  tex.update(true);
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 4;
  return tex;
}

/** The sky, painted relative to the horizon colour (white at the horizon, bluer and darker overhead, a few soft clouds). */
function skyTexture(scene: Scene, horizon: Rgb, zenithTint: Rgb): DynamicTexture {
  const w = 512;
  const h = 256;
  const tex = new DynamicTexture("skyTex", { width: w, height: h }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  // The sphere's v runs from one pole to the other: paint the gradient symmetrically so the horizon is the middle.
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  const css = (c: readonly number[]) => `rgb(${c.map((v) => Math.round(Math.min(1, v) * 255)).join(",")})`;
  const z = css(horizon.map((c, i) => c * zenithTint[i]));
  grad.addColorStop(0, z);
  grad.addColorStop(0.5, css(horizon));
  grad.addColorStop(1, z);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  let s = 424242;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 26; i++) {
    const cy = h * (0.12 + rnd() * 0.3);
    const cx = rnd() * w;
    for (const flip of [false, true]) {
      const y = flip ? h - cy : cy;
      for (let k = 0; k < 9; k++) {
        ctx.fillStyle = `rgba(255,255,255,${0.06 + rnd() * 0.09})`;
        ctx.beginPath();
        ctx.ellipse(cx + (rnd() - 0.5) * 70, y + (rnd() - 0.5) * 8, 24 + rnd() * 40, 4 + rnd() * 7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  tex.update(true);
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  return tex;
}

export class Scenery {
  readonly sun: DirectionalLight;
  private readonly ground: Mesh;
  private readonly groundMat: StandardMaterial;
  private readonly sky: Mesh;
  private readonly skyMat: StandardMaterial;
  private readonly sunDisc: Mesh;
  private readonly sunDiscMat: StandardMaterial;
  private readonly trunks: Instanced;
  private readonly crowns: Instanced;
  private readonly ferns: Instanced;
  private readonly rocks: Instanced;
  private readonly logs: Instanced;
  private readonly grass: Instanced;
  private readonly flowers: Instanced;
  private readonly period: number;

  constructor(scene: Scene, private readonly tuning: Tuning) {
    const w = tuning.world;
    const sc = tuning.scenery;
    this.period = sc.groundTexturePeriod;

    // Ground: a big plane that follows the player in whole texture periods, so the pattern stays put.
    this.groundMat = new StandardMaterial("ground", scene);
    this.groundMat.diffuseColor = Color3.FromArray(tuning.visual.groundColor);
    this.groundMat.specularColor = Color3.Black();
    const tex = groundTexture(scene, sc.groundTextureSize);
    tex.uScale = tex.vScale = 400 / this.period;
    this.groundMat.diffuseTexture = tex;
    this.ground = CreateGround("ground", { width: 400, height: 400 }, scene);
    this.ground.material = this.groundMat;
    this.ground.isPickable = false;

    // Trunks (tapered) and conifer crowns (stacked cones, merged into one mesh).
    const trunkMesh = CreateCylinder("trunk", { height: w.trunkHeight, diameterBottom: w.trunkRadius * 2, diameterTop: w.trunkRadius * 2 * sc.trunkTopRatio, tessellation: 8 }, scene);
    trunkMesh.material = litMaterial(scene, "bark");
    this.trunks = new Instanced(trunkMesh);

    const tiers: Mesh[] = [];
    for (let i = 0; i < sc.crownTiers; i++) {
      const r = sc.crownRadius * (1 - sc.crownRadiusTaper * i);
      const cone = CreateCylinder(`tier${i}`, { height: sc.crownTierHeight, diameterBottom: r * 2, diameterTop: 0, tessellation: 9 }, scene);
      cone.position.y = sc.crownStartHeight + i * sc.crownTierStep + sc.crownTierHeight / 2;
      tiers.push(cone);
    }
    const crownMesh = Mesh.MergeMeshes(tiers, true, true) as Mesh;
    crownMesh.name = "crown";
    crownMesh.material = litMaterial(scene, "needles");
    this.crowns = new Instanced(crownMesh);

    // Forest floor: ferns (low flattened cones), rocks and fallen logs.
    const fernMesh = CreateCylinder("fern", { height: 0.45, diameterBottom: 1.1, diameterTop: 0.08, tessellation: 7 }, scene);
    fernMesh.material = litMaterial(scene, "fern");
    this.ferns = new Instanced(fernMesh);
    const rockMesh = CreateSphere("rock", { diameter: 0.7, segments: 4 }, scene);
    rockMesh.material = litMaterial(scene, "rock");
    this.rocks = new Instanced(rockMesh);
    const logMesh = CreateCylinder("log", { height: 3, diameter: 0.4, tessellation: 7 }, scene);
    logMesh.rotation.z = Math.PI / 2; // lying down, along x
    logMesh.bakeCurrentTransformIntoVertices();
    logMesh.material = litMaterial(scene, "log");
    this.logs = new Instanced(logMesh);

    // Meadow: grass tufts (three-sided spikes) and flowers.
    const grassMesh = CreateCylinder("grass", { height: 0.36, diameterBottom: 0.12, diameterTop: 0, tessellation: 3 }, scene);
    const grassMat = litMaterial(scene, "grass");
    grassMat.emissiveColor = new Color3(0.06, 0.1, 0.04);
    grassMesh.material = grassMat;
    this.grass = new Instanced(grassMesh);
    const flowerMesh = CreateSphere("flower", { diameter: 0.18, segments: 4 }, scene);
    const flowerMat = litMaterial(scene, "flowerMat");
    flowerMat.emissiveColor = new Color3(0.25, 0.25, 0.25);
    flowerMesh.material = flowerMat;
    this.flowers = new Instanced(flowerMesh);
    for (const i of [this.ferns, this.rocks, this.logs, this.grass, this.flowers, this.crowns]) i.mesh.setEnabled(false);

    // Sky dome and sun: invisible in the forest, fading in with the meadow.
    this.skyMat = new StandardMaterial("sky", scene);
    this.skyMat.disableLighting = true;
    this.skyMat.fogEnabled = false;
    this.skyMat.backFaceCulling = false;
    this.skyMat.specularColor = Color3.Black();
    // Unlit: the painted texture is the colour (painted absolutely, horizon = the meadow's fog colour), faded in by alpha.
    this.skyMat.emissiveTexture = skyTexture(scene, tuning.visual.skyField, sc.skyZenith);
    this.skyMat.emissiveColor = Color3.Black();
    this.skyMat.diffuseColor = Color3.Black();
    this.skyMat.alpha = 0;
    this.sky = CreateSphere("skyDome", { diameter: sc.skyRadius * 2, segments: 24 }, scene);
    this.sky.material = this.skyMat;
    this.sky.infiniteDistance = true;
    this.sky.isPickable = false;
    this.sky.renderingGroupId = 0;
    this.sky.setEnabled(false);

    const el = (sc.sunElevationDegrees * Math.PI) / 180;
    const az = (sc.sunAzimuthDegrees * Math.PI) / 180;
    const dir = new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    this.sunDiscMat = new StandardMaterial("sunDisc", scene);
    this.sunDiscMat.disableLighting = true;
    this.sunDiscMat.fogEnabled = false;
    this.sunDiscMat.emissiveColor = Color3.FromArray(sc.sunColor);
    this.sunDiscMat.diffuseColor = Color3.Black();
    this.sunDiscMat.alpha = 0;
    this.sunDisc = CreateSphere("sunDisc", { diameter: sc.sunSize, segments: 8 }, scene);
    this.sunDisc.material = this.sunDiscMat;
    this.sunDisc.infiniteDistance = true;
    this.sunDisc.position = dir.scale(sc.skyRadius * 0.9);
    this.sunDisc.isPickable = false;
    this.sunDisc.setEnabled(false);

    this.sun = new DirectionalLight("sun", dir.scale(-1), scene);
    this.sun.intensity = 0;
    this.sun.diffuse = Color3.FromArray(sc.sunColor);
    this.sun.specular = Color3.Black();
  }

  /** Trees: collision trees nearby plus far silhouettes (the meadow's tree line), which never collide. */
  setTrees(near: readonly Tree[], far: readonly Tree[] = []): void {
    const sc = this.tuning.scenery;
    const h = this.tuning.world.trunkHeight;
    const trunks: Array<{ m: Matrix; c: Rgb }> = [];
    const crowns: Array<{ m: Matrix; c: Rgb }> = [];
    const farFrom = near.length; // the far tree line is always conifers: bare poles read as odd in the distance
    [...near, ...far].forEach((t, i) => {
      const birch = i < farFrom && speciesAt(t.x, t.z, sc.birchShare) === "birch";
      const k = (t.scale - 0.8) / 0.5; // 0–1 from the tree's own size
      trunks.push({ m: at(t.x, h / 2, t.z, t.scale, 1, t.scale), c: tint((birch ? sc.birchTrunkColor : sc.conifertrunkColor), k, sc.trunkColorVariation) });
      if (!birch) {
        const tall = 0.85 + 0.3 * k;
        crowns.push({ m: at(t.x, 0, t.z, t.scale * 0.95, tall, t.scale * 0.95, t.x * 7.3 + t.z), c: tint(sc.crownColor, 1 - k, sc.crownColorVariation) });
      }
    });
    this.trunks.set(trunks);
    this.crowns.set(crowns);
  }

  setCover(cover: readonly Cover[]): void {
    const sc = this.tuning.scenery;
    const ferns: Array<{ m: Matrix; c: Rgb }> = [];
    const rocks: Array<{ m: Matrix; c: Rgb }> = [];
    const logs: Array<{ m: Matrix; c: Rgb }> = [];
    for (const c of cover) {
      if (c.kind === "fern") ferns.push({ m: at(c.x, 0.2 * c.scale, c.z, c.scale * 1.5, c.scale * 0.75, c.scale * 1.5, c.rot), c: tint(sc.fernColor, c.shade, 0.45) });
      else if (c.kind === "rock") rocks.push({ m: at(c.x, 0.1 * c.scale, c.z, c.scale * 1.3, c.scale * 0.55, c.scale, c.rot), c: tint(sc.rockColor, c.shade, 0.35) });
      else logs.push({ m: at(c.x, 0.2 * c.scale, c.z, c.scale, c.scale, c.scale, c.rot), c: tint(sc.logColor, c.shade, 0.3) });
    }
    this.ferns.set(ferns);
    this.rocks.set(rocks);
    this.logs.set(logs);
  }

  setGrass(tufts: readonly Tuft[]): void {
    const colors = this.tuning.scenery.grassColors;
    this.grass.set(tufts.map((t) => ({ m: at(t.x, 0.18 * t.scale, t.z, t.scale, t.scale * 1.1, t.scale, t.rot), c: colors[Math.floor(t.shade * colors.length) % colors.length] })));
  }

  setFlowers(flowers: readonly Flower[]): void {
    const palette: Rgb[] = [[1, 0.9, 0.3], [1, 1, 1], [1, 0.6, 0.75], [0.75, 0.65, 1], [1, 0.6, 0.3]];
    this.flowers.set(flowers.map((f) => ({ m: at(f.x, 0.14 * f.size, f.z, f.size, f.size, f.size), c: palette[Math.floor(f.hue * palette.length) % palette.length] })));
  }

  /** Every frame: keep the ground under the player, and fade the sky and sun in with the meadow (0–1). */
  update(x: number, z: number, field: number, ground: Rgb): void {
    this.ground.position.x = Math.round(x / this.period) * this.period;
    this.ground.position.z = Math.round(z / this.period) * this.period;
    this.groundMat.diffuseColor.copyFromFloats(ground[0], ground[1], ground[2]);
    const on = field > 0.02;
    this.sky.setEnabled(on);
    this.sunDisc.setEnabled(on);
    this.skyMat.alpha = field;
        this.sunDiscMat.alpha = field * field;
    this.sun.intensity = this.tuning.scenery.sunLightIntensity * field;
  }
}
