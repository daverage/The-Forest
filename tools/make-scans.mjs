#!/usr/bin/env node
/**
 * Poly Haven CC0 photo-scans (rocks, stumps, a dead trunk, dry branches) made small enough for a phone. The scans are tens of
 * thousands of triangles; this welds and simplifies each piece (meshoptimizer) to a few hundred to a couple of thousand, and writes
 * one plain .glb per piece (positions, normals, texture co-ordinates; no materials) to public/models/scans/. Their textures are
 * shrunk separately by tools/make-textures.py into public/textures/ (the game puts each piece's photo on it).
 *
 *   node tools/make-scans.mjs --info      # what each scan holds
 *   node tools/make-scans.mjs             # write the pieces
 * Raw downloads (git-ignored): raw-assets/models/scans/<id>/ (the 1k glTF from api.polyhaven.com/files/<id>).
 */
import { NodeIO, Document } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { weld, simplify, dedup, prune } from "@gltf-transform/functions";
import { MeshoptSimplifier } from "meshoptimizer";
import { mkdirSync } from "node:fs";

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const SRC = "raw-assets/models/scans";
const OUT = "public/models/scans";

// Each output piece: the scan it comes from, the piece's node name, and about how many triangles to keep.
const PIECES = [
  { out: "rock-1", id: "rock_moss_set_01", node: "rock_moss_set_01_rock03", tris: 600 },
  { out: "rock-2", id: "rock_moss_set_01", node: "rock_moss_set_01_rock06", tris: 600 },
  { out: "rock-3", id: "rock_moss_set_02", node: "rock_moss_set_02_rock08", tris: 500 },
  { out: "rock-4", id: "rock_moss_set_02", node: "rock_moss_set_02_rock12", tris: 500 },
  { out: "stump-1", id: "tree_stump_01", node: "tree_stump_01", tris: 1100 },
  { out: "stump-2", id: "tree_stump_02", node: "tree_stump_02", tris: 1100 },
  { out: "log-1", id: "dead_tree_trunk", node: "dead_tree_trunk", tris: 1300 },
  { out: "branches-1", id: "dry_branches_medium_01", node: "dry_branches_medium_01_a", tris: 700 },
];
const PLAN = Object.fromEntries(PIECES.map((p) => [p.id, true]));

const triCount = (mesh) => mesh.listPrimitives().reduce((s, p) => s + (p.getIndices()?.getCount() ?? p.getAttribute("POSITION").getCount()) / 3, 0);

if (process.argv.includes("--info")) {
  for (const id of Object.keys(PLAN)) {
    const doc = await io.read(`${SRC}/${id}/${id}.gltf`);
    const root = doc.getRoot();
    console.log(id);
    for (const n of root.listNodes().filter((n) => n.getMesh())) {
      const m = n.getMesh();
      const pos = m.listPrimitives()[0].getAttribute("POSITION");
      const mn = pos.getMin([]);
      const mx = pos.getMax([]);
      console.log(`  ${n.getName()} tris ${triCount(m)} size ${mx.map((v, i) => (v - mn[i]).toFixed(2)).join(" x ")} scale ${n.getScale().map((v) => v.toFixed(2))} material ${m.listPrimitives()[0].getMaterial()?.getName()}`);
    }
    console.log("  textures:", root.listTextures().map((t) => t.getURI()).join(", "));
  }
  process.exit(0);
}

mkdirSync(OUT, { recursive: true });
await MeshoptSimplifier.ready;
for (const piece of PIECES) {
  const doc = await io.read(`${SRC}/${piece.id}/${piece.id}.gltf`);
  const root = doc.getRoot();
  // Keep only this piece: drop every other node, then everything nothing uses.
  for (const n of root.listNodes()) if (n.getName() !== piece.node) n.dispose();
  const node = root.listNodes()[0];
  for (const scene of root.listScenes()) if (!scene.listChildren().includes(node)) scene.addChild(node);
  // No materials or textures: the game gives each piece its photo itself.
  for (const p of node.getMesh().listPrimitives()) p.setMaterial(null);
  for (const m of root.listMaterials()) m.dispose();
  for (const t of root.listTextures()) t.dispose();
  const before = triCount(node.getMesh());
  await doc.transform(weld({ tolerance: 0.0005 }), simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, piece.tris / before), error: 0.02, lockBorder: false }), dedup(), prune());
  // Bake the node's transform into the positions, then stand the piece on the ground (lowest point at y = 0), centred on x and z.
  const prim = node.getMesh().listPrimitives()[0];
  const pos = prim.getAttribute("POSITION");
  const m = node.getMatrix();
  const arr = pos.getArray();
  for (let i = 0; i < arr.length; i += 3) {
    const [x, y, z] = [arr[i], arr[i + 1], arr[i + 2]];
    arr[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
    arr[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
    arr[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
  }
  let lo = [Infinity, Infinity, Infinity];
  let hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < arr.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], arr[i + k]); hi[k] = Math.max(hi[k], arr[i + k]); }
  for (let i = 0; i < arr.length; i += 3) {
    arr[i] -= (lo[0] + hi[0]) / 2;
    arr[i + 1] -= lo[1];
    arr[i + 2] -= (lo[2] + hi[2]) / 2;
  }
  pos.setArray(arr);
  node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
  // Normals: rotate them by the node's rotation too (the scans' nodes are unrotated; scale is uniform), so leave them unit length.
  const nrm = prim.getAttribute("NORMAL");
  if (nrm) {
    const a = nrm.getArray();
    for (let i = 0; i < a.length; i += 3) {
      const [x, y, z] = [a[i], a[i + 1], a[i + 2]];
      const v = [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z];
      const l = Math.hypot(...v) || 1;
      a[i] = v[0] / l; a[i + 1] = v[1] / l; a[i + 2] = v[2] / l;
    }
    nrm.setArray(a);
  }
  for (const name of prim.listSemantics()) if (!["POSITION", "NORMAL", "TEXCOORD_0"].includes(name)) prim.setAttribute(name, null);
  await io.write(`${OUT}/${piece.out}.glb`, doc);
  const size = hi.map((v, k) => (v - lo[k]).toFixed(2)).join(" x ");
  console.log(`${piece.out}: ${before} -> ${triCount(node.getMesh())} triangles, ${size} m`);
}
