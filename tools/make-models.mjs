#!/usr/bin/env node
/**
 * Prepares premade models for the game (see CREDITS.md for sources and licences).
 * Reads raw downloads from raw-assets/models/ (git-ignored) and writes small GLBs to public/models/.
 * The game draws every guide with its own glowing material, so textures and materials are removed here:
 * only the mesh, the skeleton and the animations are kept.
 *
 *   npm i -D @gltf-transform/core @gltf-transform/functions   (already in package.json)
 *   node tools/make-models.mjs
 */
import { NodeIO } from "@gltf-transform/core";
import { prune, dedup, quantize } from "@gltf-transform/functions";
import { mkdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const io = new NodeIO();
mkdirSync(join(root, "public/models"), { recursive: true });

for (const name of ["Fox"]) {
  const doc = await io.read(join(root, `raw-assets/models/${name}.glb`));
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    prim.setMaterial(null);
    // Textures are not used, so the texture coordinates only waste space.
    for (const sem of prim.listSemantics()) if (sem.startsWith("TEXCOORD")) prim.setAttribute(sem, null);
  }
  await doc.transform(prune(), dedup(), quantize());
  const out = join(root, `public/models/${name.toLowerCase()}.glb`);
  await io.write(out, doc);
  const tris = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + (p.getIndices()?.getCount() ?? 0) / 3, 0);
  const anims = doc.getRoot().listAnimations().map((a) => a.getName());
  console.log(`${name}: ${Math.round(statSync(out).size / 1024)} KB, ${tris} triangles, animations: ${anims.join(", ")}`);
}
