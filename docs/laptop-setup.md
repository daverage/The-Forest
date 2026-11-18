# Moving to the laptop

Everything the game needs is in the repository except the things listed under "Not in the repository". The setup script checks all of it and tells you what is missing.

## 1. Get the code

```bash
git clone https://github.com/daverage/the-forest.git
cd the-forest
git checkout ccr-2f88cba4-3e3v5y        # the working branch (merge it to main when you are happy)
```

Install Node.js 20 or later (https://nodejs.org). Python 3 and ffmpeg are only needed to regenerate sounds, textures or voices; Blender only to regenerate models.

## 2. Run the setup script

```bash
node tools/setup.mjs --fix --full
# or:  npm run setup:fix
```

- With no flags it only checks and reports. `--fix` installs the npm packages and generates what can be generated (the recorded ambience and the textures, when their sources are available). `--full` also runs the typecheck, the tests and a production build.
- It lists every asset group the game loads (models, textures, voices, ambience, the meadow music and woodland beds, the icons) and says how to make anything that is missing.
- It exits with code 0 only when everything is in place.

The current asset checks include photographic foliage and wildflowers (`src/visual/foliageCards.json` and `public/textures/foliage/`), scanned rocks/stumps/logs, find models and the sky photo. The old `src/visual/flowerData.json` is no longer used. Restore the compressed outputs when moving machines; rebuilding the cards requires the Poly Haven source sheets listed in `CREDITS.md` and `tools/make-foliage.py`.

Then start it:

```bash
npm run dev          # http://localhost:5173, also on your network for a phone
```

On a phone on the same network, open the address Vite prints under "Network". Tick "Show tuning panel" on the title screen to hold Distress, skip to the way out and set the mix by ear.

## 3. Not in the repository (kept off on purpose, or never ours to commit)

| What | Why it matters | What to do |
| --- | --- | --- |
| `raw-assets/` (raw downloads, the owner's Hare, Doe, Fox, Butterfly and rabbit source files, the Low Poly Nature Pack and Gobkit zips) | Only needed to regenerate models, flowers, the butterfly or textures. The compressed results are committed | Copy these from your downloads if you want to rebuild a model. Otherwise ignore |
| Kokoro voice model files | Only to regenerate the whispers | `npm run voices:setup` creates `_kokoro/` and obtains the model and voices. Then use `npm run voices:generate`; see `docs/kokoro-regeneration.md` |
| The original `Good-Times-chosic.com_.mp3` and the two `Ominous_woodland_*.wav` files | The encoded copies are committed (`public/audio/music/good-times.*`, `public/audio/amb/woodland-*.*`). Only needed to re-encode | Keep your copies. To re-encode: `ffmpeg -i in.mp3 -af loudnorm=I=-20:TP=-2:LRA=11,aresample=48000 -ac 1 -ar 48000 -c:a libopus -b:a 80k public/audio/music/good-times.ogg` (and the same with `-c:a aac -f mp4 -movflags +faststart` for the `.mp4`); woodland files use `-ac 2 -b:a 64k` and `I=-26` |
| Analytics address | Counting is off unless set | Put `VITE_ANALYTICS_URL=https://...` in a `.env` file (never committed) |
| The Claude preview page and its publishing | A temporary test page | Not needed on the laptop. To rebuild a hostable copy: `npm run build` then `node tools/package-artifact.mjs <folder>` |

## 4. Open items that need you (not more code)

- Confirm the licence version of "Good Times" (Alex-Productions) and say where the two woodland files came from (see `CREDITS.md`).
- Test on a real phone (frame rate, draw calls, iPhone audio) and run a photosensitivity (PEAT) pass.
- Clinical and lived-experience review of the voice lines, and of the end message in the anxiety-only mode and the aftercare text.
- Check every helpline number against its official source (`src/ui/helplines.json`).
- Listen and set the mix by ear (Tuning panel, "Mix (by ear)"), especially the woodland beds, the heartbeat and the meadow track.
- Source the sounds in `docs/sound-wishlist.md`.

## 5. Before you commit

```bash
npm test && npm run build
```
