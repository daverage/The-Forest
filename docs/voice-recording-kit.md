# Voice recording kit

> **Stand-in in place:** all 75 runtime lines now exist as generated whispers (`tools/make-whispers.py`, speaker `t`), so the experience has intelligible whispered words now. Real recordings still beat them; add them with the same names and they take over line by line (see `docs/audio-plan.md`).

Everything needed to start recording the whispers. Real voices are the biggest single thing missing from the experience (see `docs/audio-plan.md`).

## What to record

The voices are whispers: spooky, echoey, neither male nor female, like your own thoughts. Whisper each line in several different voices; the game stacks and spatialises them, so **record dry** (no reverb, no music) and let the game add echo.

- **4 to 6 different people**, including at least one close to the player's own register. Mixed genders and ages (adults only: no recordings of anyone under 18).
- **2 to 3 takes of each line** (normal, quiet, whispered).
- **48 kHz, 24-bit mono WAV**, 0.5 s of silence at each end, no processing.
- **File names:** `voice-<speaker>-<theme>-<intensity>-<nn>.wav`, for example `voice-b-doubt-2-07.wav`. Speaker is a letter (a, b, c …). Intensity is the level below. Keep raw WAVs out of git (they are ignored); the build encodes them.
- **Every voice actor signs a short release** covering use in the project (template below).
- No AI voice clones of real people. No sung children's voices.

## How many lines are needed

Lines are 1 to 4 seconds. At the peak a new whisper starts about every second, so the "no repeat within 90 s" rule needs plenty of distinct lines (not takes). Aim for **at least 20 at level 1, 40 at level 2 and 15 at level 3**. The runtime bank now contains 75 generated lines: 16 at level 1, 41 at level 2 and 18 at level 3 (the checking lines were removed on 2026-11-11). Clinical and lived-experience review remains outstanding.

## The original 18 lines

| id | theme | level | line |
| --- | --- | --- | --- |
| doubt-2-01 | doubt | 2 | You're making it all up. |
| doubt-1-02 | doubt | 1 | Are you sure? |
| doubt-2-02 | doubt | 2 | You're a liar. |
| whatif-1-01 | what if | 1 | What if you did it wrong? |
| whatif-1-02 | what if | 1 | What if it happens again? |
| whatif-1-03 | what if | 1 | What if they find out? |
| worth-2-01 | worth | 2 | You're worthless. |
| worth-2-02 | worth | 2 | You don't deserve nice things. |
| worth-2-03 | worth | 2 | You can't do anything right. |
| rejection-2-01 | rejection | 2 | Everyone hates you. |
| rejection-2-02 | rejection | 2 | Nobody wants you here. |
| rejection-2-03 | rejection | 2 | They're only pretending to like you. |
| guilt-2-01 | guilt | 2 | You are a terrible person. |
| guilt-2-02 | guilt | 2 | It's your fault. |
| guilt-2-03 | guilt | 2 | You ruin everything. |
| hopelessness-3-01 | hopelessness | 3 | You'll never get out. |
| hopelessness-3-02 | hopelessness | 3 | It will always be like this. |

Level 1 is the mildest (doubt, "what if"), level 2 adds worth, rejection and guilt, level 3 (hopelessness) is only heard at the highest Distress and only at Full intensity.

## Additional draft lines

The consolidated list is now [Draft extra voice lines](voice-lines-draft.md), with a machine-readable bank in `voice-lines-draft.json`. It contains 63 distinct extras after removing the conflicting “You’re a burden” line. The owner requested their integration for testing; clinical and lived-experience review remains outstanding.

For local Kokoro generation and separate review previews, see [Kokoro regeneration](kokoro-regeneration.md). The runtime bank contains the 18 original lines above plus the 63 additional lines.

## How to record well

- Whisper close to the microphone but off-axis (about 20 cm, slightly to the side) to avoid breath pops; a pop filter helps.
- Quiet room, soft furnishings, no reverb. Record each line three times.
- Do not perform menace. The cruelty is in the words and the closeness; an ordinary, flat, tired whisper is more unsettling and more like real intrusive thoughts.
- Take care of the people recording: these lines can be hard to say. Offer breaks, and don't ask anyone to record lines that feel personal to them.

## Voice actor release (template, to be checked by whoever clears this for the project)

> I, [name], agree that my voice recordings made for the project known as The Forest may be used, edited, processed and distributed as part of that project, including in versions of it made available publicly and for schools, charities and awareness events. I understand the recordings are of fictional lines that represent intrusive and anxious thoughts, and are not statements about me. I am over 18. Signed [ ], date [ ].

## After recording

1. Name the files as above and put the WAV masters outside the repository.
2. Encode to Opus in OGG with an AAC (.m4a) fallback (`tools/encode-audio.sh`, to be written).
3. Add the encoded files to `public/audio/voices/` and a row per speaker in `CREDITS.md`.
4. Lines go through clinical and lived-experience review **before** recording, not after.
