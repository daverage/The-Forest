# Design review: GDD of 9 Nov 2026

Issues found while reviewing `docs/game-design-document.md` and setting up the project, and how each was resolved. All resolutions below have been applied to the GDD and, where they touch numbers, to `src/state/tuning.json` and `src/state/intensity.ts`. Tuning values are starting points for playtesting, not final.

## Resolved

| # | Issue | Resolution | Where |
| --- | --- | --- | --- |
| 1 | Walking raised Distress at +0.6 / s, reaching 75 at about 2 min instead of 6:00 as the phase table expects. | Walking rise lowered to +0.2 / s (about 35 at 3:00). Stillness and chasing still push it faster. | GDD Mechanics; `distress.walkRise` |
| 2 | Only the rabbit raised Light (+1.2 / s, full in about 70 s), so the deer and third guide alone never helped Light. | Every guide adds +0.15 / s; all three together add a +0.05 / s bonus. 0 → 85 takes about 3 min with all three, about 9 min with one. The rabbit keeps its own effect (fog and light). | GDD Mechanics, The guides; `light.*` |
| 3 | Unclear when Light drains. | Drains at −0.5 / s only while no guide at all is followed. | GDD Mechanics; `light.lostGuideDrain` |
| 4 | Exit defined two ways. | Both required: Light ≥ 85 for 60 s, and each guide followed at least once (not necessarily at the same time). | GDD Core loop, Mechanics, The guides; `exit.*` |
| 5 | "Peak Distress" undefined. | Made a single tunable value, provisionally 90. **Final value to be set by playtesting.** | GDD Get-outs; `safety.peakDistress` |
| 6 | Esc meant both Eject and Pause, and browsers use the first Esc to release pointer lock. | Esc, and anything that releases pointer lock, opens Pause. Eject is the on-screen button and an item in Pause. | GDD Get-outs, Controls |
| 7 | Two-finger tap to Eject would fire during normal two-thumb phone play. | Gesture removed. Eject is an always-visible button of at least 44 px, separate from Pause. No keyboard shortcut either. | GDD Get-outs, Controls |
| 8 | "Closing the tab lands on aftercare" vs "auto-save so players can return". | Aftercare always comes first; after an unfinished session it offers a secondary "Continue where you left off". | GDD Aftercare |
| 9 | Animated static and grain could count as flashing. | Static stays at the edges (max 40% of screen), updates at about 8 Hz, low contrast; captures at every intensity are checked with PEAT before release; Reduce motion turns it off. | GDD Visual table, Accessibility; `visual.*` |
| 10 | Content note mentioned static, which Gentle doesn't have. | Note now says "at higher intensities, fill with static at the edges". | GDD Content note |
| 11 | Kids Help Phone had no number. | 1-800-668-6868; text CONNECT to 686868 (24/7), from [kidshelpphone.ca](https://kidshelpphone.ca/need-help-now-text-us), checked 9 Nov 2026. | GDD helplines table; `helplines.json` |
| 12 | "Guides appear early, wait longer" on Gentle not quantified. | Gentle: first guide at 2 min, waits 10 s. Standard and Full: 4 min, waits 5 s. | GDD Intensity, The guides; `IntensitySettings.guideFirstAppearSeconds`, `guideWaitSeconds` |
| 13 | The mobile cap of 6 HRTF sources was shared with everything spatial, and Full allows 6 voices. | Phones cap voices at 4 at any intensity, leaving room in the mix and 2 HRTF slots for guides and rhymes (one always reserved for a guide). Priority: nearest voices, guides, rhymes, ambience. | GDD Intensity, Audio: Mobile limits; `audio.*`; `capForPlatform()` |
| 14 | Bundle size. | No design change. Import Babylon from deep paths only (in CLAUDE.md). | CLAUDE.md |
| 15 | Controls assumed gamers (WASD with side-step, mouse-look with pointer lock, twin-stick on phones), but the audience is mostly non-gamers. | **Decision: assume non-gamers for every decision.** Simple controls are the default: arrows or A/D turn, no pointer lock, the view drifts back to level; one thumb on phones (hold to walk, slide to turn, slide up to run). Game-style controls are an option. Landscape on phones. Assisted follow on by default. Smooth sliding past trees. No gaming jargon. A 10 s controls card plus one hint if the player hasn't moved. | GDD Controls, Accessibility; `controls.*`; `main.ts` |

## Found in the sixth playtest ("the voices are too distorted, lack echo, and are abrupt and gone")

- **Distortion, two causes in the generator:** the whisper stack was run through a soft clipper (`tanh`) that saturated it, and the whisper conversion gave the speech random phases, which makes a rough, buzzing sound. Both are gone: the stack is only peak-normalised (files peak at 0.5, no sample above 0.95, crest factor 8) and the whisper is now made by shaping real noise with the speech's spectral envelope (a noise vocoder).
- **No echo, abrupt:** the "wet" take was only chosen for far voices (or 1 time in 5), and close voices, which are most of them at high Distress, were dry; the GDD's shared reverb that grows with Distress had never been built. Now every voice plays its dry words with an echo-and-reverb return underneath (three echoes that darken, a 4.5 s tail), mixed by distance and Distress (`audio/echo.ts`, tested), and the echo carries on after the words, so nothing cuts off. HRTF is kept for the dry take only; the echo uses simple panning (phones have a limited 3D-sound budget). The synthesised fallback follows the same scheme.
- **Headroom:** more layers (dry plus echo, up to six voices) risk clipping, so the files are quieter and a make-up gain (`audio.voiceMakeup`) restores the level.
- Everything here is judged from spectrograms and levels, not by ear. The "echo" and "whispers" sliders are for setting it.

## Found in the fifth playtest (the dark sounds stayed as it got lighter)

- **The sound didn't lighten with the forest.** The drone, strings, heartbeat, wind and night bed were driven by Distress, with only a small Light discount, and the creaks, rhymes and whispers ignored Light and harmony altogether; so as Light and harmony rose the screen warmed while the sound stayed oppressive. A single *relief* measure (Light or weighted harmony, as the visuals use) now fades all of them, tested to be monotonic for each layer, and the pad rises in their place. Live check at Distress 70: drone 0.66, 0.43, 0.19 and heartbeat 0.74, 0.50, 0.25 (bpm 110, 95, 80) as relief goes 0, 0.4, 0.8. The amounts are in `tuning.json` (`atmosphere.*Relief`); the Mix sliders still apply on top.

## Found after the fourth playtest (spoken lines and sound effects)

- **Spoken lines.** A hosted generator would need an account and a key; the sandbox can't reach most of them. A free offline path works: eSpeak NG (from PyPI) has "whisper" voices, and converting its output to a true unpitched whisper, stacking three voices, and adding a wet take gives intelligible, genderless whispers. 18 lines are generated and loaded (with the synthesised whisper as a per-line fallback). It is robotic in rhythm; hosted generation or recordings are the upgrade path. Licence of generated audio to be confirmed (CREDITS.md).
- **Opus and AAC files are not all served by every host.** The artifact host does not serve `.m4a`, so the AAC fallback is an audio-only `.mp4` (same AAC, same decoders).
- **Sound effects online.** The sandbox's network blocked the sound sites, so a new personal environment for this project allows just `opengameart.org` and `bigsoundbank.com` (the owner approved it). Five CC0 sounds are now in the game (heartbeat pair, tree creak, wind loop, night-forest bed), with a manifest, credits, and a loader that falls back to the synthesised sounds. The night bed is an insect-heavy forest recording; it fits dusk, and is faded out for the meadow where birds take over. Other candidates are listed in `docs/audio-plan.md`.
- **Start-up cost:** loading 36 voice files adds a short fetch and decode; the "Preparing the forest…" message covers it.

## Found in the fourth playtest ("guides vanish; there is no dread without real voices, music or atmosphere")

- **Guides could vanish suddenly.** Several causes, all fixed: they faded if the player strayed 25 m for 10 s (so wandering off, or following one guide while the others were far, made them disappear), which also contradicted "easy to find when needed"; now they wait, and only a player more than 120 m from every guide for 20 s loses them (and they return near the player 6 to 12 s later). In the meadow they were teleported to stand around the player; now they stop where they are and stroll over. A guide wedged between trunks used to jump 2.5 m; now it slips away and reappears with a 1 s fade. Steering round trunks was improved (choose the clear heading nearest the wanted one) and guides are smaller (radius 0.25 m); across twelve real forests of five minutes there is about one wedge in total (it was 74).
- **No dread without sound.** True: the voices were noise bursts, there was no music, and the forest was silent between them. A first atmosphere is now built in code (drone, dissonant strings, heartbeat, music-box rhymes that go wrong, wind, creaks, a warm pad, and the meadow's guitar payoff), all driven by Distress, Light and harmony (`docs/audio-plan.md`). It is a placeholder that I can't judge by ear, so the tuning panel has Mix (by ear) sliders. Real whispered voices remain the biggest gap; a recording kit with the 18 current lines and drafted new ones (not to be recorded until reviewed) is in `docs/voice-recording-kit.md`.
- **Whisper bank size.** Layering needs 20 / 40 / 15 distinct lines at levels 1 / 2 / 3; there are 18 in total.
- **Start-up cost.** Building the atmosphere in code would have taken about 7 seconds in a phone-class browser; it now builds in about half a second, with the rhymes built a few notes at a time in the background (measured: the six variants went from 5.8 s of work to 0.4 s).

## Found in the third playtest ("never more than one voice")

- **The voice count was a ceiling that was never reached.** Lines are 2–5 s long, but a new one only started every "gap" (6 s at Distress 20, 2.4 s at 80), so on average only one whisper sounded at a time at every Distress below the very top (measured: 0.6 to 1.0 at Distress 20 to 80, about 2 at 100, even at Full). The gap is now per voice (gap ÷ voices wanted), so the layers the intensity table promises really happen: at Standard about two at once at Distress 60 and three to four at the peak; at Gentle up to two. Tests measure the average, so this can't quietly regress.
- **Gentle is the default on the title screen** and caps at two voices (and none of the harsher lines), which also makes it feel sparse. Choose Standard or Full to hear the full layering.
- **Headroom.** With more whispers layered the bus eases down by about 3 dB at four voices so it doesn't clip.
- **Still true:** the line bank is small (18 placeholder lines), so with layering at the peak it cycles faster than the 90 s no-repeat rule wants; real recordings (60–100 lines) fix this.

## Found in the second playtest (harmony too slow, guides only appear when triggered, guides stuck on trees)

Decisions from the owner: **phase one simulates anxiety and panic, so it must last about five minutes at most if the player follows the animals; if they don't, the animals must be easy to spot or hear, by direction, when needed; the animals arrive as friends, family and medical support first, then medication, then therapy.**

- **Too long.** The way out opened at about 10 minutes. Everything was compressed: Distress builds faster (+0.45 / s walking, about 80 by three minutes if nothing helps), the first guide arrives at 60 s (40 s at Gentle), the next after 20 s and 25 s of following, harmony builds about twice as fast (0.0035), and the hold at the end is 20 s. A simulated first-time player is now led to the way out in about 4.3 minutes and reaches the meadow about 40 s later. The tests fail if it exceeds five minutes.
- **"Why do I have to trigger them?"** They didn't have to: the first guide was set to arrive at four minutes (two at Gentle), which is long enough to look like it wasn't coming, and the next two wait for the player to have followed. Fixed by the shorter timings above and by a countdown in the tuning panel ("first guide in N s", then "after N s following").
- **Order changed.** Fox (friends, family and medical support), then rabbit (medication), then deer (therapy). The fox's meaning now includes medical support such as a GP. This mirrors how help often begins, and is written into the GDD and the aftercare screen. The aftercare wording still needs clinical review.
- **Following now eases Distress,** 0.6 / s per guide (floor 20). Before, only the deer eased it, and the deer now comes last, so with the new order following the first two guides would have done nothing for Distress.
- **Help is easy to find.** If the player isn't following any guide, after about 6 s the guides swell and brighten, a pillar of light shows above the trees and through the fog, and the chimes get louder, more frequent and carry further, while still coming from the right direction. It eases away within about 1.5 s of following again. The guides still never move towards the player.
- **Guides stuck on trees.** Two causes. A guide heading straight at a trunk was pushed straight back and sat there; and a guide could be wedged between two close trunks while the "am I stuck?" check, which looked at movement per frame, saw it jiggling and thought it was moving. Now guides steer round the trunk ahead, judge being stuck by progress over about a second, hop to a free spot nearby, and if that fails fade out and reappear at their slot. Slots that fall inside a trunk are moved out. A test walks a player through twelve real forests and checks nobody stays stuck or gets left behind.
- **Rarely, a guide may still fade and reappear** if it gets wedged. That is deliberate and quiet; the test requires it to be rare.
- **Phase one length vs the original "10–15 minutes".** The overview, intensity table and README now describe a short experience (about five minutes of forest plus the meadow and aftercare). Full intensity is not longer than Standard; the extra intensity is in the voices, not the time.

## Found in the M3 playtest (guides random, meadow never appeared)

- **The guides wandered at random and the meadow could not be reached.** Each guide turned by a random amount every few seconds, so there was no way to lead anywhere; and the exit needed all three guides followed with Light held, which a player could not sustain behind three unrelated random walkers. The wandering is gone. A start-to-finish simulation (`guides/journey.test.ts`) now proves the way out is reachable, so this cannot silently break again.
- **New design (from the owner's brief): harmony.** The guides move as one group along a single straight way. How far apart they are is set by harmony (0–1), which the player earns by following consistently. Following one is easy; two or three together is hard at first, then gets easier as the guides close ranks; at high harmony they walk as one and lead the player out. Harmony lightens the atmosphere, brings the glows into step and the chimes into tune. Full description in the GDD under The guides.
- **Guides arrive when you have followed, not on a timer.** The deer comes after about 45 s of following, the fox after about 60 s more. If the player never follows, no more guides come.
- **Guides pace themselves to the player.** An invisible anchor stays about 5 m ahead of the player: it matches their pace, pauses if they fall back, speeds up if they run. Before this, a player who simply held forward walked straight past the guide.
- **Following one guide must not lose the others.** Guides now fade only when the player strays from the whole group (25 m from every guide for 10 s), not from one. Otherwise following the deer would have made the rabbit and fox disappear.
- **Pacing.** Simulated first-time player: way out opens at about 10 minutes (Standard) and 8 (Gentle). Half-hearted following takes longer; ignoring the guides never gets there. Full intensity does not currently make the journey longer (harmony does not depend on intensity); the GDD suggests about 15 minutes, so that is an open tuning choice.
- **Not yet checked by a person.** All of this is tested with a simulated player and a scripted browser run, not by someone playing it. The numbers (`harmony.*`, `guides.formation.*`, `guides.intro.*`) are first guesses for the next playtest.

## Found in the seventh playtest ("the helpers should only appear if you have been following the previous one correctly")

- **Guides 2 and 3 came from any following, or none that mattered.** The count towards the next guide added up time spent following *any* guide, never went down, and counted a player who simply stood near the fox. The helpers stand for prescribed help, so the next one now arrives only after the player has **walked after the guide before it**: the rabbit after 20 s behind the fox, the deer after 25 s behind the rabbit. Standing near a guide earns nothing, time spent not following it at all drains the count at twice the rate it builds (`guides.intro` in `tuning.json`), and following an earlier guide does not count towards a later one. Tests: a player who stands near, turns their back, or alternates following with walking away never gets the next guide. The whole-journey bot now walks to the newest guide, as a person does when a new light appears; a steady follower still reaches the way out in about 4.3 minutes (under five).

## Found in the eighth playtest ("start to make this look like a real game")

- **The look was grey-box.** Cones and cylinders in flat colours, a flat ground, a blank sky, no grain, no colour grade. Two passes now: (1) procedural scenery (crowns, birches, mottled floor, ferns, rocks, logs, a meadow sky, sun, grass and a far tree line); (2) CC0 photographic textures (ground, two barks, meadow) with normal maps, tinted to the mood colour, and a rendering pipeline (anti-aliasing, soft bloom, colour grade, film grain, vignette). Details are in the GDD's "Status: graphics, second pass".
- **Decisions and findings.** Desaturation peak is 50%, not the GDD's first 70% (near-grey). Tone mapping is off (ACES crushed the dark forest, which playtesters had already called too dark). Free low-poly tree models were no better than generated ones; Poly Haven's models are photo-scans too heavy for phones, so real model quality needs an artist or a vetted low-poly pack. Bug worth remembering: cloned meshes share geometry, which mixed up per-instance colours (trunks rendered black and green).
- **Known rough edges.** A bare birch can still stand in the meadow's edge; ferns are flat cones; the sky is a painted gradient, not an HDRI; the meadow tuft rebuild (about 16,000 instances) may hitch a little on a phone when the player crosses a tile, which only a phone playtest will show.

## Found in the ninth playtest ("the meadow sounds are still terrifying and monotonous; the whispers seem triggering; trees need more variety")

- **The meadow was not calm.** It still had a far-off whisper, a drone-like pad, one Twinkle on guitar every 45 s and a few sine chirps. Now: no voices; five varied guitar phrases plus the familiar tunes; six kinds of bird; wind and pad that breathe; footsteps. See `docs/audio-plan.md`. **Decision for the authors:** this reverses the GDD's idea that a faint murmur should remain in the field; the GDD now says so.
- **The whispers are "triggering".** Two readings: the generated files not loading (Safari and iOS use the AAC MP4s, and a failed load falls back to the harsher synthesised voice), or the content itself. Done for the first: the loader tries both formats and the fallback is half level. **Not done, and not mine to decide:** the lines (such as "you're worthless") are the point of the experience, but whether their delivery is too harsh at Standard, and whether the content note and intensity choices warn enough, is for the clinical and lived-experience reviewers. Gentle already uses only the mildest themes.
- **Trees were all the same.** Five kinds now (spruce, fir, pine, pale bare birch, dead snag), each with its own lean, height and colour, plus a far tree line of conifers.
- **Everything else promised in the graphics review** is built: wind, contact shadows, light shafts, edge static, proper guide models, ferns, footsteps. Edge static is the riskiest effect for flicker sensitivity and needs a photosensitivity analyser pass (PEAT) before release; its limits are tested.
- **Draw calls.** The first version of the new guide models took the scene to 60 draw calls (the budget is under 60). Merged to about eight meshes each, it is 34.

## Found in the tenth playtest ("trees clip over each other, foliage in odd places, not scary; should we use premade animal models?")

- **Clipping.** Two causes. Trees were placed at random, so crowns two or three metres wide passed through each other: trunks are now kept at least 3.8 m apart (scaled a little by thickness), decided the same way every time and across tile borders (`treesAround`, tested; the density rose from 45 to 70 a tile to keep the forest thick). And the lean was applied about the middle of the trunk, which left the foot floating or sunk and the crown in the wrong place ("foliage in odd places"); every tree is now leaned about its base.
- **Not scary.** Darker bark and crowns, more dead trees (28% snags, each with eight bare branches), sickly olive birch leaves, root flares at every trunk, broken stumps and three fallen logs a tile. Still to try if it is not enough: ground-hugging mist, twisted trunks, things half-seen between the trees (all subtle: this must stay uncomfortable, not horror, and never a villain).
- **Premade animal models: yes, where they exist.** The fox and the deer are now premade, rigged, animated Quaternius models (CC0, so no attribution is required; a credits page is still good practice). They use the same glowing material as the rabbit and cost one draw call each. How they were obtained is worth recording: poly.pizza refused the build environment (403), Quaternius's Google Drive download was over its quota, and OpenGameArt refused it too, so the same CC0 files were taken from the npm package `@netforge/asset-library-files`, which bundles them with provenance. The rabbit was missing from that pack, so the owner supplied a CC0 rabbit (kelgar.org, about 2,600 triangles with its fur shell; the body alone is 1,700, and only that is used), converted from FBX with Blender's Python module. The first premade fox (Khronos sample, rigging CC-BY) was replaced by the Quaternius one, so the project has no CC-BY asset again.

## Found in the eleventh playtest (phone screenshot: "the trees with the balls look very odd and out of place")

- **Birches had round leaf balls on top**, which looked like lollipops against everything else. They are now pale and bare, with thin branches reaching out and up, which also suits the mood. (Seen on a real phone for the first time in this playtest: portrait, with the preview page's own header showing. Phones are meant to be landscape only; the rotate card should appear when held upright, so check it on that browser.)

## Found while building M3

- **Light would have drained in the meadow.** The guides rest there, so nobody is "followed" and Light falls by 0.5 / s, which would dim the sky just when it should be brightest. From the moment the exit unlocks Light is locked at full (`StateModel.lightLocked`).
- **Distress needed its own way down at the edge.** Following guides, standing still and voice chases all push Distress around. At the edge it now glides to a target (15, then 5 in the meadow) and ignores them (`settleTarget`).
- **"The player can walk freely as long as they like" needed an end.** The GDD has no way to leave the meadow except Eject, and Eject is meant for distress. A quiet "I'm ready to finish" button now appears after 20 s in the meadow. Nothing ends by itself, because the rules forbid timers.
- **The meaning of the guides is told in aftercare, for every exit,** as the GDD's Afterwards list says (items 3 and 4). So someone who ejects early still hears that help works and what the animals stood for. The copy is written, but needs the same clinical and lived-experience review as the voice script.
- **Mobile 3D-sound budget.** With three chimes, voices and birds, a phone could exceed 6 positioned sounds. On phones only the rabbit's chime is positioned in 3D; the deer's and fox's use simpler left-right panning, and birds always do.
- **Guide order changed from M2.** The GDD says the rabbit comes first; M2 had only the deer. The rabbit now leads, the deer follows 60 s later, then the fox.
- **Third guide.** The fox, confirmed by the owner after the M3 playtest.
- **Birdsong and the field's warm music are still placeholders.** Chirps are synthesised; the guitar-and-music-box nursery rhyme from the GDD is for M4.

## Found while building M2

- **The deer's −2.5 / s erases Distress within about 30 s of following** (70 to 0), which would silence the voices and make one guide look like a cure. The GDD says the voices never fully stop and that only all three guides open the way. The deer now eases Distress down to a floor of 25 (`guides.deer.distressFloor`, provisional), and its effect builds over 30 s. Set the floor by playing.
- **Guides spawn 12–16 m away but only follow within 10 m.** So a guide waits where it is until the player walks up to it, and never approaches them. This matches "guides never move towards them" and is now written into the GDD.
- **Light moves very slowly with one guide.** Only the guides raise Light (+0.15 / s each, so +0.15 / s with the deer alone), so the Light readout barely changes until all three guides exist (M3). That is the intended pacing, not a bug.
- **Slow phones.** A quality governor drops blur, then resolution, if the frame rate averages under 24 fps for 5 s (headless software rendering trips it immediately, which is expected).

## Found while playtesting (first phone test)

- **Much too dark.** Palette brightened (calm sky about 3× brighter, trunks lighter, visibility 38 m to 16 m at peak), peak darkness capped, and a brightness multiplier added (`visual.brightness`, in the tuning panel; to become a player setting).
- **Touch turning far too slow.** The camera's built-in touch look was replaced by slide-to-steer one-thumb controls (`touchTurn`, tuning `controls.touch*`).
- **The world had an edge.** The 120 m ground and fixed trees are replaced by the endless tile grid from the GDD (`world/tiles.ts`): 40 m tiles, trees generated from the tile coordinates, nothing ends. Trunks now block the player, who slides around them.
- **Played in portrait.** A "Turn your phone sideways" card now pauses the experience on phones held upright, with "Continue anyway" for phones with rotation locked.

## Found while building

- **The line bank is too small for the "no repeat within 90 s" rule at peak.** At peak Distress a new line starts about every second with up to 6 voices, so a 90 s window needs well over 90 distinct lines. The GDD's 60–100 recorded lines (with 2–3 takes each) only just covers it. The prototype's 18 lines fall back to the least recently played line when the bank runs dry. When recording, count unique lines per intensity level, not total takes, and aim for at least 40 at level 2 and 15 at level 3.

## Still open

- **Peak Distress:** set to 80 after the first playtest; revisit when more of the experience exists.

Also decisions for the authors, listed in the GDD's Open questions: final name, voice actors, the "go kill yourself" line (this review agrees with leaving it out), clinical and lived-experience reviewers, licence for the code and assets, and analytics.
