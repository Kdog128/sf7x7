Original prompt: 7x7 spec (browser 3D city builder set in San Francisco, Cities: Skylines spirit, pure sandbox). Build Phase 1 Core: SF map + terrain, camera (trackpad + mouse), roads with curves and bridges, zoning (3 tools, light/dark), demand-driven growth through the population tiers, procedural buildings, building info, RCI bars, day/night, undo, save slots + autosave.

## Done (Phase 1)
- Map: real coastline (DataSF Analysis Neighborhoods + US Census county boundaries), hand-shaped hills from the pasted tables, GGP + Presidio as open wooded land, Alcatraz, Treasure Island, distant Marin / East Bay backdrop.
- Camera: drag / two-finger scroll pan, pinch or wheel zoom at cursor, right-drag rotate, WASD/QE/RF/+-, touch gestures.
- Roads: street, avenue, boulevard, one-way, highway, ramp; straight chain, 3-click curve, drag grid; snapping, intersection splitting, automatic bridges over water.
- Zoning: brush, block fill, rectangle, de-zone; R/C/O/I in light and dark density.
- Sim: R/C/O/I demand, lot fitting, upgrades by centrality, 9 tiers Rural to Metropolis.
- Buildings: procedural per-seed (window grids, setbacks, cornices, deco crowns, rooftop clutter), lit windows at night.
- UI: stats, RCI bars, clock + speed (pause/1x/2x/4x), time-of-day slider, building info + demolish, undo/redo, bulldozer, menu with 3 slots + autosave + export/import.
- Test hooks: window.advanceTime(ms), window.render_game_to_text(), window.resumeRealtime().

## Verified with real input (Playwright, software GL)
Straight chain, curve, grid drag, block fill, rectangle, brush, undo/redo keys, growth, info panel, demolish, bulldoze click + drag + road, pause, time-of-day, save/load slot, export/import, bad import error, bridge to Treasure Island, wheel / pinch / rotate / drag / keys, 390 px layout.

## Known limits / next
- Save slots are in memory only in the hosted preview (no browser storage in the sandboxed host). Export/import is the durable path. Swap in localStorage/IndexedDB for the Vercel build.
- Highways and ramps meet at grade. One-way is visual only until traffic (Phase 2).
- Frame rate not measured on a real GPU. Resolution scale steps down when fps < 27.
- Office/commercial demand saturates fast in the demo; skyline peak is modest.
- Trackpad vs mouse wheel is auto-detected via wheelDeltaY; override in Menu > Scroll wheel.

## Phases 2 to 5 (built)
Modules: structures.js (catalog, landmarks, venues, styles), city.js (64 m grids for land value, satisfaction, noise, services, transit, traffic; economy, taxes, policies, neighborhoods, history), tech.js (waves by year, random and manual booms and busts, startup lifecycle and directory), culture.js (venues, artists, lineups, leagues and seasons, 9 festivals, Grand Prix, Olympic bid, fires and quakes, 35 achievements, tips), life.js (cars, robotaxis, pedestrians, transit vehicles and routing, fog, rain, cranes, particles, event staging, air taxis), audio.js, place.js (placing, Smart-fill, terraforming, piers, street grid, south highway), cloud.js (Supabase RPC saves, sync code, share links), panels.js (City drawer), ui.js, save.js v2, api/detail.js (Claude prompt for Smart-fill, needs ANTHROPIC_API_KEY).

Decisions: 4 game days = 1 year (one per season). Map size reloads with ?map=compact|bay; saves record the map. Shared ?city=ID view is read-only and forces parody names. Saves live in Supabase (project iaxxvgwivltgevwkkgmi, sf7x7_ objects, RLS on, access only through security definer functions keyed by a sync code kept in a cookie). No browser storage APIs. T rotates a structure, C opens the City panel, H hides the HUD. window.advanceDays(n) fast-forwards for tests.

Verified in the browser with real input (software GL): setup options (map, start, era, money, interface, camera), demo, Build tool for every category, all 12 landmarks at their real sites on the real-scale map (with the demo district loaded, Transamerica did not place on Compressed, and Transamerica and Salesforce did not place on Bay Area; cause not confirmed, probably overlap with the demo), Smart-fill with checkboxes and prompt, undo and redo of fills, transit line drawing and routing, terrain raise, landfill, dig and pier, historic locks (click, drag, info panel), fire and earthquake, festivals, Grand Prix on streets, Olympic bid through to the vote, overlays and legend, weather, sound toggle, all City tabs, tech boom and bust, 20 years of fast-forward in Budget mode, cloud save, load, overwrite, share, read-only view, export, import of v1 and v2 files, 390 px layout.

