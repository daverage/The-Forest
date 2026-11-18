/**
 * Load a .glb, or its base64 copy (`<file>.glb.b64.txt`, written by tools/package-artifact.mjs) on hosts that do not serve .glb
 * files (the preview host). The glTF loader is imported only when first needed, so it costs nothing until then.
 */
import type { Scene } from "@babylonjs/core/scene";

export async function importGlb(url: string, scene: Scene) {
  const [{ ImportMeshAsync }] = await Promise.all([import("@babylonjs/core/Loading/sceneLoader"), import("@babylonjs/loaders/glTF/2.0/glTFLoader")]);
  try {
    return await ImportMeshAsync(url, scene, { pluginExtension: ".glb" });
  } catch {
    const text = await (await fetch(`${url}.b64.txt`)).text();
    const bytes = Uint8Array.from(atob(text.trim()), (c) => c.charCodeAt(0));
    // A File works where raw bytes are refused ("Unable to load from binary data").
    return ImportMeshAsync(new File([bytes], "model.glb", { type: "model/gltf-binary" }), scene, { pluginExtension: ".glb" });
  }
}
