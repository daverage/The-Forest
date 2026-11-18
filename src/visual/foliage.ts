/**
 * Plants made of photo cards (Babylon): flat quads carrying the Poly Haven plant scans assembled by tools/make-foliage.py
 * (public/textures/foliage/), cut out by their alpha, drawn from both sides. This is how realistic plants are drawn on phones:
 * a few dozen cards per tree instead of thousands of leaves. Each builder returns one mesh (one draw call per kind with thin
 * instances); the instance colour still sets each plant's tone (each card's own average colour is divided out, see `cardTint`).
 *  - conifers: tiers of drooping branch sprays radiating from the trunk, each card rolled about its length so the crown is full
 *    from the side and from below;
 *  - broadleaves: leafy clumps spread through an egg-shaped crown, lit as one rounded mass (normals point out from its middle);
 *  - grass: three crossed cards; ferns: a ring of arching fronds; bushes: a dome of leafy clumps.
 */
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import type { Scene } from "@babylonjs/core/scene";
import cards from "./foliageCards.json";
import type { PlantBudget } from "./vegetation";

export type CardName = keyof typeof cards.cards;

/** The tint that keeps a tuned colour as the card's average colour (the photo's own colour is divided out). */
export function cardTint(name: CardName, colour: readonly number[]): number[] {
  const m = cards.cards[name].mean;
  return [colour[0] / m[0], colour[1] / m[1], colour[2] / m[2]];
}

/** A cut-out, two-sided material showing one card texture. */
export function cardMaterial(scene: Scene, name: string, card: CardName): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  const tex = new Texture(new URL(`textures/foliage/${cards.cards[card].file}`, document.baseURI).href, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
  tex.hasAlpha = true; // alpha-tested cut-out: no sorting, no blending
  tex.anisotropicFilteringLevel = 4;
  m.diffuseTexture = tex;
  m.alphaCutOff = 0.38;
  m.diffuseColor = Color3.White(); // the colour comes from each instance
  m.specularColor = Color3.Black();
  m.backFaceCulling = false;
  m.twoSidedLighting = true;
  return m;
}

class Builder {
  readonly pos: number[] = [];
  readonly nrm: number[] = [];
  readonly uv: number[] = [];
  readonly idx: number[] = [];
  readonly ranks: number[] = [];

  /** A quad from four corners (a, b along the bottom edge; d, c along the top), with texture co-ordinates and normals. */
  quad(a: number[], b: number[], c: number[], d: number[], uvs: number[][], normals: number[][]): void {
    const o = this.pos.length / 3;
    const rank = ((o / 4) * 0.61803398875) % 1;
    this.ranks.push(rank, rank, rank, rank);
    for (const p of [a, b, c, d]) this.pos.push(p[0], p[1], p[2]);
    for (const n of normals) this.nrm.push(n[0], n[1], n[2]);
    for (const t of uvs) this.uv.push(t[0], t[1]);
    this.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }

  build(scene: Scene, name: string): Mesh {
    const mesh = new Mesh(name, scene);
    const vd = new VertexData();
    vd.positions = this.pos;
    vd.normals = this.nrm;
    vd.uvs = this.uv;
    vd.indices = this.idx;
    vd.applyToMesh(mesh);
    mesh.setVerticesData("foliageRank", this.ranks, false, 1);
    mesh.isPickable = false;
    return mesh;
  }
}

