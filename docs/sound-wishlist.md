# Sound wishlist

What the experience needs to sound right, in the order it matters, with what we have and what is missing. Licence rule: CC0 preferred, CC-BY with credit is fine, never CC-BY-SA or CC-BY-NC. The sandbox can reach opengameart.org, bigsoundbank.com, Hugging Face and Poly Haven only; Freesound, Pixabay and Chosic need you to download.

## Supplied by the owner (reviewed 10 Nov)
- **Good Times, Alex-Productions** (2:16, acoustic guitar, folk, emotional): in use for the meadow, blended in from the edge. Warm, steady, no vocals, no sudden changes (loudness range 3.7 LU), and it begins and ends with a fade so it loops cleanly with a crossfade. Licence: the page asks for credit, so CC BY; confirm the version.
- **Ominous woodland 1 and 2** (30 s each): both are slow low rumbles (85% of woodland 2 is below 150 Hz; woodland 1 sits around 100 to 500 Hz), no melody, no sudden events, very quiet (-32 and -35 LUFS), so they loop well. Good as the forest drone, with woodland 2 as a deeper layer that rises with Distress. On a phone speaker the lowest part will barely be heard, so headphones matter. Source and licence unknown: please say where they came from (if generated, say with which tool and its terms).

## New supplied files (prepared 10 Nov)

Originals moved from `public/Wishlist Sounds` to ignored `raw-assets/Wishlist Sounds` to keep raw WAVs and MP3s out of the deployed site. `python3 tools/prepare-supplied-audio.py` reproduces the conversions. Source/rights metadata: `tools/supplied-audio-sources.json`; per-file credits: `CREDITS.md`; measured output levels: `docs/supplied-audio-audit.json`.

- **Meadow music:** two Pixabay tracks, guitar (~2:15) and piano (~2:18), normalised and added after Good Times in a lazy-loaded, crossfading playlist. Synthesised guitar remains the fallback if all recordings fail.
- **Footsteps:** eight separate 0.55 s cuts per surface from the four leaf and four grass recordings.
- **Birds:** eight 3 s cuts from four recordings; species not identified.
- **Wind and dark strings:** 57 s beds, each joining two supplied variants with a 3 s crossfade.
- **Meadow ambience:** 111 s bed joining four 30 s variants, with runtime tail/head crossfade for looping.
- **Breath:** the four held-breath variants now ship (`public/audio/supplied/breath-*`) as the watcher's breathing (2026-11-11). **Swallow/clothing, ringing:** prepared in `raw-assets/prepared-sounds`; kept out of playback because these mechanics are not yet implemented. Ringing sources are 2.2 s, shorter than requested.

Effects came from ElevenLabs Sound Effects. **The owner confirmed free-plan generation and a strictly non-commercial release; the supplied effects are now enabled with elevenlabs.io attribution in the title and credits.** The linked ElevenLabs Music Marketplace licences concern purchased songs rather than generated sound effects. Music came from Pixabay under its Content License and is enabled. Decoded Opus/AAC files were checked: maximum true peak −2.07 dBTP; loudness targets −23 LUFS, with a few transient-heavy steps/wind files kept quieter to preserve peak headroom. Automated cuts/levels are technically checked; a listening pass for background content, musical mood and individual cut quality remains needed.

The original requests below remain as the sourcing specification; several are now supplied/prepared as listed above.

## Still needed (please source if you can)

Format for everything: WAV or FLAC if you have it (I encode to Opus and AAC), 44.1 or 48 kHz, no music, voices or watermarks mixed in unless stated. "Loop" means the end must flow into the start with no click, or have a clean tail I can crossfade (I crossfade 2 to 6 s, so a loop with a quiet, steady start and end is enough; it does not need to be sample-perfect). "One-shot" means a single short sound with a clean start and a natural decay.

| # | Sound | Length | Loop? | Notes |
| --- | --- | --- | --- | --- |
| 1 | Whispers by real people | 1 to 4 s per line, 75 generated lines now (see `docs/voice-lines-draft.md`; clinical/lived-experience review remains outstanding), 3 to 5 voices | One-shots | Dry, close microphone, no reverb (I add the echo). See `docs/voice-recording-kit.md`. Mono is fine |
| 2 | Footsteps on leaves | 6 to 8 separate steps, 0.3 to 0.6 s each | One-shots | Slow walking pace, soft, no scuffing or voices. Single steps, not a walking loop, so the rhythm follows the player |
| 3 | Footsteps on grass | Same | One-shots | Same |
| 4 | Calm daytime meadow bed | 60 s or more (90 to 180 s is better, so the repeat is not noticed) | Loop, crossfaded | Distant birds, never one call repeating, light breeze in grass, a few insects. No traffic, no voices, no dog. Stereo is fine |
| 5 | Individual bird calls | 5 to 8 species, 1 to 4 s each, 2 or 3 variants each | One-shots | Wren, robin, blackbird, thrush, skylark, woodpigeon. Clean, no background |
| 6 | Held breath and release | 3 to 5 s, a few variants | One-shots | Close, mono, quiet, no words |
| 7 | Swallow, clothing rustle | 1 to 2 s each, 3 to 4 variants | One-shots | Close, quiet |
| 8 | Faint high ringing | 4 to 6 s | One-shot (I fade it in and out) | Very quiet, steady, no beating or warble |
| 9 | Dark pad or string bed | 30 to 60 s | Loop, crossfaded | Slow, unresolved, no melody, no rhythm, no sudden loud notes |
| 10 | Second calm meadow track | 2 to 3 minutes | Loop, crossfaded (fade in and out at the ends is ideal) | Solo guitar or piano, slow, major key, no vocals. Same feel as Good Times, so a long stay does not repeat one piece |
| 11 | Wind in branches | 30 to 60 s | Loop, crossfaded | Not white noise: soft, moving, some tree creak. A second one to vary the forest |

Already looped by the app: the forest drone (woodland 1, 30 s), the deeper bed (woodland 2, 30 s), the wind (11 s) and the night bed (44 s). The two woodland beds and the wind are short, so the repeat may be heard on a long visit; longer versions (60 s or more) would help.

## Rules for anything new in the meadow
No nursery rhymes, no heartbeat, no creaks, no whispers, nothing in a minor key or with unresolved tension. The edge of the forest is where the change begins.

Free-plan use: this release is free and strictly non-commercial, as confirmed by the owner. Title attribution is included. Source/usage details are recorded in `tools/supplied-audio-sources.json`. Breathing, swallowing/clothing and ringing remain prepared only.
