# Audio plan: from placeholder to dread

**The problem (second playtest):** with no real voices, music or atmosphere there is no dread. The forest looked and moved right but sounded like noise bursts over silence.

**What changed now:** the experience has a first atmosphere, built entirely in code, so it works before any recordings exist. It is a placeholder, designed so that real recordings drop into the same slots without touching the rules. I can't hear it, so the tuning panel has a **Mix (by ear)** folder: set the levels that feel right and tell me the numbers.

## What plays now

**The dark layers fade as the player comes through:** a single measure, *relief* (Light, or the guides' harmony weighted 0.8, whichever is further on; the same measure the visuals use), takes the drone, dissonant strings, heartbeat, wind, night bed, creaks, rhymes and the whispers down as it rises, even if Distress is still high, while the warm pad comes up. At relief 0.8 the drone is under half, the strings almost gone, the heartbeat a half and slower, and rhymes and creaks have stopped coming. Playtest note: before this, only Distress and the meadow moved the sound, so the oppressive layers stayed loud as the forest lightened.

All of it follows Distress, Light, harmony and the meadow through one pure function (`src/audio/mix.ts`, tested), so the sound changes with the same numbers as everything else. Levels glide, never faster than about 1.5 s.

| Layer (GDD stem) | What it is now | When |
| --- | --- | --- |
| Low drone (stem 1) | Sub-bass D and A with a semitone clash (D#) beating against it: quietly wrong | Always in the forest; darker and louder with Distress; gone in the meadow |
| Dissonant strings (stem 3) | A bowed cluster a semitone apart (F, F#, G, G#), detuned pairs with vibrato | Only near the top of Distress (from 45, full by 90); the rabbit removes it; Light reduces it |
| Heartbeat (stem 2) | A "lub-dub" scheduled beat by beat: 62 bpm at rest, 90 at Distress 50, 140 at 100 (capped by intensity: Gentle 100, Standard 120); a dry and a muffled version blended by Distress; irregular above 80 | Forest only; eases towards resting as Light rises; silent in the meadow |
| Nursery rhymes | Three traditional tunes, one at a time and never the same one twice running: Twinkle, Twinkle (all six variants), London Bridge and Row, Row, Row Your Boat (four variants each; a missing one stands in a near one). Each is on a music box, in tune at first, then wobbling, winding down and stalling, a semitone off the drone, slowed and low, reversed; two at once near the top. How far it goes is set by the intensity's distortion setting | Drifts past from behind every 16 to 38 s from Distress 18 |
| Wind and creaks | A looping wind bed; wooden creaks from the distance | Forest |
| Warm pad (stem 4) | A D major pad | Comes in with Light and with the guides' harmony; the bed of the meadow |
| The payoff | The same Twinkle tune, in tune, on a plucked string, close by | The meadow |
| Guides | A chime each; out of tune until harmony rises, then a D major chord; louder and more frequent when they aren't followed | (existing) |
| Birds | Placeholder chirps, fragments near the fox, steady in the meadow | (existing) |
| Whispers | Noise bursts with speech-like rhythm; up to 4 to 6 layered | (existing) |

Start-up: the beds and one-shots build in about half a second, the six rhyme variants and the guitar tune build in the background, a few notes at a time, so a phone never freezes (the page shows "Preparing the forest…").

## Recorded sound effects (new, CC0)

With the project's network opened to OpenGameArt, five CC0 sounds were downloaded and processed by `tools/make-ambience.py` (sources and licences in `tools/ambience-sources.json`, rows in `CREDITS.md`): a **single heartbeat** (Independent.nu) and a **low close heartbeat** (bart), a **tree creak** (AntumDeluge, recording by Department64), a **seamless wind loop** (IgnasD, two clips crossfaded), and a **night-forest bed** with insects (TinyWorlds). The game uses them in place of the synthesised heartbeat, creak and wind, adds the night bed (louder in the dark, softer with Light, gone in the meadow), and keeps the synthesised versions as fallbacks. The tuning panel's "effects from" readout says how many files loaded; the Mix folder has a "night" slider. 0.9 MB.

Other CC0 candidates found, not yet used (each page's licence to be re-read when downloading): **footsteps on leaves** (OpenGameArt "random sounds samples" by HaelDB, which mixes licences, so check each file; "railgun CC0 sfx movement"), **dark ambient** loops ("Ambient Horror Track 01" by CleytonKauffman, "Dark Cavern Ambient" by Paul Wortmann, "Insistent: background loop" by yd, "Paranoid Truth" by Tsorthan Grove), **music box** ("4 Music Box Tracks" by Aureolus Omicron: a spooky waltz and others, not Twinkle, so useful as eerie beds rather than the rhyme), more **birds and wind** ("Birds and Wind - Ambient" by Samsara), and **BigSoundBank** heartbeat recordings. **Sonniss GDC bundles** are royalty-free (not CC0), huge, and their licence text should be read before use. Not Freesound: downloads need a login. Avoid anything CC-BY-SA/NC or with attribution terms we haven't recorded (for example OpenGameArt's "Wind Loop" by AntumDeluge is CC-BY 3.0).

## Generated whispers

`tools/make-whispers.py` makes the 18 lines as approximate whispers. The default engine is **Kokoro 82M** (offline, Apache-2.0, stock voices only, no cloning); the earlier **eSpeak NG** engine is still available with `--engine espeak`. Short-time linear prediction (LPC) models the vowel resonances and shapes noise in voiced segments; unvoiced consonants and native whisper segments are preserved. Three converted takes are then matched in duration and aligned by their speech transitions before stacking. Alignment retimes spectral magnitudes so local speed changes do not shift the formants. This replaces the broad frequency smoothing that blurred the words. Generated whispers still need listening checks and remain a stand-in for real whispered performances.

Each performance is written as a dry take and an echo-and-reverb return derived from that same take: three echoes that darken and a dark 4.5 s tail, with no direct sound. The diffuse tail's total energy is calibrated below the echo taps so it does not bury them. Outputs are Opus in OGG and AAC in MP4, plus `manifest.json`, in `public/audio/voices/`. The game loads the manifest and falls back to synthesised whispers for missing lines. Re-run the tool whenever `src/audio/voiceLines.json` changes; `--only <id>` preserves other manifest entries, and `--out-dir <directory>` allows auditions outside the live voice bank. Regression checks run with `.venv-voices/bin/python -m unittest discover -s tools -p test_make_whispers.py`.

**Echo in the game:** every voice plays two layers at the same place, the dry words and the echo return underneath, so the echo keeps ringing after the words end (`audio/echo.ts`). How much echo you hear depends on distance (far voices are mostly echo, a voice on your shoulder is nearly dry but still has a tail) and on Distress (the space gets bigger and emptier). The tuning panel's Mix folder has an "echo" slider next to "whispers".

Limits: eSpeak is a formant synthesiser, so timing and stress are stiff. Whispering hides most of the robot, but it is not a person. **Licence note:** eSpeak NG is GPL-3.0-or-later software; the audio it produced is our own output, and the usual reading is that the output carries no obligation. Confirm before a public release (it is recorded in `CREDITS.md`).

### Better: a hosted voice generator

A hosted text-to-speech service can whisper much more naturally than eSpeak (for example OpenAI's speech API with a "whisper, eerie, close to the ear" instruction, ElevenLabs, or Azure/Amazon voices with a whispering style). It needs an account and an API key, costs a few pence for this many short lines, and each service has terms to read (most want synthetic voices disclosed, and none may be used to clone a real person's voice, which the GDD already rules out). If you pick one I can add a second generator to `tools/` that writes the same files and manifest, so nothing else changes.

## What the placeholders can't do (so what needs people)

1. **Voices: by far the biggest gap.** Noise bursts are not cruel words in a human whisper, so the 18 lines now also exist as **generated whispers** (see below) that are actually intelligible. They are a stand-in: robotic in rhythm, and the best source of dread will still be real recordings (see `docs/voice-recording-kit.md`): 4 to 6 speakers, whispered, dry. A better hosted generator (see below) is a middle step.
2. **Music.** Synthesised drones are a bed, not music. The GDD's plan is the right one: sustained, heavily processed ambient guitar (e-bow, reverse delay, long reverb) for the drone, strings and melodic layers, a real music box (a DIY paper-strip box, punched and recorded) for the rhymes, and an acoustic guitar for the meadow.
3. **Ambience.** Wind, creak, heartbeat and a night bed are now real CC0 recordings (above). Still synthesised or missing: leaf footsteps, distant birds, a darker drone/music bed. Candidates are listed above; every file goes in `CREDITS.md`.

## How a recording replaces a placeholder (to build next)

The mix rules, the scheduling and the names stay; only the audio source changes.

- Voices: `public/audio/voices/voice-<speaker>-<theme>-<intensity>-<nn>.ogg` (and `-wet`), plus an AAC fallback in an audio-only `.mp4`, listed in `manifest.json`. **Built:** `audio/realVoices.ts` loads whatever the manifest lists, picks OGG or the AAC fallback by what the browser can play, and falls back to the synthesised whisper per line. Real recordings use the same names and manifest (speaker letters a, b, c; the generated set is speaker `t`).
- Beds, heartbeat, rhymes, guitar: `public/audio/music/stem-<n>-<name>.ogg`, `public/audio/amb/…`, with the same fallback.
- `tools/make-whispers.py` already shows the encode step (ffmpeg: Opus 40 kbps, AAC 56 kbps); a `tools/encode-audio.sh` for real WAV masters is still to write.

## More atmosphere that needs no recordings (candidates, in order of expected effect)

1. **Sound closing in** (taken from the original film): as Distress rises, narrow the stereo image towards mono and low-pass the top, so it turns muffled and heavy; range of about 16 dB from calm to peak. Cheap and very effective.
2. **Footsteps on leaves**, tied to walking and running: the player's own body, and silence when they stop makes the stillness feel exposed.
3. **Breathing** that quickens with Distress, low in the mix.
4. **Grain and static at the edges of the screen** (photosensitivity rules in the GDD apply; test with PEAT).
5. **Canopy and light shafts**, and trees that sway when there is no wind.

## Acceptance test for this pass

Play the forest on headphones at Standard, and say, for each Distress band (calm, 50, 90): is it uncomfortable in the way it should be? Is the heartbeat too loud or not loud enough? Do the rhymes feel eerie, or annoying? Does the meadow feel like relief when the drone falls away and the guitar comes in? The mix sliders are for exactly this.

## The meadow (ninth playtest: "terrifying and monotonous, not calm beauty")

- **No voices.** The edge and meadow used to keep one far-off murmur; it is gone. `VoiceDirector.setSilent` stops new lines once the way out opens.
- **Music that does not repeat.** Five guitar phrases (six chord progressions in D major, four fingerpicking patterns, a different few-note tune on top each, a soft reverb) play one after another with 4 to 11 s of rest between, never the same one twice running, and about a quarter of the time one of the familiar tunes (Twinkle, London Bridge, Row Your Boat) returns on guitar, in tune. The wind and the pad swell and ease over about 19 and 27 s.
- **Birdsong with variety.** Six kinds (warbler, thrush-like whistler, cuckoo-like two notes, wren's trill, dove's coo, tweet), two renderings of each, chosen by weight, never the same kind twice running, now and then a second bird answering from elsewhere.
- **Footsteps** on leaves and on grass, one a stride (4 variants each, pitch and level varied).
- **Whisper files.** The loader tries the other format if the first fails, so a browser that claims OGG but cannot decode it still gets the MP4; a line that has to fall back to the synthesised whisper is played at half level. The tuning panel's "voices from" readout shows how many files loaded (36 = all).
- All placeholders in the sense of this plan: real recordings (guitar, birds, steps) replace these without changing the rules. Judged by numbers and spectrograms only; please listen and say what is wrong.
