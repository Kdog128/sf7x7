# Phase 1: performance

Measured on 2026-12-09 in headless Chromium with SwiftShader (software WebGL on the CPU, 1440×900, device pixel ratio 1, "Auto" graphics). **There's no real GPU here.** Draw calls, triangles, geometries and textures don't depend on the hardware. Frame times are SwiftShader's and are only useful for comparing branches. The owner will check real frame rates on a MacBook Air.

## How to measure

- Dev HUD: open the game with `?perf=1` for fps, frame time (and the worst in the last half second), simulation time, render submit time, draw calls, triangles, geometries, textures and shader programs (`js/perf.js`). It's off and costs nothing without the flag.
- Script hook: `window.perfSample(n)` times n scripted frames, split into update (`tick`) and render.
- Matrix: `node qa/perf.mjs --json <file>` (`QA_BASE` picks the server). It covers each starter city at years 0, 5 and 20 of fast-forward, the city's opening camera and a far view (3× the distance, at least 4.5 km), with post-processing on and off, plus the heavy case. Every timed frame ends with a 1-pixel `readPixels`, so the time includes the draw, after 8 warm-up frames; the number is the median of 12. Raw rows are in `qa/perf/before-*.json` (`main` at `4e7e768`, served from a separate worktree) and `qa/perf/after-*.json` (this branch).
- Heavy case: "Kdog's Project", the cloud example (676,648 residents, 150,852 buildings, 4,174 road segments). The starter cities stall at 2,000–7,000 residents in 20 years (see `BASELINE.md`), so they never reach the 2,040-call reading in `progress.md`. This city does.

## Where the draw calls went (profile)

I wrapped `renderer.renderBufferDirect` to label every draw call by object. A scripted city of about 24,000 residents (grid + downtown + sprawl patterns, 80 days), on `main`:

| | Opening view (209 calls) | Far view (489 calls) |
|---|---|---|
| Buildings, one mesh per 256 m chunk | 20 + 36 in the shadow pass | 65 + 90 |
| Street furniture (trees, lamps, benches, signs), one mesh per chunk | 24 + 39 | 68 + 94 |
| Road surfaces, one mesh per chunk | 24 | 73 |
| Cars, people, transit, cranes (instanced) | 19 + 12 | 19 + 12 |
| Terrain tiles, woods, sky, water, overlays | about 35 | about 45 |
| Post-processing (bloom mips, grade, output) | 15 | 15 |

So the cost was per-chunk meshes, drawn twice (main pass and shadow pass), and it grew with the city's footprint. Materials were already shared (one building material, one road material). Trees in the woods and all moving things were already instanced. Several instanced meshes with zero instances were still drawn (an `InstancedMesh` with `count = 0` still costs a call in each pass).

## What changed

1. **Batched meshes (`js/batch.js`).** Buildings, road surfaces and street furniture are still emitted per 256 m chunk, so an edit re-emits only its chunk. They're now drawn as one mesh per block: 2 × 2 chunks for buildings and furniture, and 4 × 4 for roads, which rarely change. A block re-joins its chunks' latest parts, which is a plain array copy. Street furniture already shared the building material, so it now rides in the building batches instead of having meshes of its own.
2. **Street-furniture LOD.** Furniture is left out of blocks more than 2.6 km from the eye (with 10% hysteresis, re-checked after the eye moves 40 m). At that range a lamp or street tree is under a pixel, yet furniture is about a third of the triangles. Buildings and parks are untouched at every distance.
3. **Empty instanced meshes are hidden.** A `commit()` helper in `life.js` sets count, upload flags and `visible = count > 0`. The same rule applies in `traffic.js` (signals) and `finder.js` (beams).
4. **Small movers cast shadows only up close.** Cars, transit, cranes and event props stop casting shadows when the camera is more than 700 m away. Each was a draw call in the shadow pass, for a shadow a pixel or two across.
5. **Bigger forest buckets** (1,728 → 3,456 m). The woods never move, so one instanced mesh per coarser bucket still culls well.

Not done, and why:
- **Building LOD without crowns and rooftop clutter.** The furniture LOD already removes the triangles that don't show at range, and a second building mesh per chunk would double emit work and memory. Phase 10 adds the opposite, extra detail near the camera, and that LOD switch would sit in the same `Batcher` (its `lod` option takes a source index).
- **Frustum culling per car or person.** Pedestrians are already only drawn within 620 m and cars are capped by quality level. Instancing means they cost a few draw calls whatever their number, so per-instance culling would save vertex work, not calls.

## Results

