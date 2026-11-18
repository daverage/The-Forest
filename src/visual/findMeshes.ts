/**
 * Explore's things to find, drawn (Babylon). Each find is one merged, flat-shaded mesh built from the parts `world/finds.ts`
 * describes, coloured per part with vertex colours, lit and fogged like the rest of the wood. Only the ones within
 * `explore.finds.showWithin` are switched on, so they usually cost one or two draw calls.
 * Kinds made of premade models (`findPieces`, files in `explore.finds.files`, CREDITS.md) load them in the background and swap them
 * in for the built shape: each file becomes a template (its parts joined, colours moved into vertex colours, height 1), and each
 * find's pieces (a stone circle's seven stones, a ruin's wall sections) are copies of templates, scaled and placed, joined into one
 * mesh: one draw call, lit and fogged like the rest. If any file a find needs fails, its built shape stays.
 */
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateIcoSphere } from "@babylonjs/core/Meshes/Builders/icoSphereBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Scene } from "@babylonjs/core/scene";
import type { Tuning } from "../state/StateModel";
import { findShape, findSolids, footprintSolids, toWorld, MODEL_FILES, type Find, type ModelFile, type Part, type Signpost } from "../world/finds";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { BaseTexture } from "@babylonjs/core/Materials/Textures/baseTexture";
import { segmentsToSolids, sliceAt } from "../world/slice";
import { importGlb } from "./loadGlb";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";

function partMesh(scene: Scene, p: Part, name: string): Mesh {
  let m: Mesh;
  if (p.shape === "box") m = CreateBox(name, { width: p.size[0], height: p.size[1], depth: p.size[2] }, scene);
  else if (p.shape === "cyl") m = CreateCylinder(name, { diameterBottom: p.size[0], height: p.size[1], diameterTop: p.size[2], tessellation: p.sides ?? 6 }, scene);
  else {
    m = CreateIcoSphere(name, { radius: 1, subdivisions: 1, flat: true }, scene);
    m.scaling.set(p.size[0], p.size[1], p.size[2]);
  }
  if (p.rot) m.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
  m.position.set(p.pos[0], p.pos[1], p.pos[2]);
  m.bakeCurrentTransformIntoVertices();
  const n = m.getTotalVertices();
  const colors = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) colors.set([p.color[0], p.color[1], p.color[2], 1], i * 4);
  m.setVerticesData(VertexBuffer.ColorKind, colors);
  return m;
}

/** How far every premade piece is raised off the ground, so a flat base never fights the ground for the same pixels. */
const LIFT = 0.025;

/** glTF colours are linear; the standard material's are not. */
const toGamma = (v: number) => Math.pow(Math.max(0, v), 1 / 2.2);

/** Wait for a texture to be ready and read its pixels (RGBA, 8 bits). */
async function texturePixels(tex: BaseTexture): Promise<{ data: Uint8Array; w: number; h: number } | null> {
  await new Promise<void>((done) => BaseTexture.WhenAllReady([tex], done));
  const size = tex.getSize();
  const data = await tex.readPixels();
  if (!data) return null;
  return { data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength), w: size.width, h: size.height };
}

/**
 * Load a model file (or its base64 copy, for hosts that do not serve .glb) and join it into one vertex-coloured mesh, normalised to
 * a height of 1, standing on the ground, centred, turned to face −z. Colours come from a material's colour, its texture (sampled at
 * each vertex: these models use small colour-swatch textures), or the `colors` given for it.
 */
