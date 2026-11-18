/**
 * Explore's brook, drawn (Babylon; the layout is world/stream.ts). The world is one flat floor, so the brook is cut into it:
 *  - a mask (a texture over the brook's area) tells the forest floor, the meadow floor and the footpaths where to leave a hole
 *    (`GroundCutPlugin`: those surfaces are simply not drawn there);
 *  - in the hole lies a channel: banks that slope down from the floor's own surface (the same material and texture, so there is no
 *    seam), darkening as they get wet, to a bed below the water;
 *  - the water's surface sits below the floor, a little see-through, with ripples that catch the sun and move downstream, and a
 *    sheen of sky at a low angle (Fresnel), as real water has.
 * The spring at its head is a round basin of the same make. The stones round the spring and the footbridges are drawn as finds.
 */
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import { FresnelParameters } from "@babylonjs/core/Materials/fresnelParameters";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Scene } from "@babylonjs/core/scene";
import type { Tuning } from "../state/StateModel";
import type { Stream } from "../world/stream";

type Pt = { x: number; z: number };

/** Leaves a hole in a surface wherever the brook's mask is set (only at the surface's own height, so the channel below is kept). */
export class GroundCutPlugin extends MaterialPluginBase {
  constructor(material: StandardMaterial, private readonly mask: Texture, private readonly rect: { x0: number; z0: number; size: number }, private readonly surfaceY: number) {
    super(material, "StreamCut", 210, { STREAMCUT: false });
    this._enable(true);
  }

  prepareDefines(defines: Record<string, unknown>): void {
    defines.STREAMCUT = true;
  }

  getUniforms() {
    return {
      ubo: [{ name: "cutParams", size: 4, type: "vec4" }],
      fragment: "uniform vec4 cutParams;",
    };
  }

  getSamplers(samplers: string[]): void {
    samplers.push("streamMask");
  }

  bindForSubMesh(uniformBuffer: UniformBuffer): void {
    uniformBuffer.updateFloat4("cutParams", this.rect.x0, this.rect.z0, 1 / this.rect.size, this.surfaceY - 0.006);
    uniformBuffer.setTexture("streamMask", this.mask);
  }

  getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: "uniform sampler2D streamMask;",
      CUSTOM_FRAGMENT_MAIN_BEGIN: `
        #ifdef STREAMCUT
        vec2 cutUV = (vPositionW.xz - cutParams.xy) * cutParams.z;
        if (vPositionW.y > cutParams.w && cutUV.x > 0.0 && cutUV.x < 1.0 && cutUV.y > 0.0 && cutUV.y < 1.0 && texture2D(streamMask, cutUV).r > 0.5) discard;
        #endif
      `,
    };
  }

  getClassName(): string {
    return "GroundCutPlugin";
  }
}

/**
 * The channel's cross-section, from the middle out: [distance from the middle, height]. `hw` is the water's half width. The outer
 * edge lies just under the floor beyond the hole, so the floor always covers the join.
 */
function profile(hw: number, depth: number, cut: number): Array<[number, number]> {
  return [
    [0, -depth],
    [hw * 0.7, -depth * 0.92],
    [hw * 1.05, -depth * 0.45],
    [hw + 0.45, -depth * 0.18],
    [cut, -0.03],
    [cut + 0.4, -0.012],
  ];
}

/** Wetness along the cross-section (vertex colour multiplier): dark down by the water, the floor's own colour at the top. */
const WET = [0.16, 0.2, 0.3, 0.55, 0.9, 1];

export class StreamMeshes {
  private readonly meshes: Mesh[] = [];
  private readonly ripples: Texture;
  private readonly mask: DynamicTexture;
  private t = 0;

