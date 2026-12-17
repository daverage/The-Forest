# The Forest

<p align="center"><img src="public/icons/icon.svg" width="112" alt="" /></p>

**A short first-person walk through a dark forest that shows what anxiety, OCD and intrusive thoughts can feel like, and that there is a way out.**

**[Play it in your browser](https://marczewski.me.uk/theforest/)**: free, nothing to install, on a phone or a computer. Headphones help.

![A glowing fox walks through a dark, misty forest](docs/screenshots/forest.jpg)

The Forest has two jobs. It lets people who have never had anxiety, OCD or intrusive thoughts feel a little of what it is like, from the inside. And it tells people who live with them that there is a way out: it takes help, and it takes choosing that help again and again.

> **The harder you fight the voices, the worse they get; the more consistently you follow help, the more light comes back.**

It grows out of Andrzej Marczewski and Olivia's short film about what an anxiety attack feels like ([YouTube](https://youtu.be/oH_9rr5GrWs)). The film is the forest without a way out. The experience adds the way out.

## What happens

You walk through a wood that seems to have no end. Whispering voices gather behind you and say cruel things. Your heartbeat quickens, the music bends out of tune, and the edges of your vision blur. Standing still makes it worse, and running only helps for a moment.

Then a fox appears ahead and waits. Walk after it and it leads you, never faster than you walk. Keep following and a rabbit joins it, then a deer. The more steadily you follow them, the closer together they walk, the quieter the voices get, and the more light comes back, until they lead you out of the trees into a sunlit meadow. You can stay there as long as you like.

Following the animals usually takes three to four minutes.

| | |
| --- | --- |
| ![A fox and a glowing deer lead the way out of the trees](docs/screenshots/guides.jpg) | ![A fox and a deer in a sunlit meadow full of wildflowers](docs/screenshots/meadow.jpg) |
| Keep following, and the forest opens up. | The meadow. |

## Three ways to visit

- **The whole experience:** the dread, and then the help that eases it.
- **Only the anxiety:** about three minutes without the guides or the meadow. It ends quietly, with a message about the people who live with this every day.
- **Explore the forest:** a calm walk through the same forest by day, with music, wild animals, footpaths, a brook and things to find. Nothing frightening happens. Walk in any direction for about five minutes and you reach a meadow.

![A sunny forest path with a signpost to the meadow](docs/screenshots/explore.jpg)

## Made with care

People in distress may play this, so safety comes before everything else.

- **Eject** is always on screen. One press, with no "are you sure", takes you somewhere calm and then to real support for your country.
- There are no jump scares, no flashing, no fail state, no score and no timer. Nothing chases or touches you.
- A content note comes before you start, and you choose the intensity: Gentle, Standard, Full or your own mix. You can change it at any time from Pause.
- Pause silences everything at once.
- Settings include separate volumes (heartbeat too), mono sound, subtitles that say where a sound comes from, reduce motion, brightness, turning speed and field of view.
- Simple controls are the default: arrow keys or W, A and D on a computer, and one thumb on a phone (hold to walk, slide to turn). You don't need to have played a video game before.
- After the first visit it works offline, and it collects nothing about you. Anonymous counts are off unless the host turns them on, and they respect Do Not Track.

![The title screen, with a content note and a choice of intensity](docs/screenshots/title.jpg)

## If you need support now

If you're struggling, please talk to someone. In the UK, call Samaritans free on **116 123** (24/7), text **SHOUT** to **85258**, or call **111** and choose the mental-health option. If life is at risk, call **999**. Elsewhere, [Find A Helpline](https://findahelpline.com) lists verified services in over 130 countries.

## How it's built

[Babylon.js](https://www.babylonjs.com) 9, TypeScript and Vite, with no game engine. The forest is generated and streamed as you walk. The fear and the relief come from one hidden number, Distress, that every sound and effect reads. The text is set in [Even Type Focus](https://github.com/daverage/EvenType), a typeface designed for comfortable reading.

Requires Node.js 20.19 or later.

```bash
node tools/setup.mjs --fix --full   # checks every asset, installs packages, generates what is missing (see docs/laptop-setup.md)
npm run dev       # http://localhost:5173 (also on your LAN, for testing on a phone)
npm test          # unit tests
npm run build     # production build in dist/
```

Gameplay numbers live in [`src/state/tuning.json`](src/state/tuning.json) and can be changed without touching code. See [CLAUDE.md](CLAUDE.md) for the architecture and contribution rules.

**Publishing.** Upload the contents of `dist/` to any static host. The page's title, description and social card are in `index.html` and `public/social-card.jpg`. Link previews need absolute addresses, and the build uses `https://marczewski.me.uk/theforest/`. For another address, run `SITE_URL=https://example.org/forest/ npm run build`. The icons are drawn by `tools/make-icons.py`.

## Design documents

- [Game design document](docs/game-design-document.md): the full design, safety rules, mechanics, audio, art and tech.
- [Design review](docs/design-review.md): issues found in the design and how they were resolved.
- [Audio plan](docs/audio-plan.md) and [voice recording kit](docs/voice-recording-kit.md).
- [Triggers](docs/triggers.md): what sets off each effect.

## Credits and copyright

Created by Andrzej Marczewski and Olivia. Copyright © 2026 Andrzej Marczewski; free for non-commercial use (see [COPYRIGHT.md](COPYRIGHT.md)). Sound effects by [elevenlabs.io](https://elevenlabs.io). Third-party assets, with their sources and licences, are listed in [CREDITS.md](CREDITS.md).
