# Ideas (not built)

Things noticed along the way that are out of scope for the phase being worked on. Newest at the bottom.

- **Street camera that avoids clutter.** When snapping to street level, step along the street until no tree, lamp or building is within about 12 m of the camera, and lift it to eye height over the sidewalk instead of the roadway.
- **Aspect-aware opening camera.** Starter cities could fit their district's bounding box to the viewport, so phones get a closer, steeper view instead of a desktop framing that runs off the left edge.
- **"Your city is full" nudge.** When residential demand stays positive for two years but the population is flat, post a tip pointing at the zoned land that is full and at the tier cap that blocks taller buildings.
- **Night ground color.** Darken and desaturate unbuilt land at night (it reads as bright teal) so lit windows and lamp pools carry the scene.
- **Self-hosted fonts.** Vendor Gambetta and Switzer under `vendor/` (if the licence allows) so the game makes no third-party request at load.
- **Name hand-drawn ferry lines after their landings** ("Ferry Building – Treasure Island") instead of the next name on a fixed list ("Sausalito Ferry").
- **Olympic park needs road access** like other big venues: it was accepted on open land with no street (Phase 4 playthrough).
- **A 75,000-resident balance check in a real long game.** The scripted districts stall at about 15,000, so the Phase 4 tuning was checked per resident rather than at that size.
- **Show a running cost total while dragging a road** in Budget mode (the options bar shows the price per 100 m; Phase 11 adds length readouts, which could carry the cost).
- **Keep the timelapse across sessions.** Snapshots live in memory, so a loaded city starts a new timelapse. Storing them in IndexedDB keyed by the save (about 12 MB at the cap) would let a long game's whole history play back (Phase 8).
- **Citizen feed: check names in Claude's posts.** Only allow capitalised names that appear in the snapshot or a list of SF places, as a backstop to the prompt rule against real people (Phase 7).
