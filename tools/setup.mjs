#!/usr/bin/env node
/**
 * Checks that a fresh clone of The Forest has everything it needs, and (with --fix) generates what is missing and can be generated.
 *
 *   node tools/setup.mjs            check only: install nothing, change nothing, report what is missing
 *   node tools/setup.mjs --fix      install npm packages if needed, then generate whatever can be generated
 *   node tools/setup.mjs --full     also run typecheck, tests and a production build (use with or without --fix)
 *
 * Exit code 0 when everything the game needs is present, 1 when something is missing or a check failed.
 * Nothing here needs a network except `npm ci` and the sound download in tools/make-ambience.py.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = new Set(process.argv.slice(2));
const FIX = args.has("--fix") && !args.has("--no-fix-pass");
const FULL = args.has("--full");
const win = process.platform === "win32";

const rel = (p) => join(ROOT, p);
const ok = (m) => console.log(`  ✓ ${m}`);
const bad = (m) => console.log(`  ✗ ${m}`);
const note = (m) => console.log(`    ${m}`);
const head = (m) => console.log(`\n${m}`);
let problems = 0;
const fail = (m) => {
  problems += 1;
  bad(m);
};
const run = (cmd, argv, opts = {}) => spawnSync(cmd, argv, { cwd: ROOT, stdio: opts.quiet ? "pipe" : "inherit", shell: win, encoding: "utf8", ...opts });
const has = (cmd, flag = "--version") => run(cmd, [flag], { quiet: true }).status === 0;
const json = (p) => JSON.parse(readFileSync(rel(p), "utf8"));
const size = (p) => (existsSync(rel(p)) ? statSync(rel(p)).size : 0);

// --- 1. Tools ----------------------------------------------------------------------------------------------------------------------
head("1. Tools");
const [major] = process.versions.node.split(".").map(Number);
if (major >= 20) ok(`Node ${process.versions.node}`);
else fail(`Node ${process.versions.node} is too old: install Node 20 or later (https://nodejs.org)`);
if (has("npm")) ok("npm");
else fail("npm not found (it comes with Node)");
if (has("git")) ok("git");
else note("git not found (only needed to commit and push)");

const python = ["python3", "python"].find((c) => has(c));
const ffmpeg = has("ffmpeg", "-version");
const blender = ["blender"].find((c) => has(c, "--version"));
python ? ok(`Python (${python}): only needed to regenerate sounds, textures or voices`) : note("Python not found: only needed to regenerate assets (not to run the game)");
ffmpeg ? ok("ffmpeg: needed to regenerate sounds and voices") : note("ffmpeg not found: only needed to regenerate sounds, voices or the music files");
blender ? ok("Blender: needed only to regenerate models") : note("Blender not found: only needed to regenerate models (they are committed)");

// --- 2. Packages ---------------------------------------------------------------------------------------------------------------------
head("2. Packages");
if (existsSync(rel("node_modules/vite")) && existsSync(rel("node_modules/@babylonjs/core"))) ok("node_modules is installed");
else if (FIX) {
  console.log("  running npm ci ...");
  const r = run("npm", [existsSync(rel("package-lock.json")) ? "ci" : "install"]);
  if (r.status === 0) ok("packages installed");
  else fail("npm install failed (see the output above)");
} else fail("node_modules is missing: run `node tools/setup.mjs --fix` (or `npm ci`)");

// --- 3. Assets the game loads ----------------------------------------------------------------------------------------------------------
head("3. Assets the game loads");
const missing = { models: [], textures: [], voices: [], ambience: [], music: [], data: [], icons: [] };

for (const m of ["fox", "rabbit", "deer"]) if (size(`public/models/${m}.glb`) < 1000) missing.models.push(`public/models/${m}.glb`);
for (const f of ["src/visual/butterflyData.json", "src/visual/foliageCards.json"]) if (size(f) < 100) missing.data.push(f);
for (const f of ["public/fonts/EvenTypeFocus-Regular.woff2", "public/fonts/EvenTypeFocus-Bold.woff2", "public/icons/icon-192.png", "public/icons/icon-512.png", "public/icons/icon.svg", "public/icons/favicon-32.png", "public/icons/apple-touch-icon.png", "public/social-card.jpg", "public/manifest.webmanifest"]) if (size(f) === 0) missing.icons.push(f);

try {
  const t = json("public/textures/manifest.json");
  for (const v of Object.values(t.textures)) for (const f of [v.diffuse, v.normal]) if (size(`public/textures/${f}`) === 0) missing.textures.push(`public/textures/${f}`);
} catch {
  missing.textures.push("public/textures/manifest.json");
}

// Photo cards replaced the baked cartoon flowers. Check every card, including the wildflower atlas.
try {
  for (const card of Object.values(json("src/visual/foliageCards.json").cards)) {
    if (size(`public/textures/foliage/${card.file}`) === 0) missing.textures.push(`public/textures/foliage/${card.file}`);
  }
} catch {
  missing.data.push("src/visual/foliageCards.json (unreadable)");
}
// Scans, finds and the sky are referenced by tuning rather than the texture manifest.
try {
  const tuning = json("src/state/tuning.json");
  const sky = tuning.scenery.skyPhoto.file;
  if (size(`public/${sky}`) === 0) missing.textures.push(`public/${sky}`);
  for (const group of ["rocks", "stumps", "logs"]) for (const model of tuning.scenery.scans[group]) {
    const file = `public/models/scans/${model.file}`;
    if (size(file) === 0) missing.models.push(file);
  }
  for (const model of Object.values(tuning.explore.finds.files)) {
    if (typeof model !== "object" || !model?.file) continue; // tuning includes a $comment alongside the file records
    if (size(`public/${model.file}`) === 0) missing.models.push(`public/${model.file}`);
  }
} catch {
  missing.data.push("src/state/tuning.json (unreadable asset references)");
}

try {
  const m = json("public/audio/voices/manifest.json");
  for (const [id, v] of Object.entries(m.lines)) for (const f of [v.dry, v.wet]) for (const ext of m.formats) if (size(`public/audio/voices/${f}.${ext}`) === 0) missing.voices.push(`${f}.${ext}`);
  const lines = json("src/audio/voiceLines.json");
  for (const l of lines) if (!m.lines[l.id]) missing.voices.push(`(no recording listed for line ${l.id}; the synthesised whisper will play instead)`);
} catch {
  missing.voices.push("public/audio/voices/manifest.json");
}

try {
  const m = json("public/audio/amb/manifest.json");
  for (const stem of Object.values(m.files)) for (const ext of m.formats) if (size(`public/audio/amb/${stem}.${ext}`) === 0) missing.ambience.push(`${stem}.${ext}`);
} catch {
  missing.ambience.push("public/audio/amb/manifest.json");
}
// Supplied by the owner (not downloadable by a script): the meadow music and the two woodland beds.
for (const f of ["good-times"]) for (const ext of ["ogg", "mp4"]) if (size(`public/audio/music/${f}.${ext}`) === 0) missing.music.push(`public/audio/music/${f}.${ext}`);
for (const f of ["woodland-1", "woodland-2"]) for (const ext of ["ogg", "mp4"]) if (size(`public/audio/amb/${f}.${ext}`) === 0) missing.music.push(`public/audio/amb/${f}.${ext}`);

// Owner-supplied wishlist audio (footsteps, birds, wind, dark strings, meadow bed, two Pixabay tracks): listed in its own manifest.
try {
  const m = json("public/audio/supplied/manifest.json");
  for (const stem of Object.values(m.files)) for (const ext of m.formats) if (size(`public/audio/supplied/${stem}.${ext}`) === 0) missing.music.push(`public/audio/supplied/${stem}.${ext}`);
} catch {
  missing.music.push("public/audio/supplied/manifest.json");
}
// The meadow playlist named in tuning.json.
try {
  for (const stem of json("src/state/tuning.json").atmosphere.recordedPlaylist) for (const ext of ["ogg", "mp4"]) if (size(`public/${stem}.${ext}`) === 0) missing.music.push(`public/${stem}.${ext}`);
} catch {
  /* tuning.json problems show up in the typecheck */
}

