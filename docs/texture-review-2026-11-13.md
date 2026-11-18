# Texture review — 13 November 2026

The photographic bark, scanned rocks, fallen wood, foliage and sky remain suitable. The ground surfaces were the weakest match: oversized gravel in the forest and sparse dry woodland litter in the meadow.

## Changes

- Forest: [Poly Haven Forest Leaves 02](https://polyhaven.com/a/forest_leaves_02), by Rob Tuytel, CC0. Moss, fallen leaves and small twigs suit the woodland better than the old rocky surface. The repeat is now the source's 3 metres rather than 8 metres.
- Meadow: [ambientCG Grass 004](https://ambientcg.com/view?id=Grass004), by Lennart Demes, CC0. Dense short grass provides continuous cover beneath the taller grass cards and flowers. Repeat: 1.4 metres, matching the source dimensions. Poly Haven Leafy Grass was also inspected, but its exposed soil retained too much of the old sparse appearance.
- Both use 1024 px colour and 512 px OpenGL normal maps, JPEG compressed. Together the four files are about 0.81 MiB. Existing lighting and mood tints still apply.
- Each ground plane now follows the player in multiples of its own texture repeat. Previously the meadow shared the forest's movement increments, causing its different repeating pattern to jump as the player moved.

## Rebuilding

The source files are kept under gitignored `raw-assets/`; CREDITS.md records the shipped derivatives. Obtain the 1K diffuse and OpenGL normal for Forest Leaves 02, saved as `raw-assets/gfx/ph/forest_leaves_02_diff_1k.jpg` and `forest_leaves_02_nor_1k.jpg`. Extract `Grass004_1K-JPG_Color.jpg` and `Grass004_1K-JPG_NormalGL.jpg` from ambientCG's `Grass004_1K-JPG.zip` into `raw-assets/gfx/grass004/`.

Run `python3 tools/make-textures.py --only forest_leaves_02 grass004`. The original ground textures remain available as alternatives; regeneration supports them too.

## Verification

Production build, asset validation and 413 tests pass. The browser Explore check covers the forest, meadow, reading screen and reduced vegetation tier without JavaScript or failed asset requests. Visual inspection confirms that the new floors blend with the existing plants. The remaining flat appearance of some crowns and distant hills comes from their geometry, rather than a missing high-resolution texture.

## Follow-up: close-up pale tree and root seams

The owner's close-up screenshot exposed problems the wider initial review missed. The smooth pale stem is beech; birch is the pale species with dark horizontal marks. The separate cylinder roots used the same full texture repeat as a 12 m stem, despite being much shorter. A browser geometry probe measured 13.21 repeats/metre at the old root mesh against 0.5 on the birch stem: about 26.4 times denser. The flat collar, independent root rotation, and species-dependent stem girth also left visible joins.

Replaced the separate roots and collar with a continuous, tapered stem-and-buttress surface (`src/visual/treeSurface.ts`). Its bark UV height tracks physical height through the whole base. Roots inherit the stem's instance colour, girth, lean and rotation automatically. Rounded buttresses taper below the ground; shared normals close the UV seam. Three root draw calls are eliminated. The stem top retains a separate flat cap for bare snags.

Both pale bark textures now retain 1024 px diffuse / 512 px normal detail instead of 256 px. A separate `scenery.barkNormalStrength` of 0.28 softens the excessive relief on smooth bark; ground relief remains at its existing strength. These are compressed derivatives of the existing credited sources, reproducible with `python3 tools/make-textures.py --only birch_bark beech_bark`.

The close-up browser probe reproduced the original excessive repeat density, and passes with the continuous surface. Birch and beech have both been inspected close up. Geometry regression tests cover continuous vertical texture scale, the wrapped seam, buried bases and the absence of flat collar faces. All 416 tests pass.
