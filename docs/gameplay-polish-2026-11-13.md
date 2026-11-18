# Gameplay polish — 13 November 2026

Implements the owner's request to address the audio, graphics, performance, discovery-reading and in-experience interface issues discussed after the static-page redesign.

## Audio and startup

- Explore loads calm ambience, birds, footsteps and its brook. It prepares no whispered voices, guide chimes, distress beds or rhymes. The silent preview requests no audio recordings and creates no playable sounds.
- Journey and Anxiety prepare the level-one voice bank first. Later phrases load in the background; the voice director selects a phrase only after both its dry and echo sounds are ready. Missing recordings retain the existing quieter synthesis fallback. Intensity ceilings still apply.
- Startup shows actual completed/total recording counts for the current loading stage. Leaving aborts audio requests, cancels preparation and releases the audio engine/context. Completed sessions also release their audio resources.
- Eight complete Opus music tracks were measured with FFmpeg's loudness scanner. Seven were already within 0.01 LUFS of -23; Good Times was -19.89 LUFS. A -3.11 dB playback correction brings it into line. Its AAC version measured -19.93 LUFS, so the same correction remains within 0.04 LUFS of the target. Original recordings were not re-encoded. File hashes, peaks and measurements are in [the measurement record](audio-mix-measurements-2026-11-13.json).
- The playlist prepares the next recording before the crossfade, keeps at most two decoded recordings, and uses the audio clock so pauses and slow rendering cannot leave a finished track waiting on the simulation clock. Synthetic meadow phrases are built only if every recorded track fails; the separate meadow bed waits until the meadow begins.
- Ducking starts on the same update as a new whisper, with a faster attack and a longer recovery. Dry speech loses less gain to its echo. The existing voice-bus ceilings and volume settings remain in force.

## Reading and interface

- Approaching a find shows its location, title and an explicit Read button. Read opens the complete text in a scrollable panel with Close controls at both ends and Escape to return. Movement, simulation and sound pause while reading; Eject remains visible and usable. A find is marked read when its panel is opened.
- Discovery prompts, subtitles and ending overlays share the new forest palette and typography. Subtitle presentation is bounded to the latest effect cue plus two voice captions.
- Eject includes the explanation “to a calm place”. The meadow shortcut now says “Open the way to the meadow” and explains that the player can walk out at their own pace. A quiet movement reminder appears if the player has barely moved after the opening instructions.

## Graphics and performance

- Meadow saturation was reduced and its ground/grass colours balanced. Grass grows in continuous patches, with less even coverage. Birch and beech now have their own matching bark on lower, less prominent root flares.
- Quality tiers reduce ground-plant density and distance, and thin distant leaf/branch cards while retaining nearby crown detail. Dithered transitions take 1.5 seconds; fully faded ground instances are then removed. Tree collisions and journey rules do not change.
- Quality uses actual frame time, independent of the simulation's timestep cap. Diagnostic strings update four times a second only when the testing panel is enabled. Pointer-move mesh picking is disabled, colour objects are reused, and paused/read screens stop drawing unchanged forest frames.
- The offline worker preloads the shell, graphics and small models. Models are included because each generated Explore map can use different objects. Audio is cached as requested by the selected mode, in its supported format; uncached music is skipped quietly on an offline replay. Cache writes have an event lifetime, and requests are limited to the app's own path. Every shipped file still contributes to the cache version.

## Verification

- 413 tests pass across 58 files; the production build and asset setup check pass. Vite retains its existing large-chunk advisory.
- Headless Chromium checks cover Journey, Anxiety, Explore and the silent preview without JavaScript or HTTP errors. The preview requested zero audio files; Explore requested no voice or distress recordings. Cancelling startup reached support without errors.
- The phone reading panel did not overflow horizontally, froze movement and simulation, and produced no forest render callbacks while open. Closing resumed the experience. A separate browser check Ejected directly from the open reading panel and confirmed its removal and arrival at aftercare.
- In a sampled meadow, the quality transition reduced grass instances from 6,938 to 1,079 (about 84%). A sampled low-tier frame used 15 draw calls. These are scene samples, not a maximum for every location or a real-phone frame-rate claim.
- A production build served at `/theforest/` started Explore, returned from Settings to Pause, and Ejected correctly. A new randomly generated Explore visit also started and exited offline. The offline preload was 6.61 MiB and contained no audio banks; the first calm visit cached 31 audio URLs, with no whispers or distress beds. The final offline check reported no runtime errors.

Real-phone performance, iOS audio and a headphone/phone-speaker listening pass remain device checks. Clinical/lived-experience review of the existing draft text and outstanding licence notes remain separate launch work. This change adds no new clinical text or external assets. Nothing has been committed or deployed.