const report = (label, list, how) => {
  if (list.length === 0) return ok(`${label}`);
  fail(`${label}: ${list.length} missing`);
  for (const f of list.slice(0, 4)) note(f);
  if (list.length > 4) note(`... and ${list.length - 4} more`);
  note(`How to make them: ${how}`);
};
report("models (guides, scans and finds)", missing.models, "restore the compressed assets from the project; guide models use tools/make-models.py, scans use tools/make-scans.mjs, and finds include owner-supplied files (see CREDITS.md)");
report("butterfly shape and foliage atlas data", missing.data, "restore src/visual/butterflyData.json and src/visual/foliageCards.json; regeneration uses tools/make-butterfly.py and tools/make-foliage.py with their raw sources");
report("app icons and manifest", missing.icons, "restore from git: `git checkout -- public`");
report("textures (surfaces, foliage, flowers and sky)", missing.textures, "restore public/textures from the project; regeneration uses the sources in CREDITS.md and tools/make-textures.py, tools/make-foliage.py and tools/make-birch-bark.py (see their headers)");
report("whispered voices", missing.voices, "tools/make-whispers.py (Kokoro or eSpeak: see its header and CLAUDE.md); they are normally committed");
report("recorded ambience (heartbeat, creak, wind, night bed)", missing.ambience, "tools/make-ambience.py (downloads CC0 sounds from OpenGameArt; needs numpy, scipy, ffmpeg and a network)");
report("owner-supplied music and woodland beds", missing.music, "these came from the owner and cannot be regenerated: copy Good-Times-chosic.com_.mp3 and the two Ominous_woodland WAVs back and encode them with the ffmpeg commands in docs/laptop-setup.md");

