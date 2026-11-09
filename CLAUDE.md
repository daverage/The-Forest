# CLAUDE.md

Guidance for Claude Code (and any contributor) working in this repository.

## What this is

**The Forest** is a 10–15 minute first-person walk through an endless dark wood, in the browser on phone and desktop. It shows people without anxiety, OCD or intrusive thoughts what they feel like, and tells people who live with them that there is a way out: help works, but it has to be chosen again and again.

The full design is in `docs/game-design-document.md` (the GDD). It is the source of truth. `docs/design-review.md` records issues found in it and how they were resolved; the GDD's own Open questions list what is still undecided. When the code and the GDD disagree, say so, don't silently pick one.

## Non-negotiables

People in distress will play this. These rules outrank everything else, including requests to "make it scarier".

1. **Safety features are never optional.** Eject is an always-visible on-screen button (and an item in Pause) and never asks "are you sure". It has no keyboard shortcut or touch gesture, so it can't fire by accident; Esc and losing pointer lock open Pause instead. After an unfinished session, the player returns to aftercare first, with "Continue" as a secondary option. Pause fades all sound within 300 ms. Every exit goes to aftercare and then the help page. No timers, no fail state, no death, no score, no jump scares, no flashing; light changes ramp over at least 1 s.
2. **Intensity caps are hard caps.** Directors clamp to `IntensitySettings` (`src/state/intensity.ts`). Changing intensity takes effect within 2 s.
3. **No villain, no combat.** Voices never touch, chase or hurt the player. The screen never goes fully black or fully white.
4. **Guides never force.** They never call the player, never move towards them for long, never block the path. Guides stay unlabelled until the end card.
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

Currently: **Milestone 2, core loop, built**; awaiting a playtest on a real phone. Milestones 0 and 1 are done (first playtest on a phone done; peak Distress set to 80, brightness 0.95).

What exists:

- State: `state/StateModel.ts` (pure, tested): Distress and Light; walking, stillness, running with floors, voice-chase spikes, the deer easing Distress to a floor and building over time, Light from followed guides, exit rule.
- Movement and input: `player/controller.ts`, `player/input.ts` (arrows/WASD, Shift to run; one-thumb touch: hold to walk, slide to turn, slide up to run), `player/stamina.ts` (8 s run, 6 s recover). Mouse drag-to-look on desktop. Phones held upright get a rotate card.
- World: `world/tiles.ts`, endless 40 m tiles, trunk collision with sliding.
- Voices: `audio/VoiceDirector.ts` (pure) places, paces and picks lines from Distress; capped by intensity and the phone cap of 4; the deer reduces them. `audio/AudioDirector.ts` plays them as HRTF sounds; voices drop to half volume while running; a spatial chime lets players find the guide by ear. Gaze: `player/gaze.ts`. Placeholder audio is synthesised (`audio/whisper.ts`, `audio/chime.ts`); real recordings come in M5.
- Guides: `guides/GuideBehaviour.ts` (pure): appears at the edge of vision, waits, leads, looks back, pauses if you fall back, fades if you stray, returns later; never approaches the player. `guides/DeerModel.ts` is a grey-box glowing deer. The rabbit and third guide reuse the behaviour in M3.
- Visuals: `visual/VisualDirector.ts` (fog, sky, ambient), `visual/blur.ts` and `visual/PostFX.ts` (stillness blur and tunnel vision, smoothed, capped by intensity), `visual/quality.ts` (automatic step-down on slow devices).
- UI: title screen with the condensed content note and intensity choice; Pause (Esc, button, tab switch) and Eject (button only); placeholder aftercare (UK only).
- Tuning panel (`ui/devPanel.ts`; tick "Show tuning panel" on the title screen): hold Distress, intensity, brightness, peak, summon the deer, and readouts for Distress, Light, voices, stamina, deer, fps and quality. `window.__forest` exposes internals for debugging.
- Packaging for hosting: `npm run build`, then `node tools/package-artifact.mjs <dir>`.

Not yet: heartbeat, music, ambience, grain and static, the rabbit and third guide, the field ending, full aftercare, controls card. Next is **Milestone 3, all guides and the ending** (see the GDD Milestones table).