async function loadTemplate(scene: Scene, key: string, model: ModelFile): Promise<Mesh | null> {
  const url = new URL(model.file, document.baseURI).href;
  let result: Awaited<ReturnType<typeof importGlb>>;
  try {
    result = await importGlb(url, scene);
  } catch (e) {
    console.warn(`Find model ${url} did not load; the built shape stays:`, e);
    return null;
  }
  const pieces: Mesh[] = [];
  for (const m of result.meshes as AbstractMesh[]) {
    if (!(m instanceof Mesh) || m.getTotalVertices() === 0) continue;
    const pbr = m.material as PBRMaterial | null;
    const own = pbr?.name ? model.colors?.[pbr.name] : undefined;
    const base = pbr?.albedoColor ?? { r: 0.6, g: 0.6, b: 0.6 };
    const tex = !own && pbr?.albedoTexture ? await texturePixels(pbr.albedoTexture).catch(() => null) : null;
    const uvs = tex ? m.getVerticesData(VertexBuffer.UVKind) : null;
    m.computeWorldMatrix(true);
    m.setParent(null);
    m.bakeCurrentTransformIntoVertices();
    const n = m.getTotalVertices();
    const colors = new Float32Array(n * 4);
    const flat = own ?? [toGamma(base.r), toGamma(base.g), toGamma(base.b)];
    for (let i = 0; i < n; i++) {
      if (tex && uvs) {
        const u = Math.min(tex.w - 1, Math.max(0, Math.floor((uvs[i * 2] % 1) * tex.w)));
        const v = Math.min(tex.h - 1, Math.max(0, Math.floor((uvs[i * 2 + 1] % 1) * tex.h)));
        const k = (v * tex.w + u) * 4;
        colors.set([(tex.data[k] / 255) * flat[0], (tex.data[k + 1] / 255) * flat[1], (tex.data[k + 2] / 255) * flat[2], 1], i * 4);
      } else colors.set([flat[0], flat[1], flat[2], 1], i * 4);
    }
    // Only position, normal and colour are used; pieces must share the same set to be joined.
    for (const kind of m.getVerticesDataKinds()) if (kind !== VertexBuffer.PositionKind && kind !== VertexBuffer.NormalKind) m.removeVerticesData(kind);
    if (!m.isVerticesDataPresent(VertexBuffer.NormalKind)) m.createNormals(false);
    m.setVerticesData(VertexBuffer.ColorKind, colors);
    m.material = null;
    pieces.push(m);
  }
  for (const m of result.meshes) if (!pieces.includes(m as Mesh)) m.dispose();
  for (const g of result.animationGroups ?? []) g.dispose();
  for (const t of result.transformNodes ?? []) t.dispose();
  if (pieces.length === 0) return null;
  const merged = (pieces.length === 1 ? pieces[0] : Mesh.MergeMeshes(pieces, true, true)) as Mesh | null;
  if (!merged) return null;
  merged.refreshBoundingInfo();
  const { minimumWorld: lo, maximumWorld: hi } = merged.getBoundingInfo().boundingBox;
  merged.position.set(-(lo.x + hi.x) / 2, -lo.y, -(lo.z + hi.z) / 2);
  merged.bakeCurrentTransformIntoVertices();
  merged.scaling.setAll(1 / (hi.y - lo.y));
  merged.rotation.y = model.turn ?? 0;
  merged.bakeCurrentTransformIntoVertices();
  merged.refreshBoundingInfo();
  merged.isPickable = false;
  merged.setEnabled(false);
  merged.name = `findModel-${key}`;
  return merged;
}

/** A template's width and depth at height 1. */
function footprint(t: Mesh): { w: number; d: number } {
  const b = t.getBoundingInfo().boundingBox;
  return { w: b.maximum.x - b.minimum.x, d: b.maximum.z - b.minimum.z };
}

