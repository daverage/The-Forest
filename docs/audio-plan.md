# Audio plan: from placeholder to dread

**The problem (second playtest):** with no real voices, music or atmosphere there is no dread. The forest looked and moved right but sounded like noise bursts over silence.

**What changed now:** the experience has a first atmosphere, built entirely in code, so it works before any recordings exist. It is a placeholder, designed so that real recordings drop into the same slots without touching the rules. I can't hear it, so the tuning panel has a **Mix (by ear)** folder: set the levels that feel right and tell me the numbers.

## What plays now

All of it follows Distress, Light, harmony and the meadow through one pure function (`src/audio/mix.ts`, tested), so the sound changes with the same numbers as everything else. Levels glide, never faster than about 1.5 s.

| Layer (GDD stem) | What it is now | When |
| --- | --- | --- |
| Low drone (stem 1) | Sub-bass D and A with a semitone clash (D#) beating against it: quietly wrong | Always in the forest; darker and louder with Distress; gone in the meadow |
| Dissonant strings (stem 3) | A bowed cluster a semitone apart (F, F#, G, G#), detuned pairs with vibrato | Only near the top of Distress (from 45, full by 90); the rabbit removes it; Light reduces it |
| Heartbeat (stem 2) | A "lub-dub" scheduled beat by beat: 62 bpm at rest, 90 at Distress 50, 140 at 100 (capped by intensity: Gentle 100, Standard 120); a dry and a muffled version blended by Distress; irregular above 80 | Forest only; eases towards resting as Light rises; silent in the meadow |
| Nursery rhymes | Twinkle, Twinkle on a music box, in tune at first, then wobbling, winding down and stalling, a semitone off the drone, slowed and low, reversed; two at once near the top. How far it goes is set by the intensity's distortion setting | Drifts past from behind every 16 to 38 s from Distress 18 |
| Wind and creaks | A looping wind bed; wooden creaks from the distance | Forest |
| Warm pad (stem 4) | A D major pad | Comes in with Light and with the guides' harmony; the bed of the meadow |
| The payoff | The same Twinkle tune, in tune, on a plucked string, close by | The meadow |
| Guides | A chime each; out of tune until harmony rises, then a D major chord; louder and more frequent when they aren't followed | (existing) |
| Birds | Placeholder chirps, fragments near the fox, steady in the meadow | (existing) |
| Whispers | Noise bursts with speech-like rhythm; up to 4 to 6 layered | (existing) |

Start-up: the beds and one-shots build in about half a second, the six rhyme variants and the guitar tune build in the background, a few notes at a time, so a phone never freezes (the page shows "Preparing the forest…").

## What the placeholders can't do (so what needs people)

1. **Voices: by far the biggest gap.** Noise bursts are not cruel words in a human whisper. This is where most of the dread will come from. It needs recordings (see `docs/voice-recording-kit.md`): 4 to 6 speakers, whispered, dry. I can't produce real whispered speech here (no speech engine is available in this environment, and a synthetic voice would not carry it anyway).
2. **Music.** Synthesised drones are a bed, not music. The GDD's plan is the right one: sustained, heavily processed ambient guitar (e-bow, reverse delay, long reverb) for the drone, strings and melodic layers, a real music box (a DIY paper-strip box, punched and recorded) for the rhymes, and an acoustic guitar for the meadow.
3. **Ambience.** Real wind, creaks, leaf footsteps, distant birds: CC0 from Freesound or Sonniss (every file goes in `CREDITS.md`).
4. **Heartbeat.** A real recorded beat (or a CC0 one) will sound less like a synth.

## How a recording replaces a placeholder (to build next)

The mix rules, the scheduling and the names stay; only the audio source changes.

- Voices: `public/audio/voices/voice-<speaker>-<theme>-<intensity>-<nn>.ogg` and `.m4a`, tagged as in the GDD. The loader tries the file and falls back to the synthesised whisper, so recordings can be added a few at a time and the experience always works.
- Beds, heartbeat, rhymes, guitar: `public/audio/music/stem-<n>-<name>.ogg`, `public/audio/amb/…`, with the same fallback.
- `tools/encode-audio.sh` (to write) turns WAV masters into Opus in OGG with an AAC fallback.

## More atmosphere that needs no recordings (candidates, in order of expected effect)

1. **Sound closing in** (taken from the original film): as Distress rises, narrow the stereo image towards mono and low-pass the top, so it turns muffled and heavy; range of about 16 dB from calm to peak. Cheap and very effective.
2. **Footsteps on leaves**, tied to walking and running: the player's own body, and silence when they stop makes the stillness feel exposed.
3. **Breathing** that quickens with Distress, low in the mix.
4. **Grain and static at the edges of the screen** (photosensitivity rules in the GDD apply; test with PEAT).
5. **Canopy and light shafts**, and trees that sway when there is no wind.

## Acceptance test for this pass

Play the forest on headphones at Standard, and say, for each Distress band (calm, 50, 90): is it uncomfortable in the way it should be? Is the heartbeat too loud or not loud enough? Do the rhymes feel eerie, or annoying? Does the meadow feel like relief when the drone falls away and the guitar comes in? The mix sliders are for exactly this.
