# The Forest — Game Design Document

Nov 9, 2026 · @Andrzej

## Current requirements (10 November 2026)

This table is the single current statement of the numbers and rules that later rounds changed. Where an older section below disagrees (a 45-second calm opening, the fox at 30 or 45 s, straight paths, a meadow murmur, 18 voice lines), this table wins; the older text is kept as history and marked where it matters. The numbers live in `src/state/tuning.json` and `src/state/intensity.ts`; `docs/triggers.md` lists what fires each effect and the tests that pin it.

| Topic | Current rule |
| --- | --- |
| Opening | 20 s of orientation: only nature sounds (wind, night bed, a bird about every 7 s, footsteps), Distress held at 12, no one-off effects. Then the fear elements build over 25 s (the heartbeat later and slower). Nature eases in over 8 s |
| Dread | Distress climbs about 1.1 a second while walking alone (Standard; Gentle slower, Full faster). It is the only thing that triggers effects |
| First guide (fox) | When Distress reaches 70, not before the intensity's minimum wait, and at the latest at 95 s. Steady followers see it at about 62 to 95 s |
| Second and third guide | Rabbit after 14 s of walking after the fox, deer after 18 s of walking after the rabbit. Following means walking after a guide; guides never move towards the player, call them or force anything |
| Relief | Each guide followed takes 0.7 a second off Distress; with one the floor is 38, two 16, all three 0; a guide counts for 6 s after you leave it; losing guides lets Distress creep back (0.5 a second) |
| Way out | Distress at or below 5 for 8 s with all three guides followed at least once. A steady bot is out at about 2:40 to 2:55, in the meadow about 40 s later. Phase one must stay under five minutes |
| Safety skip | "Go to the light" in Pause makes an explicit transition to the edge, whatever the Distress |
| Path | Winding (turning circle 12 m or more) until the way out opens, then straight into the meadow |
| One-off effects | One pacer: nothing in the first 40 s; at least 70 s (calm) to 32 s (peak) between any two, longer when helped and on gentler intensities; rhymes and creaks wait 1.5 times that |
| The watcher | Three ambiguous effects (a sound behind you that stops when you turn; the forest holding its breath; a shadowy figure standing still among the trees). The figure stands 10 to 18 m away, half behind a trunk, off to one side of the view, a shade darker than the mist, with a head and shoulders but no face; it fades in over 1.8 s and goes 5 s after it starts to appear; if the player turns towards it while it is within 15% of the screen's width either side of the centre (or walks within 6 m), it fades away over 0.5 s, and fades with the angle so it is gone before it reaches the centre at any turning speed and it never stays within half that band of the centre, however it got there (a very slow turn, or walking); appearing stays slow; it never moves and never returns once it has gone (owner, 2026-11-11: the edge smudge did nothing). **It is a presence that keeps the player company, not a pursuer** (owner, 2026-11-11: "it should not be chasing, it should always be just off to the side and behind; a presence whose footsteps can sometimes be heard with yours, whose breathing can be heard sometimes"; `visual/watcherDirector.ts`, tuning `presence.watcher`). On its own rhythm, growing with Distress: from Distress 25, first after 35 s, then a visit every 40 s when calm down to every 14 s at the peak (times 0.75 to 1.25; 1.6 times further apart with one guide followed, 3 times with two, gone with three; Gentle twice as far apart), lasting 14 s calm to 26 s at the peak. During a visit it is 110 to 145 degrees round from where the player faces, to either side (never in front, never straight behind), 10 to 14 m away when calm and 6 to 9 m at the peak; out of sight it keeps that place as the player walks and turns, swinging round no faster than 25 degrees a second and never coming nearer; a quick turn catches it at the edge of the view, where it stands still and then vanishes as the turn reaches it. It is mostly heard: from Distress 35, sometimes its footsteps fall in with the player's for three to six steps, almost in time (40 to 100 ms behind), never louder than the player's own (more often at higher Distress, less on Gentle); and now and then it breathes, a held breath and release from where it is (every 16 s calm to 7 s at the peak; supplied ElevenLabs takes). Subtitles: "footsteps, with yours", "someone breathing". The answering footsteps of the previous version are gone. **Alongside it, the apparition stays** (owner, 2026-11-11: "I still want the apparition based figure as well"; `ApparitionDirector`, tuning `presence.apparition`): a figure glimpsed in the distance among the trees, ahead and off to one side (28° out up to 0.8 of half the view), beside and just beyond a trunk when one is near; 16 to 22 m away when calm and 10 to 14 m at the peak; first after 50 s, then every 45 s calm down to every 16 s at the peak (same help and intensity spacing); it goes after 5 s, or over 0.5 s once spotted. It never shows while the presence is there, and vice versa. A 60 to 90 s rest between any two, growing 15 s each time to 150 s; never the same kind twice running; never with all three guides followed; never in the meadow; halved on Gentle; the visual is off with Reduce motion |
| Voices | 75 generated lines in British accents, each spoken by one of nine voice types (four women, four men and one younger voice: Alice with the formants raised further, younger but not a child) and turned into a real whisper with the WORLD vocoder (no pitch at all); the lines about checking an action ("Did you lock it?") were removed on 2026-11-11 as out of place, and level 1 holds only quiet doubts (a Full-only `panic` theme remains). Early voices are sparse (about one every 15 s below Distress 50), far off, never at the shoulder below Distress 50, and harsher lines wait for Distress 50. One phrase at a time until Distress 60, then overlap with at least 1.5 s between starts; speech is trimmed and level-normalised on load; beds duck to half under audible voices; no voices once the way out opens. **The 63 extras have not had clinical or lived-experience review** |
| Forest sound | Recorded night bed, wind (supplied), the woodland drone and a deeper bed that rises with Distress (supplied), dark strings (supplied), heartbeat (recorded, quiet: 0.18 calm to 0.6 peak), generated whispers, soft guide chimes (stop in the meadow). The pad swells and almost goes on a 34 s cycle |
| Meadow sound | A recorded playlist (Good Times, a happy guitar, a classical piano) crossfaded, blended in from the edge over about a minute, with a meadow bed and birds. No nursery rhymes, heartbeat, creaks or whispers. The synthesised guitar is only the fallback |
| Footsteps and birds | Recorded (supplied) leaves and grass steps and bird calls, with synthesis as the fallback |
| Explore mode | A title choice: a calm daytime forest, different every visit (a new seed), with nothing frightening (Distress held at 0; no voices, heartbeat, drone, strings, rhymes, creaks, watcher, guides, blur or static), the happy meadow playlist from the start, more broadleaf trees, bushes and mushrooms, sparse animals in natural colours, and the meadow all the way round about five minutes' straight walk from the start (470 to 550 m, fixed when the map is made at load), with footpaths from the start out to the meadow and open glades. Not saved. See "Explore (12 November 2026)" |
| Anxiety-only mode | A title choice. No guides, no way out. After 180 s a 9 s fade to a 95% dark panel (never fully black; Pause and Eject stay visible), a message, and "See what can help" (aftercare) or "Back to the start" |
| Save and Continue | Progress is saved by phase; Continue restores the edge or meadow safely (not exact coordinates) |
| Screens and help | Opaque scrollable pages with focus management; help is reachable from the title without starting WebGL; graphics start only when entering the forest; helplines verified and dated in `src/ui/helplines.json` |
| Ownership | (c) 2026 Andrzej Marczewski, all rights reserved; created by Andrzej Marczewski and Olivia; free, non-commercial release (`COPYRIGHT.md`) |
| Assets | CC0 preferred and CC-BY with credit allowed, with one owner-approved exception: the ElevenLabs effects (free plan, strictly non-commercial, "Sound effects by elevenlabs.io" in the title, browser title, app name and credits). Unresolved: the woodland recordings' source, the exact licence of Good Times, the butterfly, the flower pack's redistribution terms |

**UI revision, 10 November 2026:** information screens now use opaque, scrollable pages with keyboard focus management and copyright attribution. Help is available without starting WebGL or the experience. The optional personal-worry card uses gentler wording instead of asking for the visitor's "worst fear". Aftercare explains the animal metaphor without prescribing a combination of treatment or claiming the visitor is safe. These changes supersede older literal UI wording below; the original film description remains historical. See [the UI review](ui-ux-review-2026-11-10.md).

**Voice playtest revision, 10 November 2026:** speech enters independently of the long atmosphere fade and is level-normalised on load; low and moderate Distress use separated single phrases; overlap builds above Distress 60. See [the playback diagnosis](voice-playback-fix-2026-11-10.md).

**Setting up another machine:** `tools/setup.mjs` (`npm run setup`, `npm run setup:fix`) and `docs/laptop-setup.md`.

## Overview

The Forest is a short first-person walk through an endless dark wood (about five minutes of forest, then as long as the player likes in a sunlit meadow, then aftercare), built for the browser on phone and desktop. It does two jobs: it lets people who have never had anxiety, OCD or intrusive thoughts feel what it is like, and it tells people who live with them that there is a way out, but it takes help and it takes choosing that help again and again.

**Working title:** The Forest (alternatives in Open questions).

**Audience**

- Primary: friends, family, colleagues, teachers and employers of people with anxiety disorders or OCD.
- Secondary: people with lived experience, who may recognise themselves and feel less alone. Any person playing it may be in this group, so the design has to be safe for them.
- Tertiary: schools (14+), charities, workplace wellbeing sessions and mental-health awareness events.

**Phase one is a simulation of anxiety and panic, so it is short.** A person can't be asked to sit in that for fifteen minutes. If the player follows the guides, the forest lasts about five minutes at most (the way out opens at about four, and the meadow begins about 40 seconds later). If they don't follow, the guides must be easy to see and hear, from any direction, whenever they are needed (see The guides → Help is easy to find). Every number in the pacing is tuned to that, and the tests fail if it drifts past five minutes.

**Design pillars**

1. **Felt, not told.** The mechanics carry the message. There is almost no text during play.
2. **No villain, no combat.** The voices cannot be fought or silenced by force. The player can only change their relationship to them.
3. **Help is real, and it is a choice.** The guides make things better only while followed. They never drag the player along.
4. **Hope without a cure fantasy.** The ending is brighter, not perfect. The forest is still behind you.
5. **Safe to play.** The player can always pause, lower the intensity or leave, and every exit points to real-world support.

**Experience in one line:** the harder you fight the voices, the worse they get; the more consistently you follow help, the more light comes back.

**Starting point: the original video.** The game grows out of Andrzej and Olivia's short film about what an anxiety attack feels like ([YouTube](https://youtu.be/oH_9rr5GrWs), 1 min 46 s). The film is the forest without the guides: one journey that only gets worse, with no way out. The game keeps its build-up and adds the way out.

What the film does, measured from the file:

| Time | Picture | Sound |
| --- | --- | --- |
| 0:00–0:15 | Black title cards: needs headphones; what this is; based on lived experience; "start by imagining your worst fear in the world" | Silence |
| 0:15–0:30 | A slow walk down a dim tunnel towards a far light; light grain | Quiet, very wide stereo: sound all around you |
| 0:30–1:00 | Same walk; grain and soft blur build | Heartbeat enters around 60 bpm and starts to speed up; overall level climbing |
| 1:00–1:20 | Image gets noisier and smeared | Heartbeat roughly doubles; stereo starts to narrow |
| 1:20–1:37 | The tunnel dissolves into full TV static | Loudest point, about 16 dB above the start; nearly mono, so it feels inside your head; highs dull and it turns heavy and muffled |
| 1:37 | Hard cut to black, credits | Sudden silence |

What carries into the game:

- **The opening.** Keep the black title cards and the headphones card. "Imagine your worst fear" is powerful but asks vulnerable players to bring their own fear in; show it only at Standard and Full intensity.
- **Static as the visual peak.** Grain grows into static at high Distress, but only at the edges and capped at about 40% of the screen. The game never fully dissolves, because the guides must stay visible.
- **Sound closing in.** Narrow the stereo image as Distress rises: wide at calm, almost mono at the peak. Add a low-pass filter in the top band so it turns muffled and heavy, as in the film's last 20 seconds.
- **Level range.** Use a range of about 16 dB from calm to peak, matching the film, so it builds without needing to be painfully loud.
- **Heartbeat.** The film goes from about 60 bpm to roughly double. That matches the Heartbeat design below.
- **The sudden stop.** The film's hard cut to silence is the one thing the game softens. Eject and the ending fade, so nobody is jolted.

Note: the speech in the film wasn't transcribed here, so the voice script is still to be written from scratch, or from the film's lines if you share them.

## Responsible design

This is a simulation of distress that people with that distress will play, so safety is a design requirement, not an add-on. Each rule below has a matching feature in Controls and accessibility.