/** A soft weathered grain (greyscale, 0.8 to 1), multiplied over the colours so stone and wood stop looking like flat plastic. */
function grainTexture(scene: Scene): DynamicTexture {
  const n = 256;
  const tex = new DynamicTexture("findGrain", { width: n, height: n }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  const img = ctx.createImageData(n, n);
  // Value noise at three scales (wrapping, so the texture tiles), plus fine speckle and faint horizontal streaks (grain, courses).
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const grids = [8, 24, 64].map((g) => ({ g, v: Array.from({ length: g * g }, rnd) }));
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const at = (gr: { g: number; v: number[] }, x: number, y: number) => {
    const fx = (x / n) * gr.g;
    const fy = (y / n) * gr.g;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = smooth(fx - x0);
    const ty = smooth(fy - y0);
    const v = (i: number, j: number) => gr.v[(((j % gr.g) + gr.g) % gr.g) * gr.g + (((i % gr.g) + gr.g) % gr.g)];
    return (v(x0, y0) * (1 - tx) + v(x0 + 1, y0) * tx) * (1 - ty) + (v(x0, y0 + 1) * (1 - tx) + v(x0 + 1, y0 + 1) * tx) * ty;
  };
  const streak = Array.from({ length: n }, rnd);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const v = 0.5 * at(grids[0], x, y) + 0.3 * at(grids[1], x, y) + 0.2 * at(grids[2], x, y);
      const k = 0.8 + 0.2 * Math.min(1, Math.max(0, 0.55 * v + 0.25 * rnd() + 0.2 * streak[y]));
      const i = (y * n + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.round(k * 255);
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  tex.update();
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.uScale = 1 / 1.6;
  tex.vScale = 1 / 1.6;
  return tex;
}

/** What a face is made of, from its colour: wood (warm brown), stone (grey), or plain (canvas, roof tiles, anything else). */
type Surface = 0 | 1 | 2; // plain, wood, stone
function surfaceOf(r: number, g: number, b: number): Surface {
  const hi = Math.max(r, g, b);
  const lo = Math.min(r, g, b);
  if (hi - lo < 0.13 * Math.max(hi, 0.2)) return 2; // greyish: stone
  if (r > g * 1.05 && r > b * 1.25 && r < g * 1.75) return 1; // brown: wood (not a red roof tile)
  return 0;
}

/** Which stone a kind is made of: dressed blocks (walls, the well, the cottage's foundation) or natural rock (everything else). */
const MASONRY: ReadonlySet<string> = new Set(["ruin", "well", "hut", "shrine"]); // the statue and columns read better as smooth stone
/** Carved, smooth stone: no stone photograph at all, only the fine grain. */
const CARVED: ReadonlySet<string> = new Set(["statue", "columns"]);

/**
 * Split a find by what each triangle is made of, so wood, stone and the rest each get their own photographic material: a root (no
 * geometry, it carries the find's place and turn, and switching it off hides all) with up to three child meshes. Only one or two finds
 * are near at once, so this is a few draw calls. (A multi-material on one mesh was tried: it drew the stone photograph on the cottage's
 * wood.) The source mesh is disposed.
 */
function splitBySurface(mesh: Mesh, name: string, mats: readonly StandardMaterial[]): Mesh {
  const scene = mesh.getScene();
  const ind = mesh.getIndices() ?? [];
  const pos = mesh.getVerticesData(VertexBuffer.PositionKind) ?? [];
  const nor = mesh.getVerticesData(VertexBuffer.NormalKind) ?? [];
  const col = mesh.getVerticesData(VertexBuffer.ColorKind) ?? [];
  const uv = mesh.getVerticesData(VertexBuffer.UVKind) ?? [];
  const root = new Mesh(name, scene);
  const groups: number[][] = [[], [], []];
  for (let t = 0; t < ind.length; t += 3) groups[surfaceOf(col[ind[t] * 4], col[ind[t] * 4 + 1], col[ind[t] * 4 + 2])].push(ind[t], ind[t + 1], ind[t + 2]);
  groups.forEach((g, m) => {
    if (g.length === 0) return;
    const remap = new Map<number, number>();
    const vd = new VertexData();
    const P: number[] = [];
    const N: number[] = [];
    const C: number[] = [];
    const U: number[] = [];
    const I: number[] = [];
    for (const v of g) {
      let k = remap.get(v);
      if (k === undefined) {
        k = remap.size;
        remap.set(v, k);
        P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
        N.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]);
        C.push(col[v * 4], col[v * 4 + 1], col[v * 4 + 2], col[v * 4 + 3]);
        U.push(uv[v * 2] ?? 0, uv[v * 2 + 1] ?? 0);
      }
      I.push(k);
    }
    Object.assign(vd, { positions: P, normals: N, colors: C, uvs: U, indices: I });
    const part = new Mesh(`${name}-${["plain", "wood", "stone"][m]}`, scene);
    vd.applyToMesh(part);
    part.sideOrientation = mesh.sideOrientation;
    part.material = mats[m];
    part.isPickable = false;
    part.parent = root;
  });
  mesh.dispose();
  return root;
}