### Year 20, opening camera (the default zoom)

| City | Post-fx on | Post-fx off |
|---|---|---|
| Market Street | 156 → 72 (−54%) | 141 → 57 (−60%) |
| The Mission | 177 → 85 (−52%) | 162 → 70 (−57%) |
| Outer Sunset | 115 → 58 (−50%) | 100 → 43 (−57%) |
| North Beach | 145 → 78 (**−46%**) | 130 → 63 (−52%) |
| **All four** | **593 → 293 (−51%)** | **533 → 233 (−56%)** |
| Kdog's Project, saved camera | 414 → 114 (−72%) | 399 → 99 (−75%) |
| Kdog's Project, far view | 1,024 → 181 (−82%) | 1,009 → 166 (−84%) |

**Target: at least −50% at year 20. Met** in total and in 7 of the 8 starter-city cases. North Beach with post-processing on reaches −46%: 15 of its 78 calls are the fixed bloom and grade chain (5 blur mips × 2 passes, high-pass, composite, grade, output), which batching can't touch. Without the post chain it's 130 → 63 (−52%). Cutting bloom mips would change the night look, which is Phase 10's area.

### Costs, honestly

- **Triangles at the opening view went up** in three starter cities (+4% to +10%) and in the heavy city (4.47M → 5.80M, +30%). Bigger meshes cull more coarsely: a 512 m block is drawn whole as soon as any part is in view. In far views triangles fell 13–29%, thanks to the furniture LOD.
- **SwiftShader frame time** barely moved at the opening views (−9% to +13%; +11% in the heavy city). It fell 8–27% in far views. SwiftShader rasterizes on the CPU, so its frame time follows pixels and triangles rather than draw calls. On a real GPU a WebGL draw call mainly costs CPU time in the browser and driver. That's where cutting 300–850 calls a frame should show, but this setup can't measure it: every unsynced frame still waits on SwiftShader's rasterizer. **This needs the real-GPU check.**
- Update time per frame on this branch (`perfSample`): 0.1–3.3 ms. The old code has no such hook, so there's no before number. Simulation alone is about 0.2 ms, as `progress.md` says.

### Everything (raw medians)

