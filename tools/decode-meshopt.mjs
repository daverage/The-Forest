#!/usr/bin/env node
/**
 * Step 1 of preparing the premade models: the Quaternius files from the npm package are meshopt-compressed, which
 * Blender cannot read. This writes them uncompressed (still quantised) into a temporary folder for tools/make-models.py.
 *   node tools/decode-meshopt.mjs /tmp/stage
 */
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = resolve(process.argv[2] ?? "/tmp/stage");
mkdirSync(out, { recursive: true });
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
for (const name of ["QFox", "QDeer"]) {
  const doc = await io.read(join(root, `raw-assets/models/${name}.glb`));
  for (const ext of doc.getRoot().listExtensionsUsed()) if (ext.extensionName === "EXT_meshopt_compression") ext.dispose();
  await io.write(join(out, `${name}.glb`), doc);
  console.log("decoded", name);
}