/** Dither fading keeps alpha-tested vegetation unsorted and fades quality changes before CPU instances are pruned. */
export class VegetationBudgetPlugin extends MaterialPluginBase {
  constructor(material: StandardMaterial, private readonly budget: PlantBudget, private readonly crown = false) {
    super(material, "VegetationBudget", 230, { PLANT_BUDGET: true, CROWN_BUDGET: crown });
    this._enable(true);
  }
  prepareDefines(defines: Record<string, unknown>): void { defines.PLANT_BUDGET = true; defines.CROWN_BUDGET = this.crown; }
  getAttributes(attributes: string[]): void { if (this.crown) attributes.push("foliageRank"); }
  getUniforms() {
    return { ubo: [{ name: "plantBudget", size: 4, type: "vec4" }, { name: "plantViewer", size: 2, type: "vec2" }], vertex: "uniform vec4 plantBudget; uniform vec2 plantViewer;" };
  }
  bindForSubMesh(buffer: UniformBuffer): void {
    const b = this.budget;
    buffer.updateFloat4("plantBudget", b.distance, b.fade, b.density, b.band);
    buffer.updateFloat2("plantViewer", b.x, b.z);
  }
  getCustomCode(shader: string): Record<string, string> | null {
    if (shader === "vertex") return {
      CUSTOM_VERTEX_DEFINITIONS: "varying float vPlantVisibility;\n#ifdef CROWN_BUDGET\nattribute float foliageRank;\n#endif",
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `
        float plantDistance = length(finalWorld[3].xz - plantViewer);
        #ifdef CROWN_BUDGET
        float crownDensity = mix(1.0, plantBudget.z, smoothstep(plantBudget.x, plantBudget.x + plantBudget.y, plantDistance));
        vPlantVisibility = 1.0 - smoothstep(crownDensity, crownDensity + plantBudget.w, foliageRank);
        #else
        float rank = fract(dot(finalWorld[3].xz, vec2(0.1031, 0.11369)));
        vPlantVisibility = (1.0 - smoothstep(plantBudget.z, plantBudget.z + plantBudget.w, rank)) * (1.0 - smoothstep(plantBudget.x - plantBudget.y, plantBudget.x, plantDistance));
        #endif`,
    };
    if (shader === "fragment") return {
      CUSTOM_FRAGMENT_DEFINITIONS: "varying float vPlantVisibility;",
      CUSTOM_FRAGMENT_MAIN_BEGIN: "float plantDither = fract(dot(floor(gl_FragCoord.xy), vec2(0.75487766, 0.56984029))); if (vPlantVisibility < plantDither) discard;",
    };
    return null;
  }
  getClassName(): string { return "VegetationBudgetPlugin"; }
}