| City | Year | Residents | View | Post-fx | Draw calls before → after | Triangles before → after | Geometries before → after | SwiftShader frame (median) before → after |
|---|---|---|---|---|---|---|---|---|
| Market Street | 0 | 3,858 | opening | on | 152 → **73** (−52%) | 903k → 968k (+7%) | 97 → 50 | 596.8 → 589.7 ms (−1%) |
| Market Street | 0 | 3,858 | opening | off | 137 → **58** (−58%) | 903k → 969k (+7%) | 97 → 50 | 299.9 → 309.7 ms (+3%) |
| Market Street | 0 | 3,858 | far | on | 173 → **78** (−55%) | 1.15M → 821k (−29%) | 100 → 50 | 679.3 → 579.8 ms (−15%) |
| Market Street | 0 | 3,858 | far | off | 158 → **63** (−60%) | 1.15M → 821k (−29%) | 100 → 50 | 384.1 → 291.8 ms (−24%) |
| Market Street | 5 | 4,113 | opening | on | 151 → **70** (−54%) | 913k → 953k (+4%) | 101 → 54 | 578.5 → 594.6 ms (+3%) |
| Market Street | 5 | 4,113 | opening | off | 136 → **55** (−60%) | 913k → 953k (+4%) | 101 → 54 | 299.8 → 303.8 ms (+1%) |
| Market Street | 5 | 4,113 | far | on | 172 → **77** (−55%) | 1.16M → 832k (−28%) | 101 → 53 | 678.3 → 602.1 ms (−11%) |
| Market Street | 5 | 4,113 | far | off | 157 → **62** (−61%) | 1.16M → 832k (−28%) | 101 → 53 | 394.7 → 296.7 ms (−25%) |
| Market Street | 20 | 4,120 | opening | on | 156 → **72** (−54%) | 913k → 953k (+4%) | 102 → 54 | 572 → 563.6 ms (−1%) |
| Market Street | 20 | 4,120 | opening | off | 141 → **57** (−60%) | 913k → 953k (+4%) | 102 → 54 | 301.4 → 299.7 ms (−1%) |
| Market Street | 20 | 4,120 | far | on | 177 → **79** (−55%) | 1.16M → 832k (−28%) | 102 → 53 | 684.3 → 585.7 ms (−14%) |
| Market Street | 20 | 4,120 | far | off | 162 → **64** (−60%) | 1.16M → 832k (−28%) | 102 → 53 | 395.9 → 302.9 ms (−23%) |
| The Mission | 0 | 4,156 | opening | on | 171 → **82** (−52%) | 1.05M → 1.02M (−2%) | 105 → 54 | 651.8 → 646.4 ms (−1%) |
| The Mission | 0 | 4,156 | opening | off | 156 → **67** (−57%) | 1.05M → 1.02M (−2%) | 105 → 54 | 362.6 → 347 ms (−4%) |
| The Mission | 0 | 4,156 | far | on | 195 → **89** (−54%) | 1.30M → 928k (−29%) | 111 → 55 | 745 → 633.4 ms (−15%) |
| The Mission | 0 | 4,156 | far | off | 180 → **74** (−59%) | 1.30M → 928k (−29%) | 111 → 55 | 466.7 → 350.1 ms (−25%) |
| The Mission | 5 | 6,568 | opening | on | 170 → **80** (−53%) | 1.17M → 1.05M (−10%) | 113 → 58 | 661.9 → 675.5 ms (+2%) |
| The Mission | 5 | 6,568 | opening | off | 155 → **64** (−59%) | 1.17M → 1.05M (−10%) | 113 → 58 | 395.4 → 368.5 ms (−7%) |
| The Mission | 5 | 6,568 | far | on | 194 → **90** (−54%) | 1.42M → 1.06M (−25%) | 113 → 57 | 760.7 → 671.5 ms (−12%) |
| The Mission | 5 | 6,568 | far | off | 179 → **75** (−58%) | 1.42M → 1.06M (−25%) | 113 → 57 | 491.3 → 379.2 ms (−23%) |
| The Mission | 20 | 6,752 | opening | on | 177 → **85** (−52%) | 1.18M → 1.07M (−10%) | 113 → 58 | 673.9 → 661.2 ms (−2%) |
| The Mission | 20 | 6,752 | opening | off | 162 → **70** (−57%) | 1.18M → 1.07M (−10%) | 113 → 58 | 399.9 → 364.3 ms (−9%) |
| The Mission | 20 | 6,752 | far | on | 201 → **96** (−52%) | 1.44M → 1.07M (−25%) | 113 → 57 | 772.8 → 679.2 ms (−12%) |
| The Mission | 20 | 6,752 | far | off | 186 → **81** (−56%) | 1.44M → 1.07M (−25%) | 113 → 57 | 487.5 → 377.3 ms (−23%) |
| Outer Sunset | 0 | 1,969 | opening | on | 118 → **58** (−51%) | 718k → 793k (+10%) | 79 → 40 | 528.8 → 555.1 ms (+5%) |
| Outer Sunset | 0 | 1,969 | opening | off | 103 → **43** (−58%) | 718k → 793k (+10%) | 79 → 40 | 232.7 → 269.2 ms (+16%) |
| Outer Sunset | 0 | 1,969 | far | on | 140 → **61** (−56%) | 1.06M → 791k (−25%) | 84 → 41 | 634.3 → 583.5 ms (−8%) |
| Outer Sunset | 0 | 1,969 | far | off | 125 → **46** (−63%) | 1.06M → 791k (−25%) | 84 → 41 | 349.9 → 306.1 ms (−13%) |
| Outer Sunset | 5 | 2,231 | opening | on | 115 → **58** (−50%) | 737k → 814k (+10%) | 85 → 42 | 522.7 → 544.2 ms (+4%) |
| Outer Sunset | 5 | 2,231 | opening | off | 100 → **43** (−57%) | 737k → 814k (+10%) | 85 → 42 | 243.7 → 266.9 ms (+10%) |
| Outer Sunset | 5 | 2,231 | far | on | 137 → **61** (−55%) | 1.08M → 812k (−25%) | 85 → 42 | 646.2 → 595.3 ms (−8%) |
| Outer Sunset | 5 | 2,231 | far | off | 122 → **46** (−62%) | 1.08M → 812k (−25%) | 85 → 42 | 356.6 → 313.1 ms (−12%) |
| Outer Sunset | 20 | 2,389 | opening | on | 115 → **58** (−50%) | 748k → 822k (+10%) | 85 → 42 | 536.3 → 548.6 ms (+2%) |
| Outer Sunset | 20 | 2,389 | opening | off | 100 → **43** (−57%) | 748k → 822k (+10%) | 85 → 42 | 246.6 → 277.7 ms (+13%) |
| Outer Sunset | 20 | 2,389 | far | on | 137 → **61** (−55%) | 1.09M → 820k (−25%) | 85 → 42 | 653.1 → 591.2 ms (−9%) |
| Outer Sunset | 20 | 2,389 | far | off | 122 → **46** (−62%) | 1.09M → 820k (−25%) | 85 → 42 | 354.8 → 311.8 ms (−12%) |
| North Beach | 0 | 3,149 | opening | on | 146 → **76** (−48%) | 842k → 927k (+10%) | 95 → 52 | 561.9 → 555.4 ms (−1%) |
| North Beach | 0 | 3,149 | opening | off | 131 → **61** (−53%) | 842k → 928k (+10%) | 95 → 52 | 272 → 268.1 ms (−1%) |
| North Beach | 0 | 3,149 | far | on | 169 → **77** (−54%) | 1.13M → 805k (−29%) | 99 → 50 | 657.9 → 581.9 ms (−12%) |
| North Beach | 0 | 3,149 | far | off | 154 → **62** (−60%) | 1.13M → 805k (−29%) | 99 → 50 | 367.8 → 283.2 ms (−23%) |
| North Beach | 5 | 3,397 | opening | on | 145 → **77** (−47%) | 842k → 931k (+11%) | 100 → 56 | 542.7 → 557.2 ms (+3%) |
| North Beach | 5 | 3,397 | opening | off | 130 → **62** (−52%) | 842k → 931k (+11%) | 100 → 56 | 274.6 → 278.7 ms (+1%) |
| North Beach | 5 | 3,397 | far | on | 168 → **78** (−54%) | 1.13M → 808k (−29%) | 100 → 52 | 660.9 → 576 ms (−13%) |
| North Beach | 5 | 3,397 | far | off | 153 → **63** (−59%) | 1.13M → 808k (−29%) | 100 → 52 | 380.6 → 287 ms (−25%) |
| North Beach | 20 | 3,514 | opening | on | 145 → **78** (−46%) | 847k → 934k (+10%) | 100 → 56 | 549.4 → 564.4 ms (+3%) |
| North Beach | 20 | 3,514 | opening | off | 130 → **63** (−52%) | 847k → 934k (+10%) | 100 → 56 | 269.6 → 268.2 ms (−1%) |
| North Beach | 20 | 3,514 | far | on | 168 → **79** (−53%) | 1.14M → 811k (−29%) | 100 → 52 | 671.6 → 588.9 ms (−12%) |
| North Beach | 20 | 3,514 | far | off | 153 → **64** (−58%) | 1.14M → 811k (−29%) | 100 → 52 | 388.1 → 282.4 ms (−27%) |
| Kdog’s Project (cloud) | saved | 676,648 | opening | on | 414 → **114** (−72%) | 4.47M → 5.80M (+30%) | 399 → 99 | 1808 → 2010 ms (+11%) |
| Kdog’s Project (cloud) | saved | 676,648 | opening | off | 399 → **99** (−75%) | 4.47M → 5.80M (+30%) | 399 → 99 | 1489.8 → 1771.5 ms (+19%) |
| Kdog’s Project (cloud) | saved | 676,648 | far | on | 1024 → **181** (−82%) | 11.44M → 9.95M (−13%) | 1002 → 164 | 4864.7 → 4452.3 ms (−8%) |
| Kdog’s Project (cloud) | saved | 676,648 | far | off | 1009 → **166** (−84%) | 11.44M → 9.95M (−13%) | 1002 → 164 | 4692.2 → 4114.2 ms (−12%) |

## Visual check

- Opening camera, before vs after (HUD hidden): PSNR 40.9 dB for Market Street and 41.0 dB for Kdog's Project. The frames are identical apart from pngquant noise and moving cars and people. No screenshot posted, per the "nothing that looks the same" rule.
- Far view of Kdog's Project (furniture LOD active): PSNR 34.4 dB. Street trees and lamps thin out in distant blocks; buildings, parks and roads are unchanged. That pair is in the PR.
- Bulldoze, undo and redo with real mouse input on the batched meshes: 357 → 352 → 357 → 352 buildings, and residents back to exactly 3,858 after undo, the same as on `main`.
- Console: no errors. The only warnings are Chrome's "GPU stall due to ReadPixels", caused by the measurement sync itself (`qa/logs/perf-console.txt`).

Evidence (uploaded, not committed): [far-view pair](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/6b3ede4a-9091-4a5c-ae56-11d014891d3c) and [perf HUD pair](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/ba792ccd-297a-45dc-bdf8-c5f5024618cb). Manifest: `qa/evidence/phase-1.json`.