/**
 * Bake simple light into a find's colours (there are no real-time shadows: too costly on a phone): faces turned from the sun are
 * darker, undersides (eaves, the roof's underside) much darker, and the sides darken towards the ground, so each thing sits in the
 * wood rather than floating on it. Also gives every face box-mapped texture co-ordinates in metres (each material sets its tile size).
 * `rot`: the find's turn, so the sun side is right in the world. The mesh must be flat-shaded with vertex colours.
 */
function bakeLook(mesh: Mesh, rot: number, toSun: Vector3): void {
  const pos = mesh.getVerticesData(VertexBuffer.PositionKind);
  const nor = mesh.getVerticesData(VertexBuffer.NormalKind);
  const col = mesh.getVerticesData(VertexBuffer.ColorKind);
  if (!pos || !nor || !col) return;
  const sun = Math.hypot(toSun.x, toSun.z) || 1;
  const sx = toSun.x / sun;
  const sz = toSun.z / sun;
  const c = Math.cos(rot);
  const sn = Math.sin(rot);
  const colors = new Float32Array(col.length);
  const uvs = new Float32Array((pos.length / 3) * 2);
  for (let v = 0; v < pos.length / 3; v++) {
    const [x, y, z] = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
    const [nx, ny, nz] = [nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]];
    let m = 1;
    if (ny < -0.3) m *= 0.5;
    else if (ny > 0.6) m *= 1.05;
    else {
      const wx = nx * c + nz * sn;
      const wz = -nx * sn + nz * c;
      m *= 0.74 + 0.3 * Math.max(0, wx * sx + wz * sz);
      const t = Math.min(1, Math.max(0, y / 1.3));
      m *= 0.62 + 0.38 * t * t * (3 - 2 * t);
    }
    for (let k = 0; k < 3; k++) colors[v * 4 + k] = Math.min(1, col[v * 4 + k] * m * 1.1); // ×1.1 makes up for the grain's average
    colors[v * 4 + 3] = 1;
    const ax = Math.abs(nx);
    const ay = Math.abs(ny);
    const az = Math.abs(nz);
    const [u, w] = ay >= ax && ay >= az ? [x, z] : ax >= az ? [z, y] : [x, y];
    uvs[v * 2] = u; // in metres: each material sets its own tile size
    uvs[v * 2 + 1] = w;
  }
  mesh.setVerticesData(VertexBuffer.ColorKind, colors);
  mesh.setVerticesData(VertexBuffer.UVKind, uvs);
}