Known limits:
- Not exercised: hosting the Olympic Games (bid and vote only), the 1999 era, ferry and cable car lines drawn by hand, removing and undoing a transit line, a live call to the Claude endpoint, audible sound output.
- Not rechecked after the fix: the water strip on the east edge of the Bay Area map.
- One reading in the software renderer showed 2,040 draw calls and 8M triangles after a fast-forward; not investigated.
- The cloud save list failed twice with a CORS preflight error during testing; one retry was added, cause not found.
- Landmarks keep their real size on the compressed maps.
- Frame rate is not measured on a real GPU. Simulation step is about 0.2 ms; rendering is the cost.
- Landmark coordinates are approximate. Bay Area coastline is the Census 500k outline.
- Metro runs at street level. A pier is a straight strip of landfill. Terraforming cannot be undone.
- Budget mode is generous: a 75,000 resident city banks money quickly.
- Simulated traffic affects land value and satisfaction; cars do not queue.
- Vercel deploy is blocked: the connected token cannot reach team kdog128-s-projects.
- Existing Supabase project has 8 unrelated tables with RLS disabled (reported to the user, not changed).

## Look and map pass (after first playtest feedback)
Changes:
- Layout: stats and demand in the bottom dock, feed top centre, top right collapsible.
- Roads: screen-space snapping from every direction, Blocks mode (N by M stamp, T to turn), Copy and paste mode.
- Map: default is now "SF and neighbors" at 0.6 scale. Daly City, South City, Oakland, Berkeley and Marin are greyed out and open at 5,000 / 12,000 / 25,000 / 45,000 / 70,000 residents, or all at once from the start screen or the Neighborhoods tab. Real-scale and Compressed SF remain as options. Saves from the old Bay Area map are rejected with a message.
- Buildings: blocks.js adds rowhouses (Victorian, Italianate, Edwardian, Sunset stucco, Marina), bay-window flats, six shop kinds, parking garages, lofts, theatres and 18 industry kinds. Warmer pastel palettes, lower floor ranges outside downtown.
- Night: post.js (bloom and grade), lamp posts with light pools, glowing signs, floodlit landmarks and venues, roadway lamps and beacons on both bridges. Two modes, Realistic and Stylized, on the start screen and in the time-of-day pop-over. Post-processing is off on Low graphics and with ?fx=0.
- Cars, transit and people: models.js. Five car bodies with head and tail lamps, bus, cable car, tram, ferry, walkers with a walk cycle, scooters. These are coded, not from an asset pack.
- Demo district: replaced by the starter cities below.
- three.js and Lucide are vendored under vendor/ (no CDN at run time).
- Fixes found in QA: a degenerate road quad wrote a zero normal, which became a NaN pixel that bloom spread into a fully black frame at some window sizes (normals are now guarded in the mesh builder and the bloom and grade passes drop NaN and infinite pixels); rain streaks drew lines across the screen when one end wrapped; a snapped camera looked at sea level for a moment; team gating by year (Giants 1958, Warriors 1962, 49ers 1946, Sharks 1991, Earthquakes 1996, Valkyries 2025).

Facts rechecked against sources: Transamerica Pyramid 260 m, Salesforce Tower 326 m, Coit Tower 64 m, Ferry Building tower 75 m (all four corrected), Golden Gate towers 227 m, Oracle Park and Chase Center capacity, festival first years (Sketchfest 2002, Bay to Breakers 1912, Carnaval 1979, Pride 1970, Fleet Week 1981, Hardly Strictly 2001, Outside Lands 2008, Portola 2022, Dreamforce 2003), division rivals for each team. Venue lists include some rooms that have since closed (for example The Purple Onion); kept on purpose.

Verified in the browser (software GL): demo load, nearby city lock message, daily unlock, save and load of open areas, Neighborhoods tab list, night mode toggle, ?fx=0, 390 px layout, all 12 landmarks at their real sites on the region map (Transamerica needs its lot cleared when the demo is loaded), bridges at night, each vehicle and person model up close.

Still not verified: frame rate on a real GPU (post-processing adds cost; Auto drops it under 20 fps), hosting the Olympics, the 1999 era start, hand-drawn ferry and cable lines, removing a transit line, audible sound, the Claude endpoint, Budget mode balance.

