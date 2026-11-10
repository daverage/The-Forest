# Trigger audit

What fires each effect, from which number, and the test that pins it. Distress is the only trigger; the pacer only limits how often. Numbers are in `src/state/tuning.json`.

| Effect | Fires when | Rate limit | Pinned by |
|---|---|---|---|
| Whisper voices | Distress up; none once the way out opens | `VoiceDirector` pacing by intensity | `VoiceDirector.test.ts` |
| Heartbeat | always; 62 to 140 bpm with Distress, capped by intensity | n/a | `mix.test.ts` |
| Rhymes, creaks | Distress up, not in meadow | `EventPacer`: nothing in the first 25 s; gaps 48 s calm to 18 s peak; rhyme 34 s, creak 30 s; x2.2 with two guides, more with three | `pacer.test.ts` |
| Behind-sound, hush, peripheral presence | Distress 22+, not in meadow, not all three guides | chance 0.12 to 0.5 each 6 s check, then the pacer; behind 52 s, hush 105 s, peripheral 85 s | `presence.test.ts` |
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
