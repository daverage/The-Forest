# Voice recording kit

> **Stand-in in place:** the 18 current lines already exist as generated whispers (`tools/make-whispers.py`, speaker `t`), so the experience has intelligible whispered words now. Real recordings still beat them; add them with the same names and they take over line by line (see `docs/audio-plan.md`).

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

Lines are 1 to 4 seconds. At the peak a new whisper starts about every second, so the "no repeat within 90 s" rule needs plenty of distinct lines (not takes). Aim for **at least 20 at level 1, 40 at level 2 and 15 at level 3**. We have 18, so the lines below are drafts to grow the bank.

## The current 18 lines (in the code now)

| id | theme | level | line |
| --- | --- | --- | --- |
| doubt-1-01 | doubt | 1 | You're making it all up. |
| doubt-1-02 | doubt | 1 | Are you sure? |
| doubt-1-03 | doubt | 1 | Check again. |
| doubt-1-04 | doubt | 1 | You're a liar. |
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

## Draft additional lines: NOT yet approved, do not record yet

**These are drafts. They are not in the code. They need review by a clinician and by people with lived experience (the GDD suggests OCD-UK and Mind) before anyone records them.** Reviewers may cut, soften or replace any of them.

Rules every line must follow (GDD: Voice script rules): ordinary intrusive and anxious thoughts only (worthlessness, doubt, guilt, catastrophe, "you're making it up", "what if you did it wrong"). **Nothing about suicide, self-harm, methods, sexual content, or violence towards named people.** Taboo themes may be gestured at ("what kind of person thinks that?"), never stated. Lines avoid "burden" and "better off without you" because of their link to suicidal thinking.

**Level 1: doubt and "what if" (about 12)**

- Did you lock it?
- Did you turn it off?
- Are you sure you're sure?
- You didn't check properly.
- What if you missed something?
- What if it was you?
- Check once more.
- You can't be certain.
- What if you said the wrong thing?
- Was that right?
- Did you really?
- What if it's not over?

**Level 2: worth, rejection, guilt, catastrophe (about 24)**

- You always get it wrong.
- Why can't you just be normal?
- They're talking about you.
- You're too much.
- You're not good enough.
- Everyone can see it.
- You let everyone down.
- You should have known better.
- What kind of person thinks that?
- They're only being kind.
- You embarrass yourself.
- Why would anyone like you?
- You're pretending.
- They'll find out what you're really like.
- They don't really want you here.
- You can't cope with this.
- Something's wrong.
- Something terrible is going to happen.
- It's all going to fall apart.
- You'll get it wrong again.
- You should have done more.
- You don't belong here.
- They're laughing at you.
- You can't trust yourself.

**Level 3: hopelessness (about 6)**

- It won't ever get better.
- You've tried before and it didn't work.
- Nothing will change.
- You'll always feel like this.
- There's no way out of this.
- This is just who you are.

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