const norm = (v: number[]) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** A seeded random number, so every tree of a kind is the same shape (they are instances of one mesh). */
function rand(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/**
 * A conifer crown: `tiers` rings of branch cards from `start` up to `start + tiers * step`, radius shrinking towards the top, each
 * branch leaving the trunk, reaching out and drooping, rolled about its length (alternately) so the tiers read as full from any side.
 * A spire of crossed cards finishes the top.
 */
export function coniferCrown(scene: Scene, name: string, o: { start: number; tiers: number; step: number; radius: number; taper: number; perTier: number; droop: number; spire: number; thickness: number; seed: number }): Mesh {
  const b = new Builder();
  const r = rand(o.seed);
  for (let i = 0; i < o.tiers; i++) {
    const y = o.start + i * o.step;
    const rad = o.radius * Math.max(0.12, 1 - o.taper * i);
    const n = Math.max(4, Math.round(o.perTier * (0.6 + 0.4 * (rad / o.radius))));
    for (let k = 0; k < n; k++) {
      const a = ((k + (i % 2) * 0.5) / n) * Math.PI * 2 + (r() - 0.5) * 0.35;
      const len = rad * (0.85 + 0.3 * r());
      const dir = [Math.sin(a), 0, Math.cos(a)];
      const base = [dir[0] * 0.12, y + (r() - 0.5) * o.step * 0.3, dir[2] * 0.12];
      const tip = [dir[0] * len, base[1] - len * o.droop * (0.7 + 0.6 * r()), dir[2] * len];
      // Across the card: up, rolled about the branch by ±(25–55)°, so the cards face partly sideways, partly up.
      const roll = ((k % 2 ? 1 : -1) * (25 + 30 * r()) * Math.PI) / 180;
      const side = [Math.cos(a), 0, -Math.sin(a)]; // horizontal, at right angles to the branch
      const across = norm([side[0] * Math.sin(roll), Math.cos(roll), side[2] * Math.sin(roll)]);
      const half = len * o.thickness;
      const p0 = base.map((v, j) => v - across[j] * half * 0.3);
      const p1 = tip.map((v, j) => v - across[j] * half);
      const p2 = tip.map((v, j) => v + across[j] * half);
      const p3 = base.map((v, j) => v + across[j] * half * 0.3);
      // Lit as part of the whole crown: normals point out from the trunk and up.
      const nIn = norm([dir[0] * 0.3, 1, dir[2] * 0.3]);
      const nOut = norm([dir[0], 0.6, dir[2]]);
      b.quad(p0, p1, p2, p3, [[0, 0], [1, 0], [1, 1], [0, 1]], [nIn, nOut, nOut, nIn]);
    }
  }
  // The spire: two crossed cards pointing up from the top tier.
  const top = o.start + o.tiers * o.step;
  for (const a of [0, Math.PI / 2]) {
    const side = [Math.cos(a) * o.spire * 0.32, 0, -Math.sin(a) * o.spire * 0.32];
    const n = [0, 1, 0];
    b.quad([-side[0], top - o.step * 0.6, -side[2]], [-side[0], top + o.spire, -side[2]], [side[0], top + o.spire, side[2]], [side[0], top - o.step * 0.6, side[2]], [[0, 0], [1, 0], [1, 1], [0, 1]], [n, n, n, n]);
  }
  return b.build(scene, name);
}

/** A leafy crown: `clumps` leafy cards spread through an egg-shaped volume, facing outwards, lit as one rounded mass. */
export function leafyCrown(scene: Scene, name: string, o: { start: number; height: number; radius: number; clumps: number; size: number; seed: number }): Mesh {
  const b = new Builder();
  const r = rand(o.seed);
  const cy = o.start + o.height / 2;
  for (let i = 0; i < o.clumps; i++) {
    // A point in the crown, more of them towards its surface.
    const u = r() * 2 - 1;
    const a = r() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const depth = 0.55 + 0.45 * Math.sqrt(r());
    const c = [Math.cos(a) * s * o.radius * depth, cy + u * (o.height / 2) * depth, Math.sin(a) * s * o.radius * depth];
    const out = norm([c[0], (c[1] - cy) * 0.8, c[2]]);
    // The card faces mostly outwards, turned a little at random.
    const f = norm([out[0] + (r() - 0.5) * 0.8, out[1] + (r() - 0.5) * 0.8, out[2] + (r() - 0.5) * 0.8]);
    const t1 = norm(Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [f[2], 0, -f[0]]);
    const t2 = [f[1] * t1[2] - f[2] * t1[1], f[2] * t1[0] - f[0] * t1[2], f[0] * t1[1] - f[1] * t1[0]];
    const h = o.size * (0.75 + 0.5 * r()) / 2;
    const corner = (x: number, y: number) => [c[0] + (t1[0] * x + t2[0] * y) * h, c[1] + (t1[1] * x + t2[1] * y) * h, c[2] + (t1[2] * x + t2[2] * y) * h];
    const n = norm([out[0], out[1] + 0.25, out[2]]);
    b.quad(corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1), [[0, 0], [1, 0], [1, 1], [0, 1]], [n, n, n, n]);
  }
  return b.build(scene, name);
}

/** A grass tuft: three crossed cards, `width` wide and `height` tall, standing on the ground. */
export function grassTuft(scene: Scene, name: string, width: number, height: number): Mesh {
  const b = new Builder();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI + 0.3;
    const x = (Math.cos(a) * width) / 2;
    const z = (-Math.sin(a) * width) / 2;
    const n = [0, 1, 0]; // lit like the ground it grows from, so a tuft never shows a dark side
    b.quad([-x, 0, -z], [x, 0, z], [x, height, z], [-x, height, -z], [[0, 0], [1, 0], [1, 1], [0, 1]], [n, n, n, n]);
  }
  return b.build(scene, name);
}

