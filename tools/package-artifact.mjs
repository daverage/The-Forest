// Packages dist/ for hosting as a single-page Claude artifact:
//   npm run build && node tools/package-artifact.mjs <output-dir>
// Writes <output-dir>/index.html (body markup + inlined CSS + script tags, no
// <html>/<head>), copies the JS chunks without source maps, and prints the
// `files` list to pass to the Artifact tool. Audio files (dist/audio/**, e.g. the voice
// recordings and their manifest) are copied too, so the page can fetch them.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const out = process.argv[2];
if (!out) throw new Error("usage: node tools/package-artifact.mjs <output-dir>");

const dist = "dist";
const html = readFileSync(join(dist, "index.html"), "utf8");
const assets = readdirSync(join(dist, "assets"));
const cssFile = assets.find((f) => f.endsWith(".css"));
const css = readFileSync(join(dist, "assets", cssFile), "utf8");
if (css.includes("url(")) throw new Error("CSS references files; inline them first");

const head = html.match(/<head>([\s\S]*?)<\/head>/)[1];
const tags = [...head.matchAll(/<script type="module"[^>]*><\/script>|<link rel="modulepreload"[^>]*>/g)].map((m) => m[0]);

// The @font-face rules sit in the page's head, beside the fonts they point to.
const fontStyle = head.match(/<style[\s\S]*?<\/style>/)?.[0] ?? "";

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "assets"), { recursive: true });
writeFileSync(
  join(out, "index.html"),
  `${head.match(/<title>([\s\S]*?)<\/title>/)?.[0] ?? "<title>The Forest — Sound effects by elevenlabs.io</title>"}\n${fontStyle}\n<style>\n${css}\n</style>\n<canvas id="scene" aria-hidden="true"></canvas>\n<main id="ui" aria-label="The Forest"></main>\n${tags.join("\n")}\n`,
);

const files = [];
// The CSS is inlined in the page, but Vite's lazy-chunk loader still fetches the .css file by name before it loads a chunk
// that depends on it (the glTF loader does). If it is missing that load fails ("Unable to preload CSS") and the premade
// animals never appear, so the file is published too.
copyFileSync(join(dist, "assets", cssFile), join(out, "assets", cssFile));
files.push({ path: `assets/${cssFile}` });
for (const f of assets.filter((f) => f.endsWith(".js"))) {
  const src = readFileSync(join(dist, "assets", f), "utf8").replace(/^\/\/# sourceMappingURL=.*$/gm, "");
  writeFileSync(join(out, "assets", f), src);
  files.push({ path: `assets/${f}` });
}
// Binary audio files and textures published beside the page (skipping dotfiles such as .gitkeep).
const walk = (dir) =>
  readdirSync(join(dist, dir)).flatMap((name) => {
    const rel = join(dir, name);
    if (name.startsWith(".")) return [];
    return statSync(join(dist, rel)).isDirectory() ? walk(rel) : [rel];
  });
for (const rel of [...walk("fonts"), ...walk("audio"), ...walk("textures"), ...walk("models")]) {
  mkdirSync(join(out, rel, ".."), { recursive: true });
  copyFileSync(join(dist, rel), join(out, rel));
  files.push({ path: rel.split("\\").join("/") });
  // The preview host does not serve .glb: also publish each model as base64 text, .glb.b64.txt (the game tries both).
  // Audio gets the same treatment (.ogg.b64.txt, .mp4.b64.txt): the game falls back to it when the file itself will not decode.
  if (rel.endsWith(".glb") || rel.endsWith(".ogg") || rel.endsWith(".mp4")) {
    writeFileSync(join(out, `${rel}.b64.txt`), readFileSync(join(dist, rel)).toString("base64"));
    files.push({ path: `${rel.split("\\").join("/")}.b64.txt` });
  }
}
console.log(JSON.stringify(files));