**Principles.** This is an experience, not entertainment. Nothing is won, scored or unlocked. The player is told plainly what will happen before it happens, chooses how intense it is, can leave at any moment without being questioned, and is looked after when they come out. Everywhere in the interface it is called "the experience", never "the game".

**Before you start: the content note (draft copy)**

> This is an experience, not a game. It tries to show what anxiety, panic and intrusive thoughts can feel like from the inside.
>
> You will walk through a dark forest that seems to have no end. Whispering voices will say cruel things about you, such as "you're worthless" and "everyone hates you". You'll hear a heartbeat getting faster, and distorted music. Your vision will blur and, at higher intensities, fill with static at the edges. It is meant to be uncomfortable.
>
> There are no jump scares and no flashing lights. You can't fail. You can stop at any time with the Eject button, and you'll always be taken somewhere calm.
>
> It may not be right for you if:
>
> - you're struggling right now, or have recently been in crisis
> - you live with panic attacks, PTSD, or hear voices, and haven't talked this through with someone who supports you
> - you've recently been bereaved
> - you're under 14 (if you're 14–17, please play with an adult you trust nearby)
>
> It's fine to close this and come back another day, or never. That's a good decision, not a failure.

Buttons: **Choose intensity and begin** · **Watch a short silent preview** (20 s of the forest, no voices) · **Not today** (goes to the help page).

**Intensity settings**

Chosen before starting, changeable from the pause menu at any time, and the change takes effect within 2 seconds.

| Setting | Gentle | Standard | Full |
| --- | --- | --- | --- |
| Who it's for | First-timers, classrooms, people with lived experience | Most adults | People who want the closest picture of a bad day |
| Voice lines | Mildest only (doubt, "what if") | Adds worth, rejection, guilt | All, including hopelessness |
| Voices at once (max) | 2 | 4 | 6 (4 on phones) |
| Voice volume ceiling | −12 dB | −6 dB | 0 dB |
| Heartbeat (max) | 100 bpm | 120 bpm | 140 bpm |
| Blur / static (max) | 20% / none | 40% / 20% | 60% / 40% |
| Nursery-rhyme distortion | Mild | Moderate | Full |
| "Imagine your worst fear" card | Off | On | On |
| Escalation speed | 0.5× | 1× | 1.25× |
| First guide appears | At Distress 70 and no sooner than the preset's wait (45 s Standard and Full, longer on Gentle), at the latest 95 s (see the current requirements table) | same | same |
| Time to the meadow (following well) | ~3 min | ~3 min | ~3 min |

A **Custom** option exposes each row as its own slider, so someone can, for example, keep the voices but turn the heartbeat right down. **(Built.)** It starts from Gentle's values, every slider stops at Full's value (so Custom is never harsher than Full), and the choice is kept on the device. It is on the title screen and in Pause.

**Get-outs during play**

- **Eject** (an always-visible on-screen button, at least 44 px, and also in the Pause menu): instant fade to a calm meadow, then aftercare. No confirmation, no "are you sure". There is deliberately no keyboard shortcut or touch gesture for it: on phones, two-thumb play is already a two-finger touch, so a gesture would eject people by accident.
- **Pause** (Esc, the on-screen button, switching tab, or releasing the mouse in Game-style controls): stops all sound within 300 ms. From here you can lower intensity, resume, eject, or **go to the light** *(built)*, which skips the forest and walks you into the field.
- **Gentle check-in** *(built)*: if Distress has been at its peak for 90 s, a small, quiet line appears at the edge of the screen: "You can stop whenever you like. Eject is top right." It shows once only and doesn't pause play.
- **Auto-ease** *(built)* (on by default at Gentle and Custom, optional otherwise): after 2 minutes at peak Distress, a guide appears close by.

**What counts as "peak"** is still to be set by playtesting. It is one value, `safety.peakDistress` in `tuning.json`, set to **80** after the first playtest, and exposed in the tuning panel so it can still be adjusted while playing.

**Afterwards: aftercare screen**

Every exit, whether by finishing, ejecting or closing the tab mid-way and coming back, lands here first. After an unfinished session, aftercare also offers a secondary **Continue where you left off** button (progress is auto-saved by phase), so returning never drops someone straight back into the dark:

1. A still, sunny meadow with soft birdsong, and an optional 60-second guided breathing animation.
2. A short, warm message: what you just felt is a small taste of what some people live with every day, and if it felt familiar, you're not alone and help works.
3. What the guides meant: friends, family and medical support (reaching out, including to a GP), medication as prescribed, and talking therapy.
4. For people supporting someone: three short, practical tips (listen without fixing, don't argue with the thoughts, help them keep going with their treatment).
5. The country-based help page.

No score, no completion time, no "share your result" button.

**What the guides represent (decided).** Each guide stands for one of the three kinds of help: following prescribed medication, therapy, and reaching out to friends and family. Medication is shown as one guide, not split by drug type, because real prescriptions vary a lot from person to person. Depending on the person, it might be an SSRI, a medicine added to help with intrusive thoughts, or a sleep aid. The game's point is that you follow what has been prescribed for you, not which drug it is.

| Guide | Represents | Why |
| --- | --- | --- |
| Fox (first guide) | Friends, family and medical support: reaching out, and letting people help (a friend, a relative, a GP) | Help usually starts by telling someone; shows recovery is not only clinical |
| Rabbit (second) | Medication, as prescribed | Small, quick, easy to lose; works best when followed consistently |
| Deer (third) | Talking therapy (CBT / ERP) | Slower, steadier; the effect builds the longer you follow |

**The order they arrive in mirrors how help often begins: reaching out first to people you trust and to a doctor, then medication if it is prescribed, then therapy.** The guides stay unlabelled during play. The meaning is revealed only at the end, so nobody is told they must take medication to get out. The end card says plainly that different people need different combinations, and decisions about medication belong with a GP or psychiatrist.

**Voice script rules**

- Voices say the kinds of things intrusive and anxious thoughts say: worthlessness, doubt, guilt, catastrophe, "you're making it up", "what if you did it wrong".
- No lines about suicide, self-harm, specific methods, sexual content, or violence towards named people. These are common intrusive-thought themes in real OCD, but in a game they risk harm. The script can gesture at taboo themes ("what kind of person thinks that?") without stating them.
- Have the final script reviewed by a clinician and by people with lived experience before release. OCD-UK and Mind both run lived-experience networks worth approaching.

**Safety features (all must ship in v1)**

- A content note before play that says what the game contains, and a "not today" button that goes straight to the support page.
- A visible pause button at all times. Pause cuts the voices immediately (a 300 ms fade, not a hard cut, to avoid a jolt).
- An intensity setting (Gentle / Standard / Full) that caps voice volume, voice density and blur.
- A support page reachable from pause, the ending and the title screen, with UK numbers: [NHS 111, option 2](https://www.nhs.uk/mental-health/advice-for-life-situations-and-events/where-to-get-urgent-help-for-mental-health/) for urgent mental-health help, [Samaritans 116 123](https://www.samaritans.org) (24/7, free), text SHOUT to 85258 (24/7), and 999 or A&E if life is at risk. Numbers change by country: see Eject and country-based help below.
- No timers, no fail state, no death. A player who stops following the guides drifts back into darkness slowly and can always find them again. Relapse is shown as normal, not as failure.
- No jump scares. Dread builds; it never ambushes.
- Recommended age 14+, with a facilitator guide for schools.

**Eject and country-based help**

An **Eject** button is visible at all times, and the ending leads to the same place. Eject never asks "are you sure?" It fades every sound out over 300 ms, fades the screen to a still, sunlit meadow with soft birdsong, and then shows the help page for the player's country.

How the country is chosen:

1. Guess from the browser's language region and time zone, with no IP lookup. That keeps it private and works offline.
2. Show "Showing help for: United Kingdom · change", with a country picker. Remember the choice on the device.
3. An "I'm under 18" toggle swaps in youth services first.
4. For any country not in our list, link to [Find A Helpline](https://findahelpline.com), which lists more than 1,300 verified helplines in over 130 countries.

Helplines live in a `helplines.json` file with a "last verified" date per country, re-checked every six months. Launch list:

| Country | Emergency | Talk now (24/7) | Young people |
| --- | --- | --- | --- |
| United Kingdom | 999 | 111, mental health option; [Samaritans](https://www.samaritans.org) 116 123; text SHOUT to 85258 | Childline 0800 1111; text YM to 85258 if under 19 |
| Ireland | 112 or 999 | Samaritans 116 123; text HELLO to 50808; Pieta 1800 247 247 | Childline 1800 66 66 66 |
| United States | 911 | 988, call or text | 988 |
| Canada | 911 | [988](https://988.ca), call or text | [Kids Help Phone](https://kidshelpphone.ca) 1-800-668-6868; text CONNECT to 686868 |
| Australia | 000 | [Lifeline](https://www.lifeline.org.au) 13 11 14 | Kids Helpline 1800 55 1800 |
| New Zealand | 111 | 1737, call or text | Youthline 0800 376 633 or text 234 |
| Anywhere else | Local number | [Find A Helpline](https://findahelpline.com) | Same link |

Sources (checked 9 Nov 2026): [NHS urgent mental health help](https://www.nhs.uk/mental-health/advice-for-life-situations-and-events/where-to-get-urgent-help-for-mental-health/), [HSE Ireland urgent help](https://www.hse.ie/eng/services/list/4/mental-health-services/connecting-for-life/urgent-help), [988 Canada service record](https://pe.211.ca/result/988-suicide-crisis-helpline--87590905), [Lifeline Australia](https://toolkit.lifeline.org.au/articles/support/lifeline-crisis-support), [Find A Helpline NZ](https://findahelpline.com/countries/nz), [Kids Help Phone texting](https://kidshelpphone.ca/need-help-now-text-us). Re-verify every number against the official site before launch.

## Core loop and player journey

The whole game runs on one hidden number, **Distress (0–100)**, and one earned number, **Light (0–100)**. Distress rises with time, stillness and chasing voices, and falls with movement and following guides. Light rises only while following guides and drains slowly when you stop. Almost every audio and visual parameter is a function of these two values.

**Moment-to-moment loop:** walk → voices build → react (freeze, run, or chase a voice) → notice a glimmer of a guide → choose to follow → forest eases → attention drifts or the guide moves off → voices return → choose again.

| Phase | Approx. time | What happens | Distress | Light |
| --- | --- | --- | --- | --- |
| 0. Threshold | 0:00–0:45 | Content note, headphones prompt, intensity choice. Fade in at dusk at the forest edge. Birdsong fades as you enter. | 0 | 0 |
| 1. Unease | 0:00–1:00 | Paths look the same. First voices within about 20 s: single whispers, behind you. Low drone enters. Walking alone lifts Distress to about 27 by one minute. | 0 → 27 | 0 |
| 2. Spiral | 1:00–3:00 | If the player does not follow: voices overlap, get louder and closer; Distress climbs to about 80 by three minutes. Standing still blurs vision. Chasing a voice makes it jump behind you. Running gives partial relief. The guides become easier to spot and hear the longer they are not followed. | 27 → 80 | 0 |
| 3. Glimmer | from ~1:00 | The fox appears at the edge of vision and waits. It leads only once the player walks up to it. | varies | starts rising |
| 4. Following | ~1:00–4:00 | The guides arrive one at a time, each only after the player has followed for a while: the rabbit after about 12 s of following, the deer after about 15 s more. Following one is easy and eases Distress a little. Following two, then three, is hard at first, because the guides stay well apart; it gets easier as the player keeps following and the guides come into step. Harmony lightens the forest and, once it is high enough, opens the way (about four minutes in). | falls | 0 → 100 |
| 5. Edge | Distress at or below 5 for 8 s (Light ≥ 85 for 60 s in the first draft), and every guide followed at least once | From the moment the exit unlocks, trees thin out ahead along the guides' path (full forest within 10 m, none by 70 m) and warm light breaks through. Distress eases to about 15 and Light stays full. The voices shrink to one distant, quiet, echoey line every 9–14 s, never fully silent. | ~15 | 100 |
| 6. Field | end | At 75 m along the path the meadow begins: open sunlit grass, wildflowers, birdsong every few seconds. Distress eases to about 5. The guides settle 5–9 m away and rest. The player can walk freely for as long as they like; the dark tree line stays behind them. After 15 s a quiet end card appears ("You found the way out", with Finish and Stay a little longer; staying leaves a small "I'm ready to finish" button); nothing ends by itself (no timers). It leads to aftercare, which reveals what the guides meant. | ~5 | 100 |

**Code differs from this (ninth playtest):** the meadow now has **no voices at all**. This section's idea was that voices never fully stop, because recovery from anxiety and OCD usually means thoughts lose their power, not that they vanish, and a faint, ignorable murmur in the field would make that point without a single word of text. Playtesting found even a far-off murmur frightening in the meadow, which is meant to feel like calm and relief, so the voices stop for good once the way out opens (`VoiceDirector.setSilent`). The point about thoughts not vanishing is made by the end card and the aftercare page instead. Open question for the authors: whether to bring back one barely audible murmur, tested with lived-experience reviewers.

## Mechanics

Each mechanic maps to a real feature of anxiety or OCD. Starting values are below. All of them live in one `tuning.json` file so they can be adjusted without code changes.

| Mechanic | Rule | What it represents | Starting values |
| --- | --- | --- | --- |
| Endless forest | The world is a ring of tiles that recycles around the player. There is no edge until Light unlocks it. | Feeling trapped; every direction looks the same | 3×3 tiles of 40 m; tile contents reseeded when out of view |
| Time pressure | Distress rises while walking normally. | Anxiety builds even when nothing "happens" | +0.45 / s at walk speed (about 27 at 1:00, about 80 at 3:00 if nothing helps) |
| Standing still | After 2 s still, Distress rises faster, vision blurs and narrows, voices get louder and closer. | Rumination; freezing | +3 / s; blur up to 60% at Distress 100 |
| Running | Distress falls, but only to a floor; stamina limits it. Voices drop to roughly half volume but stay clearly audible. | Avoidance and distraction help short-term but don't resolve anything | −2 / s down to a floor of 40; 8 s stamina, 6 s recovery |
| Chasing a voice | If the camera faces a voice source within 25° for 0.8 s, that voice relocates behind or beside the player and Distress spikes. | Checking, reassurance seeking: engaging the thought feeds it | Relocate to 150–210° or ±90° from facing; +6 Distress per chase |
| Following a guide | The guides lead along one straight way and stay about 5 m ahead of the player: they match the player's pace, pause if they fall back and move on faster if they run. Following means being within 10 m of a guide and roughly behind it. It raises Light, and harmony. Each guide also has its own effect. | Treatment works when you keep choosing it | Radius 3–10 m; Light +0.1 / s per guide followed, multiplied by (1 + harmony) |
| Losing a guide | If the player strays beyond 25 m from the whole group for 10 s, the guides fade and return 20–40 s later near the player, ahead of them. Harmony fades slowly (about a third as fast as it builds). Following one guide never makes the others fade. | Stopping treatment; relapse is possible and recoverable | Harmony −0.0015 / s while following none; Light −0.5 / s while following none |
| Exit | **Built differently (sixteenth round): Distress is the one measure.** All of: Distress at or below 5, held for 8 s, and every guide followed at least once. (The first draft: Light ≥ 85 held for 60 s, harmony ≥ 0.85, and every guide followed at least once.) Then the forest edge appears ahead along the guides' way and they lead the player to the meadow. | Recovery needs consistency over time, and more than one kind of help working together | Configurable |

**Voices escalate in three ways at once:** more voices active at the same time (1 → 6), shorter gaps between lines (8 s → 1 s), and louder, closer, more processed sound (reverb, pitch drift, distortion). Each is driven by Distress, so the player feels a smooth climb rather than steps. **The gap is per voice:** with several voices wanted, a new one starts every gap ÷ voices, so they really do overlap (at Standard, about two at once at Distress 60 and three to four at the peak). Playtest note: before this the count was only a ceiling and, in practice, one whisper sounded at a time until the very top. Phones are capped at 4 whatever the intensity, and the voices bus eases down a little (about 3 dB at four voices) so layers don't clip.

**What never happens:** the voices never touch or hurt the player, nothing chases them, and the screen never goes fully black or fully white.

## The guides

Three glowing animals each fix a different part of the experience, so the player feels why all three together work better than any one. Every guide raises Light (+0.15 / s each, plus a +0.05 / s bonus when all three are followed together), their individual effects stack, and the exit unlocks only when each has been followed at least once.

| Guide | Effect while followed | Rates | Behaviour | Look |
| --- | --- | --- | --- | --- |
| Rabbit (medication) | Forest gets lighter: fog thins, ambient light rises, music loses its harshest layer | Fog density −40% at full | Darts ahead of the group and falls back; calms as harmony rises | Small, soft white-gold glow, light trail of motes |
| Deer (therapy) | Voices weaken: fewer, quieter, further away, less processed | Distress −2.5 / s at full effect, easing Distress down to a floor of 25 but not erasing it; effect builds from 30% to 100% over 30 s of following; voice count −1 every 20 s of following | Slow and steady; turns to look back at you; effect builds the longer you stay | Tall, pale blue-silver glow, calm idle |
| Fox (friends and family) | Warmth: a gentle melodic layer, birdsong returns in fragments, blur clears faster | Distress floor drops from 40 to 10 | Appears near the other guides; sometimes leads you towards them | Warm amber glow |

**The third guide is a fox (decided).** Low and long, pointed ears, a brush of a tail, warm amber. It reuses the four-legged guide system and is told apart from the deer by shape and motion.

**Rabbit movement.** The rabbit darts: it runs a few metres ahead of the group and falls back, over and over. Harmony calms it until it keeps pace with the others.

**Harmony: how the guides come into step.** The guides know what the others are doing. They walk as one group along a single straight way (the way out), each holding a slot around an invisible anchor that stays about 5 m ahead of the player. Harmony is a number from 0 to 1 that decides how far apart the slots are:

- **It is earned by following consistently.** Following one guide adds 0.0035 a second, two guides twice that, three guides three times. It fades at 0.0015 a second when no guide is followed, so a lapse costs something but is recoverable, and following only now and then still gets there, slowly.
- **At 0 the guides are ~32 m apart** (breathing in and out by a quarter every 20 s), so a player next to one can't also be near the others. Following two or three together is hard.
- **As harmony rises the slots close in**, so following several is a matter of staying close to the group rather than of skill. Past about 0.85 they walk as one, a few metres apart, and the rabbit stops darting.
- **Following one guide never costs the others:** they stay, wait and walk on, and the player can switch.

This answers "how can anyone follow three things that aren't in step?": at first they can't, and they aren't meant to. They choose one and stay with it. The guides come together because the player stayed.

**How the player can tell it is working** (always by shape, motion and sound, never a number): the guides drift closer together; their glows, which pulse at different rhythms, come to pulse together; their chimes, slightly out of tune and ragged at first, come into tune and then ring together as a D major chord; the forest lightens (fog pulls back, the sky warms); and Light rises faster.

**How guides appear.** The fox, the first guide, appears about one minute in (40 s at Gentle) or when Distress first passes 60, whichever comes first, at the edge of the player's vision. It waits there. **The next guide arrives only after the player has followed for a while, never on a timer:** the rabbit after about 12 s of following, the deer after about 15 s more (following any guide counts). If the player never follows, no more guides come. Each newcomer appears beside the group and joins its formation. (The tuning panel shows a countdown to the next guide.)

**Following more than one.** See Harmony above. In a simulation of a first-time player who steers at the nearest guide and holds forward the whole time, the way out opens about four and a half minutes in; someone who follows only half the time takes far longer; someone who ignores the guides never reaches it, and no further guides come (but the guides stay findable, below).

**Waiting.** The first guide appears 12–16 m away, outside its 10 m follow radius, so it stays where it is, calmly, until the player chooses to walk up to it. Only then does it start to lead, always away from the player and no faster than they walk. The player is never chased, called or herded.

**Help is easy to find.** If the player is not following any guide, then after about six seconds the guides become easier to spot and hear, rising over about eight seconds: the glow swells and brightens, a tall faint pillar of light shows above the trees and through the fog, and the chimes get louder, more frequent and carry further, still coming from the guide's direction so they can be located by ear. They ease away within about a second and a half of the player following again. The guides still never move towards the player; they just become impossible to miss.

**Following eases Distress.** Each guide followed eases Distress by 0.6 a second (so one helps a little, two help more, three more still), down to a floor of 20, on top of the deer's own effect. The floors are provisional.

**Choosing.** Guides never call the player, never move towards them for long, and never block their path. The player has to decide to go after them every time one is lost. This is the core point: help is there, and it needs to be chosen and kept up.

**Art direction note.** Because the guides are "ethereal", they can be stylised: a simple low-poly animal mesh rendered with an emissive, slightly transparent material plus particles. This hides the limits of free assets and keeps them light on mobile.

## World and visual design

The look is stylised low-poly with heavy fog, not photoreal. This is cheaper to run on phones, easier to source free assets for, and fog does most of the emotional work.

**The forest**

- Dense conifers and bare birch, trunks close enough that you rarely see more than 25–30 m. Fog hides the tile seams and the draw distance.
- Ground: dark leaf litter, roots, ferns, the odd fallen log. No paths. Nothing that looks like a landmark, so the player can't orient.
- Colour: desaturated blue-green and grey. Light at distress zero is cold dusk; at high distress it is near-night with a faint vignette.
- Subtle wrongness at high Distress: trees sway when there is no wind, shadows lag slightly behind trunks. Keep it subtle; this is not horror.

**Visual responses to the two state values**

| Effect | Driven by | Range |
| --- | --- | --- |
| Fog density and colour | Distress ↑, Light ↓ | Visibility 38 m → 16 m (first playtest: brighter than the original 30 → 12); Light pushes it out to 60 m and warms the colour; the rabbit thins it up to a further 40%; the meadow clears it to 140 m |
| Blur (depth of field + slight radial blur) | Stillness × Distress | 0 → 60% |
| Vignette and tunnel vision | Distress | 0 → 0.6 strength |
| Desaturation | Distress, lifted by Light, harmony and the meadow | 15% → 50% in the build (the GDD's first figures were 20% → 70%; 70% went near-grey, so the peak is lower and tunable in `tuning.json` `visual.grade`); the meadow goes the other way, +40% saturation |
| Film grain | Distress, taken away by Light and the meadow | Intensity 3 → 12 (Babylon's grain scale), fine noise that never flashes; none in the meadow; off first on slow phones |
| Static (edges only) | Distress | None → intensity cap (max 40% of the screen); updates at about 8 Hz with low contrast, never full-frame flicker |
| Ambient and sky light | Light | Dusk → dawn gold; the meadow is a bright blue sky over green grass, the highest saturation in the experience. All of these ramp over at least 1 s, using smoothed copies of Distress and Light, so chase spikes never flash the screen |
| Light shafts through canopy | Always faint (cold moonlight); stronger and warmer from Light 50 | Faint → warm, all devices |

**Status: graphics, second pass.** The look is now built from CC0 photographic textures on simple low-poly shapes, finished by a rendering pipeline, not from flat colours:

- **Textures (Poly Haven, CC0):** forest floor (`forest_ground_04`), conifer bark (`knotted_pine_bark`), pale birch-like bark (`bark_platanus`) and the meadow floor (`forrest_ground_01`), each with a normal map, shrunk to 256 or 512 px (about 0.4 MB in all). Each is tinted so its *average* colour is the mood colour (Distress darkens it, Light and the meadow lift it), keeping the photographic detail. Any texture that fails to load keeps its procedural stand-in.
- **Shapes:** tapered trunks, conifer crowns of stacked cones that hang over the player like a canopy, bare pale birches (a quarter of the trees), ferns, rocks and fallen logs on the floor, grass tufts and flowers in the meadow, and a far tree line round the meadow. All thin instances, so each kind is one draw call.
- **Sky and light:** a painted sky dome and sun disc that fade in with the meadow; a faint cool "moon" light gives trunks and ground a lit and a shaded side in the forest, and a warm sun takes over in the meadow.
- **Rendering pipeline:** anti-aliasing, a soft bloom (so the guides' glow bleeds), colour grade (saturation, contrast), film grain and the vignette, driven by Distress, Light, harmony and the meadow through `visual/VisualDirector.ts` (tested). Tone mapping is off: it crushed the dark forest. On slow phones the quality governor drops bloom and anti-aliasing first, then grain.
- **Models:** free low-poly tree models found (OpenGameArt, CC0) were about as simple as the generated trees, so they were not used. Poly Haven's tree and plant models are photo-scans of millions of polygons, far too heavy for a phone. Proper optimised models (for example a stylised conifer set, or the guides) are still wanted, and need an artist or a vetted low-poly CC0 pack.
- **Third pass (done):** five kinds of tree (spruce, fir, pine with a bare trunk and a flat top, pale bare birch with thin branches, dead snag with bare branches), each its own mesh with its own lean, height and colour; wind sway in the crowns, ferns and grass (a vertex-shader plugin, so it costs the CPU nothing; much weaker for people who ask their device to reduce motion); soft contact shadows under every tree; light shafts through the canopy (faint, cold and still in the whole forest, warmer and stronger once Light passes 50; still planes, so they run on phones and with reduced motion); static at the screen edges (see the table; capped by intensity, about 8 Hz, low contrast, never the middle of the picture, off for reduce motion and on the slowest phones); the guides rebuilt as proper animals (a deer with antlers and a nodding head, a rabbit that hops, a fox with a swishing brush) with walking legs, a flicking ear and a glowing rim, merged to about eight draw calls each; footsteps on leaves and grass.
- **Premade models:** the fox (Khronos sample model, CC0, with CC-BY rigging, credited on the credits screen) and the rabbit (CC0, kelgar.org, supplied by the owner) are premade, rigged and animated, shown with the same glowing material, with their own Walk and Idle clips matched to the ground speed. The deer is still built in code: the Quaternius deer was tried and its skinning came out stretched. A clean CC0 deer is wanted. Any model that fails to load falls back to the built animal.
- **Draw calls:** about 34 per frame in the forest with all three guides, including the post-processing passes, against the budget of 60.
- **Not yet:** a real HDRI sky, optimised tree/plant models by an artist, sound closing in, breathing.

**The field (ending).** Open meadow under a high sun, long green grass moving in wind, scattered wildflowers, a few trees on the horizon, the guides resting nearby. Saturation and warmth are the highest in the game. The dark tree line stays visible behind the player.

**Brightness.** The starting Brightness is now **0.55** (the owner's setting by ear, 2026-11-11; it was 0.65) (the new textures and pipeline made the forest read brighter than the first flat palette), and it is never applied below 1 in the meadow, which stays bright and calm. Playtesting on a phone had earlier shown the first palette was much too dark. Calm dusk is now a readable blue-grey; darkness at high Distress is capped so trunks stay visible. A **Brightness** setting is in Settings → Picture (60% to 180%): a tree drawn barely above a dark box, with "Move the slider until the tree in the dark box is only just visible." It multiplies the starting Brightness and glides to a new value over 1.5 s. The tuning panel's 0.5–2.5× slider remains for testing.

**Motion comfort.** No camera bob by default (optional toggle), no forced camera moves, field of view 70° default (60–90° slider), and blur never exceeds the cap set in Intensity.

## Audio design

Audio carries most of the experience, so it is designed for headphones first, with a prompt at start, and still has to work on a phone speaker. Everything runs on the browser's Web Audio API through the engine's audio system, using HRTF panning so voices sound truly behind or beside the listener.

**Mix structure (four buses)**

| Bus | Contents | Behaviour |
| --- | --- | --- |
| Voices | Spatial voice lines | Volume, count, distance and processing driven by Distress; ducked by Light |
| Music | 5 adaptive stems, same key and tempo, all looping in sync | Stems faded in and out by Distress and Light |
| Ambience | Wind, creaks, distant birds, footsteps on leaves | Birds disappear as you enter; return with the third guide and in the field |
| Guides | Soft chimes or shimmer tied to each guide | Spatial, so the player can find guides by ear |

**Voice behaviour**

- Each line plays from an invisible emitter placed relative to the listener, not the world: mostly 120–240° behind, sometimes ±90° at shoulder height and 0.3–1 m away ("the voice on your shoulder").
- Emitters drift slowly. When the player looks at one (see Mechanics: chasing a voice), it slides to the opposite side over about 0.4 s, rather than snapping, so it feels like it moved, not glitched.
- Distance shrinks as Distress rises: 8 m at low, under 1 m at high.
- Processing rises with Distress: more reverb, slight pitch drift (±30 cents), whisper layers, occasional reversed tails. At the top, two or three lines overlap mid-word.
- A line never repeats within 90 s. Lines are tagged by theme (worth, doubt, guilt, catastrophe, "what if") and intensity (1–3); higher Distress unlocks intensity 3.

**Voice character: echoey, genderless whispers**

The voices are whispers: spooky, echoey and neither male nor female, as in the original film. They should sound like they come from nowhere and everywhere, and like your own thoughts.

- **Genderless comes mostly free with whispering.** A whisper has no vocal pitch, which is the main thing that makes a voice sound male or female. Record 3–4 different people whispering each line, then stack 2–3 of them in near-unison so no single person is identifiable. Avoid heavy pitch-shifting, which sounds cartoonish; a small formant nudge towards the middle is enough.
- **Echo is printed into the files and added live.** Each line ships twice: a dry take, and a wet version with a short slapback echo (80–120 ms) and a long, dark reverb tail (3–5 s, like a tunnel or stairwell). Filter the wet part (roughly 200 Hz to 6 kHz) so it sounds distant and hollow.
- **Distance changes the mix.** Far voices are mostly echo. Close voices, the "voice on your shoulder", are almost dry and very intimate in one ear. That contrast is what makes them creepy.
- **A shared reverb in the game** (a Web Audio convolver on the voices bus) grows with Distress, so the whole space feels bigger and emptier as anxiety rises.

**Line bank (first draft)**

| Theme | Lines |
| --- | --- |
| Worth | You're worthless. You don't deserve nice things. You can't do anything right. |
| Rejection | Everyone hates you. Nobody wants you here. They're only pretending to like you. |
| Guilt | You are a terrible person. It's your fault. You ruin everything. |
| Doubt | Are you sure? Was that right? (level 2: You're making it all up. You're a liar.) |
| What if | What if you did it wrong? What if it happens again? What if they find out? |
| Hopelessness (top Distress only) | You'll never get out. It will always be like this. |

The hopelessness lines matter because the game answers them: the player does get out.

**Decided (owner): drop "go kill yourself".** The original discussion follows. That line is true to real intrusive thoughts and was in the original film. My recommendation is to leave it out of the game. A game is interactive and will be played by teenagers and people at risk, often alone. Samaritans' guidance on [depicting suicide in drama](https://www.samaritans.org/about-samaritans/media-guidelines/) advises care with how suicide is shown, and the other lines already carry the cruelty. If you do keep it, use it only at Full intensity, name it in the content note, and run it past Samaritans' free media advice team (mediaadvice@samaritans.org) before release.

**Status (placeholder).** The stems, heartbeat, nursery rhymes, wind, creaks, pad and the meadow's guitar payoff below are all implemented as sounds synthesised in code, driven by one pure mix function (`src/audio/mix.ts`). Real recordings replace them without changing the rules. See `docs/audio-plan.md`. Voices still need real recordings (`docs/voice-recording-kit.md`).

**Music stems**

1. Low drone (always on in the forest).
2. Heartbeat, rising with Distress (see Heartbeat below).
3. Dissonant high strings or bowed texture, top of Distress; removed by the rabbit.
4. Fragile melodic layer: enters with Light.
5. Field theme: warm, open, separate track crossfaded at the exit.

You could record these yourself: sustained, heavily processed ambient guitar (e-bow, reverse delay, long reverb) suits stems 1, 3 and 4 well, and makes the music fully yours with no licence questions.

**Heartbeat**

The heartbeat is the player's body telling them how anxious they are. It replaces the generic pulse in stem 2 and is the clearest single readout of Distress.

- Built from one recorded "lub-dub" sample triggered by a scheduler, not a loop, so the rate can change smoothly beat by beat.
- Rate follows Distress: about 62 bpm at 0, 90 at 50, 140 at 100. Gentle intensity caps it at 100 bpm.
- It gets louder, closer and more muffled as it rises, as if heard from inside the head: low-pass filter and slight sub-bass boost.
- Above Distress 80 it turns slightly irregular: an occasional early or skipped beat.
- Stillness makes it jump fastest. Following the deer slows it most visibly, so the player hears treatment working.
- It slows to resting at the forest edge, and in the field it fades almost to silence.
- Optional haptics: a pulse on each beat on gamepads and on Android phones that support vibration (iOS Safari does not). Off by default, with its own toggle.
- Its own volume slider. A pounding heartbeat can itself trigger panic in some players, so it must be adjustable separately from everything else.

**Discordant nursery rhymes**

Fragments of familiar childhood tunes drift through the forest, slightly wrong. They make the dread uncanny rather than horror-loud, and they pay off at the end.

- Use only traditional, public-domain tunes, led by Ring a Ring o' Roses and Here We Go Round the Mulberry Bush, plus Oranges and Lemons, Twinkle Twinkle Little Star and Lavender's Blue. The melodies are free to use, but existing recordings are not, so record your own (music box, toy piano, celesta patch or guitar harmonics).
- They are placed in the world like voices: spatial, often behind the player, sometimes from a fixed spot that falls silent as you approach.
- No sung children's voices. Instrumental or adult humming only. It avoids recording minors and keeps the tone unsettling rather than horror-film.

**Sound palette: old wind-up carousels and clockwork toys**

- **Music boxes:** thin, metallic comb tones. Buy a DIY paper-strip music box, punch the tunes yourself and record it: the arrangement and the recording are then entirely yours.
- **Carousel organ / calliope:** the wheezy fairground band-organ sound for the louder moments. Record a real one if you can find one at a fair or museum, or use a sampled instrument after checking its licence allows use in a published game.
- **Clockwork:** winding-key ratchets, ticking springs, a mechanism catching and slipping. Freesound has CC0 recordings of these.
- **Carousel mechanics:** creaking poles, a slow rotating rumble, a distant ride passing behind the trees with a slight Doppler pitch shift.

**How the mechanism misbehaves (signature effects)**

- **Winding down:** tempo and pitch sag together until the tune stalls mid-phrase, then a sudden wind-up click and it starts again too fast.
- **Overwound:** a fragment loops on the same two bars, like a stuck cylinder.
- **Wrong-key clash:** the music box plays a semitone off the drone underneath.
- **Circling:** a carousel tune slowly orbits the player at a fixed distance. This echoes "round and round": the player is going in circles too.

At the ending, the same Mulberry Bush or Ring a Ring o' Roses tune returns on a properly wound music box and then acoustic guitar, in tune and steady.

| Distress | What the rhymes do |
| --- | --- |
| 0–30 | Silent, or one faint music-box phrase in the distance, almost in tune |
| 30–60 | Phrases repeat and stall; pitch wobbles like a worn tape; it clashes with the drone's key |
| 60–85 | Two different rhymes at once in different keys; music box winds down mid-phrase; reversed fragments |
| 85–100 | Several fragments overlapping the voices, slowed and pitched down; heartbeat cuts across the tempo |

**The payoff.** When the rabbit is followed, the rhyme fragments slowly drift back into tune. In the field, one of the same tunes returns, complete, in tune and warm, played on acoustic guitar. The player recognises it, and the thing that frightened them in the forest becomes a comfort.

**Voice recording spec (if you provide voices)**

- 4–6 different voices, including at least one close to the player's own register, whispered. Mixed genders and ages.
- 60–100 lines in total, each 1–4 s, 2–3 takes each (normal, quiet, whispered).
- 48 kHz, 24-bit mono WAV, dry, no reverb or music, 0.5 s of silence at each end. Spatial processing is done in-game.
- File naming: `voice-<speaker>-<theme>-<intensity>-<nn>.wav` (e.g. `voice-b-doubt-2-07.wav`). The build script reads the tags from the name.
- Each voice actor signs a short release covering use in the project.

**Delivery formats.** Encode to Opus in OGG with an AAC (.m4a) fallback for older iOS Safari; the audio engine accepts a list of sources and picks the first the browser can play. Voices are short, so load them fully; music stems and ambience stream.

**Mobile limits.** HRTF panning costs CPU. Cap simultaneous HRTF sources at 6 on mobile (12 on desktop) and drop any extra to cheaper equal-power panning. The cap is shared by everything spatial, so sources get HRTF in priority order: nearest voices, then guides, then nursery rhymes, then ambience. Phones also cap voices at **4 at once**, whatever the intensity, so the voices never crowd out the heartbeat, guides and rhymes on a small speaker or a slower CPU. That leaves 2 HRTF slots for guides and rhymes, and one of them is always reserved for a guide, because players must be able to find guides by ear. Audio can only start after a tap, so the start button doubles as the audio unlock.

## Controls, platforms and accessibility

**Design rule: assume the player has never played a video game.** The audience is parents, teachers, colleagues and employers. Every control, default and word on screen is chosen for someone who has never used a joystick or mouse-look. Game-style controls are an option for those who want them, never the default.

One build runs on desktop and mobile browsers, with input chosen automatically and switchable in settings.

| Action | Desktop (default: Simple) | Mobile (default: Simple, one thumb) | Gamepad |
| --- | --- | --- | --- |
| Walk | Up arrow or W | Touch and hold anywhere | Left stick |
| Turn | Left / right arrows or A / D; or drag with the mouse | Slide thumb left or right while holding | Left stick (left / right) |
| Look up and down | Drag with the mouse; the view drifts back to level on its own | Not needed; the view stays level | Right stick |
| Run | Hold Shift | Slide thumb up while holding | Right trigger |
| Pause | Esc, or the on-screen button | Always-visible button, top left | Start |
| Eject | On-screen button, or from Pause | Always-visible button, top right | From Pause |

**Game-style controls** (settings, off by default): WASD to walk and side-step with mouse-look (pointer lock) on desktop; two-thumb floating joystick and drag-to-look on mobile. With pointer lock on, releasing it opens Pause, because browsers use the first Esc to release the lock.

**Why these defaults**

- **Turning, not side-stepping.** Non-gamers expect left and right to turn, like steering. Side-stepping plus a separate look control is the main thing that makes first-person games feel impossible to newcomers.
- **No pointer lock by default.** A disappearing mouse cursor confuses people and makes them feel trapped, which is the wrong kind of discomfort. Mouse drag-to-look keeps the cursor visible.
- **The view levels itself.** Newcomers often end up staring at the ground or the sky without knowing why. When the player isn't looking up or down, the view drifts back to the horizon over about 2 s. On mobile Simple controls there is no vertical look at all.
- **One thumb on phones.** Hold to walk, slide sideways to turn (the further the slide from where the thumb landed, the faster the turn, reaching full speed after a slide of about 18% of the screen width), slide up to run. Playtest note: Babylon's default touch look was far too slow for this, so turning is a slide-to-steer control with a top speed of 150° a second. It works one-handed, needs no aiming of thumbs at on-screen circles, and nothing is lost in a slow walk.
- **No getting stuck.** Players slide smoothly around tree trunks instead of stopping dead, and trees are spaced so the player is never boxed in.
- **Generous guides.** Assisted follow is on by default: guides wait longer and stay closer. Guides still never come to the player or call them; following remains a choice.
- **No gaming words on screen.** "Turning speed", not "sensitivity"; "field of view" spelled out with a picture; no "HUD", "FOV", "respawn" or "level".

**Target platforms:** latest two versions of Chrome, Edge, Firefox and Safari on desktop; Safari on iOS 16+; Chrome on Android 10+. WebGL2 is the baseline; WebGPU is used where available.

**Phones: landscape**

- **Landscape only.** A wide view matters here: guides first appear at the edge of vision, and voices are "beside" and "behind" you, which a narrow upright view would undermine. Non-gamers already turn their phone sideways for video, so the request is familiar. Browsers can't reliably lock orientation (iOS Safari can't at all), so whenever the phone is upright the experience pauses and shows a calm card with a simple picture: "Turn your phone sideways to continue." Installed as a home-screen app (PWA), the manifest requests landscape and hides the browser bars.
- **Screen furniture:** only Pause (top left) and Eject (top right), at least 44 px, labelled with words as well as icons, inside the notch-safe area, and ignored by walking and turning touches. Nothing else on screen.
- **Optional tilt to look**, off by default. iOS needs a permission tap, so it is turned on from settings, never asked for mid-play.
- **Settings:** turning speed, controls style (Simple / Game-style), swap sides for left-handed players (Game-style), invert up-down look (Game-style).
- **Haptics** (Android only, off by default): see Heartbeat.

**Learning the controls.** After the content note, a 10-second card shows the controls for the device in front of them, with a short silent animation of a thumb or hand and one line of text ("Hold to walk. Slide to turn."). The first 20 seconds in the forest are calm and nature-only, so people learn by walking. If the player hasn't moved after 10 s, the same line fades in once at the bottom of the screen.

**Accessibility**

- **Intensity** (Gentle / Standard / Full): full detail in Responsible design: Intensity settings.
- **Subtitles** for voices, off by default (they break the effect) but available, with a direction indicator so deaf and hard-of-hearing players get the "always behind you" mechanic.
- **Separate volume sliders** for voices, music and ambience.
- **Mono audio** option, with a visual cue for voice direction.
- **Reduce motion:** turns off blur, grain, sway and head bob.
- **Photosensitivity:** no flashing; all light changes ramp over at least 1 s. Grain and static are the riskiest effects: keep static at the edges, slow (about 8 Hz) and low contrast, and run screen captures at every intensity through a photosensitivity analyser such as the free [PEAT](https://trace.umd.edu/peat/) tool before release. Reduce motion turns both off.
- **Colour:** guides are recognisable by shape and motion, not only by glow colour.
- **Assisted follow** (on by default, can be turned off): guides wait longer and stay closer.
- Short session (about 5 min of forest, then the meadow) and an auto-save of progress through phases, so players can stop and return.

## Technology stack

**Decision: Babylon.js 9, written in TypeScript and built with Vite.** Babylon is a full, free, Apache-2.0 game engine for the browser, maintained by Microsoft, and it already contains almost every system this game needs. That fits the "don't reinvent the wheel" brief better than assembling a renderer and half a dozen add-on libraries.

Why Babylon wins for this project specifically:

- **Spatial audio is built in.** The audio engine was rebuilt in [8.0](https://blogs.windows.com/windowsdeveloper/?p=57382) and refined again in [9.0](https://blogs.windows.com/windowsdeveloper/2026/04/02/part-3-babylon-js-9-0-openpbr-and-additional-engine-updates/). It supports HRTF panning, sounds attached to moving objects, audio buses and parameter ramps, which is exactly the voice system above.
- **Post-processing is built in.** The default rendering pipeline gives depth of field, blur, vignette, grain, colour grading and chromatic aberration, all adjustable every frame from the Distress value. 9.0 also adds [volumetric lighting](https://blogs.windows.com/blog/2026/03/26/announcing-babylon-js-9-0/) for light shafts in the Light phase on desktop.
- **Large forests run well.** Thin instances draw thousands of trees in one draw call, which matters most on phones, where draw calls are the usual bottleneck.
- **Tooling.** The browser Inspector, Playground and node material editor let you tune fog, glow shaders and audio live.
- **Both WebGL2 and WebGPU** from one codebase.

**Alternatives considered**

| Option | Verdict | Reason |
| --- | --- | --- |
| Three.js (+ React Three Fiber, drei, postprocessing) | Strong runner-up | Largest ecosystem and smallest bundle, but it's a renderer, not an engine: audio, post-processing, input and collision all come from separate libraries you have to wire together. Choose it if bundle size becomes critical. |
| PlayCanvas | Viable | Excellent mobile performance and a visual editor, but the editor is a hosted cloud service, and its free tier makes projects public. |
| Unity WebGL / Godot web export | Rejected | Heavy downloads (often 20 MB+), slow start on phones, weaker iOS Safari support. |

**Full stack**

| Purpose | Tool | Licence |
| --- | --- | --- |
| Engine, rendering, audio, post-FX, collisions | [Babylon.js](https://www.babylonjs.com) `@babylonjs/core` (ES modules, tree-shaken) | Apache 2.0 |
| Model loading | `@babylonjs/loaders` (glTF / GLB) | Apache 2.0 |
| Build and dev server | Vite + TypeScript | MIT |
| Mobile joystick | nipplejs | MIT |
| Debug tuning panel (dev only) | Tweakpane | MIT |
| Asset compression | glTF-Transform (Meshopt geometry, KTX2 textures) | MIT |
| Audio encoding | ffmpeg (Opus + AAC) | LGPL tool, not shipped |
| Offline / installable (useful for schools) | vite-plugin-pwa | MIT |
| Hosting | Any static host: Cloudflare Pages, Netlify or GitHub Pages | Free tiers |

**Not needed:** a physics engine. Player-versus-tree collision is just circles on a flat plane, and Babylon's built-in collision handles it. Adding Havok would mean an extra WebAssembly download for no benefit.

## Asset sourcing and licensing

Prefer CC0 (public domain) everywhere, so there are no credit or share-alike obligations. Where a CC-BY asset is used, record it in `CREDITS.md` and on the credits screen. Avoid CC-BY-SA and CC-BY-NC: share-alike forces your project's licence and non-commercial blocks future charity or sponsored use.

| Need | Source | Licence | Notes |
| --- | --- | --- | --- |
| Trees, ferns, rocks, logs, grass, flowers | [Quaternius](https://quaternius.com) nature packs; [Kenney](https://kenney.nl) Nature Kit | CC0 | Low-poly, consistent style, GLB/FBX |
| Ground and bark textures, sky HDRIs | [Poly Haven](https://polyhaven.com), [ambientCG](https://ambientcg.com) | CC0 | Down-sample to 512–1024 px for mobile |
| Deer | [OpenGameArt rigged, animated doe](https://opengameart.org/node/51583) | CC0 | Ships as .blend / FBX: convert to GLB in Blender |
| Rabbit, third guide | Search the OpenGameArt "3d Animals under CC0" collection and Quaternius animal packs; fallback is a simple model made in Blender | CC0 | Ethereal shader means the model can be simple |
| Ambience (wind, creaks, footsteps, birds) | [Freesound](https://freesound.org) filtered to CC0; [Sonniss GDC bundles](https://sonniss.com/gameaudiogdc) | CC0 / royalty-free | Sonniss is not open source but is free for commercial use; check its licence text |
| Music stems | Your own recordings (recommended), or CC0 tracks from Freesound / OpenGameArt | Yours / CC0 | Stems must share key and tempo |
| Voices | Recorded by you and volunteers (see Audio design spec) | Yours, with releases | Avoid AI voice clones of real people |
| Font | An open-licence typeface such as Inter or Atkinson Hyperlegible | SIL OFL | Atkinson is designed for low-vision readability |

**Rules for the asset log:** every file gets a row in `CREDITS.md` with source URL, author, licence, date downloaded, and any changes made. Do this from day one; it is very hard to reconstruct later.

## Architecture

Every system either feeds the state model or reads from it, and nothing else talks sideways. That keeps the game easy to tune: change a rate in `tuning.json` and every sight and sound follows.

&#91;embedded content: game systems · 3 inputs, 1 state model, 3 outputs\]

The one exception is the gaze check: the player controller asks the audio director where the voice emitters are, so it can tell when the player is chasing one.

**Project layout**

```text
the-forest/
  public/
    models/        GLB files (compressed)
    audio/voices/  voice-<speaker>-<theme>-<intensity>-<nn>.ogg / .m4a
    audio/music/   stem-1-drone … stem-5-field
    audio/amb/     wind, creaks, birds, footsteps
  src/
    main.ts           engine boot, scene loading, audio unlock
    state/            StateModel, tuning.json, intensity presets
    player/           controller, input adapters, gaze check
    guides/           Guide base class, rabbit, deer, support
    audio/            AudioDirector, VoiceSpawner, MusicStems, buses
    visual/           VisualDirector, glow material, post-FX
    world/            TileStreamer, scatter, edge and field scenes
    ui/               title, content note, pause, settings, support page
  tools/              encode-audio.sh, compress-models.mjs
  CREDITS.md
```

**Scenes.** Three: Title (content note, settings, headphone check), Forest (the main game), Field (ending, credits, support page). The Field loads in the background once Light passes 50, so the transition is seamless.

## Performance budget

The target is a steady 30 fps on a mid-range phone from about 2021 (for example an iPhone 12 or Pixel 5) and 60 fps on desktop, with the first playable frame in under 10 s on 4G.

| Item | Mobile | Desktop |
| --- | --- | --- |
| Frame rate | 30 fps steady | 60 fps |
| Draw calls | < 60 | < 150 |
| Triangles on screen | < 150k | < 600k |
| Trees visible | \~400 (thin instances, 2 LOD meshes) | \~1,500 |
| Texture size | 512–1024 px, KTX2 | up to 2048 px |
| Post-FX | Fog, vignette, simple blur, grain | Adds depth of field, light shafts |
| Simultaneous HRTF voices | 6 | 12 |
| Initial download | < 15 MB | < 15 MB |
| Total download incl. streamed audio | < 40 MB | < 40 MB |

**How we stay inside it**

- Quality tiers (Low / Medium / High) chosen at start from a 3-second benchmark, adjustable in settings.
- Fog does double duty: it is the mood, and it hides the short draw distance.
- Babylon's scene optimiser drops quality automatically if fps falls below target for 5 s.
- Hardware scaling: render at 0.7× resolution on phones with very high pixel density.
- Test on real devices weekly from the first prototype, not at the end.

## Milestones

Build the voice mechanic first: if walking through fog with voices behind you doesn't already feel unsettling in week 2, no amount of art will fix it. Durations assume one developer part-time (about 10 hours a week).

| # | Milestone | Duration | Done when |
| --- | --- | --- | --- |
| 1 | Audio prototype | 2 weeks | Grey-box forest, WASD walk, 10 placeholder voice lines that stay behind you and dodge your gaze. Tested with headphones on 3 people. |
| 2 | Core loop | 3 weeks | State model, stillness blur, running, one guide (deer) that lowers Distress. Tuning panel works. Runs on one phone. |
| 3 | All guides and ending (done) | 3 weeks | Rabbit, deer, support guide; exit logic; field scene; end card. Whole game playable start to finish with placeholder art. |
| 4 | Art and music pass | 4 weeks | Real trees, ground, guide models and glow; music stems; ambience; final lighting. |
| 5 | Voices and safety | 2 weeks (code built; recordings replaced by generated voices by decision; review and verification still open) | Final voice recordings in; content note, pause, intensity, support page, subtitles, settings. Script reviewed by clinician and lived-experience readers. |
| 6 | Mobile and performance | 2 weeks (touch controls, step-down quality governor and offline play built; real-phone budget test and iOS audio still open) | Touch controls, quality tiers, budget met on target phones, iOS audio unlock tested. |
| 7 | Playtest and release | 2 weeks | 10+ playtesters including people with lived experience; feedback acted on; hosted publicly; credits complete. |

Total: about 18 weeks part-time.

## Open questions

- [x] Which animal is which? Decided: rabbit = medication, deer = therapy, fox = friends and family.
- [ ] Final name. Options: The Forest, Undergrowth, Follow the Light, The Way Out.
- [x] Voices: decided to stay with generated voices for now (Kokoro, `tools/make-whispers.py`); real recordings or a hosted generator can replace them later with the same file names.
- [ ] Will you compose the music stems yourself?
- [ ] **Release blocker:** which clinician and which lived-experience group will review the voice script (now 75 lines, 58 of them not yet reviewed) and the anxiety-only end message (OCD-UK, Mind, a local NHS talking-therapies service)?
- [ ] Confirm the licence position of the supplied audio (Good Times version, woodland files, ElevenLabs free-plan terms, Pixabay track pages) and whether the title attribution should stay in the browser title.
- [ ] Should following a guide need an explicit moment of choosing (a pause before a guide starts to lead)?
- [ ] Is a schools or workplace version with a facilitator guide in scope for v1, or later?
- [ ] Should the end card link to a charity partner page, and is the game free for everyone?
- [x] Analytics: decided privacy-friendly counts only (started, ejected, finished, rough time), no personal data, no cookies, no identifiers, off unless an endpoint is configured, Do Not Track respected.
- [x] Credit: decided to credit both Andrzej Marczewski and Olivia (credits page). Still open: whether Olivia would like to be involved in testing or voices.
- [ ] Reuse the film's spoken lines as a starting script for the voices?
- [x] The "go kill yourself" line: decided to drop it (it is not in the voice bank, and `CLAUDE.md` rule 5 forbids suicide content).

## Build status (10 Nov 2026)

What the code does today against this document. "Open" items need a person or a device, not more code.

| Area | State |
| --- | --- |
| Distress, Light, harmony, exit rule, guides in order, journey test | Built and tested (20 s orientation, then the dread builds; the forest is about 2:40 to 2:55 for a steady follower, then the meadow) |
| Content note, intensity (Gentle, Standard, Full, Custom), silent preview, Not today | Built |
| Eject, Pause (300 ms fade), go to the light, gentle check-in, auto-ease | Built |
| Aftercare, country help, under-18 toggle, resume after an unfinished session | Built |
| Settings: volumes, mono, subtitles with direction, reduce motion, turning speed, field of view, assisted follow | Built |
| Simple controls (keyboard and mouse, one thumb), landscape card, controls card | Built |
| Voices (generated), music and ambience (synthesised plus recorded effects, woodland beds and the meadow recording), meadow sound | Built; real voice recordings are not planned for now; sounds still wanted are in `docs/sound-wishlist.md` |
| Meadow life: butterflies, birds, and the animals playing once you choose to stay | Built |
| Forest and meadow look, three premade animals, wind, shadows, light shafts, post-processing | Built |
| Offline play (service worker and manifest), analytics (counts only), credits | Built |
| Anxiety-only mode (about three minutes, fades to a message and the help page) | Built |
| Setup script for a new machine (`tools/setup.mjs`) | Built |
| Game-style controls, gamepad, tilt to look, haptics, swap sides | Not built (opt-in extras) |
| Start-up quality benchmark with Low, Medium and High tiers | Not built (a step-down governor exists) |
| HDRI sky, optimised tree models, breathing, "sound closing in" | Not built |
| Real-phone test (frame rate, draw calls, iOS audio), photosensitivity (PEAT) pass | Open (needs a device and the tool) |
| Clinical and lived-experience review of the voice lines; helpline numbers checked against official sources | Open (needs people) |
| Facilitator guide for schools, final name, charity link | Open (owner decisions) |

## Distress is the measure (sixteenth round)

Everything that should *trigger* something is now a function of Distress alone. The dread starts at 12 and climbs about 1.1 a second while the player walks alone (Standard; Gentle half as fast, Full a quarter faster), so by the time the fox appears they are well up (superseded: the fox now waits for Distress 70). Walking after a guide holds the climb off and eases it (0.4 a second for each guide followed, the deer's effect building on top), and the way out opens when Distress has come down to 5 and stayed there 8 s with every guide followed at least once. A steady follower is out in about 1:45 (then about 45 s to the meadow); a player who ignores the guides is never let out. The way the guides lead is no longer straight: it bends in slow S-curves (a turning circle of 12 m or more, so it can always be followed) until the way out opens, when it runs straight into the meadow. Light and harmony remain, but only to colour the world (fog, grade, pad, how tightly the guides walk together); nothing is triggered by them. They could be folded into Distress later.

**How the help works (seventeenth round, after a phone playtest).** Each guide followed takes 0.7 off Distress a second, but no one guide can cure it: with one the lowest Distress can reach is 38, with two 16, and only following all three takes it to nothing. A guide still counts for 6 s after you last followed it, so with the guides spread apart you can keep with all three by moving between them. If you follow fewer than have arrived, Distress creeps back up (0.5 a second) to what the ones you still follow can hold; lose them all and it climbs at the walking rate, as at the start. Standing still with a guide near is a little less alarming than standing alone (0.4 of the usual climb). The numbers live in `guides.relief` in `tuning.json`.

**Pacing (nineteenth round; superseded by the current requirements table: first guide at Distress 70, rabbit and deer after 14 s and 18 s of following).** The fastest run (a steady follower) is about three minutes from the first step to the meadow, on purpose: the player has to feel the anxiety, not only the relief. The fox appears at 45 s (Distress about 60 on Standard); the rabbit arrives after 20 s of following the fox and the deer after 25 s of following the rabbit; each guide takes 0.5 off Distress a second; the way out opens about 2:10 in, then about 45 s of walking to the meadow. Someone who follows badly takes longer, and someone who ignores the guides is never let out. These are `guideFirstAppearSeconds` in `state/intensity.ts` and `guides.intro` and `guides.relief` in `tuning.json`.

**The meadow and the guides' manners (twentieth round).** The player's eye is 1.62 m above the ground (5 ft 8 in; was 1.7 m, see "In proportion to the player"); the grass averages about 0.5 m, flowers stand 0.2 to 0.8 m. There are three flower shapes from the Low Poly Nature Pack in seven colours, each on a stem. The light is a warm golden afternoon over green grass. The guides always keep at least 5 m between the first two, never stand in a line, each drifts in its own rhythm, and step back if the player comes within 2.4 m.

## Restraint: used, not overused (twenty-first round)

Every one-off distress effect (a nursery rhyme, a creak, a sound behind you, the forest going quiet, a presence at the edge of the view) is rationed by one pacer: nothing in the first 25 seconds; at least 18 to 48 seconds between any two (closer together as Distress rises); a longer wait before the same kind returns; never the same kind twice in a row. For a player who is following two guides everything is spaced more than twice as far apart, and with all three the sense of being watched is gone entirely. Gentler intensities space things further still. The always-on disturbances (blur, colour fringing, a faint sway, edge static) rise and fall in slow waves instead of sitting at one level. In a ten-minute run at the worst of it the effects total roughly 8 to 33 (the cap is one every 18 s); the sense of being watched specifically is a handful.

**The feeling of being watched.** Three rare effects, all ambiguous, none a figure or a pursuer: a small sound (a leaf, a twig) a few metres off outside your view, which stops the instant you turn to it; the forest holding its breath for about five seconds; and a shadowy figure standing in the distance among the trees, off to one side, which vanishes as soon as you turn towards it, so you can never look at it properly. (It replaced, on 2026-11-11 at the owner's request, a soft smudge pinned to the edge of the view that nobody noticed. It is a figure now, but it still never moves, never approaches and has no face.) Subtitles describe them with a direction ("a twig snaps, behind you"). A faint echo of the player's own footsteps was considered and left out (too close to being followed).

## Anxiety-only mode and pacing (twenty-second round)

- **Anxiety-only mode.** A title choice, "Only the anxiety". No guides, no way out, no relief. After about three minutes the screen fades over 9 s to a very dark panel (95%, never fully black, so Pause and Eject stay visible) with a message that anxiety affects people every day, and "See what can help", which goes to the aftercare and help page (with copy that does not mention animals), or "Back to the start". Sound fades with it.
- **Time to feel it first.** The first guide waits for Distress to reach about 70 (at least the intensity's minimum wait, at most 75 s), so there is a real stretch of dread before any relief. Open: the whole run is now about 3:20 for a steady follower, not three minutes.
- **Portrait.** Phones are landscape only; the edge static sizes to the screen orientation so it is not stretched if shown in portrait.
- **Voice lines.** 18 repeat too often over three minutes; about 30 drafted extras are in `docs/voice-lines-draft.md`, unshipped until reviewed.
- Trigger table: `docs/triggers.md`.

## The orientation seconds, the build, and the sound (twenty-third to twenty-seventh rounds)

**Orientation.** The first 20 seconds are for finding your feet: only nature sounds (wind, a night-forest bed, now and then a bird, your own footsteps, easing in over 8 seconds), Distress held at its start (12), and no one-off effect of any kind (the pacer stays quiet until 40 seconds). Then the fear elements arrive and build over about 25 seconds: the low drone and the deeper bed under it, the strings, the whispers and rhymes and creaks, and, later and slower still, the heartbeat; Distress starts to climb. Everything is capped by the intensity as before. The numbers are `orientation` in `tuning.json`.

**The guides come when the dread has built.** The first guide (the fox) appears once Distress reaches about 70, no sooner than the intensity's minimum wait and no later than 95 seconds, so on Standard the player has between 60 and 90 seconds of building dread before any help. A steady follower is at the way out at about 2:40 to 2:55 and in the meadow about 40 seconds later. The player has to choose to follow: following means walking after a guide, and a guide never moves towards the player or calls them. (Open: whether following should also need an explicit moment of choosing, such as a pause before a guide starts to lead.)

**Sound, as it is now.**
- Forest: recorded night bed, wind and a creak; the drone is a recorded woodland loop (supplied by the owner, source to be confirmed) with a second, deeper loop that rises with Distress; the heartbeat is recorded and quieter than before (calm 0.18, peak 0.6 of full); whispers are generated; guide chimes are soft rounded tones, quieter, every 6 seconds and spaced further as the guides come into step, and they stop in the meadow.
- The pad swells and almost disappears on a 34-second cycle (deeper in the meadow), so it never sits still.
- The meadow: the recording "Good Times" by Alex-Productions (CC BY, version to be confirmed), loaded when the way out opens and blended in from the edge of the forest over about a minute while the forest sounds fall away, with the birds. No nursery rhymes, no heartbeat, no creaks and no whispers in the meadow. The synthesised guitar is only a fallback.
- Settings sliders play a short sample when let go (the experience is silent while Settings is open from Pause).
- Audio that cannot be fetched as a file on a host falls back to a base64 text copy (the preview page needs it); the AudioContext uses a larger "playback" buffer to reduce pops on phones.
- The sound still needed is listed, with lengths and loop needs, in `docs/sound-wishlist.md`.

**The sense of being watched** now gets first call at a free slot (rhymes and creaks wait 1.5 times as long), fires 30% to 70% of its checks depending on Distress, the sound behind is louder and the edge presence stronger. At the worst of it that is up to about one every 45 seconds, never with all three guides followed and never in the meadow.

**Setting up another machine.** `tools/setup.mjs` (`npm run setup`, `npm run setup:fix`) checks that every asset group is present, installs packages and generates what can be generated; `docs/laptop-setup.md` lists what is not in the repository.

## Supplied audio and review fixes (10 November 2026)

See `docs/sound-wishlist.md` for the new normalised audio inventory and the confirmed free-plan status of the ElevenLabs effects. Two supplied Pixabay guitar/piano recordings extend the meadow music after Good Times with crossfades, loaded only when needed. Separate footsteps and bird calls, wind, dark strings and meadow ambience are wired to replace synthesis for the owner-confirmed non-commercial release, with elevenlabs.io title attribution. Breathing, swallowing/clothing and high ringing are prepared only, with no new mechanics enabled. The runtime voice bank was later extended to 81 lines (see below).

All eight findings in `docs/review-2026-11-10.md` now have implementation fixes and regression coverage where applicable. Continue restores the saved phase rather than exact coordinates; the Pause safety skip directly opens the edge; intensity changes fade/stop forbidden and excess voices on the audio clock.

## Watcher: a glimpse, then space (10 November 2026)

The presence should be subtle but noticeable, and infrequent enough to retain its impact. The peripheral smudge now fades in over 2.2 s, holds 2–3 s and fades out over 1.8 s: six to seven seconds total. It is smaller and softer, slightly further inside the view so it can register, still without a face or limbs. Gentle halves the visual opacity and behind-sound level; Reduce motion suppresses the visual.

All watcher variants share a random 60–90 s rest, growing by 15 s after each recurrence up to a 150 s base cap, extended further for lower Distress, following guides and Gentle. Full never shortens that minute minimum. Watcher kinds do not repeat consecutively. The shared one-off pacer now spaces all effects by 70 s when calm to 32 s at peak before intensity/help scaling; rhymes and creaks wait 1.5 times that gap. After the visual presence, it protects 55 s from onset at Standard from any competing one-off effect. No new effects were added; a directional visual subtitle was added. These values replace earlier watcher pacing descriptions and still need a visual playtest for noticeability.

## Whisper intelligibility and real-clip overlap (10 November 2026)

Playtesting found the voices too distant and sequential. The six-metre inverse-distance gain was 0.25 before the voice bus ceiling, dry/echo mix and source level; it is now 0.8 (reference distance 3 m, rolloff 0.25), while the original HRTF bearings and near/shoulder placement remain. The direct words stay stronger than their echo. Voice-bus intensity ceilings, allowed themes and phone count limits still apply.

The loader removes the dry recording's leading/trailing padding, preserving 30 ms before and 80 ms after the spoken content; the wet take loses the same leading offset so its echo remains aligned and its tail survives. Durations therefore represent actual spoken phrases. When Distress reaches 35 and more than one voice is wanted, the scheduler packs starts to fit the real phrase duration and wanted count (0.85 fill factor), rather than relying only on a gap that left short phrases sequential. Early low-Distress lines remain sparse. Forest beds ease to half level under audible active voices and recover over 1.5 s; voices at zero volume do not duck them. Meadow music is unaffected.

Regression tests reproduce the previous 0.25 distance gain and absence of Gentle overlap with 1.1 s phrases. Tests also cover silence trimming, echo alignment, voice ceilings and theme/count caps. The subjective mix still needs listening on headphones and phone speakers.

## Kokoro regeneration workspace (10 November 2026)

The extra voice drafts are consolidated in `docs/voice-lines-draft.json` and its readable Markdown table: 63 distinct extras, with the conflicting “You're a burden” line removed. These remain review drafts. The recording kit links to that canonical bank instead of carrying a different list. (Superseded by the next section: the runtime bank is now 81 lines.)

`npm run voices:setup` prepares the ignored `_kokoro/` environment and models; `voices:generate` regenerates the current bank, while `voices:preview` generates the extra drafts only into `_kokoro/preview`. `voices:test` runs the DSP and CLI regression tests. The generator stages output until rendering succeeds, preserves unrelated manifest entries on `--only`, and records source/model/generator hashes and dependency versions per generated line. See `docs/kokoro-regeneration.md`.

## Additional whispers integrated (10 November 2026, owner request)

All 63 generated extras are integrated with the original 18: 81 runtime lines, each with dry/echo takes in Opus and AAC (324 files). Runtime IDs use the existing theme-level-number convention; the preview-to-runtime mapping is in `docs/voice-lines-draft.md`. Regeneration now uses the full 81-line runtime bank. Local previews keep their separate stable preview IDs. Panic is supported as a Full-only theme, with its five lines gated to level 3 at peak Distress; Gentle and Standard do not select them. Clinical and lived-experience review remains outstanding.

## Intensity, the watcher and voice placement (10 November 2026, owner playtest)

- **British voices.** The whispers are regenerated with three British Kokoro voices (two women, one man) and British phonemes; before, the stack was American.
- **Full is scarier.** Whispers begin to overlap at Distress 60 on Gentle, 42 on Standard and 25 on Full (`voiceOverlapFromDistress` in `intensity.ts`); the heartbeat's presence scales with the intensity's bpm cap (0.7 on Gentle to 1.6 on Full); the gap between one-off effects is 55 s calm to 24 s at the peak (before the intensity stretch).
- **The watcher must be seen.** The presence at the edge of the view is now a cold pale grey (it vanished as near-black in a dark forest), more opaque (0.8) and stays 4 to 6 s; its first appearance is never the forest going quiet; rests are 40 to 60 s growing by 10 s.
- **Voice placement.** Voices are placed over a wider arc (70 to 290 degrees from the player's facing, so including both sides, not only behind). Measured in a browser, the echo layer pans hard left or right and the dry layer a few dB, so placement is audible on headphones, much less on a phone speaker.
- Volume changes made earlier the same day (louder footsteps, deeper ducking, quieter night bed and wind) were reverted at the owner's request.

## Explore (12 November 2026, owner request)

A third choice on the title screen, "Explore the forest": the same forest by day, to wander in, with nothing frightening in it. It is the first stage of a larger idea (ruins, totems and buildings to find, and things to read about different mental health conditions); only this first stage is built.

- **Daytime only.** The owner ruled out night: a forest at night is frightening. The forest is lit by the sun, with a pale green-grey haze about 85 m off, gently coloured and never dimmed by the brightness setting (`explore.visual`, the `day` input to `visualParams`).
- **Nothing frightening.** Distress is held at 0 and Light at 100. No voices, heartbeat, drone, strings, night bed, rhymes or creaks (the `day` input to `atmosphereMix`), no watcher or apparition, no guides, no blur, vignette, fringing, sway or static. No intensity choice (hidden on the title and in Pause), no "Go to the light", no worst-fear card.
- **Music.** The meadow's happy playlist plays from the start, fading in over the usual hope ramp; forest birds about every 6 s, the full chorus in the meadow.
- **The map.** The player starts in the middle. The forest is a disc of radius 500 m (`explore.forestRadius`), thinning into the meadow at its edge in every direction (`world/explore.ts`, using the same thinning and meadow rules as the journey's way out). A simulated walker picking its way round the trunks reaches the meadow in 4.5 to 5.75 minutes in every direction tested (`world/explore.test.ts`). From the meadow the forest's edge is a far tree line (`exploreTreeLine`). Each visit uses a new seed, so the trees and undergrowth are different every time.
- **Vegetation.** Two new broadleaf trees, oak (short, stout, wide crown) and beech (tall, smooth grey bark), now also appear in the journey's forest at a small share (7% and 5%). Explore has more of them (`explore.species`) plus bushes, small brown mushroom clusters, more ferns and a little grass under the trees (`explore.cover`, `forestGrassPerTile`).
- **Animals.** A deer, a fox and a rabbit going about their lives (`world/wildlife.ts`, tested): sparse (at most two at once, one of each kind), natural colours with no glow, halo or pillar of light, so the glowing guides stay special. Each comes in out of view to the side, 20 to 32 m off, grazes and wanders; it moves off if the player comes within its shy distance and never walks towards the player; when its stay is over it walks away and fades only once out of view or far off. More kinds can be added later (`WILD_KINDS`, a model and a `kinds` entry).
- **Ending.** Eject and Pause as always; "I'm ready to finish" appears after some time in the meadow. Explore is not saved or resumed.
- **Not built yet (first pass):** ruins, totems and buildings; readable texts about mental health conditions. (Built in the third pass, below, as a first draft.)

**Explore, second pass (owner playtest, 12 November 2026).** The owner saw no animals, could not reach the meadow, found the footsteps too loud, heard a constant ominous drone, and saw no birds or blue sky.
- **The map is made at load** (`world/exploreMap.ts`, tested): from the visit's seed, before the first step, it lays out the forest's edge (a ring whose radius rises and falls between 470 and 550 m, `explore.map.edgeAmplitude`), four winding **footpaths** from a clearing at the start out into the meadow (always heading outwards, nothing growing on them, drawn as soft-edged trodden earth), and **glades** (one on each path and five more, thick with grass and wildflowers). The edge was already a real distance from the start before this; walking straight reached it in about 4.7 minutes in a check with the real movement code. What was missing was anything to steer by, so a player who turned and wandered could circle for a long time. The paths are that: follow one and it leads out. Straight out in any direction still takes 4.2 to 5.9 minutes (test).
- **Animals** now come in ahead, where the player is looking, out of the haze (deer 22 to 32 m, fox 15 to 22, rabbit 9 to 13), or grazing in a glade ahead; the first within 8 to 20 s, then every 20 to 45 s. Before, they came in to the side and out of view, and were usually behind the player by the time they could be seen.
- **Sound:** footsteps at half volume (`explore.footstepScale`); the held pad (the drone) is gone in explore, so only the wind, the birds, the footsteps and the music are heard.
- **Sky:** a blue sky with clouds and the sun over the forest, seen through the crowns (`explore.visual.skyDome`), a light blue daylight haze, and birds circling overhead, not lost in the haze.
- **Tuning panel** rebuilt per mode: the journey's controls only in the journey and anxiety-only modes; in explore, a live map (edge, paths, glades, the player and the animals), distance from the start and to the meadow, the nearest path, glade, the animals and when the next is due, and buttons to bring an animal, jump to the edge or the nearest path, or go back to the start. In every mode it shows what each sound bed is playing at now ("playing now"), to track down a sound like the drone.

**Explore, third pass (owner, 12 November 2026): things to find, more music, all three animals, stuck keys.**
- **Things to find** (`world/finds.ts`, tested; drawn by `visual/findMeshes.ts`; words in `ui/findCard.ts`): ten places in the wood, each with a short text: anxiety, panic attacks, intrusive thoughts, OCD, depression, social anxiety, health anxiety, after something terrible (post-traumatic stress), asking for help, and if someone you love is struggling (`world/findTexts.json`). **The texts are a first draft by the developer and must have clinical and lived-experience review before release.** They avoid statistics, diagnosis and methods; the depression text says that Eject leads to people to talk to. Eight kinds of object, built from simple parts (low-poly, placeholders until the owner's models arrive): a standing stone, a stone circle, a cairn, a ruined cottage (walk in through the doorway), a carved totem, a well, a bench and an open-fronted shelter (walk in). Each visit shuffles which text is on which object and where: one in each glade off the paths (found by wandering), the rest a few metres off a footpath (found by walking it); never within 45 m of the start, at least 70 m apart, always inside the forest. Their stones and walls collide like trunks. Walk up to one and its words fade in on a quiet card at the foot of the screen; walk on and they fade out. Nothing to press, nothing to collect, no count on screen, no score.
- **Animals:** the owner saw only the deer. Now the kinds take turns (the least seen comes next, so all three are met before any repeats), and the fox and the rabbit, which were lost in the ferns, come out onto a footpath ahead where there is one (open ground), a little larger and lighter-coloured than before, and stay near where they came out.
- **Music:** five more calm tracks from Pixabay (the owner's choice: three calm guitar pieces by litesaturation, two calm pieces by leberch) join the meadow and explore playlist (eight tracks); explore starts at a different track each visit.
- **Keyboard:** keys sometimes stuck (always walking or turning). The cause: held keys were recorded by the character typed, so Shift+W pressed and Shift let go first left "W" held for ever; and on a Mac no keyup comes for other keys while Cmd is held. Keys are now recorded by physical key (`HeldKeys` in `player/input.ts`, tested), everything is let go when Cmd is pressed, the window loses focus or is hidden, a right-click menu opens, or any menu or page is over the experience.
- **Premade models for the finds** (owner-supplied, 12 November 2026; CREDITS.md): two standing stones (felix stief, CC-BY), a well and a cottage (Quaternius, CC0), a roofed shelter (Kenney, CC0) and a statue (Zsky, CC-BY), which adds two kinds, **statue** and **hut**, so the ten texts now sit on ten different objects each visit. `visual/findMeshes.ts` loads them in the background, joins each into one vertex-coloured mesh (one draw call), scales it to its height, stands it on the ground and turns it to face the path (`explore.finds.models`: height, footprint, turn, optional colours and plinth); the built shape stays if a model fails. Their footprint is what collides (`footprintSolids`: an outline for the cottage, corner posts for the open shelter).
- **Assemblies** (owner, 12 November 2026): a find can be several premade models (`findPieces` in `world/finds.ts`, files in `explore.finds.files`): the **stone circle** is seven of the owner's standing stones (one tall, one fallen), the **ruin** is Quaternius wall sections broken to different heights with a doorway, the **cairn** is stacked Nature Kit stones; two new kinds use the Nature Kit: a **camp** (a tent, a cold fire ring, a log to sit on) and a ring of **columns** (some broken) round a stone block. Each find is still one mesh (one draw call). Every piece's footprint collides, except low or fallen ones. Thirteen kinds for ten texts, so each visit uses ten of them. The **shrine** (Kay Lousberg, CC0) is loaded but not placed (`explore.finds.leaveOut`): with its candles it reads as a headstone. Quaternius's bench came only as FBX, which the game cannot load; the built bench stays until a glTF copy is supplied.
- **In proportion to the player** (owner: "make the player 5 foot 8 inches tall and generate everything in proportion"): `player.heightMetres` 1.727, eyes at 93.6% (1.62 m, was 1.7). Checked in the browser against the eye line (anything at eye height sits on the screen's middle line when the view is level) and by measuring every model. Changed: the cottage 4.4 to 9.2 m to the ridge (its steep roof left a 1 m door; now walls 2.5 m and door 2.0 m) and it stands further back from the path; the deer 2.2 m to the antler tips in both modes (journey 1.9, explore 1.45 then 2.3; a red deer stag is about 1.2 m at the shoulder); the journey's rabbit 0.5 to 0.4 m; butterflies 0.7 to 0.11 m across; birds about 5.7 to 1.2 m wingtip to wingtip (buzzard size), flying lower (16 to 30 m, was 28 to 50) so they can still be seen; the tent 1.9 to 1.4 m; signposts 2.2 m with the board at eye level. Already right: trees, grass (knee to thigh), flowers, ferns, bushes, the bench (0.95 m back, seat about 0.45), the well (3 m), the shelter (3.3 m), the statue on its plinth (2.6 m), the standing stones (1.4 to 2.7 m), the fox (0.57 m to the ears) and the rabbit in explore. Not changed: the walking speed (1.8 m/s is brisk for this height; a natural 1.4 m/s would make every walk about 30% longer, including the five minutes to the meadow and the journey's timings) and the watcher figure (1.9 m: a tall person).
- **Signposts** (`signposts` in `world/finds.ts`, drawn in `visual/findMeshes.ts`; Kenney Nature Kit sign): one beside each path 11 m from the start, its board facing back to the start with an arrow pointing straight on and "To the meadow" (tuning `explore.finds.signs`), so a first-time player knows the paths lead out. Two draw calls for all of them. They collide like a thin post.
- **Bench**: Quaternius's bench (CC0, the glTF copy) replaces the built one.
- **Closing the words** (owner: "needs to be a way to easily remove the text"): a × button at the top right of the card (44 px, labelled "Close" for screen readers) and, on any device, a tap anywhere off the card (a touch let go within 0.3 s and 12 px, so holding to walk or sliding to turn never closes it). Closed words stay closed while the player is still by that find; walking away and coming back shows them again.
- **Fixes after the owner's screenshots:** the sign's words were cut off at both ends ("o the meadov"): they are now one line, an arrow then the words, sized to fit the board and centred on it; the flat bases of the premade pieces (the columns' plinths, the fire ring) flickered against the ground: every piece now stands 2.5 cm above it.
- **The cottage's foundation and the models' flat look** (owner): the cottage's stone foundation is the bottom tenth of the model, so it is now 9.6 m tall with 0.85 m sunk into the ground, leaving a 15 cm step and a door about 1.85 m above it. There are no real-time shadows (too costly on a phone), so light is baked into the finds' colours (`bakeLook` in `visual/findMeshes.ts`): faces turned from the sun darker, undersides much darker, the sides darkening towards the ground; every find is flat-shaded, a soft weathered grain (a generated greyscale texture, box-mapped at one tile per 1.6 m) breaks up the flat colours, and soft round shadows lie on the ground under every stone, wall section, post and signpost (one mesh, one draw call; not under the cottage, which stands on its foundation).
- **Photographic surfaces** (owner: yes to real textures): three Poly Haven CC0 photographs (weathered weatherboard planks, an old dressed-stone wall, mossy rock; about 200 KB together, loaded in explore only). Each face of a find picks one by its colour (brown: wood; grey: dressed stone for the ruin, the well and the cottage's foundation, natural rock for everything else; anything else, such as the tent's canvas or the well's roof tiles, keeps the generated grain). Each photograph is divided by its own average colour, so it adds grain and detail while the model's colour and the baked light still set the tone; normal maps add relief. A find is split into up to three meshes by surface (a multi-material on one mesh drew the stone photograph on the cottage's wood). Tuning: `explore.finds.surfaces` (texture, tile size in metres, bump strength). A nailed-plank texture was tried first: on the cottage its rows of nails read as brick courses.
- **Signposts overlapping** (owner screenshot: two boards through each other, "To the meadow" cut in two): where two paths leave the start close together their signs landed in the same place. Each sign now stands on the side of its path that is clear of other paths and further from other signs, and where two paths run together one sign does for both (`explore.finds.signs.minApart`, 5 m; tested over six seeds).
- **Walking into the cottage** (owner: "is there a way we can walk into the hut?"): the model's doorway was always open; what stopped the player was the collision, a box round the whole model (across the door, and out at the roof's overhang, so the walls under the eaves could be walked through from inside). Now every premade find's collision comes from its real shape once it loads (`world/slice.ts`, tested): its triangles are sliced at knee and chest height (`explore.finds.sliceHeights`, 0.45 and 1.2 m) and the outlines become small circles, so walls block exactly where they stand and openings are open. Checked by walking in with the arrow keys: through the doorway, across the stone floor, stopped by the back wall, still inside. Grass and flowers no longer grow inside the cottage, the ruin or the shelter. The model has a few hairline gaps at its corners where light shows through.
- **A brook and a waterfall** (owner: "a small stream, babbling brook and waterfall somewhere"). Made with the map at load (`world/stream.ts`, tested): it rises at a small waterfall 120 to 220 m from the start, away from every path but within 75 m of one, falls into a pool, and winds sideways across the wood towards the nearer path, then out into the meadow (about 400 to 570 m long). Wherever it crosses a footpath there is a footbridge (Kenney's; walked over between its rails); 39 forests in 40 have at least one. The falls are a rock outcrop of Kenney cliff pieces with boulders heaped round it and on top, a sheet of falling water and a ring of foam at the foot. The water is a strip of moving, slightly shiny grey-green over a band of dark wet bank (`visual/stream.ts`; the motion slows right down with reduce motion); it is shallow and does not block the player. No tree, bush, find, grass or flower grows in it; finds keep 12 m away. Sound (`audio/synth/water.ts`, made in code, tested): a babbling brook (a soft rush with many tiny rising bubbles) heard from the nearest bit of water, and the fuller rush of the falls, each fading out by 45 m (`explore.stream`). The tuning panel draws the brook in blue on the map, has "Jump to the waterfall", and shows the brook's and falls' levels in "playing now".
- **The brook's sound** (owner supplied four ElevenLabs takes of gentle water, 13 November 2026): crossfaded into one 53 s seamless loop (`public/audio/supplied/water-brook`, `tools/prepare-supplied-audio.py --water`), loaded only in explore, played from the nearest bit of the brook; the sound made in code stays as the fallback, and the falls keep the generated, fuller rush. The owner found the falls' look poor ("the water just sits on the surface"); see the assessment in the conversation of that date: the world is a flat plane with no terrain, so a stream cannot cut a bed into the ground or a fall drop into a gorge without a terrain system.
- **No waterfall; the brook cut into the floor** (owner: "remove the waterfall, have flowing water that looks like it is not raised"): the falls, their rock outcrop, the falling sheet and the falls' sound are gone; the brook now rises at a spring, a round pool with mossy stones round its far side. The world is a flat floor, so the brook is cut into it (`visual/stream.ts`): a mask over the brook's area tells the forest floor, the meadow floor and the footpaths to leave a hole there (`GroundCutPlugin`, a material plugin that skips drawing at the surface's own height); in the hole is a channel whose banks slope from the floor down to a bed half a metre below, in the floor's own material and texture (no seam) darkening as they get wet; the water lies 17 cm below the floor, dark and a little clear, with a generated ripple normal map moving downstream that catches the sun, and a faint sky sheen at a low angle. Long grass and ferns grow along the tops of both banks and round the spring (`bankPlants`), so the edges are soft. Wading through it, the eyes dip a little (not on a bridge), and steps splash (two cuts of the owner's ElevenLabs "footsteps in shallow water", `step-water-*`). The footbridges are longer (5.2 m) to span the channel. Still stylised: a real-looking stream would need a terrain system.
- **Gentler brook** (owner: a better water recording; "the water is very loud before the music starts"): the brook is now the owner's "gentle water flowing" take as a seamless 22.5 s loop, at half the volume (`explore.stream.brookVolume` 0.3), heard within 35 m, and at the start it waits 15 s and fades in over 30 s (`brookDelaySeconds`, `brookFadeInSeconds`), so the music always comes first.

**Realism pass, every mode (owner, 13 November 2026: "make sure they are as realistic as we can allow").** Almost every plant and rock had been built in code from flat-coloured shapes (cone trees, balls of leaves, flat blades, sphere rocks). They are now photographic, within the phone budget:
- **Plants are photo cards** (`visual/foliage.ts`; textures assembled by `tools/make-foliage.py` from Poly Haven CC0 plant scans): fir and spruce are tiers of drooping fir-branch sprays, pine a flat top of long-needled sprays, oak, beech and birch crowns are clumps of real leaves, grass is three crossed cards of real tufts, ferns arching real fronds, bushes domes of shrub leaves. Each keeps its old size and its tuned colour as its average (the photo's own average colour is divided out), so the journey's darkness is unchanged; the conifers' colour moved from teal to a natural dark green of the same brightness.
- **Rocks, stumps and fallen trunks are photo scans** (Poly Haven CC0, simplified from 5,000 to 100,000 triangles to 500 to 1,500 by `tools/make-scans.mjs` with glTF-Transform and meshoptimizer, a new build tool): four rocks, two stumps, a fallen trunk and a pile of dry branches, each with its own photo, scaled to the sizes the built ones had (layout and collision unchanged). The spring's stones and the cairn use the scanned rocks. The built shapes stay if a scan fails to load.
- **A real sky** in explore and the meadow (Poly Haven CC0 kloofendal_48d_partly_cloudy_puresky): blue with fair-weather clouds, its sun near the game's.
- **Bark**: birch is now white with dark lenticels (no CC0 birch photo exists; made by `tools/make-birch-bark.py` over the grain of ambientCG's Bark009), beech has its own smooth grey-green bark (ambientCG Bark005), and the root flare at every tree's foot carries the trunk's bark (as a flat colour it looked like a plinth).
- **Cost**: about 1.2 MB more to download (foliage 450 KB, scans 320 KB, sky 320 KB); triangles drawn in a headless check: about 200,000 in the journey, 270,000 in explore. Alpha-tested cards cost fill rate: **the real-phone test is now essential**.
- **Continuation, 13 November**: photographic wildflowers and shaded hills are complete; see `docs/realism-pass-2026-11-13.md`. Animal and find-model fidelity still depends on the available source models.

### Gameplay polish (13 November 2026, owner request)

Explore loads only calm audio; the silent preview loads no recordings. The journey's early voice bank is ready before entry, and later phrases load in the background and become eligible only when prepared. Music levels use measured corrections and prefetched crossfades scheduled against the audio clock. Startup reports completed recordings for its current stage and can be cancelled.

Finds show a compact title/location prompt with Read. Opening the full text pauses movement, sound and simulation, preserves Eject, and offers Close/Escape to return. A text counts as read when opened. The full text scrolls on short screens. Subtitles and prompts follow the shared visual style.

Automatic graphics tiers now also reduce grass/ground-cover density and distance and distant crown detail, with gradual transitions. The meadow has a softer colour grade and patchier vegetation. Paused pages hold the forest without drawing unchanged frames. Offline replay preloads the shell, graphics and small models, with audio cached for the mode actually visited. Implementation and validation: `docs/gameplay-polish-2026-11-13.md`.