/** A fern: `fronds` fronds arching out from the middle (two segments each), each showing one of the card's four columns. */
export function fernPlant(scene: Scene, name: string, o: { fronds: number; length: number; width: number; seed: number }): Mesh {
  const b = new Builder();
  const r = rand(o.seed);
  for (let i = 0; i < o.fronds; i++) {
    const a = (i / o.fronds) * Math.PI * 2 + (r() - 0.5) * 0.5;
    const col = Math.floor(r() * 4);
    const u0 = col / 4;
    const u1 = (col + 1) / 4;
    const len = o.length * (0.75 + 0.4 * r());
    const dir = [Math.sin(a), Math.cos(a)];
    const side = [Math.cos(a) * o.width * len / 2, -Math.sin(a) * o.width * len / 2];
    // Base, a knee rising steeply, then the tip arching out and down a little.
    const pts = [
      [0, 0.02, 0],
      [dir[0] * len * 0.3, len * 0.42, dir[1] * len * 0.3],
      [dir[0] * len * 0.85, len * (0.38 + 0.12 * r()), dir[1] * len * 0.85],
    ];
    const vs = [0, 0.45, 1];
    for (let s = 0; s < 2; s++) {
      const p = pts[s];
      const q = pts[s + 1];
      const wp = s === 0 ? 0.5 : 1;
      const n = norm([dir[0] * 0.4, 1, dir[1] * 0.4]);
      b.quad(
        [p[0] - side[0] * wp, p[1], p[2] - side[1] * wp],
        [p[0] + side[0] * wp, p[1], p[2] + side[1] * wp],
        [q[0] + side[0], q[1], q[2] + side[1]],
        [q[0] - side[0], q[1], q[2] - side[1]],
        [[u0, vs[s]], [u1, vs[s]], [u1, vs[s + 1]], [u0, vs[s + 1]]],
        [n, n, n, n],
      );
    }
  }
  return b.build(scene, name);
}

/** A bush: a dome of leafy clumps, `size` across. */
export function bushPlant(scene: Scene, name: string, size: number, seed: number): Mesh {
  return leafyCrown(scene, name, { start: 0, height: size * 0.85, radius: size * 0.55, clumps: 16, size: size * 0.62, seed });
}

/** A seeded mix for a given name, so different kinds get different shapes. */
export function seedOf(name: string): number {
  let h = 7;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 2147483647;
  return h || 1;
}

/**
 * Lets each thin instance show its own cell of an atlas laid out in a row (the wildflowers: eight plants side by side), from a
 * per-instance number `atlasCell` (0 to cells − 1): one mesh, one draw call, many kinds of flower.
 */
export class AtlasCellPlugin extends MaterialPluginBase {
  constructor(material: StandardMaterial, private readonly cells: number) {
    super(material, "AtlasCell", 220, { ATLASCELL: false });
    this._enable(true);
  }

  prepareDefines(defines: Record<string, unknown>): void {
    defines.ATLASCELL = true;
  }

  getAttributes(attributes: string[]): void {
    attributes.push("atlasCell");
  }

  getUniforms() {
    return { ubo: [{ name: "atlasCells", size: 1, type: "float" }], vertex: "uniform float atlasCells;" };
  }

  bindForSubMesh(uniformBuffer: UniformBuffer): void {
    uniformBuffer.updateFloat("atlasCells", this.cells);
  }

  getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== "vertex") return null;
    return {
      CUSTOM_VERTEX_DEFINITIONS: "attribute float atlasCell;",
      CUSTOM_VERTEX_MAIN_END: `
        #ifdef ATLASCELL
        #ifdef MAINUV1
        vMainUV1.x = (vMainUV1.x + atlasCell) / atlasCells;
        #endif
        #endif
      `,
    };
  }

  getClassName(): string {
    return "AtlasCellPlugin";
  }
}

/** A wildflower: two crossed cards, `width` by `height`, standing on the ground (the atlas cell is chosen per instance). */
export function flowerCards(scene: Scene, name: string, width: number, height: number): Mesh {
  const b = new Builder();
  for (const a of [0.4, 0.4 + Math.PI / 2]) {
    const x = (Math.cos(a) * width) / 2;
    const z = (-Math.sin(a) * width) / 2;
    const n = [0, 1, 0];
    b.quad([-x, 0, -z], [x, 0, z], [x, height, z], [-x, height, -z], [[0, 0], [1, 0], [1, 1], [0, 1]], [n, n, n, n]);
  }
  return b.build(scene, name);
}

/** How many plants the wildflower atlas holds. */
export const WILDFLOWER_CELLS: number = (cards.cards as Record<string, { cells?: number }>).wildflowers?.cells ?? 1;

