# Trigger audit

What fires each effect, from which number, and the test that pins it. Distress is the only trigger; the pacer only limits how often. Numbers are in `src/state/tuning.json`.

| Effect | Fires when | Rate limit | Pinned by |
|---|---|---|---|
| Whisper voices | Distress up; none once the way out opens | `VoiceDirector` pacing by intensity | `VoiceDirector.test.ts` |
| Heartbeat | always; 62 to 140 bpm with Distress, capped by intensity | n/a | `mix.test.ts` |
| Rhymes, creaks | Distress up, not in meadow | `EventPacer`: nothing in the first 40 s; base gaps 70 s calm to 32 s peak; rhyme 34 s, creak 30 s; x2.2 with two guides, more with three | `pacer.test.ts` |
| Behind-sound, hush (the watcher figure has its own row below) | Distress 22+, not in meadow, not all three guides | chance 0.3 to 0.55 each ~6 s check, then the pacer; shared 60–90 s rest growing 15 s per recurrence (base cap 150 s); calmer states, help and Gentle extend it; behind 75 s, hush/peripheral 120 s kind gaps; visual: a still figure 10–18 m off, gone 5 s after it starts to appear, or over 0.5 s once the player turns towards it while it is within 15% of the screen width of the centre, or it comes within 7.5% by any means (or the player walks within 6 m) | `presence.test.ts` |
| The apparition (a figure ahead in the distance, by a trunk) | Distress 25+, after 50 s, not in meadow, not all three guides, not Reduce motion, not while the presence is there | own rhythm: every 45 s calm to 16 s at peak (same spacing rules), 16–22 m to 10–14 m, 5 s unless spotted | `watcherDirector.test.ts` |
| The watcher (a presence beside and behind: figure, footsteps with yours, breathing) | Distress 25+, after 35 s, not in meadow, not all three guides, not Reduce motion | own rhythm: a visit every 40 s calm to 14 s at peak (x0.75–1.25, x1.6/x3 with one/two guides, /escalation speed), 14–26 s long, 110–145° round, 10–14 m to 6–9 m; footstep runs from Distress 35; breathing every 16 s to 7 s | `watcherDirector.test.ts`, `presence.test.ts` (visual) |
| Blur, fringing, sway, edge static | scale with Distress, capped by intensity, in three slow waves (31, 43, 53 s) | continuous, never below two thirds | `edgeStatic.test.ts`, `VisualDirector.test.ts` |
| First guide (fox) | at least `intensity.guideFirstAppearSeconds` AND Distress at `guides.firstAppearMinDistress` (70), or at `firstAppearMaxSeconds` (75) | once | `GuideDirector.test.ts` |
| Second and third guide | after 14 s, then 18 s, of walking after the one before | drains when not following | `GuideDirector.test.ts`, `journey.test.ts` |
| Relief | each followed guide takes 0.7 a second off; floors 100, 38, 16, 0 by count; relapse 0.5 a second | n/a | `StateModel.test.ts` |
| Way out | Distress at or below 5 for 8 s, all three followed once | once | `journey.test.ts` |
| Anxiety-only end | after `anxietyMode.seconds` (180); fades over 9 s to a 95% dark panel (never fully black) | once | `GuideDirector.test.ts` (no guides), Playwright check |

Orientation: for the first 20 s Distress is held at its start, only nature sounds play, and no effect fires; the fear elements then build over 25 s.

## Timeline (steady follower, seed 1)

| Intensity | First guide | Second | Third | Way out |
|---|---|---|---|---|
| Gentle | about 75 s | about 100 s | about 130 s | about 175 s |
| Standard | about 53 s | about 71 s | about 93 s | about 160 s |
| Full | about 45 s | about 62 s | about 87 s | about 160 s |

Peak Distress before the first guide is about 67 on Standard and Full: a real stretch of dread before any relief. The meadow follows about 40 s after the way out opens, so the whole run is about three and a half minutes.

## Portrait
Edge static now sizes its canvas to the orientation (108x192 portrait, 192x108 landscape) so the grain is not stretched. Phones stay landscape-first; portrait shows the rotate card.

## Known gaps
The bot rarely keeps with all three guides at once (they are 12 to 23 m apart), which is why the way out takes longer than the earlier promise of about three minutes.

## Watcher restraint (10 Nov 2026)
The shadow is softer (opacity 0.5), smaller (2.6 m tall), and slightly further inside the edge (0.86 of the half-view angle), so a brief appearance has a chance of being noticed without becoming a standing figure. Fade in 2.2 s, linger 2–3 s, fade out 1.8 s. Gentle halves its opacity and the behind-sound volume. A directional subtitle accompanies the visual.

Watcher events share a rest even when switching between sound, hush and shadow; the same watcher kind never repeats consecutively. After a shadow, competing one-off effects must wait at least 55 s from its onset at Standard, scaled for intensity/help. This protects roughly 48 s of quiet after the glimpse ends. The minute-long watcher rest is never shortened on Full. Across 20 seeds at each intensity, the ten-minute peak-Distress scheduler stress test permits at most seven watcher events.
