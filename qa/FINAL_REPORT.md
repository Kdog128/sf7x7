# Final report: Phases 0–8 (2026-12-09)

This covers the builder track (`sf7x7-deep-work`), Phases 0–8 of the original brief. The owner added Phases 10 (visual pass) and 11 (placement and snapping), which come after this report and get their own PRs. Phases 12–16 belong to the parallel agent `proceed-with-request`: Phase 12 is merged, 13–16 are open. Everything below was run on a VM with headless Chromium and SwiftShader (software WebGL). No real GPU was available.

## The phases

| Phase | PR | Summary |
|---|---|---|
| 0 Baseline audit | [Kdog128/sf7x7#15](https://github.com/Kdog128/sf7x7/pull/15) (merged) | QA tooling: capture matrix, UI surfaces, 20-year fast-forwards, cloud checks. A ranked audit (`qa/BASELINE.md`): 160 screenshots, cloud down at the time (a paused Supabase project), growth stalls, phone top bar off-screen, night teal ground, street camera in the trees. |
| 1 Performance | [Kdog128/sf7x7#18](https://github.com/Kdog128/sf7x7/pull/18) (merged) | Buildings and furniture draw in 2×2-chunk blocks and roads in 4×4; furniture is dropped beyond 2.6 km; empty meshes are hidden; mover shadows are drawn only near the camera; a `?perf=1` HUD. Draw calls −51% to −56% in starter cities and −72% to −84% in the 677K-resident city (`qa/PERF.md`). |
| 2 Known bugs | [Kdog128/sf7x7#21](https://github.com/Kdog128/sf7x7/pull/21) (merged) | Cloud: the CORS errors were the paused project; requests now get clear error kinds, backoff for idempotent calls only, timeouts and Try again. Landmarks build on the nearest free lot when their real site is taken. The locked east edge stays grey. The phone top bar keeps City panel and Menu on screen (`qa/BUGS.md`). |
| 3 Test suite | [Kdog128/sf7x7#22](https://github.com/Kdog128/sf7x7/pull/22) (merged) | `npm test` (a headless game harness) plus `npm run qa:smoke`, a real-browser smoke test. The tests found two bugs, both fixed: a 1-cell zoning brush painted 4 cells, and tech booms raised land value evenly across the whole map. |
| 4 Untested paths and balance | [Kdog128/sf7x7#24](https://github.com/Kdog128/sf7x7/pull/24) (merged) | Played the Olympics, transit by hand, the 1999 era and sound. Eras now start inside their tech wave, and undo refunds Budget-mode costs. Budget balance: roads cost money, operations scale with the city, windfalls are capped; margins went from 49–65% to 16–24% (`qa/PHASE4.md`). |
| 5 Permit queue and NIMBY | [Kdog128/sf7x7#25](https://github.com/Kdog128/sf7x7/pull/25) (merged) | Tall growth and landmarks file applications with Proposed signs on held lots, a review time, neighbour appeals and hearings, fast-track or withdraw, three policies, and a Permits tab. Saves go to v3 (v1 and v2 load with reviews off) (`qa/PERMITS.md`). |
| 6 Microclimates | [Kdog128/sf7x7#27](https://github.com/Kdog128/sf7x7/pull/27) (merged) | A fog field from terrain: the Sunset is foggy, the Mission sunny, and Twin Peaks shelters what lies east of it. Fog lowers land value and apartment satisfaction, sun helps shops, and fog decides event weather. A Microclimate overlay; the fog bank follows the field through the day (`qa/MICROCLIMATE.md`). |
| 7 Claude citizen feed | [Kdog128/sf7x7#28](https://github.com/Kdog128/sf7x7/pull/28) (merged) | Off by default. Once a season a city snapshot goes to `api/feed` and 5–10 posts come back, released across the season. A quiet fallback to template posts with no console errors; PG-13 and parody-name rules; `?feedmock=1` (`qa/AIFEED.md`). |
| 8 Timelapse | [Kdog128/sf7x7#33](https://github.com/Kdog128/sf7x7/pull/33) (open) | Orbit-camera snapshots every 2 game days, capped at 240 and thinned evenly. A dialog with 15/30/60 s playback and a title card; `.webm` export with an image-sequence fallback. An example 20-year export (`qa/TIMELAPSE.md`). |
| 9 Final QA | this PR | `qa/COMPARE.md`, this report, the perf matrix, `progress.md`. |

## Final run (2026-12-09, `main` + Phase 8)

- **Capture matrix and UI set:** all 141 Phase 0 shots retaken on the baseline and final builds, side by side in `qa/COMPARE.md` (15 contact sheets). Both runs logged no console messages at all.
- **Tests:** `npm test` 97 pass, 0 fail. `npm run qa:smoke`: all four starter cities boot and take a real road, zone and bulldoze.
- **Perf matrix:** `qa/perf.mjs`, rows in `qa/perf/final-*.json`, compared with Phase 1's `before-*` (`4e7e768`) and `after-*` files.
  - Draw calls at the year-20 opening view, all four starters: **593 (Phase 0) → 293 (Phase 1) → 297 (final)** with post-processing on, and 533 → 233 → 237 with it off.
  - The 4 extra calls appear only at years 5 and 20 (year 0 is identical). They are most likely the Phase 5 permit signs: two instanced meshes, drawn again in the shadow pass, which appear once growth files applications.
  - Heavy city, far view: 1,024 → 181 → **181**.
  - Frame times barely move (SwiftShader rasterizes on the CPU, so draw calls show up on a real GPU, not here).

<details><summary>The full table (54 rows)</summary>

| City | Year | View | Post | Residents (final) | Draw calls: Phase 0 → Phase 1 → final | Frame ms: Phase 0 → Phase 1 → final | Triangles (final) |
|---|---|---|---|---|---|---|---|
| market | 0 | opening | on | 3,759 | 152 → 73 → **73** | 597 → 590 → **589** | 0.97M |
| market | 0 | opening | off | 3,759 | 137 → 58 → **58** | 300 → 310 → **295** | 0.97M |
| market | 0 | far | on | 3,759 | 173 → 78 → **78** | 679 → 580 → **584** | 0.82M |
| market | 0 | far | off | 3,759 | 158 → 63 → **63** | 384 → 292 → **292** | 0.82M |
| market | 5 | opening | on | 4,115 | 151 → 70 → **75** | 579 → 595 → **572** | 0.95M |
| market | 5 | opening | off | 4,115 | 136 → 55 → **60** | 300 → 304 → **297** | 0.95M |
| market | 5 | far | on | 4,115 | 172 → 77 → **82** | 678 → 602 → **596** | 0.83M |
| market | 5 | far | off | 4,115 | 157 → 62 → **67** | 395 → 297 → **289** | 0.83M |
| market | 20 | opening | on | 4,115 | 156 → 72 → **76** | 572 → 564 → **564** | 0.95M |
| market | 20 | opening | off | 4,115 | 141 → 57 → **61** | 301 → 300 → **309** | 0.95M |
| market | 20 | far | on | 4,115 | 177 → 79 → **83** | 684 → 586 → **587** | 0.83M |
| market | 20 | far | off | 4,115 | 162 → 64 → **68** | 396 → 303 → **306** | 0.83M |
| mission | 0 | opening | on | 4,315 | 171 → 82 → **82** | 652 → 646 → **643** | 1.03M |
| mission | 0 | opening | off | 4,315 | 156 → 67 → **67** | 363 → 347 → **360** | 1.03M |
| mission | 0 | far | on | 4,315 | 195 → 89 → **89** | 745 → 633 → **645** | 0.93M |
| mission | 0 | far | off | 4,315 | 180 → 74 → **74** | 467 → 350 → **361** | 0.93M |
| mission | 5 | opening | on | 6,538 | 170 → 80 → **79** | 662 → 676 → **649** | 1.04M |
| mission | 5 | opening | off | 6,538 | 155 → 64 → **64** | 395 → 369 → **365** | 1.04M |
| mission | 5 | far | on | 6,538 | 194 → 90 → **90** | 761 → 672 → **674** | 1.05M |
| mission | 5 | far | off | 6,538 | 179 → 75 → **75** | 491 → 379 → **394** | 1.05M |
| mission | 20 | opening | on | 6,789 | 177 → 85 → **83** | 674 → 661 → **663** | 1.06M |
| mission | 20 | opening | off | 6,789 | 162 → 70 → **68** | 400 → 364 → **371** | 1.06M |
| mission | 20 | far | on | 6,789 | 201 → 96 → **94** | 773 → 679 → **680** | 1.06M |
| mission | 20 | far | off | 6,789 | 186 → 81 → **79** | 488 → 377 → **390** | 1.06M |
| sunset | 0 | opening | on | 1,927 | 118 → 58 → **58** | 529 → 555 → **563** | 0.79M |
| sunset | 0 | opening | off | 1,927 | 103 → 43 → **43** | 233 → 269 → **266** | 0.79M |
| sunset | 0 | far | on | 1,927 | 140 → 61 → **61** | 634 → 584 → **625** | 0.79M |
| sunset | 0 | far | off | 1,927 | 125 → 46 → **46** | 350 → 306 → **311** | 0.79M |
| sunset | 5 | opening | on | 3,415 | 115 → 58 → **59** | 523 → 544 → **582** | 0.88M |
| sunset | 5 | opening | off | 3,415 | 100 → 43 → **44** | 244 → 267 → **286** | 0.88M |
| sunset | 5 | far | on | 3,415 | 137 → 61 → **62** | 646 → 595 → **632** | 0.87M |
| sunset | 5 | far | off | 3,415 | 122 → 46 → **47** | 357 → 313 → **336** | 0.87M |
| sunset | 20 | opening | on | 3,415 | 115 → 58 → **60** | 536 → 549 → **581** | 0.88M |
| sunset | 20 | opening | off | 3,415 | 100 → 43 → **45** | 247 → 278 → **288** | 0.88M |
| sunset | 20 | far | on | 3,415 | 137 → 61 → **63** | 653 → 591 → **629** | 0.87M |
| sunset | 20 | far | off | 3,415 | 122 → 46 → **48** | 355 → 312 → **337** | 0.87M |
| northbeach | 0 | opening | on | 3,219 | 146 → 76 → **77** | 562 → 555 → **579** | 0.92M |
| northbeach | 0 | opening | off | 3,219 | 131 → 61 → **62** | 272 → 268 → **275** | 0.92M |
| northbeach | 0 | far | on | 3,219 | 169 → 77 → **78** | 658 → 582 → **600** | 0.80M |
| northbeach | 0 | far | off | 3,219 | 154 → 62 → **63** | 368 → 283 → **291** | 0.80M |
| northbeach | 5 | opening | on | 5,281 | 145 → 77 → **78** | 543 → 557 → **575** | 0.97M |
| northbeach | 5 | opening | off | 5,281 | 130 → 62 → **63** | 275 → 279 → **298** | 0.97M |
| northbeach | 5 | far | on | 5,281 | 168 → 78 → **79** | 661 → 576 → **607** | 0.85M |
| northbeach | 5 | far | off | 5,281 | 153 → 63 → **64** | 381 → 287 → **311** | 0.85M |
| northbeach | 20 | opening | on | 5,555 | 145 → 78 → **78** | 549 → 564 → **581** | 0.99M |
| northbeach | 20 | opening | off | 5,555 | 130 → 63 → **63** | 270 → 268 → **302** | 0.99M |
| northbeach | 20 | far | on | 5,555 | 168 → 79 → **79** | 672 → 589 → **611** | 0.86M |
| northbeach | 20 | far | off | 5,555 | 153 → 64 → **64** | 388 → 282 → **295** | 0.86M |
| kdog | — | opening | on | 676,522 | 414 → 114 → **114** | 1808 → 2010 → **1968** | 5.80M |
| kdog | — | opening | off | 676,522 | 399 → 99 → **99** | 1490 → 1772 → **1669** | 5.80M |
| kdog | — | far | on | 676,522 | 1024 → 181 → **181** | 4865 → 4452 → **4390** | 9.95M |
| kdog | — | far | off | 676,522 | 1009 → 166 → **166** | 4692 → 4114 → **3905** | 9.95M |

Frame times are SwiftShader medians of 12 frames with a 1-pixel `readPixels` sync. Compare them between columns, not with a GPU. That sync is also why the perf runs log "GPU stall due to ReadPixels" driver warnings (`qa/logs/perf-console.txt`): they come from the measuring harness, not the game.

</details>

## Verified, and not verified

**Verified by running it:**
- every bug fix and feature through its tests (97) and a scripted browser run with real clicks
- the evidence for each phase: labelled before/after pairs, recordings inspected frame by frame
- old saves: v1 and v2 fixtures load, plus a v2 cloud save (the 677K city)
- the cloud error paths, against a fake gateway that reproduces each failure
- live cloud reads with a fresh sync code (Phase 0 recheck, Phase 2)
- balance over 20-year scripted runs
- every sound cue, measured on the audio thread

**Not verified:**
- **Frame rate on a real GPU.** Every frame time here is SwiftShader. Phase 1's draw-call cuts should matter most on a GPU, and Phase 10's effects need the owner's MacBook Air check.
- **A live Claude call** (Phases 7 and 12). This VM's `ANTHROPIC_API_KEY` belongs to the agent runtime, so no game traffic used it. Every Claude path was tested against a fake model; the first real call may need prompt tuning. Cost is estimated only (about $0.03 a season on Claude Opus 5.5).
- **Live cloud writes.** The real project was only read (Phase 0 recheck, Phase 2, the cloud example). Save and load failure paths are tested against a fake gateway and a mocked RPC layer.
- **Sound on real speakers.** Levels were measured on the audio thread.
- **Long real games.** The scripted districts stall at about 15–24K residents. The 75K balance point and the "no park by the Olympic deadline" branch were read in code, not played.
- **Safari and Firefox.** Chromium only, so `MediaRecorder` support elsewhere is untested; the fallback is.

## Merge conflicts and ordering

**This track (Phases 0–8).** Each phase branched from `main` and merged the previous phase. Conflicts:
- `qa/LOG.md`, `qa/HANDOFF.md`, `.gitignore` and `style.css`, where both tracks appended. Resolved by keeping both sides.
- Kdog128/sf7x7#18 went CONFLICTING once, when Phase 12 merged first. Resolved the same way (`qa/LOG.md` 02:18).

The owner merged #18–#28 together at 04:34 with no conflicts. **Phase 8 (Kdog128/sf7x7#33) merges cleanly into `main` now.**

**The parallel track (Phases 13–16) against `main` + Phase 8.** A trial merge of each open head (not pushed) gave:

| PR | Conflicting files |
|---|---|
| Kdog128/sf7x7#19 (Phase 13, MCP) | 5: `CHANGELOG.md`, `js/cloud.js`, `js/designer.js`, `js/panels.js`, `style.css` |
| Kdog128/sf7x7#20 (Phase 14, citizen) | 7: adds `js/main.js`, **`js/save.js`** |
| Kdog128/sf7x7#23 (Phase 15, transit) | 12: adds `js/city.js`, `js/life.js`, `js/sim.js`, `js/tools.js`, `js/ui.js` |
| Kdog128/sf7x7#26 (Phase 16, landmarks) | 13: adds `js/place.js` |

**The save format is the one that matters.** Phase 5 made saves **v3** (the permit queue). The parallel stack writes **v4** from a base that never had v3, so its v4 lacks permits. Whoever merges must make the result v4 = v3 + their fields, with migrations chained v1 → v2 → v3 → v4, and add a v3 fixture to `tests/save-legacy.test.mjs`.

**Recommended order:**
1. Kdog128/sf7x7#33 (Phase 8) into `main`.
2. The parallel track merges `main` into `murmur/phase-13-mcp`, resolves, and carries that forward through 14 → 15 → 16, fixing the save chain at Phase 14.
3. Merge 13 → 14 → 15 → 16 in order.
4. Phases 9 (reports only, no conflicts expected), 10 and 11 from this track.

## Remaining bugs, ranked

1. **Growth stops once zoned land is full** (`qa/BASELINE.md` item 3). A starter city goes flat for 15 years: leftover frontier slivers, and upgrades capped by tier and centrality. Not addressed; the "Your city is full" idea below is the cheapest mitigation.
2. **Save-format divergence with the parallel track** (v3 vs v4, above). A real data risk if the stacks are merged without chaining the migrations.
3. **Night ground is bright teal** (item 5): still there in every night shot of `qa/COMPARE.md`. Planned for Phase 10.
4. **The street camera stands in trees and lamps** (item 4): still there (sheet 1, Market Street). Planned for Phase 10.
5. **The phone opening camera is framed for a wide screen** (item 7). Not addressed.
6. **Land value and satisfaction overlays tint all the empty land** (item 8). Still there (sheet 13).
7. **Same seed, different starter since Phase 4.** Market Street now opens with a 35-floor office tower and 99 fewer residents than before. It most likely follows from the day-1 AI wave changing the random sequence. Not a defect, but starter cities are no longer identical to the Phase 0 audit.
8. **Small things:**
   - the opening post says "Half the windows are lit already" at 13:00 (still there)
   - event toasts stack over the city during fast-forwards
   - `?map=bay` falls back silently
   - an empty Graphs tab at year 0
   - the Olympic park is accepted with no road access
9. **Limits of new features, by design:** the timelapse isn't saved; the feed's ban on names of real people is enforced by the prompt, not checked; the image-sequence fallback is a list of links.

## Top 5 ideas (`qa/IDEAS.md`)

1. **"Your city is full" nudge.** When residential demand stays positive but the population is flat for two years, point at the zoned land that can't fit a lot. This makes bug 1 legible without rebalancing.
2. **A 75,000-resident balance check in a real long game.** Phase 4 checked the Budget economy per resident because the scripted districts stall at about 15K. A real long game would confirm the tuning holds at the 75K tier.
3. **Keep the timelapse across sessions** (IndexedDB, about 12 MB at the cap), so a long game's whole history plays back after a reload.
4. **Aspect-aware opening camera.** Fit each starter's district to the viewport (bug 5).
5. **Self-hosted fonts.** Vendor Gambetta and Switzer so the game makes no third-party request at load (`api.fontshare.com`).
