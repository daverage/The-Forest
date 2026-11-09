# CLAUDE.md

Guidance for Claude Code (and any contributor) working in this repository.

## What this is

**The Forest** is a short first-person walk through an endless dark wood, in the browser on phone and desktop: about five minutes of forest at most if the player follows the guides, then a sunlit meadow. It shows people without anxiety, OCD or intrusive thoughts what they feel like, and tells people who live with them that there is a way out: help works, but it has to be chosen again and again.

The full design is in `docs/game-design-document.md` (the GDD). It is the source of truth. `docs/design-review.md` records issues found in it and how they were resolved; the GDD's own Open questions list what is still undecided. When the code and the GDD disagree, say so, don't silently pick one.

## Non-negotiables

People in distress will play this. These rules outrank everything else, including requests to "make it scarier".

1. **Safety features are never optional.** Eject is an always-visible on-screen button (and an item in Pause) and never asks "are you sure". It has no keyboard shortcut or touch gesture, so it can't fire by accident; Esc and losing pointer lock open Pause instead. After an unfinished session, the player returns to aftercare first, with "Continue" as a secondary option. Pause fades all sound within 300 ms. Every exit goes to aftercare and then the help page. No timers, no fail state, no death, no score, no jump scares, no flashing; light changes ramp over at least 1 s.
2. **Intensity caps are hard caps.** Directors clamp to `IntensitySettings` (`src/state/intensity.ts`). Changing intensity takes effect within 2 s.
3. **No villain, no combat.** Voices never touch, chase or hurt the player. The screen never goes fully black or fully white.
4. **Guides never force.** They never call the player, never move towards them, never block the path, and no new guide arrives unless the player has followed. They lead away from the player at the player's own pace and wait if the player falls back. Guides stay unlabelled until the end card.
5. **Voice lines:** no suicide, self-harm, methods, sexual content, or violence towards named people. Don't write new lines without flagging them for clinical and lived-experience review.
6. **Language:** interface copy says "the experience", never "the game".
7. **Assume the player has never played a video game.** This applies to every decision: controls, defaults, wording, difficulty. Simple controls are the default (turn with left/right, no side-stepping, no pointer lock, the view levels itself; one thumb on phones: hold to walk, slide to turn). Game-style controls are an opt-in setting. No gaming jargon on screen. Assisted follow is on by default. Phones are landscape only.
8. **Helplines** live only in `src/ui/helplines.json`. Never invent or "fix" a number from memory; change one only from an official source, and update `lastVerified`.

## Stack

- **Babylon.js 9** (`@babylonjs/core`, `@babylonjs/loaders`), **TypeScript** (strict), **Vite**, **Vitest**.
- Import Babylon from deep paths (`@babylonjs/core/Meshes/...`), never the package root, so tree-shaking works. Side-effect imports (e.g. `@babylonjs/core/Meshes/thinInstanceMesh`) are needed for some features.
- Audio uses Babylon's AudioV2 engine (`CreateAudioEngineAsync`), with HRTF panning for voices. Audio unlocks only from a user gesture: the start button.
- No physics engine. Collision is Babylon's built-in camera collision.
- Tweakpane (tuning panel) is a dev dependency, loaded lazily so it costs nothing until used.
- Planned, not yet installed: nipplejs (only if Game-style touch controls are built), vite-plugin-pwa, glTF-Transform. Add them when the milestone needs them.

## Commands

```bash
npm install
npm run dev         # dev server (host: true, so a phone on the LAN can connect)
npm test            # Vitest, once
npm run typecheck
npm run build       # typecheck + production build to dist/
npm run preview     # serve dist/
```

Run `npm test` and `npm run build` before committing.

## Architecture

One hidden number, **Distress (0–100)**, and one earned number, **Light (0–100)**, drive everything.