  constructor(
    scene: Scene,
    stream: Stream,
    private readonly tuning: Tuning,
    ground: { cut: Array<{ material: StandardMaterial; y: number }>; floor: StandardMaterial; uvAt: (x: number, z: number) => [number, number] },
  ) {
    const st = tuning.explore.stream;
    const hw = st.halfWidth;
    const cut = hw + st.bankWidth; // the hole in the floor reaches this far from the middle
    // The mask: the brook's whole area, drawn as a thick line (and the spring as a disc) on a square texture.
    const xs = stream.points.map((p) => p.x);
    const zs = stream.points.map((p) => p.z);
    const pad = cut + 6;
    const x0 = Math.min(...xs) - pad;
    const z0 = Math.min(...zs) - pad;
    const size = Math.max(Math.max(...xs) - x0 + pad, Math.max(...zs) - z0 + pad);
    const N = st.maskPixels;
    this.mask = new DynamicTexture("streamMask", { width: N, height: N }, scene, false, Texture.BILINEAR_SAMPLINGMODE);
    // (Canvas rows run top to bottom; the texture is flipped on upload, so the canvas's bottom row is v = 0: z0 is drawn at the bottom.)
    this.mask.wrapU = this.mask.wrapV = Texture.CLAMP_ADDRESSMODE;
    const ctx = this.mask.getContext() as unknown as CanvasRenderingContext2D;
    const k = N / size;
    const px = (x: number) => (x - x0) * k;
    const pz = (z: number) => N - (z - z0) * k;
    ctx.fillStyle = "black";
    ctx.fillRect(0, 0, N, N);
    ctx.strokeStyle = "white";
    ctx.fillStyle = "white";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2 * cut * k;
    ctx.beginPath();
    stream.points.forEach((p, i) => (i === 0 ? ctx.moveTo(px(p.x), pz(p.z)) : ctx.lineTo(px(p.x), pz(p.z))));
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px(stream.pool.x), pz(stream.pool.z), (st.poolRadius + st.bankWidth) * k, 0, Math.PI * 2);
    ctx.fill();
    this.mask.update();
    for (const g of ground.cut) new GroundCutPlugin(g.material, this.mask, { x0, z0, size }, g.y);

    // The channel and the spring's basin: the floor's own material, darkened towards the water by vertex colour.
    const prof = profile(hw, st.depth, cut);
    const basinProf = profile(st.poolRadius, st.depth * 1.15, st.poolRadius + st.bankWidth);
    const bank = this.channel(scene, stream.points, prof, ground.uvAt);
    bank.material = ground.floor;
    const basin = this.basin(scene, stream.pool, basinProf, ground.uvAt);
    basin.material = ground.floor;

