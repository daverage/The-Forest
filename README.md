# The Forest

A short first-person walk through an endless dark wood (about five minutes of forest, then a sunlit meadow), for the browser on phone and desktop.

It does two jobs. It lets people who have never had anxiety, OCD or intrusive thoughts feel what it is like, and it tells people who live with them that there is a way out: it takes help, and it takes choosing that help again and again.

> **The harder you fight the voices, the worse they get; the more consistently you follow help, the more light comes back.**

The experience grows out of Andrzej Marczewski and Olivia's short film about what an anxiety attack feels like ([YouTube](https://youtu.be/oH_9rr5GrWs)). The film is the forest without a way out. The experience adds the way out.

## Status

Early development: **playable start to finish** (milestone 3 of 7), with placeholder art and sound. A first atmosphere (drone, dissonant strings, heartbeat, music-box rhymes that go wrong, wind, creaks, and a warm meadow with the rhyme returning in tune) is built in code; real whispered voices, music and models are still to come, and they are what the dread will mostly depend on. See [docs/audio-plan.md](docs/audio-plan.md) and [docs/voice-recording-kit.md](docs/voice-recording-kit.md). A fox, a rabbit and a deer join one after another as you follow; the more consistently you follow, the more they come into step, and the forest lightens. When they walk as one they lead you into a sunlit meadow, where they rest nearby. Not ready for anyone to play yet.

## How it works

- Whispering voices gather behind you. Standing still makes them louder; turning to face one makes it jump behind you; running helps, but only so far.
- A fox appears at the edge of vision about a minute in and waits. Walk up to it and it leads, always a few steps ahead, never faster than you walk. If you don't, it becomes easier to see and hear until you do. After you've followed it for a while a rabbit joins, and later a deer.
- At first the animals keep well apart, so following more than one is hard. Pick one and stay with it. The more consistently you follow, the closer they come: their glows begin to pulse together, their chimes come into tune, and the forest lightens.
- When they are walking as one, they lead you out of the trees into a sunlit meadow. The voices are still there, faintly, but they've lost their power.

There is no score, no fail state and no jump scares. An Eject button is always on screen and takes you somewhere calm, then to real-world support for your country.

## Design

- [Game design document](docs/game-design-document.md): the full design, safety rules, mechanics, audio, art and tech.
- [Design review](docs/design-review.md): issues found in the design and how they were resolved.
- [Audio plan](docs/audio-plan.md): what plays now, what needs recordings, and what to build next.
- [Voice recording kit](docs/voice-recording-kit.md): the lines, the spec and a release template.

## Development

Requires Node.js 20 or later.

```bash
node tools/setup.mjs --fix --full   # checks every asset, installs packages, generates what is missing (see docs/laptop-setup.md)
npm run dev       # http://localhost:5173 (also on your LAN, for testing on a phone)
npm test          # unit tests
npm run build     # production build in dist/
```

The page title, description and social card live in `index.html` and `public/social-card.jpg` (1200 × 630). Link previews need absolute addresses: the build uses `https://marczewski.me.uk/theforest/`. For another host, run `SITE_URL=https://example.org/forest/ npm run build`.

Built with [Babylon.js](https://www.babylonjs.com) 9, TypeScript and Vite. Gameplay numbers live in [`src/state/tuning.json`](src/state/tuning.json) and can be changed without touching code. See [CLAUDE.md](CLAUDE.md) for architecture and contribution rules.

Use headphones. Audio carries most of the experience.

## If you need support now

If you're struggling, please talk to someone. In the UK, call Samaritans free on **116 123** (24/7), text **SHOUT** to **85258**, or call **111** and choose the mental-health option. If life is at risk, call **999**. Elsewhere, [Find A Helpline](https://findahelpline.com) lists verified services in over 130 countries.

## Credits

Created by Andrzej Marczewski and Olivia. Third-party assets are listed in [CREDITS.md](CREDITS.md).
