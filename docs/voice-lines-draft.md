# Draft extra voice lines

**Integrated at the owner’s request for testing. Clinical and lived-experience review remains outstanding.**

This consolidates the two earlier draft lists into one bank: 58 distinct extras. The conflicting “You’re a burden” line has been removed, following the recording kit’s guidance. No replacement line has been invented. The original lines and these extras now form the 75-line runtime bank in `src/audio/voiceLines.json`.

Removed on 2026-11-11 at the owner's request (they felt out of place in a forest): the lines about checking a concrete action, "Did you lock it?", "You didn't check properly.", "Just once more.", "Did you turn it off?", "Check once more." and the original "Check again.". At the same time "You're making it all up." and "You're a liar." moved from level 1 to level 2 (`doubt-2-01`, `doubt-2-02`), so the first minutes carry only quiet doubts.

The machine-readable source is `docs/voice-lines-draft.json`. Preview generation writes only to ignored `_kokoro/preview/`. Preview regeneration does not change the experience. The table maps preview IDs to their runtime IDs; panic lines are restricted to Full intensity and level 3.

Do not add suicide, self-harm, methods, sexual content or violence towards named people. Keep clinical and lived-experience review outstanding until actual reviewers have completed it.

To preview one line: `npm run voices:preview -- --only doubt-1-draft-01`. To preview all extras: `npm run voices:preview`. See `docs/kokoro-regeneration.md` for setup and regeneration.

| Preview ID | Runtime ID | Theme | Level | Line |
| --- | --- | --- | --- | --- |
| doubt-1-draft-04 | doubt-1-08 | doubt | 1 | Was that really okay? |
| doubt-1-draft-05 | doubt-1-09 | doubt | 1 | You can't be certain. |
| whatif-1-draft-01 | whatif-1-04 | whatif | 1 | What if you missed something? |
| whatif-1-draft-02 | whatif-1-05 | whatif | 1 | What if it's already too late? |
| whatif-1-draft-03 | whatif-1-06 | whatif | 1 | What if you can't stop thinking? |
| whatif-1-draft-04 | whatif-1-07 | whatif | 1 | What if they notice? |
| worth-2-draft-01 | worth-2-04 | worth | 2 | Nobody would notice if you stayed quiet. |
| worth-2-draft-02 | worth-2-05 | worth | 2 | You always get it wrong. |
| worth-2-draft-03 | worth-2-06 | worth | 2 | They talk about you when you leave. |
| worth-2-draft-04 | worth-2-07 | worth | 2 | You're too much. |
| worth-2-draft-05 | worth-2-08 | worth | 2 | You're not enough. |
| guilt-2-draft-01 | guilt-2-04 | guilt | 2 | You should have known. |
| guilt-2-draft-02 | guilt-2-05 | guilt | 2 | You let everyone down. |
| guilt-2-draft-03 | guilt-2-06 | guilt | 2 | You never learn. |
| guilt-2-draft-04 | guilt-2-07 | guilt | 2 | You always make it worse. |
| hopelessness-3-draft-01 | hopelessness-3-03 | hopelessness | 3 | It's never going to change. |
| hopelessness-3-draft-02 | hopelessness-3-04 | hopelessness | 3 | This is just who you are. |
| hopelessness-3-draft-03 | hopelessness-3-05 | hopelessness | 3 | There's no point trying. |
| hopelessness-3-draft-04 | hopelessness-3-06 | hopelessness | 3 | You've been here before. |
| hopelessness-3-draft-05 | hopelessness-3-07 | hopelessness | 3 | Nothing helps. |
| hopelessness-3-draft-06 | hopelessness-3-08 | hopelessness | 3 | You'll always be stuck. |
| panic-3-draft-01 | panic-3-01 | panic | 3 | Something is wrong with you. |
| panic-3-draft-02 | panic-3-02 | panic | 3 | Your heart is going too fast. |
| panic-3-draft-03 | panic-3-03 | panic | 3 | You can't breathe properly. |
| panic-3-draft-04 | panic-3-04 | panic | 3 | You're losing control. |
| panic-3-draft-05 | panic-3-05 | panic | 3 | Everyone can see. |
| doubt-1-draft-07 | doubt-1-11 | doubt | 1 | Are you sure you're sure? |
| whatif-1-draft-05 | whatif-1-08 | whatif | 1 | What if it was you? |
| whatif-1-draft-06 | whatif-1-09 | whatif | 1 | What if you said the wrong thing? |
| doubt-1-draft-09 | doubt-1-13 | doubt | 1 | Was that right? |
| doubt-1-draft-10 | doubt-1-14 | doubt | 1 | Did you really? |
| whatif-1-draft-07 | whatif-1-10 | whatif | 1 | What if it's not over? |
| worth-2-draft-06 | worth-2-09 | worth | 2 | Why can't you just be normal? |
| rejection-2-draft-01 | rejection-2-04 | rejection | 2 | They're talking about you. |
| worth-2-draft-07 | worth-2-10 | worth | 2 | You're not good enough. |
| worth-2-draft-08 | worth-2-11 | worth | 2 | Everyone can see it. |
| guilt-2-draft-05 | guilt-2-08 | guilt | 2 | You should have known better. |
| worth-2-draft-09 | worth-2-12 | worth | 2 | What kind of person thinks that? |
| rejection-2-draft-02 | rejection-2-05 | rejection | 2 | They're only being kind. |
| worth-2-draft-10 | worth-2-13 | worth | 2 | You embarrass yourself. |
| rejection-2-draft-03 | rejection-2-06 | rejection | 2 | Why would anyone like you? |
| worth-2-draft-11 | worth-2-14 | worth | 2 | You're pretending. |
| worth-2-draft-12 | worth-2-15 | worth | 2 | They'll find out what you're really like. |
| rejection-2-draft-04 | rejection-2-07 | rejection | 2 | They don't really want you here. |
| worth-2-draft-13 | worth-2-16 | worth | 2 | You can't cope with this. |
| worth-2-draft-14 | worth-2-17 | worth | 2 | Something's wrong. |
| worth-2-draft-15 | worth-2-18 | worth | 2 | Something terrible is going to happen. |
| worth-2-draft-16 | worth-2-19 | worth | 2 | It's all going to fall apart. |
| worth-2-draft-17 | worth-2-20 | worth | 2 | You'll get it wrong again. |
| guilt-2-draft-06 | guilt-2-09 | guilt | 2 | You should have done more. |
| rejection-2-draft-05 | rejection-2-08 | rejection | 2 | You don't belong here. |
| rejection-2-draft-06 | rejection-2-09 | rejection | 2 | They're laughing at you. |
| worth-2-draft-18 | worth-2-21 | worth | 2 | You can't trust yourself. |
| hopelessness-3-draft-07 | hopelessness-3-09 | hopelessness | 3 | It won't ever get better. |
| hopelessness-3-draft-08 | hopelessness-3-10 | hopelessness | 3 | You've tried before and it didn't work. |
| hopelessness-3-draft-09 | hopelessness-3-11 | hopelessness | 3 | Nothing will change. |
| hopelessness-3-draft-10 | hopelessness-3-12 | hopelessness | 3 | You'll always feel like this. |
| hopelessness-3-draft-11 | hopelessness-3-13 | hopelessness | 3 | There's no way out of this. |