```
inputs                    state                 outputs
player/  (move, run,  ─┐                    ┌─> audio/   (voices, music stems, heartbeat, rhymes)
          gaze check)  ├─> state/StateModel ┼─> visual/  (fog, blur, vignette, grain, static)
guides/  (following)  ─┘   distress, light  └─> world/   (tile streaming, edge, field)
```

- Inputs report what happened; `StateModel.update()` changes Distress and Light; outputs read them. **Nothing talks sideways.** The one allowed exception: the player's gaze check asks the audio director where the voice emitters are.
- `src/state/` is pure TypeScript with **no Babylon imports**, so it runs and is tested in Node. Keep it that way.
- **Every tunable number lives in `src/state/tuning.json`.** No magic numbers in systems code. If you need a new constant, add it there.
- Scenes: Title, Forest, Field. Field preloads once Light passes 50.

## Layout

```
src/
  main.ts        engine boot, scene creation, audio unlock
  state/         StateModel, tuning.json, intensity presets (+ tests)
  player/        controller, input adapters (keyboard/mouse, touch, gamepad), gaze check
  guides/        Guide base class; rabbit (medication), deer (therapy), support (friends and family)
  audio/         AudioDirector, VoiceSpawner, MusicStems, heartbeat, buses
  visual/        VisualDirector, guide glow material, post-FX
  world/         TileStreamer, scatter, edge and field scenes
  ui/            title, content note, pause, settings, aftercare, help page, helplines.json
public/
  models/        compressed GLB
  audio/voices/  voice-<speaker>-<theme>-<intensity>-<nn>.ogg / .m4a
  audio/music/   stem-1-drone … stem-5-field
  audio/amb/     wind, creaks, birds, footsteps
tools/           encode-audio.sh, compress-models.mjs
docs/            GDD and design review
```

## Conventions

- TypeScript strict; no `any` without a comment saying why.
- Pure logic (state, curves, scheduling, country detection) goes in plain modules with Vitest tests next to them (`*.test.ts`).
- Mobile first: 30 fps on a ~2021 mid-range phone, < 60 draw calls, thin instances for trees, < 15 MB initial download. Check the budget in the GDD before adding anything heavy.
- Accessibility settings (reduce motion, mono audio, subtitles with direction, separate volume sliders including heartbeat, assisted follow, FOV slider) must be respected by every new effect.

## Assets and licensing

- Prefer **CC0**. CC-BY is OK if credited. **Never** add CC-BY-SA or CC-BY-NC assets.
- Every asset gets a row in `CREDITS.md` (source URL, author, licence, date, changes) in the same commit that adds it.
- No existing recordings of nursery rhymes: the tunes are public domain, the recordings are not. No sung children's voices. No AI voice clones of real people.
- Raw sources (`.wav`, `.blend`, `.fbx`) are git-ignored; commit only compressed outputs (`.ogg`/`.m4a`, `.glb`).

## Milestone status

Currently: **Milestones 0 to 5 built (the code side); Milestone 6 (offline, real-phone test, iOS audio) partly built; ready for final testing and play tweaks.** The experience is playable start to finish: premade animated guides (fox, deer, rabbit), five tree kinds, photographic textures, a rendering pipeline, wind, shadows, edge static, a calm meadow with varied music and birdsong, generated whispers, premade-model pipeline. A simulated player is led to the way out in about 2.5 minutes (shortened after a playtest said four was long; phase one must stay under five) and to the meadow about 40 seconds later. Awaiting the next playtest on a phone. Milestones 0 to 3 are done (peak Distress 80, starting brightness now 0.65, never applied below 1 in the meadow). The M5 safety and settings block is now built (see the UI line below). Still open before outside testers: a custom intensity (sliders per row), verifying every number in helplines.json against official sources, the clinical and lived-experience review of the voice lines, a photosensitivity (PEAT) pass, and a real-phone test.

What exists:

- State: `state/StateModel.ts` (pure, tested): Distress, Light and harmony; walking, stillness, running with floors, voice-chase spikes; per-guide build-up (rabbit fog, deer effect, third-guide blur and birdsong); Light from followed guides (faster when harmony is high); the exit rule (Distress at or below `exit.distressBelow` for `holdSeconds`, with every guide followed at least once: **Distress is the one measure that triggers things; Light and harmony only colour the world**; the dread starts at `distress.start` and climbs while walking alone, and following a guide holds it off and eases it); `settleTarget` (Distress glides to 15 at the edge, 5 in the meadow) and `lightLocked` (Light stays full once the exit unlocks).
- Movement and input: `player/controller.ts`, `player/input.ts` (arrows/WASD, Shift to run; one-thumb touch: hold to walk, slide to turn, slide up to run), `player/stamina.ts`. Mouse drag-to-look on desktop. Phones held upright get a rotate card.
- World: `world/tiles.ts` (endless 40 m tiles, trunk collision with a minimum spacing so crowns do not pass through each other, wildflowers), `world/edge.ts` (once the exit unlocks, trees thin out along the guides' path and the meadow begins at 75 m).
- Guides (arrive in this order: **fox** = friends, family and medical support; **rabbit** = medication; **deer** = therapy): `guides/GuideDirector.ts` (pure) runs them as one group along a single straight way: an invisible anchor stays ~5 m ahead of the player (matches their pace, pauses if they fall back), each guide holds a slot around it, and **harmony** (earned by consistent following, held in `StateModel`) decides how far apart the slots are. New guides arrive only after the player has followed the guide before them (the fox, then the rabbit) by walking after it for 12 s, then 15 s; standing near it earns nothing and not following it drains the count (`guides.intro`). The bot in `simulate.ts` walks to the newest guide for the same reason. `guides/beacon.ts`: if the player isn't following, the guides swell, show a pillar of light and chime louder and more often, so help is easy to find. Guides steer round trunks (`world/tiles.ts` `steerAround`) and un-stick themselves; `guides/forest.test.ts` checks that in real forests. `guides/GuideBehaviour.ts` (pure) is one guide's state machine (appear, wait, hold slot, look back, fade if the player strays from the whole group, rest in the meadow). `guides/pulse.ts` brings glows into step with harmony. `guides/GuideModel.ts` has glowing fox, rabbit and deer (the fox is the Khronos sample model, CC0 with CC-BY rigging, and the rabbit is a CC0 model from kelgar.org, both premade, rigged and animated, converted with Blender's `bpy` by `tools/make-models.py` into `public/models/`; the deer is CDmir's "Old Deer Male", CC0 from OpenGameArt (the built deer is its fallback); the Quaternius fox and deer, and Gobkit's generic quadrupeds, were tried and their compressed skinning came out stretched, see the notes in `tools/make-models.py`; any premade model that fails to load falls back to the built animal, with a console warning, and the tuning panel shows how many of the three loaded (all three should; check this on the preview host too: it once showed 0 there because the packaged page lacked the .css file that Vite's lazy loader asks for); the loader needs `@babylonjs/loaders/glTF/2.0/glTFLoader` imported, not just the file loader, or every file silently fails) with walking legs, ears, tails and heads, merged to about eight meshes each (keep draw calls under 60: it was 60 before merging). `guides/simulate.ts` + `guides/journey.test.ts` play the whole journey with a bot: **keep those green; they prove the way out is reachable and that phase one stays under five minutes.**
- Atmosphere (`docs/audio-plan.md`): `audio/synth/beds.ts` and `audio/synth/melody.ts` (pure DSP: drone, dissonant strings, pad, wind, creak, heartbeat; Twinkle on a music box going wrong, and on a guitar in the meadow), `audio/mix.ts` (pure: what is audible at each Distress, Light, harmony and phase; heartbeat 62 to 140 bpm capped by intensity), `audio/MusicDirector.ts` (Babylon: plays and schedules them). All placeholders; real recordings replace them without changing the rules. The tuning panel's "Mix (by ear)" folder sets levels. `docs/voice-recording-kit.md` has what is needed to record real whispers.
- Recorded sound effects (CC0, OpenGameArt): `tools/make-ambience.py` + `tools/ambience-sources.json` download and process a heartbeat pair, a tree creak, a wind loop and a night-forest bed into `public/audio/amb/` with a manifest; `audio/ambienceFiles.ts` loads them and `MusicDirector` uses them in place of the synthesised versions, which remain as the fallback. Raw downloads go in git-ignored `raw-assets/`. Every file has a row in `CREDITS.md`. (The sandbox's network allows only package registries plus `opengameart.org`, `bigsoundbank.com`, Hugging Face and Poly Haven; ask before adding more.)
- Voice files: `tools/make-whispers.py` (Kokoro 82M by default, `--engine espeak` for the old robotic version; run in a venv with `numpy scipy espeakng-loader kokoro-onnx soundfile`, with `model_quantized.onnx` and the `.bin` voice files from `onnx-community/Kokoro-82M-v1.0-ONNX` in `KOKORO_DIR`; ffmpeg needed) writes dry whispers and echo-return takes (`-wet`, no direct sound) and `public/audio/voices/manifest.json`; `audio/echo.ts` sets how much echo each voice gets (distance, Distress) and `AudioDirector` plays both layers at the same place from `src/audio/voiceLines.json`; `audio/realVoices.ts` loads whatever the manifest lists (Opus OGG, or AAC in `.mp4` where OGG can't play) and the synthesised whisper stays as the per-line fallback. Real recordings use the same names (speaker letters a, b, c; generated is `t`). `tools/package-artifact.mjs` publishes the audio files too.
- Meadow sound: `audio/synth/meadow.ts` (pure: fingerpicked guitar phrases over D major progressions with a pentatonic tune on top and a soft reverb; six kinds of bird), scheduled by `MusicDirector` (phrases one after another with rests, a familiar tune now and then, wind and pad that slowly swell and ease) and `AudioDirector` (the bird chorus). Footsteps: `audio/synth/footsteps.ts`.
- Voices: `audio/VoiceDirector.ts` (pure): placement, pacing and line choice from Distress, intensity and phone caps, deer reduction, and `setSilent` (once the way out opens there are no voices at all: a murmur in the meadow was found frightening). `audio/AudioDirector.ts`: HRTF voices, a chime per guide, out of tune until harmony rises, then a D major chord (only the first guide's, the fox's, is 3D on phones), birdsong (synthesised: six kinds of bird, `audio/synth/meadow.ts`), voices at half volume while running. Placeholder audio is synthesised (`whisper.ts`, `chime.ts`, `birdsong.ts`); real recordings come in M5.
- Visuals: `visual/VisualDirector.ts` (pure: Distress darkens, Light pushes fog back and warms the sky, rabbit thins fog, meadow is bright green and blue, plus the colour grade and grain; all driven from smoothed values), `visual/scenery.ts` (Babylon: thin-instanced spruce, fir, pine, birch and snag trees (one mesh per kind, never clones) with lean and height variation, ferns, rocks, logs, grass, flowers, tree line, contact shadows, light shafts (faint cold moonlight in the whole forest, nearest trees, warming as Light rises; also on phones, they are still planes), two layers of smooth hills (far one paler: aerial perspective), grass shaded dark at the root, and the Low Poly Nature Pack's three flowers in seven colours, stems and leaves kept (`tools/make-flowers.py`, custom licence: see CREDITS.md); the meadow has butterflies (6, the owner's low-poly butterfly baked by `tools/make-butterfly.py`, fade in and out round the player; its licence still needs confirming, see CREDITS.md) and birds (7, small, circling high up), each one draw call (`Flock` in `visual/scenery.ts`; real wing shapes whose tips a vertex-shader plugin lifts in time, `FlapPlugin` in `visual/wind.ts`, birds in bouts with gliding between; the wings hold nearly still with reduce motion); once the player chooses "Stay a little longer" the animals play (`GuideDirector.setPlaying`: the rabbit hops about, the fox chases it, the deer wanders; they keep 3.5 m from the player and never go towards them). The deer's walk is built by `tools/make-models.py` (its own clips are a gallop and idles); the deer is 1.9 m with antlers. Gobkit's hills and clouds were tried and removed (faceted hills with seams, a hard white cloud polygon overhead), ground and meadow floor with CC0 Poly Haven textures from `public/textures/` and procedural fallbacks, sky dome, sun, moon light), `world/scatter.ts` (pure: ground cover, grass, species per tile), `visual/wind.ts` (a vertex-shader wind plugin for crowns, ferns and grass), `visual/edgeStatic.ts` (screen-edge static: pure limits tested, DOM overlay; the riskiest effect, so it is capped by intensity, about 8 Hz, low contrast, edges only, off for reduce motion), `visual/blur.ts`, `visual/PostFX.ts` (Babylon's DefaultRenderingPipeline: anti-aliasing, bloom, grade, grain, vignette; plus the stillness blur), `visual/quality.ts` (step-down on slow devices: blur, then bloom and anti-aliasing, then grain and resolution). Textures: `tools/make-textures.py` shrinks the raw downloads in git-ignored `raw-assets/gfx/ph/`. Two meshes must never be clones if they carry different thin-instance colours (clones share geometry and the colours get mixed up). Tone mapping stays off (it crushed the dark forest).
- UI (milestone 5): `ui/title.ts` (the full content note, intensity choice, silent 20 s preview, Settings, Credits, "Not today", a privacy line); `ui/intro.ts` (cards before the forest: headphones, the worst-fear card on Standard and Full only, how to move for the device); `ui/hud.ts` (Pause with intensity choice and Settings, Eject button only, "I'm ready to finish" in the meadow); `ui/settingsScreen.ts` + `ui/settings.ts` (pure, tested: separate volumes for voices, music, ambience and heartbeat, mono, subtitles with direction, reduce motion (follow device, on, off), turning speed, how wide the picture is, assisted follow; saved on the device); `ui/aftercare.ts` (every exit: breathing, what the animals meant, supporter tips, help for a detected or chosen country with an "I'm under 18" toggle, credits; on a later visit after an unfinished session it comes first, with "Carry on" as a quiet second choice); `ui/country.ts` (pure: time zone then language, only countries that exist in helplines.json); `ui/save.ts` (pure: progress saved every 5 s, expires after 24 h, restores Light, harmony and the guides that had arrived); `ui/credits.ts` (Andrzej Marczewski and Olivia first); `ui/analytics.ts` (counts only: started, ejected, finished; off unless `VITE_ANALYTICS_URL` is a secure address; never with Do Not Track; fields whitelisted and tested); `audio/direction.ts` (pure: where a voice is, in words). Volumes: `AudioDirector.setVolumes` and `setMono`; the mix gains are the tuning panel's sliders times `mixMultipliers(settings)`.
- Tuning panel (tick "Show tuning panel" on the title screen): hold Distress, intensity, brightness, peak, summon the next guide, skip to the way out, readouts. `window.__forest` exposes internals in dev and with the panel.
- Packaging for hosting: `npm run build`, then `node tools/package-artifact.mjs <dir>`.

Built in the final phases: the gentle check-in (after 90 s at peak, a quiet line, once), auto-ease (after 120 s at peak a guide fades in a few metres ahead and waits; on by default at Gentle and Custom), "Go to the light" in Pause, a Custom intensity (`state/intensity.ts` `CustomIntensity`, `ui/customPanel.ts`, `ui/customStore.ts`; every slider stops at Full), and offline play (`vite.config.ts` writes `dist/sw.js`, a cache of the build's own files; `public/manifest.webmanifest`, `public/icons/`; checked offline with Playwright: the title loads with the network off). Not yet: an HDRI sky, optimised tree/plant models, real recordings of music (generated whispers stand in for the voices, by the owner's decision; the heartbeat, creak, wind and night bed are recorded), breathing, "sound closing in" (narrowing stereo and low-pass at high Distress), game-style controls, gamepad, tilt and haptics, the start-up quality benchmark (only the step-down governor exists). Next: Milestone 6 (offline/PWA, real-phone test, iOS audio) and Milestone 7 (playtest with lived-experience testers, hosting, credits check), after the review and verification items above.

Sixteenth-round changes (owner playtest on a phone): the wind bed is much quieter (`atmosphere.windForest` 0.35 to 0.12, night bed 0.45 to 0.3) so the whispers are not buried; trees now bend as a whole from the foot (`WindPlugin` `tree` mode in `visual/wind.ts`: trunk and crown share one sway, weighted by height squared, gusts roll through neighbours; `scenery.wind.treeAmount` 0.0022, `treeSpeed` 0.75; `reducedMotionFactor` 0.15 still applies, so a phone set to remove animations will see little sway: Settings has Reduce motion: follow the device, on, off); footsteps are a rounded heel-and-toe thud with a leaf rustle instead of a sharp noise burst; head bob (`controls.headBob`: height and roll only, never the steering position; off with reduce motion); visual disturbances now also follow Distress while walking and are capped by the intensity: some blur when moving (`visual.blurWhileMoving`), colour fringing at the edges (`PostFX.fringe`), a slight narrowing of the view (`fovNarrow`) and a faint slow sway of the view (`dizzyRollDegrees`). Gentle keeps all of these small by design (its caps are blur 20%, no static); Standard and Full show more.

Seventeenth round (full code review, `docs/code-review.md`): Distress is now the only trigger (see above); the guides lead along a winding way (`guides.winding`, `GuideDirector.setWinding`, tested to stay followable); the meadow's grass is flat tapering blades and there are fewer flowers (it was about 480 000 triangles on screen); the offline cache skips the .mp4 audio copies; walk/idle animations cross-fade; phones ask for fullscreen and landscape on Begin.

Eighteenth round (owner: "Distress needs to reduce a little faster, and you must keep with all three"): `guides.relief` in `tuning.json` (`perGuide` 0.7, `graceSeconds` 6, `floorByCount` [100, 38, 16, 0], `relapsePerSecond` 0.5): no one guide can cure Distress, only all three bring it to nothing, a guide followed in the last 6 s still counts (so weaving between spread-out guides works), and following fewer than have arrived (`state.guidesArrived`) lets it creep back; none at all and it climbs at the walking rate. Tests in `StateModel.test.ts` cover the floors, the relapse and the grace.

Nineteenth round (owner: the fast run should be about three minutes; it must not feel like a quick win): the first guide appears at 45 s (was 30), the second after 20 s of following and the third after 25 s (was 12 and 15), each guide takes 0.5 a second off Distress (was 0.7). The steady bot unlocks the way out at about 2:10 and reaches the meadow at about 3:00; `journey.test.ts` requires at least 1.9 minutes and at most 5.

Twentieth round (owner playtest): wildflowers with stems and leaves (first built in code, then, on the owner's say-so ("don't create what you don't need unless it looks better"), back to the supplied pack's flowers in seven colours, with the stem and leaves kept and only the petals reduced; heights 0.4 to 0.8 m); the eye is 1.7 m high and the grass was up to 1.6 m (now about 0.5 m on average, 0.9 at most); the meadow is warmer (golden horizon `visual.skyField`, a gold tint in the colour grade `grade.warmthField`, a warm sun, greener-yellow grass and ground); the guides keep apart (`guides.formation.separationMin`, `minGap`, an individual `wander` each, a pairwise push so they never pass through one another or form a line) and harmony gain is back at 0.0055 so they are harder to bring into step; a guide steps away when the player gets within `guides.personalSpace` (2.4 m), so the player cannot stand on one and lose it.