## Starter cities and second check
- `js/presets.js`: four small built-up districts at their real locations, picked from "Starter cities" on the start screen or in the menu: Market Street, The Mission, Outer Sunset, North Beach.
- Every one draws the same staple streets from real coordinates (the Embarcadero, Market, Mission, Van Ness, Geary) and places the Ferry Building. North Beach adds Columbus Avenue and Coit Tower.
- Each district has its own rotated grid, civic lots, zoning rule, named transit lines and a fixed seed, so it is the same every load. Populations stay under 5,000 (about 1,900 to 4,500), so Daly City is still closed.
- Loose ends are tidied after drawing: streets that stop just short of another are joined, stubs under 100 m are removed. The only dead ends left are the far ends of the staples.
- Ferries now route over water between landings instead of sailing a straight line across land.
- Second check fixes: stale cloud save row shows an error instead of leaving the page; closed venues Bergerac and The Purple Onion removed; Palace of Fine Arts 49 m; Oracle Park 41,331; football stadium 68,500; Twin Peaks 276 m and 282 m; Mount Davidson longitude.
- No hospital in the Market Street starter: the 64 m lot does not fit the 80 m blocks. Add one after widening a block.

Verified in the browser (software GL): all four starter cities on the region map, Market Street on the real map, the Mission on the compact map through the map switch link; day, night and top-down views; no console errors; menu path to starter cities; slot save and load round trip; 390 px start screen; hand-drawn ferry line with the boat staying on the water.
Not verified: frame rate on a real GPU, sound output, Olympics, 1999 era start, Budget mode balance, the Claude detail endpoint. Muni line names in the starter cities are from memory.

## Sound, turned structures, resident reactions, highlight view
- Sound: the audio engine was never created (the first-click handler only resumed an engine that did not exist yet). It now starts on the first click or key press. Added a city hum that scales with population, and short sounds for roads, zoning, building, bulldozing, transit lines, undo and redo, tier changes and warnings.
- Turned structures: landmarks and buildings from the Build tool snap to face the nearest street at its real angle and step back until they clear the road. Q and E turn 15 degrees, T a quarter turn, Shift places freely, "Snap to street" can be turned off. Built structures can be turned from their details panel (Turn left, Face street, Turn right). The Ferry Building now sits along the Embarcadero. Turned lots own only the cells inside the turned footprint; angle is saved.
- Resident reactions (js/mood.js): each new structure gets a feed post, a "What people think" line and a local satisfaction change that fades over 8 game days. Clubs next to homes upset neighbors, clubs on a busy or nightlife street are welcome, stadiums excite the city but worry nearby residents, landmarks, parks and services are welcomed.
- Highlight view (js/finder.js), in the overlays panel: beams over every nightclub, music venue, comedy club, sports venue, landmark, service or park, with counts and Previous/Next to fly between them.
- Build options wrap onto a second row on wide screens instead of hiding controls.
Verified in the browser: audio level with an analyser (ambience about 0.02 RMS, a build sound doubles it, mute goes silent), club placed at 45 degrees on a diagonal avenue with a negative reaction, arena placed at 15 degrees with a positive one, undo and redo, save round trip keeps angles, panel turning, highlight beams and Next.

## Traffic model (Nov 10)
- js/traffic.js: peak-hour car trips from each block to jobs, routed over the road network (incremental Dijkstra, a few ms a frame, volumes blended between sweeps). Lane capacity and speed by road type (street 1 lane 25 mph, one-way 2 lanes, avenue 2 each way, boulevard 3 each way, highway 3 each way 60 mph with no lights). Junctions get lights (avenue or bigger) or stop signs (streets) automatically; players can override per junction (saved in city.junctions).
- Congestion: BPR travel times plus junction delay. Effects: average commute lowers satisfaction above 18 min and housing demand above 22 min; per-cell traffic feeds the traffic grid (land value, noise).
- Cars on screen follow the modelled volumes, stop at red lights and stop signs, queue behind the stop line.
- UI: road details panel (click a road in Inspect), Upgrade mode in Roads, Traffic section in City panel Economy tab with busiest roads, traffic overlay as colored ribbons per direction, jam posts and tip.
- Verified locally: presets run 0.1 to 0.5 ms a frame for the model, max road load 11 to 28 percent in presets, a 14x stress load produced jams over 100 percent, save/load keeps junction overrides, undo restores road type.
- Nov 10: Historic locks and Disasters moved into a More menu in the bottom toolbar. Inspect, Bulldoze and Lock no longer show a hint bar; the options bar only appears for tools with settings. Lock and Unlock show a one-line toast and the More button reads Locking or Unlocking while active.

