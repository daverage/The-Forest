/**
 * What the world looks like (GDD: World and visual design): low-poly conifers with layered crowns and pale
 * birches, a mottled ground that stays still as the player walks, ferns, rocks and logs on the forest floor,
 * a sky dome and sun that only show in the meadow, long grass, and a far tree line. Every kind is one thin-
 * instanced mesh, so the whole world is a handful of draw calls. All of it is decoration: only trunks collide.
 */
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { CreateDisc } from "@babylonjs/core/Meshes/Builders/discBuilder";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { Tuning } from "../state/StateModel";
import { FlapPlugin, WindPlugin, windState } from "./wind";
import { speciesAt, treeLook, type Cover, type Species, type Tuft } from "../world/scatter";
import type { Flower, Tree } from "../world/tiles";
import { importGlb } from "./loadGlb";
import { AtlasCellPlugin, VegetationBudgetPlugin, bushPlant, cardMaterial, cardTint, coniferCrown, fernPlant, flowerCards, grassTuft, leafyCrown, seedOf, WILDFLOWER_CELLS, type CardName } from "./foliage";
import { meadowPatch, plantRank, withinPlantBudget, type PlantBudget } from "./vegetation";
import butterflyData from "./butterflyData.json";
import { hillSurface } from "./hills";
import { treeSurface } from "./treeSurface";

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
const at = (x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rotY = 0, leanX = 0, leanZ = 0): Matrix =>
  Matrix.Compose(new Vector3(sx, sy, sz), rotY === 0 && leanX === 0 && leanZ === 0 ? Q : Quaternion.RotationYawPitchRoll(rotY, leanX, leanZ), new Vector3(x, y, z));

/**
 * A tree's matrix, anchored at its base: scale, lift the (centred) mesh up, lean about the base, turn, then stand it
 * where it grows. (Leaning about the middle of the trunk, as an earlier version did, left the foot floating or
 * sunk and the crown in the wrong place.)
 */