/** A soft round shadow texture: dark in the middle, clear at the edge. */
function shadowTexture(scene: Scene): DynamicTexture {
  const n = 128;
  const tex = new DynamicTexture("findShadowTex", { width: n, height: n }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  const g = ctx.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  g.addColorStop(0, "rgba(0,0,0,0.55)");
  g.addColorStop(0.45, "rgba(0,0,0,0.35)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, n, n);
  tex.hasAlpha = true;
  tex.update();
  return tex;
}

/** The sign's words texture: one line, wide. */
const SIGN_W = 640;
const SIGN_H = 120;

export class FindMeshes {
  private readonly meshes: Array<{ find: Find; mesh: Mesh }> = [];
  private disposed = false;
  /** How many premade model files loaded (for the tuning panel). */
  modelsLoaded = 0;
  /**
   * Called when a find's models have loaded, with its collision taken from their real shape (sliced at knee and chest height; see
   * world/slice.ts), to use in place of the rough footprint it started with.
   */
  onSolids: ((find: Find, solids: Array<{ x: number; z: number; r: number }>) => void) | null = null;

  /** The signposts by the paths near the start, and the words on them (both drawn once the sign model loads). */
  private signMesh: Mesh | null = null;
  private signWords: Mesh | null = null;

  constructor(private readonly scene: Scene, finds: readonly Find[], private readonly tuning: Tuning, private readonly signs: readonly Signpost[] = []) {
    const mat = new StandardMaterial("findMat", scene);
    mat.diffuseColor = Color3.White(); // the colour is in each part
    mat.specularColor = Color3.Black();
    mat.diffuseTexture = grainTexture(scene);
    this.plain = mat;
    // Wood and the two stones start with the grain and switch to their photographs once loaded (loadSurfaces).
    const make = (name: string) => {
      const m = new StandardMaterial(name, scene);
      m.diffuseColor = Color3.White();
      m.specularColor = Color3.Black();
      m.diffuseTexture = mat.diffuseTexture;
      return m;
    };
    this.wood = make("findWood");
    this.masonry = make("findMasonry");
    this.rock = make("findRock");
    this.sets = { masonry: [this.plain, this.wood, this.masonry], rock: [this.plain, this.wood, this.rock] };
    void this.loadSurfaces(new URL("textures/", document.baseURI).href);
    finds.forEach((f, i) => {
      const parts = findShape(f.kind, f.seed).parts.map((p, k) => partMesh(scene, p, `find${i}-${k}`));
      const mesh = Mesh.MergeMeshes(parts, true, true) as Mesh;
      mesh.name = `find-${f.kind}-${f.text.id}`;
      mesh.convertToFlatShadedMesh();
      bakeLook(mesh, f.rot, this.toSun());
      const root = splitBySurface(mesh, `find-${f.kind}-${f.text.id}`, this.setFor(f));
      this.place(root, f);
      this.meshes.push({ find: f, mesh: root });
    });
    this.buildShadows(finds);
    void this.loadModels(mat);
  }

  private readonly plain: StandardMaterial;
  private readonly wood: StandardMaterial;
  private readonly masonry: StandardMaterial;
  private readonly rock: StandardMaterial;
  private readonly sets: { masonry: StandardMaterial[]; rock: StandardMaterial[] };

  /**
   * The Poly Haven photographs (public/textures, CC0): weathered wood, a dressed-stone wall, mossy rock. Each is divided by its own
   * average colour, so the photograph adds grain and detail while the model's own colour (and the baked light) still sets the tone.
   */
  private async loadSurfaces(dir: string): Promise<void> {
    let manifest: { textures: Record<string, { diffuse: string; normal: string; mean: number[] }> };
    try {
      const res = await fetch(new URL("manifest.json", dir));
      if (!res.ok) return;
      manifest = await res.json();
    } catch {
      return;
    }
    const surfaces = this.tuning.explore.finds.surfaces;
    const apply = (mat: StandardMaterial, s: { texture: string; tileMetres: number; normal: number }) => {
      const info = manifest.textures[s.texture];
      if (!info || this.disposed) return;
      const k = 1 / s.tileMetres;
      const diffuse = new Texture(new URL(info.diffuse, dir).href, this.scene, false, true, Texture.TRILINEAR_SAMPLINGMODE, () => {
        if (this.disposed) return;
        diffuse.uScale = diffuse.vScale = k;
        diffuse.anisotropicFilteringLevel = 4;
        mat.diffuseTexture = diffuse;
        mat.diffuseColor = new Color3(0.98 / info.mean[0], 0.98 / info.mean[1], 0.98 / info.mean[2]);
        const normal = new Texture(new URL(info.normal, dir).href, this.scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
        normal.uScale = normal.vScale = k;
        mat.bumpTexture = normal;
        mat.bumpTexture.level = s.normal;
      });
    };
    apply(this.wood, surfaces.wood);
    apply(this.masonry, surfaces.masonry);
    apply(this.rock, surfaces.rock);
  }

  /** Towards the sun (the scenery's sun light), for baking which side is lit. */
  private toSun(): Vector3 {
    const sun = this.scene.getLightByName("sun") as DirectionalLight | null;
    return sun ? sun.direction.scale(-1) : new Vector3(0.4, 0.8, 0.4);
  }

  /** Soft shadows on the ground under every stone, wall, post and signpost: one mesh, one draw call. */
  private shadows: Mesh | null = null;
  private buildShadows(finds: readonly Find[]): void {
    // Not the cottage: it stands on its own foundation, and blobs along its walls showed as smudges at the corners.
    const spots = [...finds.filter((f) => f.kind !== "hut").flatMap((f) => findSolids(f)), ...this.signs.map((sp) => ({ x: sp.x, z: sp.z, r: 0.2 }))];
    if (spots.length === 0) return;
    const quads = spots.map((sp, i) => {
      const q = CreateGround(`findShadow${i}`, { width: sp.r * 3.6, height: sp.r * 3.6 }, this.scene);
      q.position.set(sp.x, 0.035, sp.z);
      q.computeWorldMatrix(true);
      return q;
    });
    this.shadows = Mesh.MergeMeshes(quads, true, true);
    if (!this.shadows) return;
    const m = new StandardMaterial("findShadowMat", this.scene);
    m.diffuseColor = Color3.Black();
    m.specularColor = Color3.Black();
    m.disableLighting = true;
    m.opacityTexture = shadowTexture(this.scene);
    m.zOffset = -2;
    this.shadows.name = "findShadows";
    this.shadows.material = m;
    this.shadows.isPickable = false;
    this.shadows.freezeWorldMatrix();
  }

  /** A find's collision from its models' real shape, in the world: each piece sliced at knee and chest height, plus any built parts. */
  private slicedSolids(find: Find, pieces: readonly import("../world/finds").Piece[], extra: readonly Part[], templates: Map<string, Mesh>): Array<{ x: number; z: number; r: number }> {
    const local: Array<{ x: number; z: number; r: number }> = [];
    for (const p of pieces) {
      if (p.passable || p.tilt) continue;
      const t = templates.get(p.key)!;
      const pos = t.getVerticesData(VertexBuffer.PositionKind);
      const ind = t.getIndices();
      if (!pos || !ind) continue;
      const size = footprint(t);
      const sx = p.width ? p.width / size.w : p.height;
      const sz = p.depth ? p.depth / size.d : p.height;
      const c = Math.cos(p.rot ?? 0);
      const sn = Math.sin(p.rot ?? 0);
      for (const h of this.tuning.explore.finds.sliceHeights) {
        const yT = (h - (p.y ?? 0) - LIFT) / p.height;
        if (yT <= 0 || yT >= 1) continue;
        const segs = sliceAt(pos, ind, yT).map(([x0, z0, x1, z1]) => {
          const a = [x0 * sx, z0 * sz];
          const b = [x1 * sx, z1 * sz];
          return [p.x + a[0] * c + a[1] * sn, p.z - a[0] * sn + a[1] * c, p.x + b[0] * c + b[1] * sn, p.z - b[0] * sn + b[1] * c] as [number, number, number, number];
        });
        local.push(...segmentsToSolids(segs));
      }
    }
    for (const e of extra) if (e.shape === "box") local.push(...footprintSolids(e.size[0], e.size[2], false).map((q) => ({ x: q.x + e.pos[0], z: q.z + e.pos[2], r: q.r })));
    return local.map((q) => ({ ...toWorld(find, q.x, q.z), r: q.r }));
  }

  private setFor(f: Find): StandardMaterial[] {
    // Carved stone (the statue, the columns) is smooth: no mossy rock or wall blocks, only the fine grain.
    if (CARVED.has(f.kind)) return [this.plain, this.wood, this.plain];
    return MASONRY.has(f.kind) ? this.sets.masonry : this.sets.rock;
  }

  private place(mesh: Mesh, f: Find): void {
    mesh.position.set(f.x, 0, f.z);
    mesh.rotation.y = f.rot;
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
    for (const c of mesh.getChildMeshes()) {
      c.computeWorldMatrix(true);
      c.freezeWorldMatrix();
    }
    mesh.setEnabled(false);
  }

  private async loadModels(mat: StandardMaterial): Promise<void> {
    const keys = new Set<string>();
    for (const { find } of this.meshes) for (const p of findShape(find.kind, find.seed).pieces ?? []) keys.add(p.key);
    if (this.signs.length > 0) keys.add("sign");
    const templates = new Map<string, Mesh>();
    await Promise.all([...keys].map(async (key) => {
      const t = await loadTemplate(this.scene, key, MODEL_FILES[key]).catch(() => null);
      if (t) templates.set(key, t);
    }));
    if (this.disposed) {
      for (const t of templates.values()) t.dispose();
      return;
    }
    this.modelsLoaded = templates.size;
    const sign = templates.get("sign");
    if (sign) this.buildSigns(sign, mat);
    this.meshes.forEach((entry, i) => {
      const shape = findShape(entry.find.kind, entry.find.seed);
      if (!shape.pieces || shape.pieces.some((p) => !templates.has(p.key))) return; // all or nothing: the built shape stays
      const bits: Mesh[] = [];
      for (const p of shape.pieces) {
        const t = templates.get(p.key)!;
        const size = footprint(t);
        const c = t.clone(`piece${i}`) as Mesh;
        c.setEnabled(true);
        c.scaling.set(p.width ? p.width / size.w : p.height, p.height, p.depth ? p.depth / size.d : p.height);
        c.rotation.set(p.tilt?.[0] ?? 0, p.rot ?? 0, p.tilt?.[1] ?? 0);
        // A hair above the ground: models with a flat base (the columns' plinths, the fire ring) flickered against the ground.
        c.position.set(p.x, (p.y ?? 0) + LIFT, p.z);
        c.computeWorldMatrix(true);
        bits.push(c);
      }
      for (const [k, e] of shape.extra.entries()) {
        const b = partMesh(this.scene, e, `extra${i}-${k}`);
        for (const kind of b.getVerticesDataKinds()) if (!bits[0].isVerticesDataPresent(kind)) b.removeVerticesData(kind);
        // glTF meshes are wound the other way round: flip the built part's triangles to match, so they can be joined.
        if (b.sideOrientation !== bits[0].sideOrientation) {
          b.flipFaces(false);
          b.sideOrientation = bits[0].sideOrientation;
        }
        bits.push(b);
      }
      this.onSolids?.(entry.find, this.slicedSolids(entry.find, shape.pieces, shape.extra, templates));
      const mesh = Mesh.MergeMeshes(bits, true, true);
      if (!mesh) return;
      mesh.convertToFlatShadedMesh();
      bakeLook(mesh, entry.find.rot, this.toSun());
      const root = splitBySurface(mesh, `find-${entry.find.kind}-${entry.find.text.id}`, this.setFor(entry.find));
      const wasOn = entry.mesh.isEnabled();
      this.place(root, entry.find);
      root.setEnabled(wasOn);
      entry.mesh.dispose();
      entry.mesh = root;
    });
  }

  /**
   * One mesh for all the signposts, and one for the words on their boards (a shared texture), so two draw calls in all. Each board
   * faces back towards the start, so a player walking out sees "To the meadow" and an arrow pointing straight on, along the path.
   */
  private buildSigns(template: Mesh, mat: StandardMaterial): void {
    const t = this.tuning.explore.finds.signs;
    const posts: Mesh[] = [];
    const words: Mesh[] = [];
    const tb = template.getBoundingInfo().boundingBox;
    const boardW = (tb.maximum.x - tb.minimum.x) * t.height;
    const halfDepth = ((tb.maximum.z - tb.minimum.z) / 2) * t.height;
    for (const [i, sp] of this.signs.entries()) {
      // The board's face is the model's −z side: turned to the heading, that face looks back along the path to the start.
      const rot = sp.heading;
      const c = template.clone(`sign${i}`) as Mesh;
      c.setEnabled(true);
      c.scaling.setAll(t.height);
      c.rotation.y = rot;
      c.position.set(sp.x, 0, sp.z);
      c.computeWorldMatrix(true);
      posts.push(c);
      const w = CreatePlane(`signWords${i}`, { width: boardW * 0.84, height: boardW * 0.84 * (SIGN_H / SIGN_W) }, this.scene);
      w.rotation.y = rot; // a plane faces −z: out from the board's face, back towards the start
      const off = halfDepth + 0.015;
      w.position.set(sp.x - Math.sin(rot) * off, t.boardHeight * t.height, sp.z - Math.cos(rot) * off);
      w.computeWorldMatrix(true);
      words.push(w);
    }
    this.signMesh = Mesh.MergeMeshes(posts, true, true);
    if (this.signMesh) {
      this.signMesh.convertToFlatShadedMesh();
      bakeLook(this.signMesh, 0, this.toSun());
      this.signMesh.name = "signposts";
      this.signMesh.material = mat;
      this.signMesh.isPickable = false;
      this.signMesh.freezeWorldMatrix();
    }
    const W = SIGN_W;
    const H = SIGN_H;
    const tex = new DynamicTexture("signText", { width: W, height: H }, this.scene, true);
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#f3ead2";
    // One line: an arrow pointing up (straight on) and the words, the words made as large as fits the rest of the board.
    const arrow = H * 0.8;
    const ax = 18 + arrow * 0.35;
    const top = (H - arrow) / 2;
    ctx.beginPath();
    ctx.moveTo(ax, top);
    ctx.lineTo(ax + arrow * 0.35, top + arrow * 0.42);
    ctx.lineTo(ax + arrow * 0.12, top + arrow * 0.42);
    ctx.lineTo(ax + arrow * 0.12, top + arrow);
    ctx.lineTo(ax - arrow * 0.12, top + arrow);
    ctx.lineTo(ax - arrow * 0.12, top + arrow * 0.42);
    ctx.lineTo(ax - arrow * 0.35, top + arrow * 0.42);
    ctx.closePath();
    ctx.fill();
    const left = ax + arrow * 0.35 + 22;
    const room = W - left - 14;
    let size = H * 0.62;
    ctx.font = `bold ${size}px Georgia, serif`;
    while (ctx.measureText(t.text).width > room && size > 12) {
      size -= 2;
      ctx.font = `bold ${size}px Georgia, serif`;
    }
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(t.text, left, H / 2 + size * 0.04);
    tex.hasAlpha = true;
    tex.update();
    const wordMat = new StandardMaterial("signWordsMat", this.scene);
    wordMat.diffuseTexture = tex;
    wordMat.useAlphaFromDiffuseTexture = true;
    wordMat.specularColor = Color3.Black();
    wordMat.emissiveColor = new Color3(0.3, 0.3, 0.3);
    this.signWords = Mesh.MergeMeshes(words, true, true);
    if (this.signWords) {
      this.signWords.name = "signWords";
      this.signWords.material = wordMat;
      this.signWords.isPickable = false;
      this.signWords.freezeWorldMatrix();
    }
  }

  /** Switch on only those near enough to be seen. */
  update(x: number, z: number): void {
    const far = this.tuning.explore.finds.showWithin;
    for (const { find, mesh } of this.meshes) {
      const near = Math.hypot(find.x - x, find.z - z) < far;
      if (near !== mesh.isEnabled()) mesh.setEnabled(near);
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const { mesh } of this.meshes) mesh.dispose();
    this.signMesh?.dispose();
    this.shadows?.dispose();
    this.signWords?.dispose();
  }
}