// --- 4. Generate what is missing (only with --fix) ----------------------------------------------------------------------------------------
if (FIX && (missing.ambience.length || missing.textures.length)) {
  head("4. Generating");
  const venv = rel(".venv-assets");
  const vpy = win ? join(venv, "Scripts", "python.exe") : join(venv, "bin", "python");
  const ensureVenv = (pkgs) => {
    if (!python) return false;
    if (!existsSync(vpy)) run(python, ["-m", "venv", venv]);
    return run(vpy, ["-m", "pip", "install", "--quiet", ...pkgs]).status === 0;
  };
  if (missing.ambience.length) {
    if (!python || !ffmpeg) bad("cannot generate the ambience: needs Python and ffmpeg");
    else if (ensureVenv(["numpy", "scipy"]) && run(vpy, ["tools/make-ambience.py"]).status === 0) ok("ambience generated");
    else fail("make-ambience.py failed (it needs a network to download the CC0 sounds)");
  }
  if (missing.textures.length) {
    const raw = rel("raw-assets/gfx/ph");
    if (!existsSync(raw) || readdirSync(raw).length === 0) bad("cannot generate the textures: raw-assets/gfx/ph is empty (download from Poly Haven, see CREDITS.md)");
    else if (ensureVenv(["pillow"]) && run(vpy, ["tools/make-textures.py"]).status === 0) ok("textures generated");
    else fail("make-textures.py failed");
  }
  note("Models, voices and the owner-supplied music cannot be generated here: see the notes above.");
  // Re-check, so the result reflects what was just generated.
  const again = run(process.execPath, [fileURLToPath(import.meta.url), ...(FULL ? ["--full"] : []), "--no-fix-pass"], { quiet: false });
  process.exit(again.status ?? 1);
}

// --- 5. Full checks (typecheck, tests, build) ------------------------------------------------------------------------------------------
if (FULL) {
  head("5. Typecheck, tests and build");
  if (!existsSync(rel("node_modules/vite"))) fail("skipped: packages are not installed");
  else {
    for (const [label, script] of [["typecheck", "typecheck"], ["tests", "test"], ["production build", "build"]]) {
      const r = run("npm", ["run", script, "--silent"], { quiet: true });
      if (r.status === 0) ok(label);
      else {
        fail(`${label} failed`);
        console.log(((r.stdout ?? "") + (r.stderr ?? "")).split("\n").slice(-15).join("\n"));
      }
    }
  }
}

head(problems === 0 ? "Everything is in place. Start with: npm run dev" : `${problems} thing(s) need attention (see the lines marked ✗ above).`);
process.exit(problems === 0 ? 0 : 1);
