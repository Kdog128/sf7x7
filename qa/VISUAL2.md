# Visual overhaul: light, land, trees, streets, fog and the bay

Follows Phase 10 (`qa/VISUAL.md`). The city models were good; what they stood on and in was not. This pass rebuilds everything around the buildings, and the frame pipeline under it.

## What changed

| Area | Before | Now | Where |
|---|---|---|---|
| Air | Flat exponential fog | Haze that thins with altitude, turns blue with distance and glows toward the sun; cloud shadows drift over the city | `js/atmos.js` |
| Sky, sea | Gradient; noise-lit plane | Lit clouds, moon, round stars; four wave layers, sun glitter, shallows, surf on the ocean side and a lapping edge in the bay | `js/sky.js` |
| Land | One bright green | Grass, scrub, worn earth and bedded rock; green in winter, gold by late summer, following the game's seasons; yards and paving inside blocks; the Embarcadero's piers are concrete, not beach | `js/ground.js` |
| Trees | 20-sided lumps baked into the building meshes | Leaf canopies up close, cheap shapes far off; cypress and eucalyptus in the parks, Canary Island palms on boulevard medians | `js/foliage.js` |
| Facades | Brick chosen at random, so painted Victorians got brick | Material follows the wall's colour: clapboard, brick, dressed stone. Windows mirror the sky pane by pane and hold rooms with blinds that light up at night | `js/facade.js` |
| Streets | Flat black | Worn asphalt, sidewalk joints, zebra crossings at junctions, wet reflections in rain | `js/roads.js` |
| Fog | Four flat sheets that cut hills in stripes | A ray-marched volume (High, Ultra) that breaks around hills, leaves towers standing and glows over lit streets | `js/scenefx.js` |
| Bay | No reflections | Bridges, skyline and lights reflect in the water (High, Ultra) | `js/scenefx.js` |
| Landmark bridges | Towers and cables, no roadway | Truss decks: one level on the Golden Gate, two on the Bay Bridge, just under road level so a drawn road sits on top | `js/structures.js` |
| People | Boxes | Rounded figures in a real clothing palette, crowds too | `js/models.js`, `js/life.js` |
| Title | Map view | Golden hour toward the Golden Gate, fog coming in | `js/main.js` |

Fog never hides what the player is working on: at the point looked at it stops at about half, and closes in behind it.

## One scene draw on High

Phase 10's ambient occlusion drew the whole scene a second time to get normals. `ScenePass` keeps the depth of the one multisampled draw and works the normals out from that; the fog and the reflections use the same depth. The passes after it no longer run on multisampled buffers. The sky's environment map (rebuilt at dawn and dusk) is gone too: the window shader works out the reflection itself. Trees left the building meshes for a few instanced draws.

Same cameras, same warm-up, 1440×900, High:

| View | Draw calls | Triangles |
|---|---|---|
| Over the city, morning | 131 → **75** | 1.96M → **0.83M** |
| A few blocks, afternoon | 137 → **84** | 1.91M → **1.12M** |
| Street camera | 129 → **81** | 1.70M → **1.13M** |
| Golden Gate in fog | 103 → **54** | 1.07M → **0.46M** |
| Coast at sunset | 153 → **75** | 2.31M → **0.68M** |

**Frame time, software rendering only** (SwiftShader, no GPU; runs vary by about 30%). High is about level with `main` (2.1 to 2.9 s against 2.2 to 2.6 s). Medium ranges from level to about 1.4× as slow, Low about 1.3 to 1.7×: they draw fewer triangles but each pixel reads more texture, which is what a software renderer is worst at and a GPU best at. **Real-GPU frame rate is not measured.** If Low is too heavy on an old laptop, the `LITE` define is the place to cut (`js/hq.js` lists what reads it).

## Checked

- `npm test`: 146 pass, 14 of them new (`tests/visual.test.mjs`, `tests/hq-sign.test.mjs`).
- Smoke run with real mouse input on Market Street and North Beach: road, zone and bulldoze work. The script still prints FAIL here, on two kinds of console line only: the web-font host, which the test machine blocks, and the software renderer's ReadPixels warnings. The Mission and Outer Sunset were not run.
- By eye: all three map sizes, Low, Medium and High, both night styles, overlays, the zone tool, rain, fog by day and night, phone portrait, `?fx=0`.

## Not checked

- A real GPU, Safari and Firefox.
- The fog, occlusion and reflections depend on resolving a multisampled depth buffer, which WebGL2 requires browsers to support. There is no fallback if one gets it wrong; choosing Medium avoids it.