const treeAt = (x: number, z: number, sx: number, sy: number, sz: number, spin: number, leanX: number, leanZ: number, lift = 0): Matrix =>
  Matrix.Scaling(sx, sy, sz)
    .multiply(Matrix.Translation(0, lift, 0))
    .multiply(Matrix.RotationYawPitchRoll(spin, leanX, leanZ))
    .multiply(Matrix.Translation(x, 0, z));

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
/** `quick`: the blue rises quickly above the horizon (explore's clear day). `clouds`: how strongly the clouds are painted (1 = the meadow's). */
function skyTexture(scene: Scene, horizon: Rgb, zenithTint: Rgb, quick = false, clouds = 1): DynamicTexture {
  const w = 1024;
  const h = 512;
  const tex = new DynamicTexture("skyTex", { width: w, height: h }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  // The sphere's v runs from one pole to the other: paint the gradient symmetrically so the horizon is the middle.
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  const css = (c: readonly number[]) => `rgb(${c.map((v) => Math.round(Math.min(1, v) * 255)).join(",")})`;
  const z = css(horizon.map((c, i) => c * zenithTint[i]));
  grad.addColorStop(0, z);
  if (quick) {
    const mid = css(horizon.map((c, i) => c * (0.3 + 0.7 * zenithTint[i])));
    grad.addColorStop(0.42, mid);
    grad.addColorStop(0.58, mid);
  }
  grad.addColorStop(0.5, css(horizon));
  grad.addColorStop(1, z);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  let s = 424242;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 34; i++) {
    const cy = h * (0.12 + rnd() * 0.3);
    const cx = rnd() * w;
    for (const flip of [false, true]) {
      const y = flip ? h - cy : cy;
      for (let k = 0; k < 9; k++) {
        ctx.fillStyle = `rgba(255,255,255,${Math.min(1, (0.05 + rnd() * 0.08) * clouds)})`;
        const px = cx + (rnd() - 0.5) * 140;
        const py = y + (rnd() - 0.5) * 16;
        const rx = 48 + rnd() * 80;
        const ry = 8 + rnd() * 14;
        // Drawn again one texture-width either side, so a cloud crossing the edge of the picture continues on the other side (no seam).
        for (const shift of [-w, 0, w]) {
          ctx.beginPath();
          ctx.ellipse(px + shift, py, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  tex.update(true);
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  return tex;
}

/** A small flock drawn as one thin-instanced mesh whose matrices are rewritten every frame (one draw call however many there are). */
class Flock {
  readonly mesh: Mesh;
  readonly matrices: Float32Array;
  constructor(mesh: Mesh, readonly count: number, colors: Rgb[]) {
    this.mesh = mesh;
    this.matrices = new Float32Array(count * 16);
    const col = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) col.set([...colors[i % colors.length], 1], i * 4);
    for (let i = 0; i < count; i++) Matrix.Scaling(0, 0, 0).copyToArray(this.matrices, i * 16);
    mesh.thinInstanceSetBuffer("matrix", this.matrices, 16, false);
    mesh.thinInstanceSetBuffer("color", col, 4, true);
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.isPickable = false;
    mesh.setEnabled(false);
  }
  put(i: number, m: Matrix): void {
    m.copyToArray(this.matrices, i * 16);
  }
  commit(): void {
    this.mesh.thinInstanceBufferUpdated("matrix");
  }
}

/** A flat mesh from polygons given in the XZ plane (y up), both faces drawn. */
function flatShape(scene: Scene, name: string, quads: number[][]): Mesh {
  const pos: number[] = [];
  const idx: number[] = [];
  const nrm: number[] = [];
  for (const q of quads) {
    const o = pos.length / 3;
    for (let i = 0; i < q.length; i += 2) {
      pos.push(q[i], 0, q[i + 1]);
      nrm.push(0, 1, 0);
    }
    for (let i = 1; i < q.length / 2 - 1; i++) idx.push(o, o + i, o + i + 1);
  }
  const vd = new VertexData();
  vd.positions = pos;
  vd.indices = idx;
  vd.normals = nrm;
  const mesh = new Mesh(name, scene);
  vd.applyToMesh(mesh);
  const mat = new StandardMaterial(`${name}Mat`, scene);
  mat.disableLighting = true;
  mat.emissiveColor = Color3.White();
  mat.backFaceCulling = false;
  mesh.material = mat;
  return mesh;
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
  private readonly birchTrunks: Instanced;
  private readonly beechTrunks: Instanced;
  private readonly beechMat: StandardMaterial;
  private readonly shadows: Instanced;
  private readonly stumps: Instanced;
  private readonly crownShadows: Instanced;
  private readonly shadowMat: StandardMaterial;
  private readonly crownShadowMat: StandardMaterial;
  private readonly shafts: Instanced;
  private playerX = 0;
  private butterflies!: Flock;
  private birds!: Flock;
  private butterflyState: Array<{ ax: number; az: number; h: number; phase: number; speed: number; vis: number; here: boolean }> = [];
  private playerZ = 0;
  private readonly shaftMat: StandardMaterial;
  /** Set from the player's setting: weak wind. */
  reducedMotion = false;
  private readonly meadow: Mesh;
  private readonly meadowMat: StandardMaterial;
  private readonly barkMat: StandardMaterial;
  private readonly birchMat: StandardMaterial;
  readonly moon: DirectionalLight;
  /** Average colour of each photographic texture once loaded (so tints keep the mood colour), else null. */
  private means: { ground: number[] | null; meadow: number[] | null; bark: number[] | null; birch: number[] | null; beech: number[] | null } = { ground: null, meadow: null, bark: null, birch: null, beech: null };
  private lastTrees: { near: readonly Tree[]; far: readonly Tree[] } = { near: [], far: [] };
  private lastField = 0;
  private lastGround: Rgb = [0.2, 0.2, 0.2];
  private readonly crownMeshes: Record<Species, Instanced>;
  /** How common each kind of tree is (explore has its own, with more broadleaves). */
  species: Partial<Record<Species, number>>;
  private readonly ferns: Instanced;
  private readonly bushes: Instanced;
  private readonly mushroomCaps: Instanced;
  private readonly mushroomStems: Instanced;
  /** 0–1: explore's daylight (the sun shines in the forest, no moon). */
  private day = 0;
  private pathMesh: Mesh | null = null;
  private readonly scene: Scene;
  private readonly rocks: Instanced;
  private readonly logs: Instanced;
  /**
   * Photo-scanned rocks, stumps and fallen trunks (Poly Haven CC0, simplified by tools/make-scans.mjs), once loaded (loadScans):
   * they then take the place of the built rocks, stumps and logs. Several shapes of rock and stump, so no two neighbours match.
   */
  private scans: { rocks: Instanced[]; stumps: Instanced[]; logs: Instanced[] } | null = null;
  private lastCover: readonly Cover[] = [];
  /** The sky photo has loaded and is on the dome (the painted day sky then never replaces it). */
  private skyPhotoLoaded = false;
  private readonly grass: Instanced;
  private readonly flowers: Instanced;
  private readonly hills: Mesh;
  private readonly farHills: Mesh;
  private readonly farHillsMat: StandardMaterial;
  private readonly hillsMat: StandardMaterial;
  private readonly sunGlow: Mesh;
  private readonly sunGlowMat: StandardMaterial;
  private readonly motes: ParticleSystem;
  private readonly moteAnchor = new Vector3();
  private readonly period: number;
  private readonly groundBudget: PlantBudget;
  private readonly crownBudget: PlantBudget;
  private qualityLevel = 0;
  private qualityElapsed = Infinity;
  private qualityFrom: { density: number; distance: number; crownDensity: number; crownDistance: number };
  private lastGrass: readonly Tuft[] = [];
  private lastFlowers: readonly Flower[] = [];

  constructor(scene: Scene, private readonly tuning: Tuning) {
    const w = tuning.world;
    const sc = tuning.scenery;
    this.period = sc.groundTexturePeriod;
    this.species = sc.species;
    this.scene = scene;
    const q = tuning.quality;
    this.groundBudget = { density: q.grassDensity[0], distance: q.grassDistance[0], fade: q.plantFadeMetres, band: q.plantDensityBand, x: 0, z: 0 };
    this.crownBudget = { ...this.groundBudget, density: q.crownDensity[0], distance: q.crownDetailDistance[0] };
    this.qualityFrom = { density: this.groundBudget.density, distance: this.groundBudget.distance, crownDensity: this.crownBudget.density, crownDistance: this.crownBudget.distance };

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
    // The meadow floor is a second plane just above, fading in with the meadow.
    this.meadowMat = new StandardMaterial("meadowGround", scene);
    this.meadowMat.specularColor = Color3.Black();
    this.meadowMat.diffuseColor = Color3.FromArray(tuning.visual.groundField);
    this.meadowMat.alpha = 0;
    this.meadow = CreateGround("meadowGround", { width: 400, height: 400 }, scene);
    this.meadow.position.y = 0.02;
    this.meadow.material = this.meadowMat;
    this.meadow.isPickable = false;
    this.meadow.alphaIndex = 4; // after the sky (1 to 3), before explore's paths (5)
    this.meadow.setEnabled(false);

    // A single stem and root surface avoids mismatched bark scale, collars and joins at ground level.
    const stem = (name: string) => {
      const mesh = new Mesh(name, scene);
      const surface = treeSurface(w.trunkHeight, w.trunkRadius, sc.trunkTopRatio, sc.roots);
      const data = new VertexData();
      data.positions = surface.positions;
      data.indices = surface.indices;
      data.uvs = surface.uvs;
      const normals: number[] = [];
      VertexData.ComputeNormals(surface.positions, surface.indices, normals);
      // The duplicated UV seam needs matching normals as well as matching positions.
      const stride = sc.roots.segments + 1;
      for (let i = 0; i < surface.sideVertexCount; i += stride) {
        const first = i * 3, last = (i + sc.roots.segments) * 3;
        const normal = new Vector3(normals[first] + normals[last], normals[first + 1] + normals[last + 1], normals[first + 2] + normals[last + 2]).normalize();
        normal.toArray(normals, first);
        normal.toArray(normals, last);
      }
      data.normals = normals;
      data.applyToMesh(mesh);
      return mesh;
    };
    const trunkMesh = stem("trunk");
    this.barkMat = litMaterial(scene, "bark");
    new WindPlugin(this.barkMat, sc.wind.treeAmount, sc.wind.treeSpeed, true);
    trunkMesh.material = this.barkMat;
    this.trunks = new Instanced(trunkMesh);
    // A separate mesh, not a clone: clones share geometry, and thin-instance colours then get mixed up.
    const birchMesh = stem("birchTrunk");
    this.birchMat = litMaterial(scene, "birchBark");
    new WindPlugin(this.birchMat, sc.wind.treeAmount, sc.wind.treeSpeed, true);
    birchMesh.material = this.birchMat;
    this.birchTrunks = new Instanced(birchMesh);
    // Beech: smooth grey-green bark (its own mesh and material; a clone would mix up the instance colours).
    const beechMesh = stem("beechTrunk");
    this.beechMat = litMaterial(scene, "beechBark");
    new WindPlugin(this.beechMat, sc.wind.treeAmount, sc.wind.treeSpeed, true);
    beechMesh.material = this.beechMat;
    this.beechTrunks = new Instanced(beechMesh);

    // Soft contact shadows under every tree: a dark radial gradient on a flat disc just above the ground.
    const softDisc = (name: string, alpha: number, radius: number) => {
      const tex = new DynamicTexture(`${name}Tex`, 64, scene, true);
      const c = tex.getContext();
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, "rgb(255,255,255)");
      g.addColorStop(0.55, "rgb(150,150,150)");
      g.addColorStop(1, "rgb(0,0,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
      tex.update();
      tex.getAlphaFromRGB = true;
      const mat = new StandardMaterial(name, scene);
      mat.diffuseColor = Color3.Black();
      mat.specularColor = Color3.Black();
      mat.disableLighting = true;
      mat.emissiveColor = Color3.Black();
      mat.opacityTexture = tex;
      mat.alpha = alpha;
      mat.zOffset = -2;
      const mesh = CreateDisc(name, { radius, tessellation: 16 }, scene);
      mesh.bakeTransformIntoVertices(Matrix.RotationX(Math.PI / 2)); // flat, facing up
      mesh.material = mat;
      return { mesh, mat };
    };
    const sh = softDisc("treeShadow", sc.shadow.alpha, sc.shadow.radius);
    this.shadowMat = sh.mat;
    this.shadows = new Instanced(sh.mesh);
    const ch = softDisc("crownShadow", sc.shadow.crownAlpha, sc.shadow.crownRadius);
    this.crownShadowMat = ch.mat;
    this.crownShadows = new Instanced(ch.mesh);

    // Light shafts through the canopy: tall faint crossed planes, only when Light is high (desktop only).
    // A soft column: a smooth bell across its width, fading to nothing at both ends (so no hard edge, no "searchlight").
    const SW = 64;
    const SH = 256;
    const shaftTex = new DynamicTexture("shaftTex", { width: SW, height: SH }, scene, true);
    const sctx = shaftTex.getContext() as unknown as CanvasRenderingContext2D;
    const img = sctx.createImageData(SW, SH);
    for (let y = 0; y < SH; y++) {
      const along = Math.sin((Math.PI * y) / (SH - 1)) ** 1.6;
      for (let x = 0; x < SW; x++) {
        const dx = (x / (SW - 1)) * 2 - 1;
        const across = Math.exp(-dx * dx * 3.2);
        const v = Math.round(255 * along * across);
        const o = (y * SW + x) * 4;
        img.data[o] = v;
        img.data[o + 1] = v;
        img.data[o + 2] = v;
        img.data[o + 3] = 255;
      }
    }
    sctx.putImageData(img, 0, 0);
    shaftTex.update();
    shaftTex.getAlphaFromRGB = true;
    this.shaftMat = new StandardMaterial("shaft", scene);
    this.shaftMat.disableLighting = true;
    this.shaftMat.emissiveColor = Color3.FromArray(sc.shafts.color);
    this.shaftMat.opacityTexture = shaftTex;
    this.shaftMat.backFaceCulling = false;
    this.shaftMat.alpha = 0;
    this.shaftMat.alphaMode = 1; // additive: light adds to what is behind it
    const planes: Mesh[] = [0, Math.PI / 2].map((rot, i) => {
      const pl = CreatePlane(`shaftPlane${i}`, { width: sc.shafts.width, height: sc.shafts.height }, scene);
      pl.rotation.y = rot;
      pl.position.y = sc.shafts.height / 2;
      pl.bakeCurrentTransformIntoVertices();
      return pl;
    });
    const shaftMesh = Mesh.MergeMeshes(planes, true, true) as Mesh;
    shaftMesh.name = "shaft";
    shaftMesh.material = this.shaftMat;
    this.shafts = new Instanced(shaftMesh);
    shaftMesh.setEnabled(false);

    // Broken stumps: a short, jagged trunk with a splintered top.
    const stumpMesh = CreateCylinder("stump", { height: 1.1, diameterBottom: 0.95, diameterTop: 0.55, tessellation: 6 }, scene);
    stumpMesh.bakeTransformIntoVertices(Matrix.Translation(0, 0.55, 0));
    const splinter = CreateCylinder("splinter", { height: 0.7, diameterBottom: 0.3, diameterTop: 0.02, tessellation: 4 }, scene);
    splinter.position.set(0.12, 1.4, 0.05);
    splinter.rotation.z = 0.15;
    splinter.bakeCurrentTransformIntoVertices();
    const stumpMerged = Mesh.MergeMeshes([stumpMesh, splinter], true, true) as Mesh;
    stumpMerged.name = "stump";
    stumpMerged.material = litMaterial(scene, "stump");
    this.stumps = new Instanced(stumpMerged);

    // Crowns: one mesh per kind of tree (never clones, so each keeps its own instance colours).
    const crownMat = (name: string) => {
      const m = litMaterial(scene, name);
      new WindPlugin(m, sc.wind.treeAmount, sc.wind.treeSpeed, true);
      return m;
    };
    // Conifers and broadleaves are photo cards (visual/foliage.ts, textures from tools/make-foliage.py): branch sprays for fir,
    // spruce and pine, leafy clumps for oak, beech and birch. Each keeps its old silhouette (height, spread) and tuned colour.
    const cardCrownMat = (name: string, card: CardName) => {
      const m = cardMaterial(scene, name, card);
      new WindPlugin(m, sc.wind.treeAmount, sc.wind.treeSpeed, true);
      return m;
    };
    const fc = sc.foliage;
    const fir = coniferCrown(scene, "firCrown", { ...fc.fir, seed: seedOf("fir") });
    fir.material = cardCrownMat("firNeedles", "fir-branch");
    const spruce = coniferCrown(scene, "spruceCrown", { ...fc.spruce, seed: seedOf("spruce") });
    spruce.material = cardCrownMat("spruceNeedles", "fir-branch");
    // A pine: bare trunk, then a wide, flat top of long-needled sprays.
    const pine = coniferCrown(scene, "pineCrown", { ...fc.pine, seed: seedOf("pine") });
    pine.material = cardCrownMat("pineNeedles", "pine-branch");
    // A birch: a light, open crown of small leafy clumps high on the pale trunk.
    const birchCrown = leafyCrown(scene, "birchCrown", { ...fc.birch, seed: seedOf("birch") });
    birchCrown.material = cardCrownMat("birchLeaves", "leaf-clump");
    // A dead tree: a few bare branches sticking out of the upper trunk.
    const sticks: Mesh[] = [];
    for (let i = 0; i < sc.snag.branches; i++) {
      const stick = CreateCylinder(`stick${i}`, { height: 2.2 - 0.25 * i, diameterBottom: 0.1, diameterTop: 0.02, tessellation: 4 }, scene);
      stick.bakeTransformIntoVertices(Matrix.Translation(0, (2.2 - 0.25 * i) / 2, 0));
      stick.rotation.z = (i % 2 ? -1 : 1) * (0.9 + 0.12 * i);
      stick.rotation.y = i * 2.4;
      stick.position.y = 5.5 + i * 1.3;
      stick.bakeCurrentTransformIntoVertices();
      sticks.push(stick);
    }
    const snagCrown = Mesh.MergeMeshes(sticks, true, true) as Mesh;
    snagCrown.name = "snagBranches";
    snagCrown.material = crownMat("snagBranches");
    const oak = leafyCrown(scene, "oakCrown", { ...fc.oak, seed: seedOf("oak") });
    oak.material = cardCrownMat("oakLeaves", "leaf-clump");
    const beech = leafyCrown(scene, "beechCrown", { ...fc.beech, seed: seedOf("beech") });
    beech.material = cardCrownMat("beechLeaves", "leaf-clump");
    this.crownMeshes = { fir: new Instanced(fir), spruce: new Instanced(spruce), pine: new Instanced(pine), birch: new Instanced(birchCrown), snag: new Instanced(snagCrown), oak: new Instanced(oak), beech: new Instanced(beech) };

    // Forest floor: ferns (low flattened cones), rocks and fallen logs.
    // A fern: a ring of arching fronds (photo cards of real fern fronds).
    const fernMesh = fernPlant(scene, "fern", { ...fc.fern, seed: seedOf("fern") });
    fernMesh.material = cardMaterial(scene, "fern", "fern-fronds");
    new WindPlugin(fernMesh.material as StandardMaterial, sc.wind.grassAmount * 0.6, sc.wind.speed * 1.2);
    this.ferns = new Instanced(fernMesh);
    const rockMesh = CreateSphere("rock", { diameter: 0.7, segments: 4 }, scene);
    rockMesh.material = litMaterial(scene, "rock");
    this.rocks = new Instanced(rockMesh);
    const logMesh = CreateCylinder("log", { height: 3, diameter: 0.4, tessellation: 7 }, scene);
    logMesh.rotation.z = Math.PI / 2; // lying down, along x
    logMesh.bakeCurrentTransformIntoVertices();
    logMesh.material = litMaterial(scene, "log");
    this.logs = new Instanced(logMesh);
    // Explore's undergrowth: low clumps of leaves (bramble, holly, hazel), and little clusters of brown mushrooms.
    const bushMesh = bushPlant(scene, "bush", sc.bush.size, seedOf("bush"));
    bushMesh.material = cardMaterial(scene, "bushLeaves", "shrub-clump");
    new WindPlugin(bushMesh.material as StandardMaterial, sc.wind.grassAmount * 0.3, sc.wind.speed);
    this.bushes = new Instanced(bushMesh);
    const spots: Array<[number, number, number]> = [[0, 0, 1], [0.13, 0.07, 0.7], [-0.09, 0.12, 0.55]];
    const caps = spots.map(([x, z, k], i) => {
      const cap = CreateSphere(`cap${i}`, { diameter: 0.16 * k, segments: 5, slice: 0.5 }, scene);
      cap.scaling.y = 0.6;
      cap.position.set(x, 0.12 * k, z);
      cap.bakeCurrentTransformIntoVertices();
      return cap;
    });
    const capMesh = Mesh.MergeMeshes(caps, true, true) as Mesh;
    capMesh.name = "mushroomCaps";
    capMesh.material = litMaterial(scene, "mushroomCap");
    this.mushroomCaps = new Instanced(capMesh);
    const stems = spots.map(([x, z, k], i) => {
      const stem = CreateCylinder(`stem${i}`, { height: 0.12 * k, diameterTop: 0.03 * k, diameterBottom: 0.04 * k, tessellation: 5 }, scene);
      stem.position.set(x, 0.06 * k, z);
      stem.bakeCurrentTransformIntoVertices();
      return stem;
    });
    const stemMesh = Mesh.MergeMeshes(stems, true, true) as Mesh;
    stemMesh.name = "mushroomStems";
    stemMesh.material = litMaterial(scene, "mushroomStem");
    this.mushroomStems = new Instanced(stemMesh);

    // Grass: tufts of three crossed photo cards (real grass, tools/make-foliage.py), in the meadow and, in explore, under the trees.
    const grassMesh = grassTuft(scene, "grass", fc.grass.width, fc.grass.height);
    const grassMat = cardMaterial(scene, "grass", "grass-tuft");
    new WindPlugin(grassMat, sc.wind.grassAmount, sc.wind.speed * 1.4);
    grassMesh.material = grassMat;
    this.grass = new Instanced(grassMesh);
    // Wildflowers: real flower scans (dandelion, celandine, periwinkle, ursinia, gazania, empodium; tools/make-foliage.py), eight
    // plants in one atlas, each flower showing its own cell (AtlasCellPlugin): one mesh, one draw call.
    const flowerMesh = flowerCards(scene, "wildflowers", sc.foliage.flowers.width, sc.foliage.flowers.height);
    const flowerMat = cardMaterial(scene, "wildflowers", "wildflowers");
    new WindPlugin(flowerMat, sc.wind.grassAmount * 0.8, sc.wind.speed * 1.3);
    new AtlasCellPlugin(flowerMat, WILDFLOWER_CELLS);
    flowerMesh.material = flowerMat;
    this.flowers = new Instanced(flowerMesh);

    // Two bands of rolling terrain, with shaded slopes. Their haze is applied below rather than using the forest's dense fog,
    // which turned the whole horizon almost white. They follow the player, like distant scenery.
    const hillRing = (name: string, radius: number, height: number, phase: number): { mesh: Mesh; mat: StandardMaterial } => {
      const surface = hillSurface(radius, height, phase, sc.hills);
      const vd = new VertexData();
      vd.positions = surface.positions;
      vd.indices = surface.indices;
      vd.colors = surface.colors;
      vd.normals = [];
      VertexData.ComputeNormals(surface.positions, surface.indices, vd.normals);
      const mesh = new Mesh(name, scene);
      vd.applyToMesh(mesh);
      const mat = new StandardMaterial(`${name}Mat`, scene);
      mat.disableLighting = true; // slope shading is baked into vertex colours, independent of the local forest lights
      mat.fogEnabled = false;
      mat.specularColor = Color3.Black();
      mat.backFaceCulling = false;
      mesh.material = mat;
      mesh.isPickable = false;
      mesh.alwaysSelectAsActiveMesh = true;
      mesh.setEnabled(false);
      return { mesh, mat };
    };
    const near = hillRing("hills", sc.hills.radius, sc.hills.height, 0.7);
    this.hills = near.mesh;
    this.hillsMat = near.mat;
    const far = hillRing("farHills", sc.hills.farRadius, sc.hills.farHeight, 2.4);
    this.farHills = far.mesh;
    this.farHillsMat = far.mat;

    // Life in the meadow: butterflies near the player and birds high above, each flock one draw call. Both are drawn flat and
    // "flap" by narrowing and widening (cheap, and it reads at this distance); they are set up here and moved in animate().
    // Butterflies: the owner's low-poly butterfly (tools/make-butterfly.py), wings spread and lying flat; the shader lifts the tips.
    const bvd = new VertexData();
    bvd.positions = butterflyData.positions;
    bvd.indices = butterflyData.indices;
    bvd.normals = [];
    VertexData.ComputeNormals(butterflyData.positions, butterflyData.indices, bvd.normals);
    const butterflyMesh = new Mesh("butterfly", scene);
    bvd.applyToMesh(butterflyMesh);
    const butterflyMat = new StandardMaterial("butterflyMat", scene);
    butterflyMat.disableLighting = true;
    butterflyMat.emissiveColor = Color3.White();
    butterflyMat.backFaceCulling = false;
    butterflyMesh.material = butterflyMat;
    new FlapPlugin(butterflyMesh.material as StandardMaterial, 1.5, 15, false);
    this.butterflies = new Flock(butterflyMesh, sc.life.butterflies, [[1, 0.62, 0.15], [1, 0.9, 0.3], [0.95, 0.95, 1], [0.45, 0.65, 1], [1, 0.5, 0.65]]);
    // Birds: a tapered body with a tail and two long wings in three segments, so the wing bends as it beats.
    const wingOf = (side: number) => [0, 0.12, side * 0.3, 0.15, side * 0.6, 0.08, side * 0.95, -0.1, side * 0.6, -0.12, side * 0.3, -0.12, 0, -0.14];
    const fuselage = [0, 0.3, 0.05, 0.12, 0.04, -0.2, 0.0, -0.36, -0.04, -0.2, -0.05, 0.12];
    const birdMesh = flatShape(scene, "birds", [wingOf(1), wingOf(-1), fuselage]);
    new FlapPlugin(birdMesh.material as StandardMaterial, 0.55, 7, true);
    (birdMesh.material as StandardMaterial).fogEnabled = false; // seen against the sky, never lost in the forest's haze
    this.birds = new Flock(birdMesh, sc.life.birds, [[0.1, 0.1, 0.13], [0.16, 0.15, 0.17], [0.92, 0.92, 0.95]]);
    this.butterflyState = Array.from({ length: sc.life.butterflies }, (_, i) => ({ ax: 0, az: 0, h: 0.5 + 1.3 * ((i * 0.37) % 1), phase: i * 1.9, speed: 0.8 + 0.5 * ((i * 0.61) % 1), vis: 0, here: false }));

    for (const i of [this.ferns, this.grass, this.flowers, this.bushes]) new VegetationBudgetPlugin(i.mesh.material as StandardMaterial, this.groundBudget);
    for (const i of Object.values(this.crownMeshes)) if (i.mesh.isVerticesDataPresent("foliageRank")) new VegetationBudgetPlugin(i.mesh.material as StandardMaterial, this.crownBudget, true);
    for (const i of [this.ferns, this.rocks, this.logs, this.grass, this.flowers, this.stumps, this.bushes, this.mushroomCaps, this.mushroomStems, ...Object.values(this.crownMeshes)]) i.mesh.setEnabled(false);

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
    // The sky dome and the sun are drawn first among the see-through things, so the meadow floor (also fading in) always sits in front of them.
    this.sky.alphaIndex = 1;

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
    this.sunDisc.alphaIndex = 2;
    // A soft glow round the sun: a big additive radial gradient that always faces the camera.
    const glowTex = new DynamicTexture("sunGlowTex", 128, scene, true);
    const gctx = glowTex.getContext();
    const gg = gctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gg.addColorStop(0, "rgba(255,244,214,1)");
    gg.addColorStop(0.25, "rgba(255,230,170,0.55)");
    gg.addColorStop(1, "rgba(255,220,150,0)");
    gctx.fillStyle = gg;
    gctx.fillRect(0, 0, 128, 128);
    glowTex.update();
    glowTex.hasAlpha = true;
    this.sunGlowMat = new StandardMaterial("sunGlow", scene);
    this.sunGlowMat.disableLighting = true;
    this.sunGlowMat.fogEnabled = false;
    this.sunGlowMat.emissiveTexture = glowTex;
    this.sunGlowMat.opacityTexture = glowTex;
    this.sunGlowMat.alphaMode = 1;
    this.sunGlowMat.alpha = 0;
    this.sunGlowMat.backFaceCulling = false;
    this.sunGlow = CreatePlane("sunGlow", { size: sc.sunSize * 7 }, scene);
    this.sunGlow.material = this.sunGlowMat;
    this.sunGlow.billboardMode = Mesh.BILLBOARDMODE_ALL;
    this.sunGlow.infiniteDistance = true;
    this.sunGlow.position = dir.scale(sc.skyRadius * 0.88);
    this.sunGlow.isPickable = false;
    this.sunGlow.setEnabled(false);
    this.sunGlow.alphaIndex = 3;

    // Drifting motes of pollen in the sunlight: a few dozen soft specks, only in the meadow.
    const moteTex = new DynamicTexture("moteTex", 32, scene, true);
    const mctx = moteTex.getContext();
    const mg = mctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    mg.addColorStop(0, "rgba(255,250,225,1)");
    mg.addColorStop(1, "rgba(255,250,225,0)");
    mctx.fillStyle = mg;
    mctx.fillRect(0, 0, 32, 32);
    moteTex.update();
    this.motes = new ParticleSystem("motes", sc.motes.count, scene);
    this.motes.particleTexture = moteTex;
    this.motes.emitter = this.moteAnchor;
    this.motes.minEmitBox = new Vector3(-sc.motes.radius, 0.3, -sc.motes.radius);
    this.motes.maxEmitBox = new Vector3(sc.motes.radius, 4.5, sc.motes.radius);
    this.motes.direction1 = new Vector3(-0.15, 0.05, -0.15);
    this.motes.direction2 = new Vector3(0.15, 0.2, 0.15);
    this.motes.minLifeTime = 7;
    this.motes.maxLifeTime = 12;
    this.motes.minSize = 0.04;
    this.motes.maxSize = 0.11;
    this.motes.minEmitPower = 0.3;
    this.motes.maxEmitPower = 0.8;
    this.motes.emitRate = sc.motes.count / 9;
    this.motes.blendMode = ParticleSystem.BLENDMODE_ADD;
    this.motes.color1 = new Color4(1, 0.96, 0.8, 0.7);
    this.motes.color2 = new Color4(1, 0.9, 0.6, 0.5);
    this.motes.colorDead = new Color4(1, 0.9, 0.6, 0);
    this.motes.gravity = new Vector3(0, 0.02, 0);

    this.sun = new DirectionalLight("sun", dir.scale(-1), scene);
    this.sun.intensity = 0;
    this.sun.diffuse = Color3.FromArray(sc.sunColor);
    this.sun.specular = Color3.Black();
    // A faint cool light from above and to one side, so trunks and the floor have a lit and a shaded side.
    this.moon = new DirectionalLight("moon", new Vector3(-0.35, -0.85, 0.4), scene);
    this.moon.diffuse = Color3.FromArray(sc.moonColor);
    this.moon.specular = Color3.Black();
    this.moon.intensity = sc.moonIntensity;
  }

  /**
   * Swap the procedural stand-ins for the photographic textures (CC0, Poly Haven; see CREDITS.md). Any texture
   * that is missing simply keeps its stand-in, so the experience always works.
   */
  async loadTextures(directoryUrl: string): Promise<void> {
    const scene = this.ground.getScene();
    let manifest: { textures: Record<string, { diffuse: string; normal: string; mean: number[] }> };
    try {
      const res = await fetch(new URL("manifest.json", directoryUrl));
      if (!res.ok) return;
      manifest = await res.json();
    } catch {
      return;
    }
    const sc = this.tuning.scenery;
    const apply = (name: string, mat: StandardMaterial, uScale: number, vScale: number, key: keyof Scenery["means"]) => {
      const info = manifest.textures[name];
      if (!info) return;
      const diffuse = new Texture(new URL(info.diffuse, directoryUrl).href, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE, () => {
        // Only once it has loaded do we switch to it and tint by its average colour.
        mat.diffuseTexture = diffuse;
        const normal = new Texture(new URL(info.normal, directoryUrl).href, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
        normal.uScale = uScale;
        normal.vScale = vScale;
        normal.anisotropicFilteringLevel = 4;
        mat.bumpTexture = normal;
        mat.bumpTexture.level = key === "ground" || key === "meadow" ? sc.normalStrength : sc.barkNormalStrength;
        this.means[key] = info.mean;
        this.setTrees(this.lastTrees.near, this.lastTrees.far);
        this.update(0, 0, this.lastField, this.lastGround, true);
      });
      diffuse.uScale = uScale;
      diffuse.vScale = vScale;
      diffuse.anisotropicFilteringLevel = 4;
    };
    const period = this.period;
    apply("forest_leaves_02", this.groundMat, 400 / period, 400 / period, "ground");
    apply("grass004", this.meadowMat, 400 / sc.meadowTexturePeriod, 400 / sc.meadowTexturePeriod, "meadow");
    apply("knotted_pine_bark", this.barkMat, 1, sc.barkRepeatsAlong, "bark");
    apply("birch_bark", this.birchMat, 1, sc.barkRepeatsAlong, "birch");
    apply("beech_bark", this.beechMat, 1, sc.barkRepeatsAlong, "beech");
  }

  private tinted(c: readonly number[], mean: number[] | null): number[] {
    // A photographic texture has its own average colour; dividing by it keeps the scene's mood colour as the average.
    return mean ? [c[0] / mean[0], c[1] / mean[1], c[2] / mean[2]] : [...c];
  }

  /** Trees: collision trees nearby plus far silhouettes (the meadow's tree line), which never collide. */
  setTrees(near: readonly Tree[], far: readonly Tree[] = []): void {
    this.lastTrees = { near, far };
    const sc = this.tuning.scenery;
    const h = this.tuning.world.trunkHeight;
    const trunks: Array<{ m: Matrix; c: Rgb }> = [];
    const birchTrunks: Array<{ m: Matrix; c: Rgb }> = [];
    const beechTrunks: Array<{ m: Matrix; c: Rgb }> = [];
    const crowns: Record<Species, Array<{ m: Matrix; c: Rgb }>> = { spruce: [], fir: [], pine: [], birch: [], snag: [], oak: [], beech: [] };
    const farFrom = near.length; // the far tree line is conifers only: bare poles read as odd in the distance
    [...near, ...far].forEach((t, i) => {
      const kind = speciesAt(t.x, t.z, this.species, i >= farFrom);
      const look = treeLook(t.x, t.z, sc.lean.maxDegrees, sc.lean.heightVariation);
      const k = (t.scale - 0.8) / 0.5; // 0–1 from the tree's own size
      const tall = look.height * (kind === "pine" ? sc.pine.trunkHeightScale : 1);
      const spin = t.x * 7.3 + t.z;
      // The trunk and its crown share one lean, so the crown stays on the trunk.
      const trunk = treeAt(t.x, t.z, t.scale, tall, t.scale, spin, look.leanX, look.leanZ, (h * tall) / 2);
      // The crown sits at the trunk's base and tilts with it, so its height is measured up the leaning trunk.
      const crown = (sy: number, sw: number) => treeAt(t.x, t.z, t.scale * sw, sy, t.scale * sw, spin, look.leanX, look.leanZ);
      if (kind === "oak" || kind === "beech") {
        // Broadleaves: oak shorter and stouter with dark bark, beech taller with smooth grey bark.
        const b = sc.broadleaf[kind];
        const stem = treeAt(t.x, t.z, t.scale * b.girth, tall * b.trunkHeightScale, t.scale * b.girth, spin, look.leanX, look.leanZ, (h * tall * b.trunkHeightScale) / 2);
        if (kind === "beech") beechTrunks.push({ m: stem, c: tint(this.tinted(sc.broadleaf.beech.trunkColor, this.means.beech), k, sc.trunkColorVariation) });
        else trunks.push({ m: stem, c: tint(this.tinted(sc.conifertrunkColor, this.means.bark), k, sc.trunkColorVariation) });
        crowns[kind].push({ m: crown(look.height * (0.92 + 0.16 * k), 1), c: tint(cardTint("leaf-clump", b.color), 1 - k, sc.crownColorVariation) });
      } else if (kind === "birch") {
        birchTrunks.push({ m: trunk, c: tint(this.tinted(sc.birchTrunkColor, this.means.birch), k, sc.trunkColorVariation) });
        crowns.birch.push({ m: crown(look.height, 1), c: tint(cardTint("leaf-clump", sc.foliage.birch.color), k, sc.crownColorVariation) });
      } else if (kind === "snag") {
        trunks.push({ m: trunk, c: tint(this.tinted(sc.snag.trunkColor, this.means.bark), k, sc.trunkColorVariation) });
        crowns.snag.push({ m: crown(look.height, 1), c: tint(sc.snag.color, k, 0.3) });
      } else {
        trunks.push({ m: trunk, c: tint(this.tinted(sc.conifertrunkColor, this.means.bark), k, sc.trunkColorVariation) });
        // The far tree line is a soft blue-green, so the meadow's horizon is gentle and not a black fence.
        const far = i >= farFrom;
        if (kind === "spruce") crowns.spruce.push({ m: crown(look.height * (0.9 + 0.25 * k), 0.95), c: tint(cardTint("fir-branch", far ? sc.treeLineColor : sc.spruce.color), 1 - k, far ? 0.3 : sc.crownColorVariation) });
        else if (kind === "fir") crowns.fir.push({ m: crown(look.height * (0.85 + 0.3 * k), 0.95), c: tint(cardTint("fir-branch", far ? sc.treeLineColor : sc.crownColor), 1 - k, far ? 0.3 : sc.crownColorVariation) });
        else crowns.pine.push({ m: crown(look.height * sc.pine.trunkHeightScale, 1), c: tint(cardTint("pine-branch", sc.pine.color), 1 - k, sc.crownColorVariation) });
      }
    });
    this.trunks.set(trunks);
    this.birchTrunks.set(birchTrunks);
    this.beechTrunks.set(beechTrunks);
    // Shadows under the nearby trees (the far tree line is too distant to matter).
    const flat = (x: number, z: number, r: number) => at(x, 0.04, z, r, 1, r);
    this.shadows.set(near.map((t) => ({ m: flat(t.x, t.z, t.scale), c: [0, 0, 0] })));
    this.crownShadows.set(near.filter((t) => speciesAt(t.x, t.z, this.species) !== "snag").map((t) => ({ m: flat(t.x, t.z, t.scale), c: [0, 0, 0] })));
    // A shaft in about every fourth gap between the nearby trees: a spot from the tile, leaning one way.
    const lean = (sc.shafts.slantDegrees * Math.PI) / 180;
    // The shafts go where the player can see them: the trees nearest to the player, every second one.
    const px = this.playerX;
    const pz = this.playerZ;
    const closest = [...near].sort((a, b) => (a.x - px) ** 2 + (a.z - pz) ** 2 - ((b.x - px) ** 2 + (b.z - pz) ** 2)).filter((_, i) => i % 2 === 0);
    this.shafts.set(
      closest.slice(0, sc.shafts.count).map((t) => {
        const h = Math.abs(Math.sin(t.x * 12.9898 + t.z * 78.233) * 43758.5453) % 1;
        const k = 0.45 + 0.55 * h;
        return { m: at(t.x + 2.2, 0, t.z - 1.6, 0.8 + 1.1 * h, 0.75 + 0.5 * (1 - h), 1, t.x * 0.9, lean * (0.6 + 0.8 * h), lean * 0.5), c: [k, k, k] as Rgb };
      }),
    );
    for (const kind of Object.keys(crowns) as Species[]) this.crownMeshes[kind].set(crowns[kind]);
  }

  setCover(cover: readonly Cover[]): void {
    this.lastCover = cover;
    cover = cover.filter(c => (c.kind !== "fern" && c.kind !== "bush") || withinPlantBudget(c, this.groundBudget));
    const sc = this.tuning.scenery;
    const scans = this.scans;
    const rockSets = scans ? scans.rocks.map(() => [] as Array<{ m: Matrix; c: Rgb }>) : [];
    const stumpSets = scans ? scans.stumps.map(() => [] as Array<{ m: Matrix; c: Rgb }>) : [];
    const logSets = scans ? scans.logs.map(() => [] as Array<{ m: Matrix; c: Rgb }>) : [];
    // Which shape a piece of cover gets: fixed by where it lies, so it never changes as tiles refresh.
    const pick = (c: Cover, n: number) => Math.floor(Math.abs(Math.sin(c.x * 12.9898 + c.z * 78.233) * 43758.5453) % 1 * n);
    const photo = (c: Cover) => tint([1, 1, 1], c.shade, 0.3); // the scans carry their own colour
    const ferns: Array<{ m: Matrix; c: Rgb }> = [];
    const rocks: Array<{ m: Matrix; c: Rgb }> = [];
    const logs: Array<{ m: Matrix; c: Rgb }> = [];
    const stumps: Array<{ m: Matrix; c: Rgb }> = [];
    const bushes: Array<{ m: Matrix; c: Rgb }> = [];
    const caps: Array<{ m: Matrix; c: Rgb }> = [];
    const stems: Array<{ m: Matrix; c: Rgb }> = [];
    for (const c of cover) {
      if (c.kind === "bush") {
        bushes.push({ m: at(c.x, 0, c.z, c.scale, c.scale * (0.8 + 0.4 * c.shade), c.scale, c.rot), c: tint(cardTint("shrub-clump", sc.bush.color), c.shade, 0.4) });
        continue;
      }
      if (c.kind === "mushroom") {
        const m = at(c.x, 0, c.z, c.scale, c.scale, c.scale, c.rot);
        caps.push({ m, c: tint(sc.mushroom.capColor, c.shade, 0.35) });
        stems.push({ m, c: tint(sc.mushroom.stemColor, c.shade, 0.15) });
        continue;
      }
      if (c.kind === "fern") ferns.push({ m: at(c.x, 0, c.z, c.scale * 1.3, c.scale * 0.9, c.scale * 1.3, c.rot), c: tint(cardTint("fern-fronds", sc.fernColor), c.shade, 0.45) });
      else if (c.kind === "rock") {
        if (scans) rockSets[pick(c, rockSets.length)].push({ m: at(c.x, -0.06 * c.scale, c.z, c.scale, c.scale * (0.8 + 0.4 * c.shade), c.scale, c.rot), c: photo(c) });
        else rocks.push({ m: at(c.x, 0.1 * c.scale, c.z, c.scale * 1.3, c.scale * 0.55, c.scale, c.rot), c: tint(sc.rockColor, c.shade, 0.35) });
      } else if (c.kind === "stump") {
        if (scans) stumpSets[pick(c, stumpSets.length)].push({ m: at(c.x, -0.04, c.z, c.scale, c.scale, c.scale, c.rot), c: photo(c) });
        else stumps.push({ m: treeAt(c.x, c.z, c.scale, c.scale, c.scale, c.rot, 0.08 * Math.sin(c.rot * 3), 0.08 * Math.cos(c.rot * 5)), c: tint(sc.stumpColor, c.shade, 0.3) });
      } else if (scans) logSets[pick(c, logSets.length)].push({ m: at(c.x, -0.03, c.z, c.scale, c.scale, c.scale, c.rot), c: photo(c) });
      else logs.push({ m: at(c.x, 0.2 * c.scale, c.z, c.scale, c.scale, c.scale, c.rot), c: tint(sc.logColor, c.shade, 0.3) });
    }
    this.ferns.set(ferns);
    this.rocks.set(rocks);
    this.logs.set(logs);
    this.stumps.set(stumps);
    if (scans) {
      scans.rocks.forEach((r, i) => r.set(rockSets[i]));
      scans.stumps.forEach((r, i) => r.set(stumpSets[i]));
      scans.logs.forEach((r, i) => r.set(logSets[i]));
    }
    this.bushes.set(bushes);
    this.mushroomCaps.set(caps);
    this.mushroomStems.set(stems);
  }

  /**
   * Load the photo-scanned rocks, stumps and fallen trunks (public/models/scans, textures in public/textures), and use them in
   * place of the built ones from then on. Each piece is scaled to the size the built one had (`scenery.scans`), so the forest's
   * layout and collision are unchanged. If anything fails, the built ones stay.
   */
  async loadScans(modelsUrl: string, texturesUrl: string): Promise<void> {
    const sc = this.tuning.scenery.scans;
    let manifest: { textures: Record<string, { diffuse: string; normal: string; mean: number[] }> };
    try {
      manifest = await (await fetch(new URL("manifest.json", texturesUrl))).json();
    } catch {
      return;
    }
    const materials = new Map<string, StandardMaterial>();
    const materialFor = (name: string) => {
      let m = materials.get(name);
      if (m) return m;
      const info = manifest.textures[name];
      m = new StandardMaterial(`scan-${name}`, this.scene);
      m.specularColor = new Color3(0.04, 0.04, 0.04);
      // glTF texture co-ordinates run top-down: load the photos the same way (no flip).
      m.diffuseTexture = new Texture(new URL(info.diffuse, texturesUrl).href, this.scene, false, false, Texture.TRILINEAR_SAMPLINGMODE);
      m.bumpTexture = new Texture(new URL(info.normal, texturesUrl).href, this.scene, false, false, Texture.TRILINEAR_SAMPLINGMODE);
      m.bumpTexture.level = sc.normalStrength;
      materials.set(name, m);
      return m;
    };
    const load = async (piece: { file: string; texture: string; size: number }): Promise<Instanced | null> => {
      try {
        const result = await importGlb(new URL(piece.file, modelsUrl).href, this.scene);
        const mesh = result.meshes.find((m) => m instanceof Mesh && m.getTotalVertices() > 0) as Mesh | undefined;
        if (!mesh) return null;
        mesh.computeWorldMatrix(true);
        mesh.setParent(null);
        mesh.bakeCurrentTransformIntoVertices();
        for (const m of result.meshes) if (m !== mesh) m.dispose();
        // Scale to the built piece's size (its longest side across the ground, in metres).
        mesh.refreshBoundingInfo();
        const b = mesh.getBoundingInfo().boundingBox;
        const across = Math.max(b.maximum.x - b.minimum.x, b.maximum.z - b.minimum.z);
        mesh.scaling.setAll(piece.size / across);
        mesh.bakeCurrentTransformIntoVertices();
        mesh.material = materialFor(piece.texture);
        mesh.name = `scan-${piece.file}`;
        return new Instanced(mesh);
      } catch (e) {
        console.warn(`Scan ${piece.file} did not load; the built one stays:`, e);
        return null;
      }
    };
    const group = async (list: ReadonlyArray<{ file: string; texture: string; size: number }>) => (await Promise.all(list.map(load))).filter((x): x is Instanced => x !== null);
    const [rocks, stumps, logs] = await Promise.all([group(sc.rocks), group(sc.stumps), group(sc.logs)]);
    if (rocks.length === 0 || stumps.length === 0 || logs.length === 0) return;
    this.scans = { rocks, stumps, logs };
    this.rocks.set([]);
    this.stumps.set([]);
    this.logs.set([]);
    this.setCover(this.lastCover);
  }

  /**
   * A real sky (a Poly Haven CC0 sky photo, top half only, `scenery.skyPhoto`) on the dome, for explore and the meadow: the painted
   * sky stays until it has loaded, and if it fails. `uOffset` turns it so the sun in the photo sits where the sun is.
   */
  useSkyPhoto(url: string): void {
    const sp = this.tuning.scenery.skyPhoto;
    // The dome's texture co-ordinates run from the top down: load the photo without the usual flip.
    const tex = new Texture(url, this.scene, false, false, Texture.TRILINEAR_SAMPLINGMODE, () => {
      this.skyPhotoLoaded = true;
      const old = this.skyMat.emissiveTexture;
      this.skyMat.emissiveTexture = tex;
      this.skyMat.emissiveColor = Color3.Black(); // added to the texture, not multiplied: black, or the photo washes out to white
      if (old !== tex) old?.dispose();
    });
    tex.wrapV = Texture.CLAMP_ADDRESSMODE;
    tex.vScale = sp.vScale;
    tex.vOffset = sp.vOffset;
    tex.uOffset = sp.uOffset;
    tex.level = sp.tone;
  }

  /** Explore's clear daytime sky: bluer, with the blue rising quickly above the trees, and clearer clouds. */
  useDaySky(horizon: readonly number[], zenithTint: readonly number[], clouds: number): void {
    if (this.skyPhotoLoaded) return; // the real sky is already up
    const old = this.skyMat.emissiveTexture;
    this.skyMat.emissiveTexture = skyTexture(this.scene, horizon, zenithTint, true, clouds);
    old?.dispose();
  }

  /**
   * Explore's footpaths: a soft-edged strip of trodden earth along each path (one mesh for all of them, laid just above the ground and
   * the meadow floor), made once when the map is.
   */
  setPaths(paths: ReadonlyArray<ReadonlyArray<{ x: number; z: number }>>, halfWidth: number, color: readonly number[]): void {
    this.pathMesh?.dispose();
    this.pathMesh = null;
    if (paths.length === 0) return;
    const pos: number[] = [];
    const nrm: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (const path of paths) {
      let along = 0;
      for (let i = 0; i < path.length; i++) {
        const a = path[Math.max(0, i - 1)];
        const b = path[Math.min(path.length - 1, i + 1)];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz) || 1;
        // Across the path: perpendicular to its direction; a little wider and narrower along its length, as a worn path is.
        const w = halfWidth * (1 + 0.25 * Math.sin(i * 0.9 + path.length));
        const nx = (dz / len) * w;
        const nz = (-dx / len) * w;
        if (i > 0) along += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
        const o = pos.length / 3;
        pos.push(path[i].x - nx, 0.04, path[i].z - nz, path[i].x + nx, 0.04, path[i].z + nz);
        nrm.push(0, 1, 0, 0, 1, 0);
        uv.push(0, along / 4, 1, along / 4);
        if (i > 0) idx.push(o - 2, o, o - 1, o - 1, o, o + 1);
      }
    }
    const mesh = new Mesh("paths", this.scene);
    const vd = new VertexData();
    vd.positions = pos;
    vd.normals = nrm;
    vd.uvs = uv;
    vd.indices = idx;
    vd.applyToMesh(mesh);
    // Soft edges: opaque in the middle, fading out to both sides, so the path blends into the forest floor.
    const tex = new DynamicTexture("pathEdge", { width: 64, height: 4 }, this.scene, true);
    const c = tex.getContext() as unknown as CanvasRenderingContext2D;
    const g = c.createLinearGradient(0, 0, 64, 0);
    g.addColorStop(0, "rgb(0,0,0)");
    g.addColorStop(0.3, "rgb(235,235,235)");
    g.addColorStop(0.7, "rgb(235,235,235)");
    g.addColorStop(1, "rgb(0,0,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 4);
    tex.update();
    tex.getAlphaFromRGB = true;
    const mat = new StandardMaterial("pathMat", this.scene);
    mat.diffuseColor = Color3.FromArray(color as number[]);
    mat.specularColor = Color3.Black();
    // The same soft mottling as the forest floor, so the path is trodden earth and not a painted stripe.
    const mottle = groundTexture(this.scene, 128);
    mottle.uScale = 0.5;
    mottle.vScale = 0.5;
    mat.diffuseTexture = mottle;
    mat.opacityTexture = tex;
    mat.backFaceCulling = false; // a flat strip: seen from above whichever way its triangles wind
    mat.zOffset = -2;
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.alphaIndex = 5; // after the meadow floor (4), so the path shows on the meadow too
    this.pathMesh = mesh;
  }

  setViewPosition(x: number, z: number): void {
    this.playerX = this.groundBudget.x = this.crownBudget.x = x;
    this.playerZ = this.groundBudget.z = this.crownBudget.z = z;
  }

  setQuality(level: number): void {
    if (level === this.qualityLevel) return;
    this.qualityFrom = { density: this.groundBudget.density, distance: this.groundBudget.distance, crownDensity: this.crownBudget.density, crownDistance: this.crownBudget.distance };
    this.qualityLevel = Math.max(0, Math.min(2, level));
    this.qualityElapsed = 0;
  }

  setGrass(tufts: readonly Tuft[]): void {
    this.lastGrass = tufts;
    const fc = this.tuning.scenery.foliage;
    tufts = tufts.filter(t => withinPlantBudget(t, this.groundBudget) && plantRank(t.z, t.x) < fc.patchDensityFloor + (1 - fc.patchDensityFloor) * meadowPatch(t.x, t.z, fc.patchMetres));
    // The photo already has its own light and shade: the tuned colours (made for flat blades) are taken at grassPhotoTone of their strength.
    const colors = this.tuning.scenery.grassColors.map((c) => cardTint("grass-tuft", c.map((v) => v * this.tuning.scenery.foliage.grassPhotoTone)));
    this.grass.set(tufts.map((t) => ({ m: at(t.x, 0, t.z, t.scale, t.scale * 0.55 * (0.8 + 0.7 * t.shade), t.scale, t.rot), c: colors[Math.floor(t.shade * colors.length) % colors.length] })));
  }

  setFlowers(flowers: readonly Flower[]): void {
    this.lastFlowers = flowers;
    flowers = flowers.filter(f => withinPlantBudget(f, this.groundBudget));
    // Each flower's `hue` (0 to 1) picks one of the atlas's plants; its size sets its height.
    this.flowers.set(
      flowers.map((f) => {
        const tint = 0.85 + 0.2 * Math.abs(Math.sin(f.x * 7.3 + f.z * 3.1));
        const size = f.size * 1.8;
        return { m: at(f.x, 0, f.z, size, size * (0.9 + 0.3 * (f.size - 0.7)), size, f.hue * 53, 0.06 * Math.sin(f.x), 0.06 * Math.cos(f.z)), c: [tint, tint, tint] as Rgb };
      }),
    );
    if (flowers.length > 0) {
      const cells = new Float32Array(flowers.length);
      flowers.forEach((f, i) => (cells[i] = Math.min(WILDFLOWER_CELLS - 1, Math.floor(f.hue * WILDFLOWER_CELLS))));
      this.flowers.mesh.thinInstanceSetBuffer("atlasCell", cells, 1, true);
    }
  }

  /** Every frame: the wind's clock, the shadows' fade into the meadow, and the light shafts (faint moonlight always, warmer and stronger as Light rises). */
  animate(dt: number, light: number, field: number): void {
    const sc = this.tuning.scenery;
    const q = this.tuning.quality;
    if (this.qualityElapsed < q.transitionSeconds) {
      this.qualityElapsed += dt;
      const t = Math.min(1, this.qualityElapsed / q.transitionSeconds);
      const blend = (a: number, b: number) => a + (b - a) * t;
      this.groundBudget.density = blend(this.qualityFrom.density, q.grassDensity[this.qualityLevel]);
      this.groundBudget.distance = blend(this.qualityFrom.distance, q.grassDistance[this.qualityLevel]);
      this.crownBudget.density = blend(this.qualityFrom.crownDensity, q.crownDensity[this.qualityLevel]);
      this.crownBudget.distance = blend(this.qualityFrom.crownDistance, q.crownDetailDistance[this.qualityLevel]);
      if (t === 1) { this.setGrass(this.lastGrass); this.setFlowers(this.lastFlowers); this.setCover(this.lastCover); }
    }
    windState.time += dt;
    windState.strength = this.reducedMotion ? sc.wind.reducedMotionFactor : 1;
    this.animateLife(dt, field, Math.max(field, this.day));
    this.shadowMat.alpha = sc.shadow.alpha * (1 - field);
    this.crownShadowMat.alpha = sc.shadow.crownAlpha * (1 - field);
    const lit = Math.min(1, Math.max(0, (light - sc.shafts.fromLight) / (100 - sc.shafts.fromLight)));
    // Faint, cold moonlight shafts all through the forest (still planes, so fine on phones and with reduced motion);
    // they warm and strengthen as Light is earned.
    const mix = (x: number, y: number) => x + (y - x) * lit;
    this.shaftMat.alpha = mix(sc.shafts.moonAlpha, sc.shafts.alpha) * (1 - field);
    this.shaftMat.emissiveColor.copyFromFloats(mix(sc.shafts.moonColor[0], sc.shafts.color[0]), mix(sc.shafts.moonColor[1], sc.shafts.color[1]), mix(sc.shafts.moonColor[2], sc.shafts.color[2]));
    this.shafts.mesh.setEnabled(this.shaftMat.alpha > 0.002);
  }

  /** Butterflies and birds in the meadow: they fade in with it, and each drifts on its own path. */
  /** `sky`: how much open sky there is (the meadow, or explore's daylight): the birds fly whenever there is. */
  private animateLife(dt: number, field: number, sky = field): void {
    const life = this.tuning.scenery.life;
    const on = field > 0.5;
    this.butterflies.mesh.setEnabled(on);
    this.birds.mesh.setEnabled(sky > 0.5);
    if (sky <= 0.5) return;
    const calm = this.reducedMotion ? 0.5 : 1;
    const t = windState.time * calm;
    const px = this.playerX;
    const pz = this.playerZ;
    // Butterflies: each has a spot in the meadow and flutters round it; one that falls far behind fades out and returns ahead of the player.
    if (on) this.butterflyState.forEach((b, i) => {
      const dist = Math.hypot(b.ax - px, b.az - pz);
      const wantHere = b.here && dist < life.butterflyRange;
      b.vis = Math.min(1, Math.max(0, b.vis + (wantHere ? dt : -dt) / 1.2));
      if (!b.here || (!wantHere && b.vis === 0)) {
        const a = Math.random() * Math.PI * 2;
        const r = 4 + Math.random() * (life.butterflyRange - 6);
        b.ax = px + Math.sin(a) * r;
        b.az = pz + Math.cos(a) * r;
        b.here = true;
      }
      const wob = t * b.speed + b.phase;
      const x = b.ax + Math.sin(wob * 0.9) * 1.8 + Math.sin(wob * 2.3) * 0.4;
      const z = b.az + Math.cos(wob * 0.7) * 1.8 + Math.cos(wob * 2.9) * 0.4;
      const y = b.h + Math.sin(wob * 1.6) * 0.35;
      const heading = Math.atan2(Math.cos(wob * 0.9) * 0.9, -Math.sin(wob * 0.7) * 0.7);
      const size = life.butterflySize * b.vis * field;
      this.butterflies.put(i, Matrix.Compose(new Vector3(size, size, size), Quaternion.RotationYawPitchRoll(heading, 0.15 * Math.sin(wob * 2), 0), new Vector3(x, y, z)));
    });
    if (on) this.butterflies.commit();
    // Birds: slow circles high above the player, gliding most of the time with a few beats of the wings.
    for (let i = 0; i < this.birds.count; i++) {
      const spin = (i % 2 === 0 ? 1 : -1) * (0.035 + 0.01 * (i % 3)) * calm;
      const a = t * spin + i * 2.4;
      const r = life.birdRadius[0] + (life.birdRadius[1] - life.birdRadius[0]) * ((i * 0.43) % 1);
      const h = life.birdHeight[0] + (life.birdHeight[1] - life.birdHeight[0]) * ((i * 0.71) % 1) + Math.sin(t * 0.2 + i) * 2;
      const heading = a + (spin > 0 ? Math.PI / 2 : -Math.PI / 2);
      const size = life.birdSize * sky;
      this.birds.put(i, Matrix.Compose(new Vector3(size, size, size), Quaternion.RotationYawPitchRoll(heading, 0, 0.2 * Math.sin(t * 0.3 + i)), new Vector3(px + Math.sin(a) * r, h, pz + Math.cos(a) * r)));
    }
    this.birds.commit();
  }

  /**
   * Explore's brook: the materials that must leave a hole where the water runs (the forest floor, the meadow floor, the footpaths),
   * each with the height of its surface; and the forest floor's own material with the texture co-ordinates it would have at a point,
   * so the brook's banks carry on the floor seamlessly (the floor's texture stays put in the world as the floor follows the player).
   */
  groundForWater(): { cut: Array<{ material: StandardMaterial; y: number }>; floor: StandardMaterial; uvAt: (x: number, z: number) => [number, number] } {
    const pos = this.ground.getVerticesData("position")!;
    const uv = this.ground.getVerticesData("uv")!;
    // The plane's corners: fit u along x and v along z (CreateGround's mapping is linear in each).
    let ix = 0;
    let iz = 0;
    for (let i = 1; i < pos.length / 3; i++) {
      if (Math.abs(pos[i * 3] - pos[0]) > 1 && Math.abs(pos[i * 3 + 2] - pos[2]) < 1e-6) ix = i;
      if (Math.abs(pos[i * 3 + 2] - pos[2]) > 1 && Math.abs(pos[i * 3] - pos[0]) < 1e-6) iz = i;
    }
    const du = (uv[ix * 2] - uv[0]) / (pos[ix * 3] - pos[0]);
    const dv = (uv[iz * 2 + 1] - uv[1]) / (pos[iz * 3 + 2] - pos[2]);
    const uvAt = (x: number, z: number): [number, number] => [uv[0] + (x - pos[0]) * du, uv[1] + (z - pos[2]) * dv];
    const cut = [
      { material: this.groundMat, y: 0 },
      { material: this.meadowMat, y: this.meadow.position.y },
    ];
    if (this.pathMesh?.material) cut.push({ material: this.pathMesh.material as StandardMaterial, y: 0.04 });
    return { cut, floor: this.groundMat, uvAt };
  }

  /** Every frame: keep the ground under the player, and fade the sky, sun and meadow floor in with the meadow (0–1). */
  update(x: number, z: number, field: number, ground: Rgb, force = false, day = this.day): void {
    this.day = day;
    this.playerX = x;
    this.playerZ = z;
    this.lastField = field;
    this.lastGround = ground;
    const sx = Math.round(x / this.period) * this.period;
    const sz = Math.round(z / this.period) * this.period;
    if (!force) {
      this.ground.position.x = sx;
      this.ground.position.z = sz;
      // Each surface must move by its own whole repeat, otherwise its pattern jumps underfoot.
      const meadowPeriod = this.tuning.scenery.meadowTexturePeriod;
      this.meadow.position.x = Math.round(x / meadowPeriod) * meadowPeriod;
      this.meadow.position.z = Math.round(z / meadowPeriod) * meadowPeriod;
    }
    const g = this.tinted(ground, this.means.ground);
    this.groundMat.diffuseColor.copyFromFloats(g[0], g[1], g[2]);
    const m = this.tinted(this.tuning.visual.groundField, this.means.meadow);
    this.meadowMat.diffuseColor.copyFromFloats(m[0], m[1], m[2]);
    const on = field > 0.02;
    // The sky: the meadow's, and explore's daylight sky over the forest (seen through the gaps in the crowns), with the sun.
    const sky = Math.max(field, day);
    const skyOn = sky > 0.02;
    this.meadow.setEnabled(on);
    this.ground.setEnabled(field < 0.97); // fully in the meadow, the forest floor is hidden under it
    this.meadowMat.alpha = field > 0.995 ? 1 : field; // fully opaque once the meadow is all there
    this.sky.setEnabled(skyOn);
    this.sunDisc.setEnabled(skyOn);
    this.skyMat.alpha = sky;
    this.sunDiscMat.alpha = sky * sky;
    this.sunGlow.setEnabled(skyOn);
    this.sunGlowMat.alpha = sky * sky * 0.9;
    this.hills.setEnabled(on);
    this.hills.position.x = x;
    this.hills.position.z = z;
    this.farHills.setEnabled(on);
    this.farHills.position.x = x;
    this.farHills.position.z = z;
    const hc = this.tuning.scenery.hills;
    // Fade out of the forest haze gradually; at full daylight the far layer remains bluer and softer than the near one.
    const hillColour = (mat: StandardMaterial, color: number[], haze: number) => {
      const amount = 1 - (1 - haze) * field;
      const fog = this.hills.getScene().fogColor;
      mat.emissiveColor.copyFromFloats(
        color[0] + (fog.r - color[0]) * amount,
        color[1] + (fog.g - color[1]) * amount,
        color[2] + (fog.b - color[2]) * amount,
      );
    };
    hillColour(this.hillsMat, hc.color, hc.haze);
    hillColour(this.farHillsMat, hc.farColor, hc.farHaze);
    this.moteAnchor.set(x, 0, z);
    const wantMotes = field > 0.4 && !this.reducedMotion;
    if (wantMotes && !this.motes.isStarted()) this.motes.start();
    else if (!wantMotes && this.motes.isStarted()) this.motes.stop();
    // Explore's daylight: the sun also shines in the forest, and there is no moon.
    const sunny = Math.max(field, day * this.tuning.explore.visual.sunIntensity / this.tuning.scenery.sunLightIntensity);
    this.sun.intensity = this.tuning.scenery.sunLightIntensity * sunny;
    this.moon.intensity = this.tuning.scenery.moonIntensity * (1 - field) * (1 - day);
  }
}
