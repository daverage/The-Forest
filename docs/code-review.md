# Code review before the first testers (9 Nov 2026)

Scope: the whole `src/` tree (about 10 800 lines, 232 tests), the build, the packaged page, and what was measured in a headless browser. Findings are ordered by what matters for a first tester on a phone. "Done" means changed in this round.

## 1. What was found and fixed in this round

| Finding | Evidence | Action |
| --- | --- | --- |
| **The meadow was far too heavy for a phone.** | Counted from the scene: about 480 000 triangles on screen in the meadow (the budget is 150 000). Grass alone was 305 000 (5 000 clumps of five round blades, 60 triangles a clump), flowers about 100 000. | Done: grass is now flat tapering blades (15 triangles a clump), flowers decimated to a third, fewer of each. Now about 170 000. Still over budget on the lowest phones: see 2. |
| **The preview host never showed the premade animals.** | A host-like test showed 0 of 3 models. | Done earlier (publish the CSS the lazy loader asks for; read the base64 copy as a File). |
| **Offline cache stored every audio file twice** (Ogg and AAC). | 294 files, 7.3 MB precached. | Done: only the Ogg is stored ahead; AAC is cached when first asked for. 253 files, 5.6 MB. |
| **Dread was thin, relief was a side effect.** | Distress started at 0 and a following player's relief was floored at 20. | Done: see section 6 and the GDD's "Distress is the measure". |
| Walk/idle animations snapped between clips. | Code read. | Done: cross-fade (`enableBlending`). |
| No fullscreen on phones; the browser bars eat a fifth of a landscape screen. | Owner's screenshots. | Done: the Begin button now asks for fullscreen and landscape (Android Chrome; iPhones and embedded pages refuse, so the rotate card stays). |

## 2. Performance (the biggest risk for first testers)

Measured with SwiftShader, so only counts are meaningful, not frame rates.

- Forest: 16 active meshes, about 1 700 thin instances, about 130 000 triangles. Meadow: 34 meshes, about 6 800 instances, about 170 000 triangles after this round. Materials 38, textures 22, 3 lights, 1 particle system.
- JS: 291 KB gzipped (Babylon is most of it). Assets 3.7 MB. Well inside the 15 MB initial budget.
- **Do next (before testers):** put a number on frame rate on two real phones (one 2021 mid-range). The quality governor steps down blur, bloom, anti-aliasing, grain and resolution, but not scene complexity. Add a step that halves the grass and flower counts at quality level 1 (they are the biggest single cost) and one that drops the far tree ring.
- **Distance culling for the grass and flowers**: they are laid per 40 m tile; only the nearest tiles need full density. Cheap, and worth about 40% of the meadow's triangles.
- **Tile crossing hitch**: `refreshTiles` rebuilds arrays and instance buffers when the player crosses a tile edge, all in one frame. Spread over a few frames, or build the next ring ahead of time on idle.
- `Flock` and `Instanced.set` allocate small objects every frame (matrices, vectors). Harmless now; pool them if profiling on a phone shows GC pauses.
- Babylon's `mesh.addLODLevel` for the five tree kinds (the far trees do not need their full cones) and `scene.freezeActiveMeshes()` while the player stands still are both unused.
- Consider turning off source maps in the shipped build (they are 20 MB in `dist/`, not served, but easy to ship by mistake).

## 3. UX

1. **A first-run loading state.** "Preparing the forest…" gives no progress. A thin progress bar (audio decode and models) and a fade from the title into the forest would feel more like a release.
2. **A living title screen.** The title is text on black. Rendering the forest edge slowly behind it (no sound) would set the mood before the content note, and costs one extra camera.
3. **Show the way.** On a bending path the guides' glow is the only cue. A faint trail (a few dim motes or footprints that appear behind the lead guide and fade) would make "stick to the path" legible without a UI. Visual only, never more than a hint.
4. **Controls hint timing.** The 10 s idle hint is good; add a one-off thumb animation for touch.
5. **Settings reachable in one tap from the first card**, with Reduce motion explained plainly ("the forest will not sway").
6. **Default intensity.** Gentle is the safe default but shows little. Decide whether the title should recommend Standard to adults (the content note already warns).
7. Accessibility: contrast of the small grey text on the title; focus order in Pause with the Custom panel open; the check-in line overlaps the Pause card on a short screen.
8. A **"Why did it end?"** line on aftercare after an auto-ease or an eject would help testers give feedback. (Analytics stay counts-only.)

## 4. Animation

- Guides: the fox and rabbit still use their own walk clips at a tuned pace. The deer's walk is built. Add head turns toward the player when it "looks back" (a bone look-at, or the model's own LookAround clip, which the deer file has), and an occasional idle variation (graze, look around) when resting in the meadow.
- Trees now bend as a whole; add a slow second layer of crown flutter (small, fast) on the crowns only.
- Camera: head bob and a slow dizzy roll exist. Consider a very slight breathing motion (vertical, 0.2 Hz) at high Distress, off for reduce motion.
- Butterflies and birds: real wing beats in the shader. The birds are small silhouettes; a model would only matter if they came close.
- Bring the animals' play to life with a short play-bow and a "pounce" pose (needs extra clips; none exist in the models).

## 5. Audio

