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

## Found in the M3 playtest (guides random, meadow never appeared)

- **The guides wandered at random and the meadow could not be reached.** Each guide turned by a random amount every few seconds, so there was no way to lead anywhere; and the exit needed all three guides followed with Light held, which a player could not sustain behind three unrelated random walkers. The wandering is gone. A start-to-finish simulation (`guides/journey.test.ts`) now proves the way out is reachable, so this cannot silently break again.
- **New design (from the owner's brief): harmony.** The guides move as one group along a single straight way. How far apart they are is set by harmony (0–1), which the player earns by following consistently. Following one is easy; two or three together is hard at first, then gets easier as the guides close ranks; at high harmony they walk as one and lead the player out. Harmony lightens the atmosphere, brings the glows into step and the chimes into tune. Full description in the GDD under The guides.
- **Guides arrive when you have followed, not on a timer.** The deer comes after about 45 s of following, the fox after about 60 s more. If the player never follows, no more guides come.
- **Guides pace themselves to the player.** An invisible anchor stays about 5 m ahead of the player: it matches their pace, pauses if they fall back, speeds up if they run. Before this, a player who simply held forward walked straight past the guide.
- **Following one guide must not lose the others.** Guides now fade only when the player strays from the whole group (25 m from every guide for 10 s), not from one. Otherwise following the deer would have made the rabbit and fox disappear.
- **Pacing.** Simulated first-time player: way out opens at about 10 minutes (Standard) and 8 (Gentle). Half-hearted following takes longer; ignoring the guides never gets there. Full intensity does not currently make the journey longer (harmony does not depend on intensity); the GDD suggests about 15 minutes, so that is an open tuning choice.
- **Not yet checked by a person.** All of this is tested with a simulated player and a scripted browser run, not by someone playing it. The numbers (`harmony.*`, `guides.formation.*`, `guides.intro.*`) are first guesses for the next playtest.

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