## Deep-work pass: QA, performance, bugs, tests and four features (Dec 9)
- Phase 0: QA tooling under `qa/` (Playwright with software GL: capture matrix, UI surfaces, 20-year fast-forwards, cloud checks) and a ranked audit (`qa/BASELINE.md`). Cloud saves were down at the time because the Supabase project was paused; the owner restored it.
- Phase 1, performance: buildings, furniture and roads draw in chunk blocks; street furniture is dropped beyond 2.6 km; empty meshes are hidden; mover shadows only near the camera. Draw calls about halved in the starter cities and cut by three quarters in the 677K-resident city. `?perf=1` shows a HUD (`qa/PERF.md`).
- Phase 2, bugs: cloud failures explain themselves, back off and time out (the old "CORS error" was the paused project). Landmarks build on the nearest free lot when their real site is taken. The locked east edge stays grey. Phone top bar fixed (`qa/BUGS.md`).
- Phase 3: `npm test` (a headless game harness) and `npm run qa:smoke` (real browser). The tests found two bugs: a 1-cell zoning brush painted four cells, and booms raised land value everywhere.
- Phase 4: Olympics, hand-drawn transit, the 1999 era and sound played through. Eras start inside their tech wave. Undo refunds Budget costs. Budget balance retuned (roads cost money, operations scale, windfalls capped) (`qa/PHASE4.md`).
- Phase 5: permit queue and NIMBY hearings. Proposed signs on held lots, appeals, fast-track and withdraw, three policies, a Permits tab. Saves are v3 (`qa/PERMITS.md`).
- Phase 6: microclimates. A terrain-based fog field (the Sunset foggy, the Mission sunny) affects land value, satisfaction, shops and event weather; a Microclimate overlay; the fog bank follows it through the day (`qa/MICROCLIMATE.md`).
- Phase 7: a citizen feed written by Claude (off by default, once a season, quiet fallback, `?feedmock=1`) (`qa/AIFEED.md`).
- Phase 8: timelapse. Orbit snapshots every 2 game days, playback with a title card, `.webm` export with an image-sequence fallback (`qa/TIMELAPSE.md`).
- Phase 9: every Phase 0 shot retaken on the final build, side by side (`qa/COMPARE.md`); perf matrix rerun (draw calls still at the Phase 1 level); 97 tests pass; `qa/FINAL_REPORT.md`.
Verified in the browser (software GL) with scripted real input, before/after pairs and inspected recordings; the console stays empty in every scripted run.
Not verified: frame rate on a real GPU, a live Claude call (tested against a fake model only), Safari and Firefox. The open parallel-track PRs (Phases 13–16) conflict with `main` in up to 13 files, including the save version (v3 here, v4 there); `qa/FINAL_REPORT.md` gives the merge order.

## Visual overhaul (Dec 21)
Notes, numbers and limits: `qa/VISUAL2.md`. New modules: `atmos.js` (shared haze, cloud shadows and the noise texture, patched into three.js's shader chunks before any material compiles), `ground.js`, `facade.js` (shader text for the land and the buildings), `foliage.js` (every tree, instanced with three levels of detail) and `scenefx.js` (one scene draw, then occlusion, fog and reflections from its depth). `hq.js` sets the `HQ` and `LITE` defines that the shaders read. Not verified: frame rate on a real GPU, Safari, Firefox.

## Cooler running and Blender models (Dec 21)
Notes, numbers and limits: `qa/COOL.md`. New modules: `pace.js` (how often to draw, how often to redraw shadows, Automatic graphics), `occlusion.js` (contact shade, in place of three's GTAOPass), `assets.js` (loads `assets/models.bin`; `stamp()` copies a model into a chunk mesh, `toGeometry()` makes an instanced one), `landmarks.js` (puts the modelled landmarks over the ones in `structures.js`, adds Sutro Tower), `sails.js`. `post.js` no longer uses EffectComposer. The models are built by `tools/blender/build.py`; rebuild `assets/models.bin` after changing them.
Not verified: GPU time, heat or battery on a real Mac, Safari, Firefox.
