# Realism pass — 13 November 2026

Continues the owner's approved flowers-and-hills pass after the Claude session ended. Existing animal and building models remain the approved placeholders.

## Changes completed

- Verified the eight-cell photographic wildflower atlas in the rendered meadow. It replaces the old baked cartoon flower mesh, with one thin-instanced mesh and the existing wind animation. The credits already record the six Poly Haven source scans.
- Replaced the three-row hill strips with rounded slopes and baked vegetation/slope shading. Near hills are green, far hills cooler and softer. Explicit atmospheric blending replaces local forest fog on these meshes, which was washing the horizon almost white. Both rings together use 4,096 triangles and two draw calls; no new downloadable asset is needed. Parameters live in `scenery.hills`.
- Updated `tools/setup.mjs` to check the foliage atlas metadata, every card image, the photographic sky, scans and find models. Removed its requirement for the deleted `flowerData.json`. Missing assets now name the relevant generator or source rather than recommending the old flowers.
- Fixed the persistent Eject control being covered by the opaque Pause page. The HUD now stays above that page, and the page reserves space beneath the controls. A real browser reproduced the blocked click before the change and reached aftercare through the same button after it.

## Verification

- 395 tests pass in 53 files, including terrain seam, valid geometry/colours and triangle-budget checks.
- `npm run build` passes. Vite still reports the existing large-chunk advisory.
- `node tools/setup.mjs` passes. Independent temporary fixtures also confirmed failure when a flower atlas, scan, sky or find model is absent.
- Desktop browser checks of Journey, Anxiety and Explore produced no JavaScript errors or HTTP errors. The Explore meadow and flowers were inspected visually; the dark-mode forest views were also inspected. The meadow snapshot used the testing camera to reach the meadow and shortened the visual transition for capture, rather than playing a complete journey.
- The focused browser check imports the actual HUD and styles, opens Pause, checks the hit target at Eject's centre and clicks it to verify aftercare. It failed with `page-shell page-pause` intercepting the click before the CSS change and passed with `hud-eject` afterward.
- A production build served locally at `/theforest/` passed an 844 × 390 touch-browser check: slash redirect, scene assets, Pause and the persistent Eject button leading to aftercare. There were no JavaScript or HTTP errors, and the active service worker's script and scope stayed under `/theforest/`. This verifies a local static-server setup, not the live hosting provider.

These headless checks use software rendering and do not establish real-phone frame rate, Safari audio quality, or completion of a full playthrough.

## Remaining launch work

Real-device testing (especially iOS audio, touch and graphics performance), reviewing the draft voice/find text, checking unresolved asset licence notes, and the project's accessibility/photosensitivity review still need their own evidence. This pass does not mark those complete. Animal/building fidelity remains limited by the available placeholder models.

The production build is in `dist/`; no changes have been committed or deployed.