- **Keep Babylon AudioV2** for the engine and HRTF. Howler.js has no spatial audio; Tone.js is a synthesis toolkit and the placeholder DSP here is small and tested. No change recommended.
- **Reverb**: voices fake space with a second "wet" take. A real convolution reverb (`ConvolverNode` with one short impulse response, shared) on the voice and music buses would make the forest feel like one place and let the same recordings sit at any distance.
- **"Sound closing in"** (planned): as Distress rises, narrow the stereo image and low-pass the ambience, bring the heartbeat forward, duck everything else a little on each beat (a sidechain). All driven by Distress.
- **Breathing**: a close, dry breath layer that follows Distress and running is the cheapest strong dread cue available.
- **Mix hygiene**: loudness-normalise all recorded files to one target (about -23 LUFS) in the encode script; the wind was 10 dB too loud relative to the whispers partly for this reason. Add a limiter on the master bus.
- **Music**: the synthesised drone, strings and pad are placeholders. Replace with licensed or CC0 stems that keep the same layering (calm, tense, relief, meadow), mixed by Distress as now. OpenGameArt has CC0 dark-ambient and acoustic beds; check each licence.
- **iOS**: audio unlock and the AAC path are untested on a real iPhone. This is the top audio risk.

## 6. Voice generation

- Kokoro (current) is the best small offline option and was a good choice, but it is a neutral reader: it does not whisper with intent.
- Options worth a listen test, with the licence checked before any use: ElevenLabs (paid; strong expressive and whispered output; check the commercial terms), Chatterbox (open; an emotion-exaggeration control), Orpheus (open; emotion tags), Piper (fast, weaker). Whatever is chosen, **no clones of real people**, and every line still goes through the clinical and lived-experience review (CLAUDE.md rule 5).
- **Best result for the least risk: record people.** The recording kit exists. Three to five voices, close-mic'd, whispering, with consent, would beat any generator; layer two takes slightly detuned for "a crowd".
- Cheaper trick that works with any source: pitch the wet take down 2 to 4 semitones, add breath noise, slow it 5 to 10 %, and pan the dry take slowly. The mix already supports per-line layers.

## 7. Libraries and frameworks

| Area | Today | Verdict |
| --- | --- | --- |
| Engine | Babylon.js 9, deep imports | Keep. three.js or PlayCanvas would not do better for this scope. |
| Offline | A 60-line generated service worker | Replace with `vite-plugin-pwa` (Workbox) for a proper update prompt and cache versioning. |
| Performance | A handmade quality governor | Keep, and add Babylon's `SceneOptimizer` presets as a second opinion. |
| Light shafts | Planes | On desktop, Babylon's volumetric light scattering post-process is better; keep planes on phones. |
| Shadows | Contact discs | A cascaded shadow generator on a desktop tier only. |
| UI | Plain DOM | Fine. A tiny library (Preact or lit) would only help if the settings grow. |
| Touch | Custom one-thumb | Keep; `nipplejs` only if Game-style controls are built. |
| E2E | Ad-hoc Playwright scripts in the scratchpad | Move into the repo (`tests/e2e`) and run them in CI with a bundle-size check and the host-like "0 of 3 models" test. |
| CI | None | Add a GitHub Actions workflow (typecheck, test, build). |

## 8. Code structure

- `main.ts` (about 600 lines) is mostly one `start()` function. Split into `session/` modules (input, frame loop, hud wiring, postfx wiring); the order of work in the frame loop is currently implicit.
- `visual/scenery.ts` (about 940 lines) mixes trees, meadow, sky, light and life. Split by feature; each already has its own tuning block.
- Types: strict, almost no escapes (a handful of `as unknown as` at Babylon boundaries). Good.
- Tuning: everything in `tuning.json` as the rules ask; a few shader constants (sway phases, wing shapes) are still in code and are documented there.
- Tests: 232, mostly pure logic. Missing: any test of `Scenery`, the Babylon adapters, or the UI screens. The E2E scripts above would cover the gap.

## 9. Making the dread stronger, and the guides' relief real (done this round, all keyed to Distress)

- Distress **starts at 12** and climbs at 1.1 a second when walking alone, so the first whispers, the heartbeat and the tightening fog are there from the first seconds; the fox arrives at about 45 Distress, not 27.
- Whispers are louder at the low end, the heartbeat louder when calm, the fog tighter at the start.
- **Following a guide eases Distress directly.** Walking after any guide holds the climb off and brings it down (0.4 a second per guide, and the deer's effect adds up to 0.3 more as you follow it); a guide you stop following no longer helps, and the dread climbs again at once. One guide helps a little, three help a lot.
- **The way out opens when Distress itself has come down to 5 and stayed there 8 s**, with every guide followed. No Light or harmony threshold is involved any more.
- **The way twists**: the guides lead along gentle S-bends (at most 0.15 rad/s, a turning circle of 12 m at walking pace; tested), until the way out opens and the path straightens into the meadow.
- The simulated steady follower is out of the forest in about 1:45; the "ignore the guides" player is never let out.
- Not done on purpose: no new counters. Light and harmony are untouched but now only colour the world; they can be folded into Distress.

## 10. Before the first testers (checklist)

1. Two real-phone runs (Android and iPhone): frame rate, heat, audio unlock, fullscreen and rotate, offline.
2. Decide the grass and flower step-down and the distance culling (section 2).
3. Confirm the butterfly licence (CREDITS.md).
4. Listen test of the mix by someone else on headphones and on a phone speaker.
5. Photosensitivity pass (PEAT) on recordings at Gentle, Standard and Full.
6. Clinical and lived-experience review of the voice lines; verify every helpline number against its official site.
7. Add CI and move the E2E scripts into the repo.
