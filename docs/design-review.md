# Design review: GDD of 9 Nov 2026

Notes from reviewing `docs/game-design-document.md` while setting up the project. Each item names the problem, why it matters, and a suggested resolution. Resolve these in the GDD; until then, the code follows the choice noted under **Interim**.

## Numbers that contradict each other

### 1. Distress rises about 3× faster than the phase timeline expects

`+0.6 / s` while walking takes Distress from 0 to 35 in about 58 s and to 75 in about 2 min 5 s. The phase table expects 35 at 3:00 and 75 at 6:00, which works out at roughly `+0.2 / s`. Standing still (`+3 / s`) and chasing voices only make it faster.

**Suggest:** either lower `walkRise` to about `0.2`, or make the rise curve ease off (e.g. scale by `1 − distress/120`) so early minutes are slow and the climb steepens in the Spiral. Tune in playtest; it's in `tuning.json`.
**Interim:** `0.6`, as written.

### 2. Light fills in about 70 seconds, and only the rabbit raises it

Only the rabbit has a Light rate (`+1.2 / s`), so following the rabbit alone reaches the exit threshold of 85 in ~71 s. The Following phase is meant to last ~6 minutes, and the GDD says "two helps more, only all three opens the way". As written, following only the deer or the support guide never raises Light at all.

**Suggest:** give every guide a Light contribution and make them stack, e.g. `+0.15 / s` per guide followed, with a bonus when all three are followed together. 0→85 with all three then takes about 3 minutes, with one guide about 9 minutes.
**Interim:** rabbit-only, `+1.2 / s`, as written.

### 3. When does Light drain?

"Light −0.5 / s" sits under "Losing a guide". It's unclear whether it drains while following *no* guide, or whenever *any* guide is lost.
**Interim:** drains only while no guide is being followed.

### 4. Exit condition is defined in two places

Mechanics: "Light ≥ 85 held for 60 s". The guides section: "the exit unlocks only when all three have been followed". Are these both required? Does "followed" mean at some point, or at the same time?
**Interim:** both required; each guide must have been followed at least once.

### 5. "Peak Distress" isn't defined

The gentle check-in (90 s at peak) and auto-ease (2 min at peak) need a threshold.
**Interim:** `safety.peakDistress = 90` in `tuning.json`.

## Controls that conflict

### 6. Esc is both Eject and Pause, and the browser takes it first

Get-outs says Eject is "Esc"; the controls table says Esc is Pause. Also, while the mouse is pointer-locked, the browser uses the first Esc press to release the lock, and the page may not receive it as a key press.

**Suggest:** releasing pointer lock (by Esc or otherwise) always opens **Pause**, which contains Eject. Eject stays an always-visible on-screen button. This also means an accidental Esc never ejects someone who wanted to continue.

### 7. Two-finger tap to Eject will fire by accident on phones

Mobile play is two thumbs at once: joystick on the left, look-drag on the right. That is a two-finger touch, so many players would eject themselves constantly.

**Suggest:** drop the gesture. Use the always-visible button (large enough to hit, at least 44 px) plus Pause. If a gesture is wanted, a three-finger tap or a long press on the Eject button itself is safer.

### 8. "Closing the tab lands on aftercare" vs "auto-save so players can return"

Both are in the GDD.
**Suggest:** on return after an unfinished session, show aftercare first, then offer "Continue where you left off" as a secondary button.

## Safety and accessibility

### 9. Animated static and grain may count as flashing

Full-screen, frame-by-frame noise is high-frequency flicker. The GDD promises "no flashing lights". Keep static at the screen edges (as planned), animate it at a low rate with smooth transitions, keep its contrast low, and run a capture through a photosensitivity analyser (e.g. the free PEAT tool) before release. Reduce motion should turn it off.

### 10. Content note mentions static even on Gentle, where there is none

Minor: either keep the note generic, or let the note reflect the chosen intensity.

### 11. Kids Help Phone has no number in the launch table

Canada, Young people column. Add the phone and text details and verify them against the official site.

### 12. "Guides appear early, wait longer" on Gentle isn't quantified

Suggest numbers: first appearance at 2 min (not 4), wait 10 s (not 5) before moving.

## Technical

### 13. Mobile HRTF budget is shared

The mobile cap is 6 HRTF sources, and Full intensity alone allows 6 voices, before guide chimes, nursery-rhyme emitters and the circling carousel. Set a priority order: nearest voices first, then guides (players must be able to find them by ear), then rhymes; everything else drops to equal-power panning.

### 14. Bundle size

A first build of the Babylon skeleton is about 1 MB of JS (240 kB gzipped). Fine against the 15 MB budget, but keep importing from deep `@babylonjs/core/...` paths, never the package root, or tree-shaking stops working.

## Decisions still open (from the GDD)

Unchanged and still blocking content work: third guide animal, final name, voice actors, the "go kill yourself" line (the review agrees with leaving it out), clinical and lived-experience reviewers, licence for the code and assets, and analytics.
