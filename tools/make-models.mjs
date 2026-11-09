#!/usr/bin/env node
/**
 * Prepares premade models for the game (see CREDITS.md for sources and licences).
 * Reads raw downloads from raw-assets/models/ (git-ignored) and writes small GLBs to public/models/.
 * The game draws every guide with its own glowing material, so textures, materials and vertex colours are
 * removed, the pieces are joined into one mesh (one draw call), and only the animations the game plays are kept:
 * what stays is the mesh, its normals, the skeleton and those animations.
 *
 *   node tools/make-models.mjs
 */
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { prune, dedup, joinPrimitives, quantize } from "@gltf-transform/functions";
import { MeshoptDecoder } from "meshoptimizer";
import { mkdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join as pathJoin, dirname } from "node:path";

const root = pathJoin(dirname(fileURLToPath(import.meta.url)), "..");
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
mkdirSync(pathJoin(root, "public/models"), { recursive: true });

// source file -> output name, and the animations to keep (by exact name)
// `keep` maps the clip's name (the end of it) to the name the game uses; `dropMeshes` are removed (the rabbit's fur shell).
const MODELS = [
  { src: "QFox", out: "fox", keep: { Walk: "Walk", Idle: "Idle" } },
  { src: "QDeer", out: "deer", keep: { Walk: "Walk", Idle: "Idle" } },
  { src: "Rabbit", out: "rabbit", keep: { "|Running": "Walk", "|Sitting.000": "Idle" }, dropMeshes: ["Fur"] },
];

for (const m of MODELS) {
  const doc = await io.read(pathJoin(root, `raw-assets/models/${m.src}.glb`));
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    prim.setMaterial(null);
    for (const sem of prim.listSemantics()) if (sem.startsWith("TEXCOORD") || sem.startsWith("COLOR")) prim.setAttribute(sem, null);
  }
  for (const node of doc.getRoot().listNodes()) if (node.getMesh() && (m.dropMeshes ?? []).some((d) => node.getName().startsWith(d) || node.getMesh().getName().startsWith(d))) {
    node.setMesh(null);
  }
  for (const anim of doc.getRoot().listAnimations()) {
    const name = anim.getName();
    const key = Object.keys(m.keep).find((k) => (k.startsWith("|") ? name.endsWith(k) : name === k));
    if (key) anim.setName(m.keep[key]);
    else anim.dispose();
  }
  // The source is meshopt-compressed; write it uncompressed so the game needs no decoder.
  for (const ext of doc.getRoot().listExtensionsUsed()) if (ext.extensionName === "EXT_meshopt_compression") ext.dispose();
  // One primitive per mesh: one draw call.
  for (const mesh of doc.getRoot().listMeshes()) {
    const prims = mesh.listPrimitives();
    if (prims.length < 2) continue;
    const joined = joinPrimitives(prims);
    for (const p of prims) {
      mesh.removePrimitive(p);
      p.dispose();
    }
    mesh.addPrimitive(joined);
  }
  await doc.transform(prune(), dedup(), quantize());
  const out = pathJoin(root, `public/models/${m.out}.glb`);
  await io.write(out, doc);
  const prims = doc.getRoot().listMeshes().flatMap((x) => x.listPrimitives());
  const verts = prims.reduce((n, p) => n + p.getAttribute("POSITION").getCount(), 0);
  console.log(`${m.out}: ${Math.round(statSync(out).size / 1024)} KB, ${prims.length} primitive(s), ${verts} vertices, animations: ${doc.getRoot().listAnimations().map((a) => a.getName()).join(", ")}`);
}