    // The water: below the floor, dark and a little clear, rippling.
    const water = this.surface(scene, stream.points, hw + 0.25, -st.waterBelow);
    const pool = this.disc(scene, stream.pool, st.poolRadius + 0.3, -st.waterBelow);
    const mat = new StandardMaterial("brookWater", scene);
    mat.diffuseColor = Color3.FromArray(st.waterColor);
    mat.specularColor = new Color3(0.9, 0.92, 0.9);
    mat.specularPower = 120;
    mat.alpha = st.waterAlpha;
    this.ripples = rippleNormals(scene);
    this.ripples.uScale = 1 / 1.4;
    this.ripples.vScale = 1 / 1.4;
    mat.bumpTexture = this.ripples;
    mat.bumpTexture.level = 0.7;
    // A sheen of the sky at a low angle, clear looking straight down.
    mat.emissiveFresnelParameters = new FresnelParameters();
    mat.emissiveFresnelParameters.bias = 0;
    mat.emissiveFresnelParameters.power = 4;
    mat.emissiveFresnelParameters.leftColor = Color3.FromArray(st.skySheen);
    mat.emissiveFresnelParameters.rightColor = Color3.Black();
    mat.emissiveColor = Color3.White();
    mat.backFaceCulling = false;
    water.material = mat;
    pool.material = mat;
    water.alphaIndex = pool.alphaIndex = 9;
    this.meshes.push(bank, basin, water, pool);
    for (const m of this.meshes) m.isPickable = false;
  }

  /** The channel along the brook: the cross-section swept along its line (both sides), with the floor's texture co-ordinates. */
  private channel(scene: Scene, pts: readonly Pt[], prof: Array<[number, number]>, uvAt: (x: number, z: number) => [number, number]): Mesh {
    const cross = [...prof.slice(1).reverse().map(([d, y], i) => [-d, y, WET[prof.length - 1 - i]] as const), ...prof.map(([d, y], i) => [d, y, WET[i]] as const)];
    const pos: number[] = [];
    const col: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const n = cross.length;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const rx = (b.z - a.z) / len; // right of the flow
      const rz = -(b.x - a.x) / len;
      for (const [d, y, w] of cross) {
        const x = pts[i].x + rx * d;
        const z = pts[i].z + rz * d;
        pos.push(x, y, z);
        col.push(w, w, w, 1);
        uv.push(...uvAt(x, z));
      }
      if (i > 0) {
        const o = i * n;
        for (let c = 0; c < n - 1; c++) idx.push(o - n + c, o + c, o - n + c + 1, o - n + c + 1, o + c, o + c + 1);
      }
    }
    return this.build(scene, "brookChannel", pos, col, uv, idx);
  }

  /** The spring's basin: the cross-section turned round its middle. */
  private basin(scene: Scene, c: Pt, prof: Array<[number, number]>, uvAt: (x: number, z: number) => [number, number]): Mesh {
    const seg = 36;
    const pos: number[] = [];
    const col: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const n = prof.length;
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      for (let i = 0; i < n; i++) {
        const [d, y] = prof[i];
        const x = c.x + Math.sin(a) * d;
        const z = c.z + Math.cos(a) * d;
        pos.push(x, y, z);
        col.push(WET[i], WET[i], WET[i], 1);
        uv.push(...uvAt(x, z));
      }
      if (s > 0) {
        const o = s * n;
        for (let i = 0; i < n - 1; i++) idx.push(o - n + i, o - n + i + 1, o + i, o + i, o - n + i + 1, o + i + 1);
      }
    }
    return this.build(scene, "springBasin", pos, col, uv, idx);
  }

  /** A flat strip along the brook at height `y`, with texture co-ordinates in metres (u across, v downstream). */
  private surface(scene: Scene, pts: readonly Pt[], half: number, y: number): Mesh {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    let along = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const rx = ((b.z - a.z) / len) * half;
      const rz = (-(b.x - a.x) / len) * half;
      if (i > 0) along += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      pos.push(pts[i].x - rx, y, pts[i].z - rz, pts[i].x + rx, y, pts[i].z + rz);
      uv.push(-half, along, half, along);
      if (i > 0) {
        const o = i * 2;
        idx.push(o - 2, o, o - 1, o - 1, o, o + 1);
      }
    }
    return this.build(scene, "brookWater", pos, null, uv, idx);
  }

  /** A flat disc at height `y`, with texture co-ordinates in metres. */
  private disc(scene: Scene, c: Pt, r: number, y: number): Mesh {
    const seg = 36;
    const pos = [c.x, y, c.z];
    const uv = [0, 0];
    const idx: number[] = [];
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      pos.push(c.x + Math.sin(a) * r, y, c.z + Math.cos(a) * r);
      uv.push(Math.sin(a) * r, Math.cos(a) * r);
      if (s > 0) idx.push(0, s, s + 1);
    }
    return this.build(scene, "springWater", pos, null, uv, idx);
  }

  private build(scene: Scene, name: string, pos: number[], col: number[] | null, uv: number[], idx: number[]): Mesh {
    const vd = new VertexData();
    vd.positions = pos;
    vd.indices = idx;
    vd.uvs = uv;
    if (col) vd.colors = col;
    // Every face here is a floor or a slope seen from above: wind each triangle so its front (Babylon's face normal, as
    // ComputeNormals works it out: (p1 − p2) × (p3 − p2)) faces up, or the shared floor material would cull it.
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
      const ux = pos[a] - pos[b], uz = pos[a + 2] - pos[b + 2];
      const vx = pos[c] - pos[b], vz = pos[c + 2] - pos[b + 2];
      const ny = uz * vx - ux * vz;
      if (ny < 0) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]];
    }
    const normals: number[] = [];
    VertexData.ComputeNormals(pos, idx, normals);
    vd.normals = normals;
    const mesh = new Mesh(name, scene);
    vd.applyToMesh(mesh);
    return mesh;
  }

  /** Every frame: the ripples move downstream (slowed right down with reduce motion). */
  update(dt: number, reducedMotion: boolean): void {
    this.t += dt * (reducedMotion ? 0.2 : 1);
    this.ripples.vOffset = -(this.t * this.tuning.explore.stream.flowMetresPerSecond) / 1.4;
    this.ripples.uOffset = Math.sin(this.t * 0.13) * 0.05;
  }

  dispose(): void {
    for (const m of this.meshes) m.dispose();
    this.mask.dispose();
  }
}

/** A tiling normal map of soft ripples (from a sum of waves and a little noise), for the water's surface to catch the light. */
function rippleNormals(scene: Scene): DynamicTexture {
  const n = 128;
  const tex = new DynamicTexture("brookRipples", { width: n, height: n }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  const img = ctx.createImageData(n, n);
  const TAU = Math.PI * 2;
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const waves = Array.from({ length: 9 }, () => ({ fx: Math.round(rnd() * 6 - 3), fy: Math.round(2 + rnd() * 6), p: rnd() * TAU, a: 0.4 + rnd() * 0.6 }));
  const h = (x: number, y: number) => waves.reduce((s, w) => s + w.a * Math.sin(TAU * (w.fx * x + w.fy * y) / n + w.p), 0);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = h(x + 1, y) - h(x - 1, y);
      const dy = h(x, y + 1) - h(x, y - 1);
      const len = Math.hypot(dx, dy, 6);
      const i = (y * n + x) * 4;
      img.data[i] = Math.round((-dx / len) * 127 + 128);
      img.data[i + 1] = Math.round((-dy / len) * 127 + 128);
      img.data[i + 2] = Math.round((6 / len) * 127 + 128);
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  tex.update();
  tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE;
  return tex;
}
